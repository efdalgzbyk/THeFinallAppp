from collections import Counter
from concurrent.futures import ThreadPoolExecutor
import json
import logging
import os
import re
from typing import Any, Dict, List, Optional, Tuple

import requests

from .. import database as db
from ..config import FX_CACHE_TTL, HTTP_TIMEOUT
from ..models import (
    AiBriefingReport,
    AiChatMessage,
    AiChatResponse,
    AiSettingsResponse,
    AiSettingsUpdate,
    AiTestResponse,
    InvestorProfileComputed,
    MarketBenchmarkItem,
    MarketRadarItem,
    ObservedInterest,
    PortfolioHighlight,
    PortfolioSummary,
    StockRecommendation,
)
from . import market_service, news_service, portfolio_service

logger = logging.getLogger(__name__)

# Curated candidate universe for deterministic fallback & gap-aware suggestions
CANDIDATE_UNIVERSE: List[Dict[str, Any]] = [
    {
        "symbol": "FROTO.IS",
        "name": "Ford Otosan",
        "category": "BIST",
        "risk": "moderate",
        "goals": ["income", "balanced", "fx_hedge"],
        "theme": "İhracat & Güçlü Temettü",
        "rationale": "Yüksek ihracat geliri sayesinde TL dalgalanmalarına karşı doğal koruma ve düzenli temettü nakit akışı sunar.",
        "risk_note": "Avrupa otomotiv talebindeki yavaşlama ve kur-enflasyon makası takip edilmeli.",
    },
    {
        "symbol": "BIMAS.IS",
        "name": "BİM Birleşik Mağazalar",
        "category": "BIST",
        "risk": "conservative",
        "goals": ["balanced", "income", "growth"],
        "theme": "Defansif Perakende & Nakit Akışı",
        "rationale": "Enflasyonist ortamlarda fiyatlama gücü ve güçlü nakit yaratımıyla portföy oynaklığını dengelemeye yardımcı olur.",
        "risk_note": "Gıda enflasyonu ve tüketici harcama trendleri yakından izlenmeli.",
    },
    {
        "symbol": "ASELS.IS",
        "name": "Aselsan Elektronik",
        "category": "BIST",
        "risk": "moderate",
        "goals": ["growth", "balanced", "fx_hedge"],
        "theme": "Savunma Teknolojileri & Döviz Bazlı Bakiye",
        "rationale": "Yüksek döviz bazlı sipariş bakiyesi ve Ar-Ge odaklı büyüme profiliyle teknoloji-savunma teması sağlar.",
        "risk_note": "Tahsilat vadeleri ve kamu bütçe takvimi marjlar üzerinde etkili olabilir.",
    },
    {
        "symbol": "KCHOL.IS",
        "name": "Koç Holding",
        "category": "BIST",
        "risk": "moderate",
        "goals": ["balanced", "income", "fx_hedge"],
        "theme": "Çeşitlendirilmiş Holding Çekirdeği",
        "rationale": "Enerji, otomotiv, dayanıklı tüketim ve finans iştirakleriyle tek hissede sektör çeşitlendirmesi sunar.",
        "risk_note": "Net aktif değer iskontosu ve yurtiçi kredi koşulları izlenmeli.",
    },
    {
        "symbol": "MSFT",
        "name": "Microsoft Corporation",
        "category": "US",
        "risk": "moderate",
        "goals": ["growth", "balanced", "fx_hedge"],
        "theme": "Kurumsal Bulut & Yapay Zeka Çekirdeği",
        "rationale": "Azure bulut büyümesi ve güçlü bilanço yapısıyla ABD teknoloji tarafında görece daha dengeli dolar bazlı getiri sunar.",
        "risk_note": "Yüksek yapay zeka sermaye harcamalarının (CapEx) karlılığa yansıma hızı izlenmeli.",
    },
    {
        "symbol": "QQQ",
        "name": "Invesco QQQ Trust (NASDAQ-100 ETF)",
        "category": "US",
        "risk": "moderate",
        "goals": ["growth", "balanced", "fx_hedge"],
        "theme": "ABD Teknoloji Sepet ETF",
        "rationale": "Tek hisse riskini azaltarak ABD'nin önde gelen 100 teknoloji ve büyüme şirketine tek kalemde dolar bazlı erişim sağlar.",
        "risk_note": "ABD tahvil faizleri ve Fed faiz patikasına karşı hassasiyet gösterir.",
    },
    {
        "symbol": "SPY",
        "name": "SPDR S&P 500 ETF Trust",
        "category": "US",
        "risk": "conservative",
        "goals": ["balanced", "fx_hedge", "income"],
        "theme": "ABD Geniş Piyasa Çekirdeği",
        "rationale": "500 büyük ABD şirketine yayılmış yapısıyla döviz bazlı uzun vadeli portföy omurgası oluşturur.",
        "risk_note": "ABD makro büyüme verileri ve değerleme çarpanları takip edilmeli.",
    },
    {
        "symbol": "PLTR",
        "name": "Palantir Technologies",
        "category": "US",
        "risk": "aggressive",
        "goals": ["growth"],
        "theme": "Yüksek Büyüme Yapay Zeka Yazılımı",
        "rationale": "Kurumsal ve savunma yapay zeka platformu büyümesiyle agresif büyüme profiline güçlü ivme katar.",
        "risk_note": "Yüksek değerleme çarpanı nedeniyle sert geri çekilme riski taşır; pozisyon boyutu sınırlı tutulmalı.",
    },
    {
        "symbol": "AMD",
        "name": "Advanced Micro Devices",
        "category": "US",
        "risk": "aggressive",
        "goals": ["growth", "fx_hedge"],
        "theme": "Veri Merkezi & Yarı İletken Büyüme",
        "rationale": "Yapay zeka hızlandırıcıları ve sunucu işlemcisi pazar payı artışıyla yarı iletken temasında çeşitlendirme sağlar.",
        "risk_note": "Yarı iletken sektörü döngüselliği ve rekabet baskısı yakından takip edilmeli.",
    },
    {
        "symbol": "GGK",
        "name": "Garanti Portföy Altın Fonu",
        "category": "TEFAS",
        "risk": "conservative",
        "goals": ["fx_hedge", "balanced"],
        "theme": "TEFAS Altın & Kur Kalkanı",
        "rationale": "Fiziki saklama ve makas maliyeti olmadan TEFAS üzerinden altına kolay erişim ve enflasyon koruması sunar.",
        "risk_note": "Ons altın ve Dolar/TL hareketlerine paralel dalgalanır; fon stopaj kuralları gözetilmeli.",
    },
    {
        "symbol": "IIH",
        "name": "İstanbul Portföy Üçüncü Hisse Senedi Fonu",
        "category": "TEFAS",
        "risk": "aggressive",
        "goals": ["growth", "balanced"],
        "theme": "Aktif Yönetimli BIST Hisse Fonu",
        "rationale": "Profesyonel hisse seçimiyle BIST tarafında tekil şirket seçme yükünü azaltarak yüksek alfa potansiyeli arar.",
        "risk_note": "Hisse yoğun fon olduğu için BIST geri çekilmelerinde yüksek oynaklık gösterebilir.",
    },
    {
        "symbol": "AFA",
        "name": "Ak Portföy Amerika Yabancı Hisse Senedi Fonu",
        "category": "TEFAS",
        "risk": "moderate",
        "goals": ["fx_hedge", "growth", "balanced"],
        "theme": "TEFAS Üzerinden ABD Piyasaları",
        "rationale": "Yurtdışı aracı kurum veya beyanname zahmeti olmadan TL ile ABD büyük ölçekli hisselerine yatırım imkanı verir.",
        "risk_note": "Hem ABD endeksleri hem de USD/TRY kuru getiriyi doğrudan etkiler.",
    },
    {
        "symbol": "TCD",
        "name": "Tacirler Portföy Değişken Fon",
        "category": "TEFAS",
        "risk": "moderate",
        "goals": ["balanced", "growth"],
        "theme": "Dinamik Varlık Dağılımlı Değişken Fon",
        "rationale": "Piyasa koşullarına göre hisse, tahvil ve türev ağırlığını dinamik ayarlayarak geçiş dönemlerinde esneklik sunar.",
        "risk_note": "Aktif yönetim başarısına bağlı olarak dönemlik performans farklılaşabilir.",
    },
    {
        "symbol": "PPN",
        "name": "Nurol Portföy Para Piyasası (TL) Fonu",
        "category": "TEFAS",
        "risk": "conservative",
        "goals": ["income", "balanced"],
        "theme": "Yüksek Likidite & Fırsat Nakdi",
        "rationale": "Düşük riskli günlük getiriyle portföyde fırsat alımları için hazır nakit tamponu oluşturur.",
        "risk_note": "Faiz indirim döngülerinde mevduat/para piyasası getirileri kademeli gerileyebilir.",
    },
]

