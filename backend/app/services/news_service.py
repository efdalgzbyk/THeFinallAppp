from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
import hashlib
import json
import logging
import re
from typing import Any, Dict, List, Optional
from urllib.parse import quote_plus, urlparse

import requests

from .. import database as db
from ..config import ARTICLE_CACHE_TTL, HTTP_TIMEOUT, NEWS_CACHE_TTL, USER_AGENT
from ..models import ArticleDetailResponse, AssetCategory, NewsFeedResponse, NewsItem
from .market_service import display_symbol, normalize_symbol

logger = logging.getLogger(__name__)


def _clean_html_text(raw: str) -> str:
    if not raw:
        return ""
    from bs4 import BeautifulSoup

    soup = BeautifulSoup(raw, "lxml")
    text = soup.get_text(" ", strip=True)
    return re.sub(r"\s+", " ", text).strip()


def _format_relative_tr(dt: datetime) -> str:
    now = datetime.now(timezone.utc)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    diff = int((now - dt).total_seconds())
    if diff < 60:
        return "Az önce"
    if diff < 3600:
        return f"{diff // 60} dk önce"
    if diff < 86400:
        return f"{diff // 3600} sa önce"
    if diff < 86400 * 7:
        return f"{diff // 86400} gün önce"
    return dt.strftime("%d.%m.%Y")


def _parse_pub_date(raw_date: Any) -> tuple[str, str]:
    if isinstance(raw_date, (int, float)):
        try:
            dt = datetime.fromtimestamp(float(raw_date), tz=timezone.utc)
            return dt.isoformat(), _format_relative_tr(dt)
        except Exception:
            pass
    if isinstance(raw_date, str) and raw_date.strip():
        try:
            dt = parsedate_to_datetime(raw_date)
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            return dt.isoformat(), _format_relative_tr(dt)
        except Exception:
            try:
                dt = datetime.fromisoformat(raw_date.replace("Z", "+00:00"))
                if dt.tzinfo is None:
                    dt = dt.replace(tzinfo=timezone.utc)
                return dt.isoformat(), _format_relative_tr(dt)
            except Exception:
                pass
    now = datetime.now(timezone.utc)
    return now.isoformat(), "Güncel"


def _fetch_google_news_rss(query: str, lang: str = "tr", limit: int = 12) -> List[Dict[str, Any]]:
    import feedparser

    encoded = quote_plus(query)
    if lang == "tr":
        rss_url = f"https://news.google.com/rss/search?q={encoded}&hl=tr&gl=TR&ceid=TR:tr"
    else:
        rss_url = f"https://news.google.com/rss/search?q={encoded}&hl=en-US&gl=US&ceid=US:en"

    resp = requests.get(rss_url, headers={"User-Agent": USER_AGENT}, timeout=HTTP_TIMEOUT)
    resp.raise_for_status()
    feed = feedparser.parse(resp.content)

    items: List[Dict[str, Any]] = []
    for entry in feed.entries[:limit]:
        raw_title = entry.get("title", "").strip()
        url = entry.get("link", "").strip()
        if not raw_title or not url:
            continue

        # Google News titles often end with " - Source Name"
        source = ""
        if hasattr(entry, "source") and isinstance(entry.source, dict):
            source = entry.source.get("title", "").strip()
        if " - " in raw_title:
            parts = raw_title.rsplit(" - ", 1)
            if len(parts[1]) < 45:
                raw_title = parts[0].strip()
                if not source:
                    source = parts[1].strip()
        if not source:
            source = urlparse(url).netloc.replace("www.", "") or "Google Haberler"

        pub_iso, pub_label = _parse_pub_date(entry.get("published") or entry.get("updated"))
        summary = _clean_html_text(entry.get("summary", ""))
        # Remove duplicated title from Google News summary
        if summary.lower().startswith(raw_title.lower()):
            summary = summary[len(raw_title):].strip(" -–—:")

        items.append(
            {
                "id": hashlib.md5(url.encode("utf-8")).hexdigest()[:16],
                "title": raw_title,
                "source": source,
                "published_at": pub_iso,
                "published_label": pub_label,
                "url": url,
                "summary": summary[:420],
            }
        )
    return items


