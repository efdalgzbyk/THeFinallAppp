import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = Path(os.environ.get("FINPULSE_DATA_DIR", BASE_DIR / "data"))
DATA_DIR.mkdir(parents=True, exist_ok=True)

DB_PATH = Path(os.environ.get("FINPULSE_DB_PATH", DATA_DIR / "finpulse.db"))

# Cache TTLs (seconds)
PRICE_CACHE_TTL = 180        # 3 minutes for live quotes
FX_CACHE_TTL = 180           # 3 minutes for USD/TRY & Gram Gold
HISTORY_CACHE_TTL = 900      # 15 minutes for historical series
NEWS_CACHE_TTL = 600         # 10 minutes for news feeds
ARTICLE_CACHE_TTL = 86400    # 24 hours for parsed articles

HTTP_TIMEOUT = 10
USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/131.0.0.0 Safari/537.36"
)