BRIEFING_JSON_SCHEMA: Dict[str, Any] = {
    "type": "object",
    "properties": {
        "headline": {"type": "string"},
        "executive_summary": {"type": "string"},
        "health_score": {"type": "integer"},
        "investor_persona": {"type": "string"},
        "portfolio_strengths": {"type": "array", "items": {"type": "string"}},
        "portfolio_risks": {"type": "array", "items": {"type": "string"}},
        "portfolio_highlights": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "symbol": {"type": "string"},
                    "action": {"type": "string", "enum": ["TUT", "DENGELE", "IZLE", "FIRSAT"]},
                    "note": {"type": "string"},
                },
                "required": ["symbol", "action", "note"],
            },
        },
        "market_pulse_summary": {"type": "string"},
        "market_radar": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "title": {"type": "string"},
                    "impact": {"type": "string", "enum": ["positive", "negative", "neutral"]},
                    "scope": {"type": "string"},
                    "portfolio_effect": {"type": "string"},
                    "related_symbols": {"type": "array", "items": {"type": "string"}},
                },
                "required": ["title", "impact", "scope", "portfolio_effect", "related_symbols"],
            },
        },
        "recommendations": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "symbol": {"type": "string"},
                    "name": {"type": "string"},
                    "category": {"type": "string", "enum": ["BIST", "US", "TEFAS"]},
                    "fit_score": {"type": "integer"},
                    "theme": {"type": "string"},
                    "rationale": {"type": "string"},
                    "risk_note": {"type": "string"},
                },
                "required": ["symbol", "name", "category", "fit_score", "theme", "rationale", "risk_note"],
            },
        },
    },
    "required": [
        "headline",
        "executive_summary",
        "health_score",
        "investor_persona",
        "portfolio_strengths",
        "portfolio_risks",
        "portfolio_highlights",
        "market_pulse_summary",
        "market_radar",
        "recommendations",
    ],
}


def _mask_key(key: str) -> str:
    if not key:
        return ""
    if len(key) <= 8:
        return "••••••••"
    return f"{key[:4]}••••••{key[-4:]}"