def _fetch_yahoo_news(symbol: str, limit: int = 8) -> List[Dict[str, Any]]:
    items: List[Dict[str, Any]] = []
    try:
        import yfinance as yf

        raw_news = yf.Ticker(symbol).news or []
        for entry in raw_news[:limit]:
            # Support both older and newer yfinance news schemas
            content = entry.get("content") if isinstance(entry.get("content"), dict) else entry
            title = (content.get("title") or entry.get("title") or "").strip()
            canonical = content.get("canonicalUrl") or {}
            click_through = content.get("clickThroughUrl") or {}
            url = (
                canonical.get("url")
                or click_through.get("url")
                or entry.get("link")
                or ""
            ).strip()
            if not title or not url:
                continue

            provider = content.get("provider") or {}
            source = (
                provider.get("displayName")
                or entry.get("publisher")
                or "Yahoo Finance"
            ).strip()
            pub_raw = (
                content.get("pubDate")
                or content.get("displayTime")
                or entry.get("providerPublishTime")
            )
            pub_iso, pub_label = _parse_pub_date(pub_raw)
            summary = _clean_html_text(content.get("summary") or content.get("description") or "")

            items.append(
                {
                    "id": hashlib.md5(url.encode("utf-8")).hexdigest()[:16],
                    "title": title,
                    "source": source,
                    "published_at": pub_iso,
                    "published_label": pub_label,
                    "url": url,
                    "summary": summary[:420],
                }
            )
    except Exception as exc:
        logger.warning("Yahoo news fetch failed for %s: %s", symbol, exc)
    return items


def get_asset_news(
    symbol: str,
    category: AssetCategory,
    name: Optional[str] = None,
    force_refresh: bool = False,
) -> NewsFeedResponse:
    norm = normalize_symbol(symbol, category)
    disp = display_symbol(norm, category)
    query_key = f"{category}:{norm}"

    cached = db.get_news_cache(query_key)
    if cached and not force_refresh:
        if db.parse_iso_age_seconds(cached["updated_at"]) < NEWS_CACHE_TTL:
            return NewsFeedResponse(
                symbol=norm,
                query=query_key,
                items=[NewsItem(**item) for item in cached["items"]],
                updated_at=cached["updated_at"],
                is_cached=False,
            )

    # Determine friendly name for better search relevance
    if not name:
        pc = db.get_price_cache(norm)
        name = pc["name"] if pc else disp

    short_name = " ".join((name or disp).split()[:3])
    collected: List[Dict[str, Any]] = []

    if category == "BIST":
        q_tr = f'"{disp}" OR "{short_name}" hisse BIST'
        try:
            collected.extend(_fetch_google_news_rss(q_tr, lang="tr", limit=12))
        except Exception as exc:
            logger.warning("Google News TR failed for %s: %s", norm, exc)
        collected.extend(_fetch_yahoo_news(norm, limit=5))
    elif category == "TEFAS":
        q_tr = f'"{disp}" TEFAS fon OR "{short_name}"'
        try:
            collected.extend(_fetch_google_news_rss(q_tr, lang="tr", limit=12))
        except Exception as exc:
            logger.warning("Google News TEFAS failed for %s: %s", norm, exc)
    elif category == "US":
        collected.extend(_fetch_yahoo_news(norm, limit=8))
        q_en = f"{disp} {short_name} stock"
        try:
            collected.extend(_fetch_google_news_rss(q_en, lang="en", limit=8))
        except Exception as exc:
            logger.warning("Google News US failed for %s: %s", norm, exc)
    else:
        q_tr = "gram altın dolar TL piyasa" if norm == "GAU" else f"{disp} döviz piyasa"
        try:
            collected.extend(_fetch_google_news_rss(q_tr, lang="tr", limit=10))
        except Exception as exc:
            logger.warning("Google News FX failed for %s: %s", norm, exc)

    # Deduplicate by normalized title
    deduped: List[Dict[str, Any]] = []
    seen_titles = set()
    for item in collected:
        norm_title = re.sub(r"\W+", "", item["title"].lower())[:60]
        if norm_title in seen_titles:
            continue
        seen_titles.add(norm_title)
        item["symbol"] = norm
        deduped.append(item)

    deduped.sort(key=lambda x: x["published_at"], reverse=True)
    deduped = deduped[:14]

    if deduped:
        ts = db.upsert_news_cache(query_key, deduped)
        return NewsFeedResponse(
            symbol=norm,
            query=query_key,
            items=[NewsItem(**item) for item in deduped],
            updated_at=ts,
            is_cached=False,
        )

    # Graceful fallback to cached news if offline
    if cached and cached["items"]:
        return NewsFeedResponse(
            symbol=norm,
            query=query_key,
            items=[NewsItem(**item) for item in cached["items"]],
            updated_at=cached["updated_at"],
            is_cached=True,
        )

    return NewsFeedResponse(
        symbol=norm,
        query=query_key,
        items=[],
        updated_at=db.utc_now_iso(),
        is_cached=False,
    )


