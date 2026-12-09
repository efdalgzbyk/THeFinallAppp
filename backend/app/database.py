import hashlib
import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from typing import Any, Dict, Generator, List, Optional

from .config import DB_PATH


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def parse_iso_age_seconds(iso_str: Optional[str]) -> float:
    if not iso_str:
        return 1e9
    try:
        dt = datetime.fromisoformat(iso_str.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return (datetime.now(timezone.utc) - dt).total_seconds()
    except Exception:
        return 1e9


@contextmanager
def get_conn() -> Generator[sqlite3.Connection, None, None]:
    conn = sqlite3.connect(str(DB_PATH), timeout=15, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    try:
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA foreign_keys=ON;")
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db() -> None:
    with get_conn() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS app_meta (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS portfolio_items (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                symbol TEXT NOT NULL,
                name TEXT NOT NULL,
                category TEXT NOT NULL CHECK(category IN ('BIST', 'US', 'TEFAS', 'CASH_GOLD')),
                quantity REAL NOT NULL,
                avg_cost REAL NOT NULL,
                currency TEXT NOT NULL DEFAULT 'TRY',
                notes TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS watchlists (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL UNIQUE,
                color TEXT NOT NULL DEFAULT '#10B981',
                sort_order INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS watchlist_items (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                list_id INTEGER NOT NULL DEFAULT 1,
                symbol TEXT NOT NULL,
                name TEXT NOT NULL,
                category TEXT NOT NULL CHECK(category IN ('BIST', 'US', 'TEFAS')),
                sort_order INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                UNIQUE(list_id, symbol),
                FOREIGN KEY (list_id) REFERENCES watchlists(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS price_cache (
                symbol TEXT PRIMARY KEY,
                category TEXT NOT NULL,
                name TEXT NOT NULL,
                price REAL NOT NULL,
                prev_close REAL NOT NULL,
                change_amount REAL NOT NULL,
                change_percent REAL NOT NULL,
                currency TEXT NOT NULL,
                sparkline_json TEXT NOT NULL DEFAULT '[]',
                extra_json TEXT NOT NULL DEFAULT '{}',
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS history_cache (
                symbol TEXT NOT NULL,
                range_key TEXT NOT NULL,
                currency TEXT NOT NULL DEFAULT 'TRY',
                data_json TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                PRIMARY KEY (symbol, range_key)
            );

            CREATE TABLE IF NOT EXISTS fx_cache (
                pair TEXT PRIMARY KEY,
                label TEXT NOT NULL,
                price REAL NOT NULL,
                change_percent REAL NOT NULL DEFAULT 0.0,
                currency TEXT NOT NULL DEFAULT 'TRY',
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS news_cache (
                query_key TEXT PRIMARY KEY,
                items_json TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS article_cache (
                url_hash TEXT PRIMARY KEY,
                url TEXT NOT NULL,
                resolved_url TEXT NOT NULL,
                title TEXT NOT NULL,
                source TEXT NOT NULL,
                published_at TEXT NOT NULL,
                paragraphs_json TEXT NOT NULL,
                lead_image TEXT,
                extraction_ok INTEGER NOT NULL DEFAULT 1,
                fallback_note TEXT,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS ai_settings (
                id INTEGER PRIMARY KEY CHECK(id = 1),
                provider TEXT NOT NULL DEFAULT 'gemini',
                api_key TEXT NOT NULL DEFAULT '',
                base_url TEXT NOT NULL DEFAULT '',
                model TEXT NOT NULL DEFAULT 'gemini-4-hydrogen',
                use_google_search INTEGER NOT NULL DEFAULT 1,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS investor_profile (
                id INTEGER PRIMARY KEY CHECK(id = 1),
                risk_tolerance TEXT NOT NULL DEFAULT 'moderate',
                horizon TEXT NOT NULL DEFAULT 'long',
                primary_goal TEXT NOT NULL DEFAULT 'balanced',
                preferred_markets_json TEXT NOT NULL DEFAULT '["BIST","US","TEFAS","CASH_GOLD"]',
                custom_notes TEXT NOT NULL DEFAULT '',
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS user_activity (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                event_type TEXT NOT NULL,
                symbol TEXT,
                category TEXT,
                detail_json TEXT NOT NULL DEFAULT '{}',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS ai_reports (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                report_type TEXT NOT NULL DEFAULT 'full_briefing',
                provider TEXT NOT NULL,
                model TEXT NOT NULL,
                report_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS ai_chat_messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                role TEXT NOT NULL CHECK(role IN ('user', 'assistant')),
                content TEXT NOT NULL,
                provider TEXT NOT NULL DEFAULT '',
                model TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS sales_transactions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                portfolio_item_id INTEGER,
                symbol TEXT NOT NULL,
                name TEXT NOT NULL,
                category TEXT NOT NULL CHECK(category IN ('BIST', 'US', 'TEFAS', 'CASH_GOLD')),
                quantity REAL NOT NULL,
                buy_cost REAL NOT NULL,
                sell_price REAL NOT NULL,
                currency TEXT NOT NULL DEFAULT 'TRY',
                sold_at TEXT NOT NULL,
                usd_try_at_sale REAL NOT NULL,
                eur_try_at_sale REAL NOT NULL DEFAULT 0.0,
                gram_gold_at_sale REAL NOT NULL DEFAULT 0.0,
                total_proceeds_native REAL NOT NULL,
                total_cost_native REAL NOT NULL,
                realized_pnl_native REAL NOT NULL,
                total_proceeds_try REAL NOT NULL,
                total_proceeds_usd REAL NOT NULL,
                realized_pnl_try REAL NOT NULL,
                realized_pnl_usd REAL NOT NULL,
                realized_pnl_percent REAL NOT NULL,
                source_type TEXT NOT NULL DEFAULT 'portfolio' CHECK(source_type IN ('portfolio', 'historical')),
                notes TEXT,
                created_at TEXT NOT NULL
            );
            """
        )
        _migrate_watchlists_if_needed(conn)


def _migrate_watchlists_if_needed(conn: sqlite3.Connection) -> None:
    """Safely migrate legacy single-watchlist table to multi-watchlist schema."""
    now = utc_now_iso()
    existing_lists = conn.execute("SELECT id FROM watchlists ORDER BY sort_order ASC, id ASC").fetchall()
    if not existing_lists:
        cur = conn.execute(
            "INSERT INTO watchlists (name, color, sort_order, created_at) VALUES (?, ?, ?, ?)",
            ("Genel Takip", "#10B981", 0, now),
        )
        default_list_id = cur.lastrowid
    else:
        default_list_id = existing_lists[0]["id"]

    cols = [r["name"] for r in conn.execute("PRAGMA table_info(watchlist_items)").fetchall()]
    if "list_id" not in cols:
        conn.execute("ALTER TABLE watchlist_items RENAME TO watchlist_items_legacy")
        conn.execute(
            """
            CREATE TABLE watchlist_items (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                list_id INTEGER NOT NULL,
                symbol TEXT NOT NULL,
                name TEXT NOT NULL,
                category TEXT NOT NULL CHECK(category IN ('BIST', 'US', 'TEFAS')),
                sort_order INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                UNIQUE(list_id, symbol),
                FOREIGN KEY (list_id) REFERENCES watchlists(id) ON DELETE CASCADE
            )
            """
        )
        conn.execute(
            """
            INSERT OR IGNORE INTO watchlist_items (list_id, symbol, name, category, sort_order, created_at)
            SELECT ?, symbol, name, category, sort_order, created_at
            FROM watchlist_items_legacy
            """,
            (default_list_id,),
        )
        conn.execute("DROP TABLE watchlist_items_legacy")


# ---- Meta helpers ----

def get_meta(key: str) -> Optional[str]:
    with get_conn() as conn:
        row = conn.execute("SELECT value FROM app_meta WHERE key = ?", (key,)).fetchone()
        return row["value"] if row else None


def set_meta(key: str, value: str) -> None:
    with get_conn() as conn:
        conn.execute(
            "INSERT INTO app_meta (key, value) VALUES (?, ?) "
            "ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            (key, value),
        )


# ---- Portfolio CRUD ----

def list_portfolio_items() -> List[Dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM portfolio_items ORDER BY category ASC, symbol ASC, id ASC"
        ).fetchall()
        return [dict(r) for r in rows]


def get_portfolio_item(item_id: int) -> Optional[Dict[str, Any]]:
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM portfolio_items WHERE id = ?", (item_id,)).fetchone()
        return dict(row) if row else None


def create_portfolio_item(
    symbol: str,
    name: str,
    category: str,
    quantity: float,
    avg_cost: float,
    currency: str,
    notes: Optional[str] = None,
) -> Dict[str, Any]:
    now = utc_now_iso()
    with get_conn() as conn:
        cur = conn.execute(
            """
            INSERT INTO portfolio_items
                (symbol, name, category, quantity, avg_cost, currency, notes, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (symbol, name, category, quantity, avg_cost, currency, notes, now, now),
        )
        row = conn.execute("SELECT * FROM portfolio_items WHERE id = ?", (cur.lastrowid,)).fetchone()
        return dict(row)


def update_portfolio_item(item_id: int, fields: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    if not fields:
        return get_portfolio_item(item_id)
    fields = {k: v for k, v in fields.items() if v is not None}
    fields["updated_at"] = utc_now_iso()
    set_clause = ", ".join(f"{k} = ?" for k in fields.keys())
    values = list(fields.values()) + [item_id]
    with get_conn() as conn:
        conn.execute(f"UPDATE portfolio_items SET {set_clause} WHERE id = ?", values)
        row = conn.execute("SELECT * FROM portfolio_items WHERE id = ?", (item_id,)).fetchone()
        return dict(row) if row else None


def delete_portfolio_item(item_id: int) -> bool:
    with get_conn() as conn:
        cur = conn.execute("DELETE FROM portfolio_items WHERE id = ?", (item_id,))
        return cur.rowcount > 0


def delete_portfolio_items_bulk(item_ids: List[int]) -> int:
    if not item_ids:
        return 0
    placeholders = ",".join("?" for _ in item_ids)
    with get_conn() as conn:
        cur = conn.execute(
            f"DELETE FROM portfolio_items WHERE id IN ({placeholders})",
            item_ids,
        )
        return cur.rowcount


def clear_all_portfolio_items() -> int:
    with get_conn() as conn:
        cur = conn.execute("DELETE FROM portfolio_items")
        return cur.rowcount


# ---- Watchlists & Items CRUD ----

def get_default_watchlist_id() -> int:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT id FROM watchlists ORDER BY sort_order ASC, id ASC LIMIT 1"
        ).fetchone()
        if row:
            return int(row["id"])
        cur = conn.execute(
            "INSERT INTO watchlists (name, color, sort_order, created_at) VALUES (?, ?, ?, ?)",
            ("Genel Takip", "#10B981", 0, utc_now_iso()),
        )
        return int(cur.lastrowid)


def list_watchlists() -> List[Dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT w.*, COUNT(wi.id) AS item_count
            FROM watchlists w
            LEFT JOIN watchlist_items wi ON wi.list_id = w.id
            GROUP BY w.id
            ORDER BY w.sort_order ASC, w.id ASC
            """
        ).fetchall()
        return [dict(r) for r in rows]


def get_watchlist(list_id: int) -> Optional[Dict[str, Any]]:
    with get_conn() as conn:
        row = conn.execute(
            """
            SELECT w.*, COUNT(wi.id) AS item_count
            FROM watchlists w
            LEFT JOIN watchlist_items wi ON wi.list_id = w.id
            WHERE w.id = ?
            GROUP BY w.id
            """,
            (list_id,),
        ).fetchone()
        return dict(row) if row else None


def create_watchlist(name: str, color: str = "#10B981") -> Dict[str, Any]:
    clean_name = name.strip()
    now = utc_now_iso()
    with get_conn() as conn:
        max_order = conn.execute("SELECT COALESCE(MAX(sort_order), -1) FROM watchlists").fetchone()[0]
        cur = conn.execute(
            "INSERT INTO watchlists (name, color, sort_order, created_at) VALUES (?, ?, ?, ?)",
            (clean_name, color, max_order + 1, now),
        )
        row = conn.execute("SELECT * FROM watchlists WHERE id = ?", (cur.lastrowid,)).fetchone()
        d = dict(row)
        d["item_count"] = 0
        return d


def update_watchlist(list_id: int, name: Optional[str] = None, color: Optional[str] = None) -> Optional[Dict[str, Any]]:
    fields: Dict[str, Any] = {}
    if name is not None:
        fields["name"] = name.strip()
    if color is not None:
        fields["color"] = color.strip()
    if not fields:
        return get_watchlist(list_id)
    set_clause = ", ".join(f"{k} = ?" for k in fields.keys())
    values = list(fields.values()) + [list_id]
    with get_conn() as conn:
        conn.execute(f"UPDATE watchlists SET {set_clause} WHERE id = ?", values)
    return get_watchlist(list_id)


def delete_watchlist(list_id: int) -> bool:
    with get_conn() as conn:
        count = conn.execute("SELECT COUNT(*) FROM watchlists").fetchone()[0]
        if count <= 1:
            raise ValueError("En az bir takip listesi bulunmalıdır.")
        cur = conn.execute("DELETE FROM watchlists WHERE id = ?", (list_id,))
        return cur.rowcount > 0


def list_watchlist_items(list_id: Optional[int] = None) -> List[Dict[str, Any]]:
    with get_conn() as conn:
        if list_id is None:
            rows = conn.execute(
                "SELECT * FROM watchlist_items ORDER BY sort_order ASC, id ASC"
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM watchlist_items WHERE list_id = ? ORDER BY sort_order ASC, id ASC",
                (list_id,),
            ).fetchall()
        return [dict(r) for r in rows]


def get_symbol_watchlist_ids(symbol: str) -> List[int]:
    clean = symbol.strip().upper()
    candidates = [clean]
    if not clean.endswith(".IS"):
        candidates.append(f"{clean}.IS")
    else:
        candidates.append(clean[:-3])
    placeholders = ",".join("?" for _ in candidates)
    with get_conn() as conn:
        rows = conn.execute(
            f"SELECT DISTINCT list_id FROM watchlist_items WHERE symbol IN ({placeholders})",
            candidates,
        ).fetchall()
        return [int(r["list_id"]) for r in rows]


def add_watchlist_item(
    symbol: str,
    name: str,
    category: str,
    list_id: Optional[int] = None,
) -> Dict[str, Any]:
    target_list_id = list_id if list_id is not None else get_default_watchlist_id()
    now = utc_now_iso()
    with get_conn() as conn:
        existing = conn.execute(
            "SELECT * FROM watchlist_items WHERE list_id = ? AND symbol = ?",
            (target_list_id, symbol),
        ).fetchone()
        if existing:
            return dict(existing)
        max_order = conn.execute(
            "SELECT COALESCE(MAX(sort_order), 0) FROM watchlist_items WHERE list_id = ?",
            (target_list_id,),
        ).fetchone()[0]
        cur = conn.execute(
            """
            INSERT INTO watchlist_items (list_id, symbol, name, category, sort_order, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (target_list_id, symbol, name, category, max_order + 1, now),
        )
        row = conn.execute("SELECT * FROM watchlist_items WHERE id = ?", (cur.lastrowid,)).fetchone()
        return dict(row)


def remove_watchlist_item_by_symbol(symbol: str, list_id: Optional[int] = None) -> bool:
    with get_conn() as conn:
        if list_id is not None:
            cur = conn.execute(
                "DELETE FROM watchlist_items WHERE list_id = ? AND symbol = ?",
                (list_id, symbol),
            )
        else:
            cur = conn.execute("DELETE FROM watchlist_items WHERE symbol = ?", (symbol,))
        return cur.rowcount > 0


def remove_watchlist_items_bulk(list_id: int, symbols: List[str]) -> int:
    if not symbols:
        return 0
    expanded: List[str] = []
    for sym in symbols:
        clean = sym.strip().upper()
        expanded.append(clean)
        if not clean.endswith(".IS"):
            expanded.append(f"{clean}.IS")
    placeholders = ",".join("?" for _ in expanded)
    with get_conn() as conn:
        cur = conn.execute(
            f"DELETE FROM watchlist_items WHERE list_id = ? AND symbol IN ({placeholders})",
            [list_id] + expanded,
        )
        return cur.rowcount


def clear_watchlist_items(list_id: int) -> int:
    with get_conn() as conn:
        cur = conn.execute("DELETE FROM watchlist_items WHERE list_id = ?", (list_id,))
        return cur.rowcount


# ---- Price Cache ----

def get_price_cache(symbol: str) -> Optional[Dict[str, Any]]:
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM price_cache WHERE symbol = ?", (symbol,)).fetchone()
        if not row:
            return None
        d = dict(row)
        d["sparkline"] = json.loads(d.pop("sparkline_json", "[]") or "[]")
        d["extra"] = json.loads(d.pop("extra_json", "{}") or "{}")
        return d


def upsert_price_cache(
    symbol: str,
    category: str,
    name: str,
    price: float,
    prev_close: float,
    change_amount: float,
    change_percent: float,
    currency: str,
    sparkline: List[float],
    extra: Optional[Dict[str, Any]] = None,
    updated_at: Optional[str] = None,
) -> Dict[str, Any]:
    ts = updated_at or utc_now_iso()
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO price_cache
                (symbol, category, name, price, prev_close, change_amount, change_percent,
                 currency, sparkline_json, extra_json, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(symbol) DO UPDATE SET
                category = excluded.category,
                name = excluded.name,
                price = excluded.price,
                prev_close = excluded.prev_close,
                change_amount = excluded.change_amount,
                change_percent = excluded.change_percent,
                currency = excluded.currency,
                sparkline_json = excluded.sparkline_json,
                extra_json = excluded.extra_json,
                updated_at = excluded.updated_at
            """,
            (
                symbol,
                category,
                name,
                price,
                prev_close,
                change_amount,
                change_percent,
                currency,
                json.dumps(sparkline),
                json.dumps(extra or {}),
                ts,
            ),
        )
    return {
        "symbol": symbol,
        "category": category,
        "name": name,
        "price": price,
        "prev_close": prev_close,
        "change_amount": change_amount,
        "change_percent": change_percent,
        "currency": currency,
        "sparkline": sparkline,
        "extra": extra or {},
        "updated_at": ts,
    }


# ---- History Cache ----

def get_history_cache(symbol: str, range_key: str) -> Optional[Dict[str, Any]]:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT * FROM history_cache WHERE symbol = ? AND range_key = ?",
            (symbol, range_key),
        ).fetchone()
        if not row:
            return None
        d = dict(row)
        d["points"] = json.loads(d.pop("data_json", "[]") or "[]")
        return d


def upsert_history_cache(
    symbol: str,
    range_key: str,
    currency: str,
    points: List[Dict[str, Any]],
    updated_at: Optional[str] = None,
) -> None:
    ts = updated_at or utc_now_iso()
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO history_cache (symbol, range_key, currency, data_json, updated_at)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(symbol, range_key) DO UPDATE SET
                currency = excluded.currency,
                data_json = excluded.data_json,
                updated_at = excluded.updated_at
            """,
            (symbol, range_key, currency, json.dumps(points), ts),
        )


# ---- FX Cache ----

def get_fx_cache(pair: str) -> Optional[Dict[str, Any]]:
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM fx_cache WHERE pair = ?", (pair,)).fetchone()
        return dict(row) if row else None


def upsert_fx_cache(
    pair: str,
    label: str,
    price: float,
    change_percent: float,
    currency: str = "TRY",
    updated_at: Optional[str] = None,
) -> Dict[str, Any]:
    ts = updated_at or utc_now_iso()
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO fx_cache (pair, label, price, change_percent, currency, updated_at)
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(pair) DO UPDATE SET
                label = excluded.label,
                price = excluded.price,
                change_percent = excluded.change_percent,
                currency = excluded.currency,
                updated_at = excluded.updated_at
            """,
            (pair, label, price, change_percent, currency, ts),
        )
    return {
        "pair": pair,
        "label": label,
        "price": price,
        "change_percent": change_percent,
        "currency": currency,
        "updated_at": ts,
    }


# ---- News & Article Cache ----

def get_news_cache(query_key: str) -> Optional[Dict[str, Any]]:
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM news_cache WHERE query_key = ?", (query_key,)).fetchone()
        if not row:
            return None
        return {
            "query_key": row["query_key"],
            "items": json.loads(row["items_json"] or "[]"),
            "updated_at": row["updated_at"],
        }


def upsert_news_cache(query_key: str, items: List[Dict[str, Any]]) -> str:
    ts = utc_now_iso()
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO news_cache (query_key, items_json, updated_at)
            VALUES (?, ?, ?)
            ON CONFLICT(query_key) DO UPDATE SET
                items_json = excluded.items_json,
                updated_at = excluded.updated_at
            """,
            (query_key, json.dumps(items, ensure_ascii=False), ts),
        )
    return ts


def url_to_hash(url: str) -> str:
    return hashlib.sha256(url.encode("utf-8")).hexdigest()[:32]


def get_article_cache(url: str) -> Optional[Dict[str, Any]]:
    uhash = url_to_hash(url)
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM article_cache WHERE url_hash = ?", (uhash,)).fetchone()
        if not row:
            return None
        d = dict(row)
        d["paragraphs"] = json.loads(d.pop("paragraphs_json", "[]") or "[]")
        d["extraction_ok"] = bool(d["extraction_ok"])
        return d


def upsert_article_cache(
    url: str,
    resolved_url: str,
    title: str,
    source: str,
    published_at: str,
    paragraphs: List[str],
    lead_image: Optional[str],
    extraction_ok: bool,
    fallback_note: Optional[str] = None,
) -> None:
    uhash = url_to_hash(url)
    ts = utc_now_iso()
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO article_cache
                (url_hash, url, resolved_url, title, source, published_at, paragraphs_json,
                 lead_image, extraction_ok, fallback_note, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(url_hash) DO UPDATE SET
                resolved_url = excluded.resolved_url,
                title = excluded.title,
                source = excluded.source,
                published_at = excluded.published_at,
                paragraphs_json = excluded.paragraphs_json,
                lead_image = excluded.lead_image,
                extraction_ok = excluded.extraction_ok,
                fallback_note = excluded.fallback_note,
                updated_at = excluded.updated_at
            """,
            (
                uhash,
                url,
                resolved_url,
                title,
                source,
                published_at,
                json.dumps(paragraphs, ensure_ascii=False),
                lead_image,
                1 if extraction_ok else 0,
                fallback_note,
                ts,
            ),
        )


# ---- AI Settings, Investor Profile, Activity, Reports & Chat ----

def get_ai_settings() -> Dict[str, Any]:
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM ai_settings WHERE id = 1").fetchone()
        if row:
            d = dict(row)
            d["use_google_search"] = bool(d["use_google_search"])
            return d
        now = utc_now_iso()
        conn.execute(
            """
            INSERT INTO ai_settings (id, provider, api_key, base_url, model, use_google_search, updated_at)
            VALUES (1, 'gemini', '', '', 'gemini-4-hydrogen', 1, ?)
            """,
            (now,),
        )
        return {
            "id": 1,
            "provider": "gemini",
            "api_key": "",
            "base_url": "",
            "model": "gemini-4-hydrogen",
            "use_google_search": True,
            "updated_at": now,
        }


def save_ai_settings(
    provider: str,
    model: str,
    base_url: str = "",
    api_key: Optional[str] = None,
    use_google_search: bool = True,
) -> Dict[str, Any]:
    current = get_ai_settings()
    final_key = current["api_key"] if api_key is None else api_key.strip()
    now = utc_now_iso()
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO ai_settings (id, provider, api_key, base_url, model, use_google_search, updated_at)
            VALUES (1, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                provider = excluded.provider,
                api_key = excluded.api_key,
                base_url = excluded.base_url,
                model = excluded.model,
                use_google_search = excluded.use_google_search,
                updated_at = excluded.updated_at
            """,
            (provider, final_key, base_url.strip(), model.strip(), 1 if use_google_search else 0, now),
        )
    return get_ai_settings()


def get_investor_profile() -> Dict[str, Any]:
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM investor_profile WHERE id = 1").fetchone()
        if row:
            d = dict(row)
            d["preferred_markets"] = json.loads(d.pop("preferred_markets_json", '["BIST","US","TEFAS","CASH_GOLD"]') or "[]")
            return d
        now = utc_now_iso()
        default_markets = ["BIST", "US", "TEFAS", "CASH_GOLD"]
        conn.execute(
            """
            INSERT INTO investor_profile
                (id, risk_tolerance, horizon, primary_goal, preferred_markets_json, custom_notes, updated_at)
            VALUES (1, 'moderate', 'long', 'balanced', ?, '', ?)
            """,
            (json.dumps(default_markets), now),
        )
        return {
            "id": 1,
            "risk_tolerance": "moderate",
            "horizon": "long",
            "primary_goal": "balanced",
            "preferred_markets": default_markets,
            "custom_notes": "",
            "updated_at": now,
        }


def save_investor_profile(
    risk_tolerance: str,
    horizon: str,
    primary_goal: str,
    preferred_markets: List[str],
    custom_notes: str = "",
) -> Dict[str, Any]:
    now = utc_now_iso()
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO investor_profile
                (id, risk_tolerance, horizon, primary_goal, preferred_markets_json, custom_notes, updated_at)
            VALUES (1, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                risk_tolerance = excluded.risk_tolerance,
                horizon = excluded.horizon,
                primary_goal = excluded.primary_goal,
                preferred_markets_json = excluded.preferred_markets_json,
                custom_notes = excluded.custom_notes,
                updated_at = excluded.updated_at
            """,
            (
                risk_tolerance,
                horizon,
                primary_goal,
                json.dumps(preferred_markets),
                custom_notes.strip(),
                now,
            ),
        )
    return get_investor_profile()


def log_user_activity(
    event_type: str,
    symbol: Optional[str] = None,
    category: Optional[str] = None,
    detail: Optional[Dict[str, Any]] = None,
) -> None:
    now = utc_now_iso()
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO user_activity (event_type, symbol, category, detail_json, created_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (event_type, symbol, category, json.dumps(detail or {}, ensure_ascii=False), now),
        )
        # Keep activity log lean (last 300 events)
        conn.execute(
            """
            DELETE FROM user_activity
            WHERE id NOT IN (SELECT id FROM user_activity ORDER BY id DESC LIMIT 300)
            """
        )


def list_user_activity(limit: int = 80) -> List[Dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM user_activity ORDER BY id DESC LIMIT ?",
            (limit,),
        ).fetchall()
        out = []
        for r in rows:
            d = dict(r)
            d["detail"] = json.loads(d.pop("detail_json", "{}") or "{}")
            out.append(d)
        return out


def save_ai_report(
    provider: str,
    model: str,
    report: Dict[str, Any],
    report_type: str = "full_briefing",
) -> Dict[str, Any]:
    now = utc_now_iso()
    with get_conn() as conn:
        cur = conn.execute(
            """
            INSERT INTO ai_reports (report_type, provider, model, report_json, created_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (report_type, provider, model, json.dumps(report, ensure_ascii=False), now),
        )
        conn.execute(
            """
            DELETE FROM ai_reports
            WHERE report_type = ?
              AND id NOT IN (SELECT id FROM ai_reports WHERE report_type = ? ORDER BY id DESC LIMIT 10)
            """,
            (report_type, report_type),
        )
        return {
            "id": cur.lastrowid,
            "report_type": report_type,
            "provider": provider,
            "model": model,
            "report": report,
            "created_at": now,
        }


def get_latest_ai_report(report_type: str = "full_briefing") -> Optional[Dict[str, Any]]:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT * FROM ai_reports WHERE report_type = ? ORDER BY id DESC LIMIT 1",
            (report_type,),
        ).fetchone()
        if not row:
            return None
        d = dict(row)
        d["report"] = json.loads(d.pop("report_json", "{}") or "{}")
        return d


def list_ai_chat_messages(limit: int = 40) -> List[Dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT * FROM (
                SELECT * FROM ai_chat_messages ORDER BY id DESC LIMIT ?
            ) ORDER BY id ASC
            """,
            (limit,),
        ).fetchall()
        return [dict(r) for r in rows]


def append_ai_chat_message(role: str, content: str, provider: str = "", model: str = "") -> Dict[str, Any]:
    now = utc_now_iso()
    with get_conn() as conn:
        cur = conn.execute(
            """
            INSERT INTO ai_chat_messages (role, content, provider, model, created_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (role, content, provider, model, now),
        )
        row = conn.execute("SELECT * FROM ai_chat_messages WHERE id = ?", (cur.lastrowid,)).fetchone()
        return dict(row)


def clear_ai_chat_messages() -> None:
    with get_conn() as conn:
        conn.execute("DELETE FROM ai_chat_messages")


# ---- Sales Transactions (Realized P&L) CRUD ----

def list_sales_transactions() -> List[Dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM sales_transactions ORDER BY sold_at DESC, id DESC"
        ).fetchall()
        return [dict(r) for r in rows]


def get_sale_transaction(sale_id: int) -> Optional[Dict[str, Any]]:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT * FROM sales_transactions WHERE id = ?", (sale_id,)
        ).fetchone()
        return dict(row) if row else None


def create_sale_transaction(record: Dict[str, Any]) -> Dict[str, Any]:
    now = utc_now_iso()
    with get_conn() as conn:
        cur = conn.execute(
            """
            INSERT INTO sales_transactions (
                portfolio_item_id, symbol, name, category,
                quantity, buy_cost, sell_price, currency, sold_at,
                usd_try_at_sale, eur_try_at_sale, gram_gold_at_sale,
                total_proceeds_native, total_cost_native, realized_pnl_native,
                total_proceeds_try, total_proceeds_usd,
                realized_pnl_try, realized_pnl_usd, realized_pnl_percent,
                source_type, notes, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                record.get("portfolio_item_id"),
                record["symbol"],
                record["name"],
                record["category"],
                record["quantity"],
                record["buy_cost"],
                record["sell_price"],
                record["currency"],
                record["sold_at"],
                record["usd_try_at_sale"],
                record.get("eur_try_at_sale", 0.0),
                record.get("gram_gold_at_sale", 0.0),
                record["total_proceeds_native"],
                record["total_cost_native"],
                record["realized_pnl_native"],
                record["total_proceeds_try"],
                record["total_proceeds_usd"],
                record["realized_pnl_try"],
                record["realized_pnl_usd"],
                record["realized_pnl_percent"],
                record.get("source_type", "portfolio"),
                record.get("notes"),
                now,
            ),
        )
        row = conn.execute(
            "SELECT * FROM sales_transactions WHERE id = ?", (cur.lastrowid,)
        ).fetchone()
        return dict(row)


def delete_sale_transaction(sale_id: int) -> bool:
    with get_conn() as conn:
        cur = conn.execute("DELETE FROM sales_transactions WHERE id = ?", (sale_id,))
        return cur.rowcount > 0


def delete_sales_transactions_bulk(sale_ids: List[int]) -> int:
    if not sale_ids:
        return 0
    placeholders = ",".join("?" for _ in sale_ids)
    with get_conn() as conn:
        cur = conn.execute(
            f"DELETE FROM sales_transactions WHERE id IN ({placeholders})",
            sale_ids,
        )
        return cur.rowcount


def clear_all_sales_transactions() -> int:
    with get_conn() as conn:
        cur = conn.execute("DELETE FROM sales_transactions")
        return cur.rowcount


def get_realized_sales_totals() -> Dict[str, Any]:
    with get_conn() as conn:
        row = conn.execute(
            """
            SELECT
                COUNT(*) AS cnt,
                COALESCE(SUM(total_proceeds_try), 0.0) AS proceeds_try,
                COALESCE(SUM(total_proceeds_usd), 0.0) AS proceeds_usd,
                COALESCE(SUM(realized_pnl_try), 0.0) AS pnl_try,
                COALESCE(SUM(realized_pnl_usd), 0.0) AS pnl_usd
            FROM sales_transactions
            """
        ).fetchone()
        return {
            "count": int(row["cnt"]),
            "proceeds_try": float(row["proceeds_try"]),
            "proceeds_usd": float(row["proceeds_usd"]),
            "pnl_try": float(row["pnl_try"]),
            "pnl_usd": float(row["pnl_usd"]),
        }