def _resolve_effective_api_key(settings: Dict[str, Any]) -> str:
    stored = (settings.get("api_key") or "").strip()
    if stored:
        return stored
    provider = settings.get("provider", "gemini")
    if provider == "gemini":
        return (os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY") or "").strip()
    if provider == "openai":
        return (os.environ.get("OPENAI_API_KEY") or "").strip()
    return ""


def get_ai_settings_response() -> AiSettingsResponse:
    s = db.get_ai_settings()
    key = _resolve_effective_api_key(s)
    provider = s["provider"]
    if provider == "ollama":
        effective = "ollama"
    elif key:
        effective = provider
    else:
        effective = "local_engine"

    return AiSettingsResponse(
        provider=provider,
        model=s["model"],
        base_url=s.get("base_url", ""),
        has_api_key=bool(key),
        api_key_masked=_mask_key(key),
        use_google_search=bool(s.get("use_google_search", True)),
        updated_at=s["updated_at"],
        effective_mode=effective,
    )


def update_ai_settings(payload: AiSettingsUpdate) -> AiSettingsResponse:
    api_key_arg: Optional[str] = None
    if payload.clear_api_key:
        api_key_arg = ""
    elif payload.api_key is not None and payload.api_key.strip():
        api_key_arg = payload.api_key.strip()

    db.save_ai_settings(
        provider=payload.provider,
        model=payload.model,
        base_url=payload.base_url,
        api_key=api_key_arg,
        use_google_search=payload.use_google_search,
    )
    return get_ai_settings_response()


def list_ollama_models(base_url: str = "") -> List[str]:
    url = (base_url or "http://127.0.0.1:11434").rstrip("/") + "/api/tags"
    try:
        resp = requests.get(url, timeout=4)
        resp.raise_for_status()
        data = resp.json()
        return [m["name"] for m in data.get("models", []) if m.get("name")]
    except Exception:
        return []


# ---- Investor Profile Engine (Portfolio + User Activity + Explicit Preferences) ----

def compute_investor_profile(portfolio: Optional[PortfolioSummary] = None) -> InvestorProfileComputed:
    pf = portfolio or portfolio_service.build_portfolio_summary(force_refresh=False)
    prefs = db.get_investor_profile()
    activities = db.list_user_activity(limit=120)
    watchlists = db.list_watchlists()

    # Portfolio weights
    alloc_map = {s.category: s.percent for s in pf.allocation}
    bist_pct = alloc_map.get("BIST", 0.0)
    us_pct = alloc_map.get("US", 0.0)
    tefas_pct = alloc_map.get("TEFAS", 0.0)
    cash_gold_pct = alloc_map.get("CASH_GOLD", 0.0)

    # FX / Gold hedge exposure estimate (US + GAU/USD/EUR + foreign tech funds like AFT/YAY/AFA)
    fx_value_try = 0.0
    foreign_tefas_codes = {"AFT", "YAY", "AFA", "IPJ", "GGK"}
    for item in pf.items:
        if (
            item.currency in ("USD", "EUR")
            or item.symbol in ("GAU", "USD", "EUR")
            or item.display_symbol in foreign_tefas_codes
        ):
            fx_value_try += item.current_value_try
    fx_exposure_pct = round((fx_value_try / pf.total_value_try) * 100.0, 1) if pf.total_value_try > 0 else 0.0

    # Top concentration
    top_sym = None
    top_pct = 0.0
    if pf.items and pf.total_value_try > 0:
        largest = max(pf.items, key=lambda i: i.current_value_try)
        top_sym = largest.display_symbol
        top_pct = round((largest.current_value_try / pf.total_value_try) * 100.0, 1)

    # Observed user interests from behavioral tracking
    symbol_counter: Counter = Counter()
    symbol_cat: Dict[str, str] = {}
    for act in activities:
        sym = act.get("symbol")
        if sym:
            clean = sym.replace(".IS", "")
            weight = 2 if act.get("event_type") in ("read_news", "add_portfolio") else 1
            symbol_counter[clean] += weight
            if act.get("category"):
                symbol_cat[clean] = act["category"]

    observed_interests = [
        ObservedInterest(symbol=s, category=symbol_cat.get(s, "BIST"), count=c)
        for s, c in symbol_counter.most_common(6)
    ]

    # Risk score (1-100): combines stated preference + actual equity/growth allocation
    base_risk = {"conservative": 30, "moderate": 55, "aggressive": 80}.get(prefs["risk_tolerance"], 55)
    equity_tilt = min(100.0, bist_pct + us_pct + tefas_pct * 0.65)
    risk_score = int(max(15, min(95, round(base_risk * 0.55 + equity_tilt * 0.45))))

    # Diversification score (1-100): category breadth + holding count - concentration penalty
    active_cats = sum(1 for v in alloc_map.values() if v >= 5.0)
    holding_count = len(pf.items)
    conc_penalty = max(0.0, (top_pct - 22.0) * 1.4)
    div_score = int(
        max(
            20,
            min(
                98,
                round(active_cats * 16 + min(holding_count, 10) * 3.5 - conc_penalty),
            ),
        )
    )

    # Persona synthesis
    if risk_score >= 70 and us_pct >= 20:
        persona_title = "Global Büyüme & Teknoloji Odaklı Yatırımcı"
    elif risk_score >= 68:
        persona_title = "Dinamik Hisse & Büyüme Yatırımcısı"
    elif fx_exposure_pct >= 55 and risk_score < 55:
        persona_title = "Döviz & Altın Korumalı Muhafazakar Yatırımcı"
    elif active_cats >= 3 and div_score >= 68:
        persona_title = "Dengeli Çoklu-Piyasa Yatırımcısı"
    elif bist_pct >= 55:
        persona_title = "BIST Ağırlıklı Yerli Piyasa Yatırımcısı"
    else:
        persona_title = "Temkinli & Kademeli Birikim Yatırımcısı"

    goal_tr = {
        "growth": "sermaye büyümesi",
        "income": "temettü ve nakit akışı",
        "fx_hedge": "döviz/enflasyon koruması",
        "balanced": "dengeli getiri ve risk kontrolü",
    }.get(prefs["primary_goal"], "dengeli getiri")

    horizon_tr = {
        "short": "kısa vadeli",
        "medium": "orta vadeli",
        "long": "uzun vadeli",
    }.get(prefs["horizon"], "uzun vadeli")

    persona_summary = (
        f"{horizon_tr.capitalize()} bakış açısı ve {goal_tr} hedefiyle; "
        f"%{bist_pct:.0f} BIST, %{us_pct:.0f} ABD, %{tefas_pct:.0f} TEFAS ve %{cash_gold_pct:.0f} Altın/Nakit dağılımına sahip "
        f"(toplam döviz/altın koruması ~%{fx_exposure_pct:.0f})."
    )

    return InvestorProfileComputed(
        risk_tolerance=prefs["risk_tolerance"],
        horizon=prefs["horizon"],
        primary_goal=prefs["primary_goal"],
        preferred_markets=prefs["preferred_markets"],
        custom_notes=prefs.get("custom_notes", ""),
        persona_title=persona_title,
        persona_summary=persona_summary,
        risk_score=risk_score,
        diversification_score=div_score,
        fx_exposure_percent=fx_exposure_pct,
        top_concentration_symbol=top_sym,
        top_concentration_percent=top_pct,
        observed_interests=observed_interests,
        recent_activity_count=len(activities),
        watchlist_themes=[w["name"] for w in watchlists],
        updated_at=prefs["updated_at"],
    )


# ---- Live Market Benchmarks & Macro/Portfolio News Collector ----

def _fetch_market_benchmarks() -> List[MarketBenchmarkItem]:
    fx = market_service.get_fx_summary(force_refresh=False)
    benchmarks: List[MarketBenchmarkItem] = [
        MarketBenchmarkItem(
            symbol="USDTRY",
            label="Dolar / TL",
            price=fx.usd_try.price,
            change_percent=fx.usd_try.change_percent,
            currency="TRY",
        ),
        MarketBenchmarkItem(
            symbol="GAUTRY",
            label="Gram Altın",
            price=fx.gram_gold_try.price,
            change_percent=fx.gram_gold_try.change_percent,
            currency="TRY",
        ),
    ]

    index_specs = [
        ("XU100.IS", "BIST100", "BIST 100", "TRY", 10250.0),
        ("^GSPC", "SP500", "S&P 500", "USD", 6050.0),
        ("^NDX", "NASDAQ100", "NASDAQ 100", "USD", 21400.0),
    ]

    def _get_idx(spec: Tuple[str, str, str, str, float]) -> MarketBenchmarkItem:
        yf_sym, cache_pair, label, curr, default_p = spec
        cached = db.get_fx_cache(cache_pair)
        if cached and db.parse_iso_age_seconds(cached["updated_at"]) < FX_CACHE_TTL:
            return MarketBenchmarkItem(
                symbol=cache_pair,
                label=label,
                price=cached["price"],
                change_percent=cached["change_percent"],
                currency=curr,
            )
        live = market_service._fetch_yf_pair_price(yf_sym)
        if live:
            saved = db.upsert_fx_cache(cache_pair, label, round(live[0], 2), live[1], curr)
            return MarketBenchmarkItem(
                symbol=cache_pair,
                label=label,
                price=saved["price"],
                change_percent=saved["change_percent"],
                currency=curr,
            )
        if cached:
            return MarketBenchmarkItem(
                symbol=cache_pair,
                label=label,
                price=cached["price"],
                change_percent=cached["change_percent"],
                currency=curr,
            )
        return MarketBenchmarkItem(
            symbol=cache_pair,
            label=label,
            price=default_p,
            change_percent=0.0,
            currency=curr,
        )

    with ThreadPoolExecutor(max_workers=3) as pool:
        benchmarks.extend(list(pool.map(_get_idx, index_specs)))

    return benchmarks


def _gather_relevant_headlines(portfolio: PortfolioSummary) -> List[Dict[str, Any]]:
    """Collect fresh macro + top portfolio headlines (graceful if offline)."""
    queries: List[Tuple[str, str, str]] = [
        ("BIST 100 borsa TCMB enflasyon faiz", "tr", "BIST & Makro"),
        ("S&P 500 Nasdaq Fed stock market", "en", "ABD Piyasaları"),
        ("altın dolar kur TEFAS yatırım fonları", "tr", "Kur & Emtia"),
    ]

    # Top 3 holdings by TRY value
    top_holdings = sorted(
        [i for i in portfolio.items if i.category != "CASH_GOLD"],
        key=lambda x: x.current_value_try,
        reverse=True,
    )[:3]

    results: List[Dict[str, Any]] = []

    def _run_macro(q_spec: Tuple[str, str, str]) -> List[Dict[str, Any]]:
        q, lang, scope = q_spec
        try:
            items = news_service._fetch_google_news_rss(q, lang=lang, limit=4)
            for it in items:
                it["scope"] = scope
                it["related_symbol"] = ""
            return items
        except Exception:
            return []

    def _run_holding(item: Any) -> List[Dict[str, Any]]:
        try:
            feed = news_service.get_asset_news(item.symbol, item.category, name=item.name, force_refresh=False)
            out = []
            for n in feed.items[:2]:
                out.append(
                    {
                        "title": n.title,
                        "source": n.source,
                        "published_label": n.published_label,
                        "url": n.url,
                        "summary": n.summary,
                        "scope": item.category,
                        "related_symbol": item.display_symbol,
                    }
                )
            return out
        except Exception:
            return []

    with ThreadPoolExecutor(max_workers=6) as pool:
        macro_futs = [pool.submit(_run_macro, q) for q in queries]
        hold_futs = [pool.submit(_run_holding, h) for h in top_holdings]
        for fut in macro_futs + hold_futs:
            results.extend(fut.result())

    # Deduplicate by title
    deduped: List[Dict[str, Any]] = []
    seen = set()
    for r in results:
        k = re.sub(r"\W+", "", (r.get("title") or "").lower())[:55]
        if k and k not in seen:
            seen.add(k)
            deduped.append(r)
    return deduped[:14]


# ---- Multi-Provider LLM Transport Layer ----

def _extract_json_block(text: str) -> Dict[str, Any]:
    raw = (text or "").strip()
    if raw.startswith("```"):
        raw = re.sub(r"^```(?:json)?\s*", "", raw)
        raw = re.sub(r"\s*```$", "", raw)
    try:
        return json.loads(raw)
    except Exception:
        start = raw.find("{")
        end = raw.rfind("}")
        if start != -1 and end > start:
            return json.loads(raw[start : end + 1])
        raise ValueError("AI yanıtı geçerli JSON formatında ayrıştırılamadı.")


def _call_gemini(
    api_key: str,
    model: str,
    system_instruction: str,
    user_prompt: str,
    json_schema: Optional[Dict[str, Any]] = None,
    use_google_search: bool = True,
) -> str:
    """Call Google Gemini via official google-genai Interactions API."""
    from google import genai

    client = genai.Client(api_key=api_key)
    kwargs: Dict[str, Any] = {
        "model": model or "gemini-4-hydrogen",
        "system_instruction": system_instruction,
        "input": user_prompt,
    }
    if use_google_search:
        kwargs["tools"] = [{"type": "google_search"}]
    if json_schema is not None:
        kwargs["response_format"] = {
            "type": "text",
            "mime_type": "application/json",
            "schema": json_schema,
        }

    try:
        interaction = client.interactions.create(**kwargs)
        return interaction.output_text or ""
    except Exception as exc:
        # If combining google_search + strict JSON schema fails on a given model, retry without tools
        if use_google_search and json_schema is not None:
            logger.warning("Gemini grounded structured call fell back to schema-only: %s", exc)
            kwargs.pop("tools", None)
            interaction = client.interactions.create(**kwargs)
            return interaction.output_text or ""
        raise


def _call_openai_compatible(
    api_key: str,
    base_url: str,
    model: str,
    system_instruction: str,
    messages: List[Dict[str, str]],
    expect_json: bool = False,
) -> str:
    endpoint = (base_url or "https://api.openai.com/v1").rstrip("/") + "/chat/completions"
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    body: Dict[str, Any] = {
        "model": model or "gpt-4o-mini",
        "messages": [{"role": "system", "content": system_instruction}] + messages,
        "temperature": 0.4,
    }
    if expect_json:
        body["response_format"] = {"type": "json_object"}

    resp = requests.post(endpoint, headers=headers, json=body, timeout=45)
    resp.raise_for_status()
    data = resp.json()
    return data["choices"][0]["message"]["content"] or ""


def _call_ollama(
    base_url: str,
    model: str,
    system_instruction: str,
    messages: List[Dict[str, str]],
    expect_json: bool = False,
) -> str:
    endpoint = (base_url or "http://127.0.0.1:11434").rstrip("/") + "/api/chat"
    body: Dict[str, Any] = {
        "model": model or "llama3.1",
        "messages": [{"role": "system", "content": system_instruction}] + messages,
        "stream": False,
    }
    if expect_json:
        body["format"] = "json"

    resp = requests.post(endpoint, json=body, timeout=90)
    resp.raise_for_status()
    data = resp.json()
    return (data.get("message") or {}).get("content", "")


def test_ai_connection() -> AiTestResponse:
    settings = db.get_ai_settings()
    provider = settings["provider"]
    model = settings["model"]
    api_key = _resolve_effective_api_key(settings)

    try:
        if provider == "gemini":
            if not api_key:
                return AiTestResponse(
                    ok=False,
                    provider=provider,
                    model=model,
                    message="Gemini API anahtarı girilmemiş. Google AI Studio'dan ücretsiz anahtar alıp buraya yapıştırabilirsiniz.",
                )
            text = _call_gemini(
                api_key=api_key,
                model=model,
                system_instruction="Sadece kısa bir Türkçe onay yanıtı ver.",
                user_prompt="Bağlantı testi: Hazır mısın?",
                json_schema=None,
                use_google_search=False,
            )
            return AiTestResponse(
                ok=bool(text.strip()),
                provider=provider,
                model=model,
                message=f"Gemini bağlantısı başarılı ({model}): {text.strip()[:90]}",
            )

        if provider == "openai":
            if not api_key:
                return AiTestResponse(
                    ok=False,
                    provider=provider,
                    model=model,
                    message="OpenAI / OpenRouter API anahtarı girilmemiş.",
                )
            text = _call_openai_compatible(
                api_key=api_key,
                base_url=settings.get("base_url", ""),
                model=model,
                system_instruction="Sadece kısa bir Türkçe onay yanıtı ver.",
                messages=[{"role": "user", "content": "Bağlantı testi: Hazır mısın?"}],
                expect_json=False,
            )
            return AiTestResponse(
                ok=bool(text.strip()),
                provider=provider,
                model=model,
                message=f"OpenAI-uyumlu bağlantı başarılı ({model}): {text.strip()[:90]}",
            )

        if provider == "ollama":
            text = _call_ollama(
                base_url=settings.get("base_url", ""),
                model=model,
                system_instruction="Sadece kısa bir Türkçe onay yanıtı ver.",
                messages=[{"role": "user", "content": "Bağlantı testi: Hazır mısın?"}],
                expect_json=False,
            )
            return AiTestResponse(
                ok=bool(text.strip()),
                provider=provider,
                model=model,
                message=f"Yerel Ollama bağlantısı başarılı ({model}): {text.strip()[:90]}",
            )

        return AiTestResponse(ok=False, provider=provider, model=model, message="Bilinmeyen sağlayıcı.")
    except Exception as exc:
        return AiTestResponse(
            ok=False,
            provider=provider,
            model=model,
            message=f"Bağlantı hatası: {exc}",
        )


# ---- Context Serialization for Prompts ----

def _build_context_blob(
    portfolio: PortfolioSummary,
    profile: InvestorProfileComputed,
    benchmarks: List[MarketBenchmarkItem],
    headlines: List[Dict[str, Any]],
) -> str:
    alloc_str = ", ".join(f"{a.label}: %{a.percent:.1f} (₺{a.value_try:,.0f})" for a in portfolio.allocation)
    items_lines = []
    for it in sorted(portfolio.items, key=lambda x: x.current_value_try, reverse=True):
        weight = (it.current_value_try / portfolio.total_value_try * 100.0) if portfolio.total_value_try > 0 else 0.0
        items_lines.append(
            f"- {it.display_symbol} ({it.category}, {it.name}): Ağırlık %{weight:.1f}, "
            f"Değer ₺{it.current_value_try:,.0f}, K/Z %{it.profit_loss_percent:+.1f}, Günlük %{it.daily_change_percent:+.2f}"
        )

    bench_str = ", ".join(
        f"{b.label}: {b.price:,.2f} ({b.change_percent:+.2f}%)" for b in benchmarks
    )
    interest_str = ", ".join(f"{i.symbol}({i.category}, {i.count}x)" for i in profile.observed_interests) or "Henüz yeni takip ediliyor"
    news_lines = [
        f"- [{h.get('scope', 'Piyasa')}] {h.get('title', '')} ({h.get('source', '')})"
        for h in headlines[:10]
    ]

    return (
        f"=== YATIRIMCI PROFİLİ ===\n"
        f"Persona: {profile.persona_title}\n"
        f"Özet: {profile.persona_summary}\n"
        f"Risk Toleransı: {profile.risk_tolerance} (Skor: {profile.risk_score}/100) | Vade: {profile.horizon} | Hedef: {profile.primary_goal}\n"
        f"Çeşitlendirme Skoru: {profile.diversification_score}/100 | Döviz/Altın Koruması: %{profile.fx_exposure_percent:.1f}\n"
        f"En Büyük Tekil Pozisyon: {profile.top_concentration_symbol or '-'} (%{profile.top_concentration_percent:.1f})\n"
        f"Tercih Edilen Piyasalar: {', '.join(profile.preferred_markets)}\n"
        f"Takip Listeleri: {', '.join(profile.watchlist_themes)}\n"
        f"Kullanıcının En Çok İncelediği/Okuduğu Varlıklar: {interest_str}\n"
        f"Kullanıcı Özel Notu: {profile.custom_notes or 'Yok'}\n\n"
        f"=== PORTFÖY ÖZETİ ===\n"
        f"Toplam Değer: ₺{portfolio.total_value_try:,.0f} (${portfolio.total_value_usd:,.0f}) | "
        f"Toplam K/Z: ₺{portfolio.total_pnl_try:+,.0f} (%{portfolio.total_pnl_percent:+.2f}) | "
        f"Günlük Değişim: ₺{portfolio.daily_change_try:+,.0f} (%{portfolio.daily_change_percent:+.2f})\n"
        f"Kategori Dağılımı: {alloc_str}\n"
        f"Pozisyonlar:\n" + "\n".join(items_lines) + "\n\n"
        f"=== CANLI PİYASA GÖSTERGELERİ ===\n{bench_str}\n\n"
        f"=== GÜNCEL PİYASA VE PORTFÖY HABERLERİ ===\n" + ("\n".join(news_lines) or "Haber alınamadı.")
    )


# ---- Built-in Smart Local Engine (Zero-Config Fallback) ----

def _build_local_briefing(
    portfolio: PortfolioSummary,
    profile: InvestorProfileComputed,
    benchmarks: List[MarketBenchmarkItem],
    headlines: List[Dict[str, Any]],
) -> AiBriefingReport:
    strengths: List[str] = []
    risks: List[str] = []

    if profile.diversification_score >= 65:
        strengths.append(
            f"Portföy çeşitlendirme skorunuz güçlü ({profile.diversification_score}/100); birden fazla varlık sınıfına dengeli yayılım var."
        )
    else:
        risks.append(
            f"Çeşitlendirme skoru orta/düşük seviyede ({profile.diversification_score}/100); varlıkları daha dengeli dağıtmak oynaklığı azaltabilir."
        )

    if 30 <= profile.fx_exposure_percent <= 75:
        strengths.append(
            f"Döviz ve altın bazlı varlık oranınız (~%{profile.fx_exposure_percent:.0f}) kur dalgalanmalarına karşı sağlıklı bir denge kuruyor."
        )
    elif profile.fx_exposure_percent < 30:
        risks.append(
            f"Döviz/altın koruması görece düşük (~%{profile.fx_exposure_percent:.0f}); ABD hisseleri, yabancı TEFAS fonları veya altın ile kur dengesi artırılabilir."
        )
    else:
        risks.append(
            f"Portföyün %{profile.fx_exposure_percent:.0f}'i döviz/altın bağlantılı; kur yatay seyrederse TL bazlı reel getiri momentumu yavaşlayabilir."
        )

    if profile.top_concentration_symbol and profile.top_concentration_percent >= 22:
        risks.append(
            f"Konsantrasyon uyarısı: {profile.top_concentration_symbol} tek başına portföyün %{profile.top_concentration_percent:.1f}'ini oluşturuyor."
        )
    else:
        strengths.append("Tekil hisse/fon yoğunlaşması kontrollü sınırlar içinde tutulmuş.")

    if portfolio.total_pnl_percent > 0:
        strengths.append(
            f"Genel portföy maliyetinize göre +%{portfolio.total_pnl_percent:.1f} artıda performans gösteriyor."
        )
    elif portfolio.total_pnl_percent < 0:
        risks.append(
            f"Toplam portföy maliyete göre %{portfolio.total_pnl_percent:.1f} ekside; zarar eden pozisyonlarda tez güncellemesi faydalı olur."
        )

    if not risks:
        risks.append("Küresel faiz kararları ve BIST oynaklığına karşı kademeli alım/nakit disiplini korunmalı.")

    # Portfolio highlights (top movers / largest positions)
    highlights: List[PortfolioHighlight] = []
    sorted_items = sorted(portfolio.items, key=lambda x: x.current_value_try, reverse=True)
    for it in sorted_items[:4]:
        w = (it.current_value_try / portfolio.total_value_try * 100.0) if portfolio.total_value_try > 0 else 0.0
        if w >= 22:
            action = "DENGELE"
            note = f"Portföy ağırlığı %{w:.1f} ile en yüksek paya sahip; kar realizasyonu veya yeni eklemeleri diğer varlıklara yönlendirmek riski azaltır."
        elif it.profit_loss_percent >= 35:
            action = "TUT"
            note = f"+%{it.profit_loss_percent:.1f} getiriyle portföyü taşıyan güçlü pozisyon; ana tez bozulmadıkça kademeli takip edilebilir."
        elif it.profit_loss_percent <= -10 or it.daily_change_percent <= -3:
            action = "IZLE"
            note = f"Kısa vadeli baskı altında (K/Z %{it.profit_loss_percent:+.1f}, günlük %{it.daily_change_percent:+.1f}); haber akışı ve destek seviyeleri izlenmeli."
        else:
            action = "TUT"
            note = f"%{w:.1f} ağırlık ve %{it.profit_loss_percent:+.1f} performansla portföy dengesine uyumlu seyrediyor."
        highlights.append(PortfolioHighlight(symbol=it.display_symbol, action=action, note=note))  # type: ignore[arg-type]

    # Market Radar from live headlines + benchmarks
    radar: List[MarketRadarItem] = []
    owned_syms = {it.display_symbol.upper() for it in portfolio.items}
    pos_words = ("yüksel", "rekor", "artış", "büyüme", "kar", "temettü", "rally", "surge", "gain", "beat", "up")
    neg_words = ("düşüş", "geril", "risk", "kayıp", "satış", "enflasyon", "drop", "fall", "slump", "cut", "warning")

    for h in headlines[:5]:
        title = h.get("title", "")
        low = title.lower()
        impact = "neutral"
        if any(w in low for w in pos_words) and not any(w in low for w in neg_words):
            impact = "positive"
        elif any(w in low for w in neg_words):
            impact = "negative"

        rel = [h["related_symbol"]] if h.get("related_symbol") else []
        scope = h.get("scope", "Piyasa")
        if rel and rel[0] in owned_syms:
            effect = f"Portföyünüzdeki {rel[0]} pozisyonunu doğrudan ilgilendiren güncel gelişme; fiyatlama tepkisi takip edilmeli."
        elif "ABD" in scope:
            effect = "ABD hisseleriniz ve yabancı teknoloji TEFAS fonlarınızın (AFT/YAY vb.) yönünü etkileyebilir."
        elif "Kur" in scope:
            effect = f"Döviz ve altın ağırlığınız (~%{profile.fx_exposure_percent:.0f}) nedeniyle TL bazlı portföy değerlemesine yansıyabilir."
        else:
            effect = "BIST hisseleriniz ve yerli hisse fonlarınız üzerindeki genel piyasa risk iştahını etkileyebilir."

        radar.append(
            MarketRadarItem(
                title=title,
                impact=impact,  # type: ignore[arg-type]
                scope=scope,
                portfolio_effect=effect,
                related_symbols=rel,
                source=h.get("source"),
                url=h.get("url"),
            )
        )

    if not radar:
        radar.append(
            MarketRadarItem(
                title="Piyasa göstergeleri ve kur dengesi izleniyor",
                impact="neutral",
                scope="Makro",
                portfolio_effect="Canlı haber akışı alındığında portföyünüze etkileri burada özetlenecektir.",
                related_symbols=[],
            )
        )

    # Profile-matched recommendations excluding already owned holdings
    preferred = set(profile.preferred_markets or ["BIST", "US", "TEFAS"])
    scored_candidates: List[Tuple[int, Dict[str, Any]]] = []
    for cand in CANDIDATE_UNIVERSE:
        disp = cand["symbol"].replace(".IS", "")
        if disp in owned_syms:
            continue
        if cand["category"] not in preferred:
            continue

        score = 78
        if cand["risk"] == profile.risk_tolerance:
            score += 10
        elif profile.risk_tolerance == "moderate":
            score += 5
        if profile.primary_goal in cand["goals"]:
            score += 7
        # Boost gap-filling categories
        if profile.fx_exposure_percent < 35 and (cand["category"] == "US" or "fx_hedge" in cand["goals"]):
            score += 5
        if profile.diversification_score < 65 and cand["category"] == "TEFAS":
            score += 4

        scored_candidates.append((min(97, score), cand))

    scored_candidates.sort(key=lambda x: x[0], reverse=True)

    # Ensure balanced category mix across top 5 suggestions
    chosen: List[Tuple[int, Dict[str, Any]]] = []
    cat_counts: Counter = Counter()
    for sc, cand in scored_candidates:
        if cat_counts[cand["category"]] >= 2:
            continue
        chosen.append((sc, cand))
        cat_counts[cand["category"]] += 1
        if len(chosen) >= 5:
            break

    recommendations = [
        StockRecommendation(
            symbol=c["symbol"],
            name=c["name"],
            category=c["category"],
            fit_score=sc,
            theme=c["theme"],
            rationale=c["rationale"],
            risk_note=c["risk_note"],
        )
        for sc, c in chosen
    ]

    bist_b = next((b for b in benchmarks if b.symbol == "BIST100"), None)
    sp_b = next((b for b in benchmarks if b.symbol == "SP500"), None)
    market_pulse = (
        f"Dolar/TL ₺{portfolio.usd_try_rate:.2f}, Gram Altın ₺{portfolio.gram_gold_try:,.0f}"
        + (f", BIST 100 {bist_b.price:,.0f} (%{bist_b.change_percent:+.2f})" if bist_b else "")
        + (f", S&P 500 {sp_b.price:,.0f} (%{sp_b.change_percent:+.2f})" if sp_b else "")
        + " seviyelerinde işlem görüyor."
    )

    health_score = int(
        max(
            35,
            min(
                95,
                round(profile.diversification_score * 0.55 + (75 if portfolio.total_pnl_percent >= 0 else 55) * 0.45),
            ),
        )
    )

    headline = (
        f"Portföyünüz bugün %{portfolio.daily_change_percent:+.2f} hareketle ₺{portfolio.total_value_try:,.0f} seviyesinde"
    )
    executive_summary = (
        f"{profile.persona_title} profilinizle toplamda %{portfolio.total_pnl_percent:+.1f} net getiri ve "
        f"%{profile.fx_exposure_percent:.0f} döviz/altın koruması taşıyorsunuz. "
        + (
            f"En büyük pozisyon olan {profile.top_concentration_symbol} (%{profile.top_concentration_percent:.1f}) yakından izlenmeli."
            if profile.top_concentration_symbol
            else "Portföy dağılımınız dengeli görünüyor."
        )
    )

    return AiBriefingReport(
        generated_at=db.utc_now_iso(),
        provider_used="Yerel Akıllı Motor",
        model_used="finpulse-analytics-v1",
        is_llm_generated=False,
        headline=headline,
        executive_summary=executive_summary,
        health_score=health_score,
        investor_persona=profile.persona_title,
        portfolio_strengths=strengths,
        portfolio_risks=risks,
        portfolio_highlights=highlights,
        market_pulse_summary=market_pulse,
        market_benchmarks=benchmarks,
        market_radar=radar,
        recommendations=recommendations,
    )


# ---- Main Public AI Operations ----

def get_latest_briefing() -> Optional[AiBriefingReport]:
    saved = db.get_latest_ai_report("full_briefing")
    if not saved:
        return None
    try:
        return AiBriefingReport(**saved["report"])
    except Exception:
        return None


def generate_briefing(force_refresh_market: bool = False) -> AiBriefingReport:
    portfolio = portfolio_service.build_portfolio_summary(force_refresh=force_refresh_market)
    profile = compute_investor_profile(portfolio)
    benchmarks = _fetch_market_benchmarks()
    headlines = _gather_relevant_headlines(portfolio)

    settings = db.get_ai_settings()
    provider = settings["provider"]
    model = settings["model"]
    api_key = _resolve_effective_api_key(settings)

    can_call_llm = (provider == "ollama") or bool(api_key)

    if can_call_llm:
        context_blob = _build_context_blob(portfolio, profile, benchmarks, headlines)
        system_instruction = (
            "Sen FinPulse masaüstü uygulamasının kişisel finans ve portföy AI analistisin. "
            "Türkçe, net, somut rakamlara dayalı ve abartısız bir üslupla analiz yap. "
            "Yatırımcının mevcut portföyünü, konsantrasyon ve kur riskini, davranışsal ilgi alanlarını, "
            "takip listelerini ve piyasadaki öne çıkan gelişmeleri birleştirerek yorumla. "
            "Önerilen 4-5 hisse/TEFAS fonu mutlaka yatırımcının profiline ve portföydeki boşluklara uygun olsun; "
            "halihazırda yüksek ağırlıkta sahip olduğu hisseleri tekrar önerme. "
            "BIST sembollerinde '.IS' son ekini kullan (örn: FROTO.IS), ABD için saf sembol (örn: MSFT), TEFAS için 3 harfli kod (örn: GGK). "
            "Yalnızca istenen JSON şemasına tam uyan geçerli JSON döndür."
        )
        user_prompt = (
            f"{context_blob}\n\n"
            "Yukarıdaki gerçek portföy, yatırımcı profili, canlı göstergeler ve haberlere dayanarak "
            "kapsamlı günlük brifing raporunu JSON formatında oluştur."
        )
        try:
            if provider == "gemini":
                raw = _call_gemini(
                    api_key=api_key,
                    model=model,
                    system_instruction=system_instruction,
                    user_prompt=user_prompt,
                    json_schema=BRIEFING_JSON_SCHEMA,
                    use_google_search=bool(settings.get("use_google_search", True)),
                )
                provider_label = "Google Gemini"
            elif provider == "openai":
                raw = _call_openai_compatible(
                    api_key=api_key,
                    base_url=settings.get("base_url", ""),
                    model=model,
                    system_instruction=system_instruction,
                    messages=[
                        {
                            "role": "user",
                            "content": user_prompt
                            + "\n\nBeklenen JSON alanları: headline, executive_summary, health_score (0-100), "
                            "investor_persona, portfolio_strengths (string[]), portfolio_risks (string[]), "
                            "portfolio_highlights ([{symbol, action: TUT|DENGELE|IZLE|FIRSAT, note}]), "
                            "market_pulse_summary, market_radar ([{title, impact: positive|negative|neutral, scope, portfolio_effect, related_symbols}]), "
                            "recommendations ([{symbol, name, category: BIST|US|TEFAS, fit_score, theme, rationale, risk_note}]).",
                        }
                    ],
                    expect_json=True,
                )
                provider_label = "OpenAI-Uyumlu"
            else:
                raw = _call_ollama(
                    base_url=settings.get("base_url", ""),
                    model=model,
                    system_instruction=system_instruction,
                    messages=[
                        {
                            "role": "user",
                            "content": user_prompt
                            + "\n\nYalnızca geçerli JSON döndür. Alanlar: headline, executive_summary, health_score, "
                            "investor_persona, portfolio_strengths, portfolio_risks, portfolio_highlights, "
                            "market_pulse_summary, market_radar, recommendations.",
                        }
                    ],
                    expect_json=True,
                )
                provider_label = "Yerel Ollama"

            parsed = _extract_json_block(raw)
            report = AiBriefingReport(
                generated_at=db.utc_now_iso(),
                provider_used=provider_label,
                model_used=model,
                is_llm_generated=True,
                headline=parsed.get("headline", "Günlük AI Portföy ve Piyasa Brifingi"),
                executive_summary=parsed.get("executive_summary", ""),
                health_score=max(0, min(100, int(parsed.get("health_score", 75)))),
                investor_persona=parsed.get("investor_persona", profile.persona_title),
                portfolio_strengths=parsed.get("portfolio_strengths", [])[:5],
                portfolio_risks=parsed.get("portfolio_risks", [])[:5],
                portfolio_highlights=[
                    PortfolioHighlight(**h) for h in parsed.get("portfolio_highlights", [])[:6]
                ],
                market_pulse_summary=parsed.get("market_pulse_summary", ""),
                market_benchmarks=benchmarks,
                market_radar=[
                    MarketRadarItem(**m) for m in parsed.get("market_radar", [])[:6]
                ],
                recommendations=[
                    StockRecommendation(**r) for r in parsed.get("recommendations", [])[:6]
                ],
            )
            db.save_ai_report(provider_label, model, report.model_dump())
            return report
        except Exception as exc:
            logger.warning("LLM briefing failed (%s/%s), falling back to local engine: %s", provider, model, exc)

    # Local analytical engine fallback (works zero-config)
    fallback_report = _build_local_briefing(portfolio, profile, benchmarks, headlines)
    db.save_ai_report(fallback_report.provider_used, fallback_report.model_used, fallback_report.model_dump())
    return fallback_report


def get_or_generate_briefing() -> AiBriefingReport:
    cached = get_latest_briefing()
    if cached and db.parse_iso_age_seconds(cached.generated_at) < 1800:
        return cached
    return generate_briefing(force_refresh_market=False)


# ---- Context-Aware Persistent AI Chat ----

def list_chat_history() -> List[AiChatMessage]:
    return [AiChatMessage(**m) for m in db.list_ai_chat_messages(limit=40)]


def clear_chat_history() -> None:
    db.clear_ai_chat_messages()


def send_chat_message(user_text: str) -> AiChatResponse:
    clean_text = user_text.strip()
    db.log_user_activity("ai_chat", detail={"question": clean_text[:120]})
    user_msg = db.append_ai_chat_message("user", clean_text)

    portfolio = portfolio_service.build_portfolio_summary(force_refresh=False)
    profile = compute_investor_profile(portfolio)
    benchmarks = _fetch_market_benchmarks()
    headlines = _gather_relevant_headlines(portfolio)
    context_blob = _build_context_blob(portfolio, profile, benchmarks, headlines)

    settings = db.get_ai_settings()
    provider = settings["provider"]
    model = settings["model"]
    api_key = _resolve_effective_api_key(settings)

    history = db.list_ai_chat_messages(limit=10)
    system_instruction = (
        "Sen FinPulse masaüstü finans uygulamasının kişisel AI yatırım analistisin. "
        "Her zaman Türkçe, anlaşılır, maddeli ve kullanıcının gerçek portföy rakamlarına atıf yaparak yanıt ver. "
        "Kesin al/sat emri verme; bilgilendirme ve senaryo analizi sun. "
        f"\n\nGüncel Bağlam:\n{context_blob}"
    )

    reply_text = ""
    used_provider = "Yerel Akıllı Motor"
    used_model = "finpulse-analytics-v1"

    try:
        if provider == "gemini" and api_key:
            convo_transcript = "\n".join(
                f"{'Kullanıcı' if m['role'] == 'user' else 'Asistan'}: {m['content']}"
                for m in history[:-1]
            )
            full_input = (
                f"Önceki sohbet özeti:\n{convo_transcript}\n\nYeni soru: {clean_text}"
                if convo_transcript
                else clean_text
            )
            reply_text = _call_gemini(
                api_key=api_key,
                model=model,
                system_instruction=system_instruction,
                user_prompt=full_input,
                json_schema=None,
                use_google_search=bool(settings.get("use_google_search", True)),
            )
            used_provider = "Google Gemini"
            used_model = model
        elif provider == "openai" and api_key:
            msgs = [{"role": m["role"], "content": m["content"]} for m in history]
            reply_text = _call_openai_compatible(
                api_key=api_key,
                base_url=settings.get("base_url", ""),
                model=model,
                system_instruction=system_instruction,
                messages=msgs,
                expect_json=False,
            )
            used_provider = "OpenAI-Uyumlu"
            used_model = model
        elif provider == "ollama":
            msgs = [{"role": m["role"], "content": m["content"]} for m in history]
            reply_text = _call_ollama(
                base_url=settings.get("base_url", ""),
                model=model,
                system_instruction=system_instruction,
                messages=msgs,
                expect_json=False,
            )
            used_provider = "Yerel Ollama"
            used_model = model
    except Exception as exc:
        logger.warning("AI chat LLM call failed (%s/%s): %s", provider, model, exc)
        reply_text = ""

    if not reply_text.strip():
        reply_text = _build_local_chat_reply(clean_text, portfolio, profile)

    assistant_msg = db.append_ai_chat_message("assistant", reply_text.strip(), used_provider, used_model)
    return AiChatResponse(
        user_message=AiChatMessage(**user_msg),
        assistant_message=AiChatMessage(**assistant_msg),
    )


def _build_local_chat_reply(
    question: str,
    portfolio: PortfolioSummary,
    profile: InvestorProfileComputed,
) -> str:
    q = question.lower()
    lines = [
        f"**Portföy & Profil Özeti ({profile.persona_title}):** "
        f"Toplam değer ₺{portfolio.total_value_try:,.0f} (${portfolio.total_value_usd:,.0f}), "
        f"net K/Z %{portfolio.total_pnl_percent:+.1f}, döviz/altın koruması ~%{profile.fx_exposure_percent:.0f}."
    ]

    # Check if user asked about a specific holding
    matched_item = None
    for it in portfolio.items:
        if it.display_symbol.lower() in q or it.name.lower().split()[0] in q:
            matched_item = it
            break

    if matched_item:
        w = (matched_item.current_value_try / portfolio.total_value_try * 100.0) if portfolio.total_value_try else 0.0
        lines.append(
            f"• **{matched_item.display_symbol} ({matched_item.name})**: Portföy ağırlığı %{w:.1f}, "
            f"güncel değer ₺{matched_item.current_value_try:,.0f}, toplam K/Z %{matched_item.profit_loss_percent:+.1f}, "
            f"günlük değişim %{matched_item.daily_change_percent:+.2f}."
        )
    elif any(w in q for w in ("öner", "hisse", "fon", "al", "seç")):
        local_rep = _build_local_briefing(portfolio, profile, [], [])
        picks = ", ".join(f"**{r.symbol.replace('.IS', '')}** ({r.theme})" for r in local_rep.recommendations[:4])
        lines.append(f"• Profilinize ve portföy boşluklarınıza göre öne çıkan fikirler: {picks}.")
    elif any(w in q for w in ("risk", "dolar", "kur", "denge", "ağırlık")):
        lines.append(
            f"• Risk skorunuz **{profile.risk_score}/100**, çeşitlendirme skorunuz **{profile.diversification_score}/100**. "
            f"En büyük tekil ağırlık **{profile.top_concentration_symbol or '-'}** (%{profile.top_concentration_percent:.1f})."
        )
    else:
        alloc_txt = ", ".join(f"{a.label} %{a.percent:.0f}" for a in portfolio.allocation if a.value_try > 0)
        lines.append(f"• Güncel dağılımınız: {alloc_txt}.")

    lines.append(
        "\n_Not: Şu an yerleşik yerel analiz motoru devrede. Daha derin ve canlı web aramalı yapay zeka sohbeti için "
        "sağ üstteki **AI Ayarları** bölümünden Google Gemini, OpenAI/OpenRouter anahtarı girebilir veya Yerel Ollama'yı seçebilirsiniz._"
    )
    return "\n".join(lines)