def _resolve_google_news_url(url: str, session: requests.Session) -> str:
    """Resolve Google News RSS redirect URLs to the publisher's real URL when possible."""
    if "news.google.com" not in url:
        return url

    try:
        resp = session.get(url, timeout=HTTP_TIMEOUT, allow_redirects=True)
        if "news.google.com" not in resp.url:
            return resp.url

        # Newer Google News URLs use an internal batchexecute RPC token inside the page
        from bs4 import BeautifulSoup

        soup = BeautifulSoup(resp.text, "lxml")
        c_wiz = soup.select_one("c-wiz[data-p]")
        if c_wiz and c_wiz.get("data-p"):
            data_p = c_wiz["data-p"]
            obj = json.loads(data_p.replace("%.@.", '["garturlreq",'))
            payload = {
                "f.req": json.dumps(
                    [[["Fbv4je", json.dumps(obj[:-6] + obj[-2:]), "null", "generic"]]]
                )
            }
            rpc_headers = {
                "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
                "User-Agent": USER_AGENT,
            }
            rpc_resp = session.post(
                "https://news.google.com/_/DotsSplashUi/data/batchexecute",
                headers=rpc_headers,
                data=payload,
                timeout=HTTP_TIMEOUT,
            )
            match = re.search(r'"(https?://[^"]+)"', rpc_resp.text.replace('\\"', '"'))
            if match:
                candidate = match.group(1)
                if "news.google.com" not in candidate and "googleusercontent" not in candidate:
                    return candidate
    except Exception as exc:
        logger.debug("Google News URL decode fallback for %s: %s", url, exc)

    return url


def _extract_clean_paragraphs(html: str) -> tuple[str, List[str], Optional[str]]:
    from bs4 import BeautifulSoup
    from readability import Document

    soup_full = BeautifulSoup(html, "lxml")

    og_image = None
    og_img_tag = soup_full.find("meta", property="og:image")
    if og_img_tag and og_img_tag.get("content"):
        og_image = og_img_tag["content"].strip()

    doc = Document(html)
    extracted_title = _clean_html_text(doc.short_title() or doc.title() or "")
    summary_html = doc.summary(html_partial=True)
    soup = BeautifulSoup(summary_html, "lxml")

    for tag in soup(["script", "style", "nav", "footer", "header", "aside", "form", "noscript", "iframe"]):
        tag.decompose()

    noise_patterns = (
        "çerez",
        "cookie",
        "abone ol",
        "subscribe",
        "tüm hakları saklıdır",
        "all rights reserved",
        "sign in",
        "giriş yap",
        "reklam",
        "advertisement",
    )

    paragraphs: List[str] = []
    seen = set()
    for el in soup.find_all(["p", "h2", "h3", "li", "blockquote"]):
        txt = re.sub(r"\s+", " ", el.get_text(" ", strip=True)).strip()
        if len(txt) < 35:
            continue
        lower = txt.lower()
        if any(pat in lower for pat in noise_patterns) and len(txt) < 140:
            continue
        if txt in seen:
            continue
        seen.add(txt)
        paragraphs.append(txt)

    # Fallback: if readability missed paragraphs, inspect main/article tags
    if len(paragraphs) < 2:
        main_node = soup_full.find("article") or soup_full.find("main") or soup_full.body
        if main_node:
            for p in main_node.find_all("p"):
                txt = re.sub(r"\s+", " ", p.get_text(" ", strip=True)).strip()
                if len(txt) >= 50 and txt not in seen:
                    seen.add(txt)
                    paragraphs.append(txt)
                    if len(paragraphs) >= 18:
                        break

    return extracted_title, paragraphs[:30], og_image


def get_article_content(
    url: str,
    title: str = "",
    source: str = "",
    published_at: str = "",
    summary: str = "",
) -> ArticleDetailResponse:
    cached = db.get_article_cache(url)
    if cached and db.parse_iso_age_seconds(cached["updated_at"]) < ARTICLE_CACHE_TTL:
        words = sum(len(p.split()) for p in cached["paragraphs"])
        return ArticleDetailResponse(
            url=cached["url"],
            resolved_url=cached["resolved_url"],
            title=cached["title"] or title,
            source=cached["source"] or source,
            published_at=cached["published_at"] or published_at,
            reading_time_min=max(1, round(words / 190)),
            paragraphs=cached["paragraphs"],
            lead_image=cached["lead_image"],
            extraction_ok=cached["extraction_ok"],
            fallback_note=cached["fallback_note"],
        )

    session = requests.Session()
    session.headers.update(
        {
            "User-Agent": USER_AGENT,
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7",
        }
    )

    resolved_url = _resolve_google_news_url(url, session)
    extracted_title = title
    paragraphs: List[str] = []
    lead_image: Optional[str] = None
    extraction_ok = False
    fallback_note: Optional[str] = None

    try:
        resp = session.get(resolved_url, timeout=HTTP_TIMEOUT, allow_redirects=True)
        resp.raise_for_status()
        resolved_url = resp.url
        resp.encoding = resp.apparent_encoding or resp.encoding or "utf-8"

        if "news.google.com" not in resolved_url and len(resp.text) > 500:
            doc_title, doc_paragraphs, og_img = _extract_clean_paragraphs(resp.text)
            if doc_paragraphs:
                paragraphs = doc_paragraphs
                extracted_title = title or doc_title
                lead_image = og_img
                extraction_ok = True
    except Exception as exc:
        logger.warning("Article extraction failed for %s: %s", resolved_url, exc)

    if not extraction_ok:
        fallback_paragraphs = [summary.strip()] if summary and summary.strip() else []
        if not fallback_paragraphs:
            fallback_paragraphs = [
                "Bu haberin kaynağı otomatik içerik okumayı kısıtlıyor veya yönlendirme koruması kullanıyor."
            ]
        paragraphs = fallback_paragraphs
        fallback_note = (
            "Tam metin yayıncı kısıtlaması nedeniyle doğrudan çekilemedi. "
            "Özet görüntülendi; tam haber için aşağıdaki 'Kaynağa Git' butonunu kullanabilirsiniz."
        )

    final_source = source or urlparse(resolved_url).netloc.replace("www.", "") or "Haber Kaynağı"
    final_title = extracted_title or title or "Haber Detayı"
    final_pub = published_at or db.utc_now_iso()

    db.upsert_article_cache(
        url=url,
        resolved_url=resolved_url,
        title=final_title,
        source=final_source,
        published_at=final_pub,
        paragraphs=paragraphs,
        lead_image=lead_image,
        extraction_ok=extraction_ok,
        fallback_note=fallback_note,
    )

    words = sum(len(p.split()) for p in paragraphs)
    return ArticleDetailResponse(
        url=url,
        resolved_url=resolved_url,
        title=final_title,
        source=final_source,
        published_at=final_pub,
        reading_time_min=max(1, round(words / 190)),
        paragraphs=paragraphs,
        lead_image=lead_image,
        extraction_ok=extraction_ok,
        fallback_note=fallback_note,
    )
