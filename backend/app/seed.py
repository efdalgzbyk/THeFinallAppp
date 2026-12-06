from datetime import datetime, timedelta, timezone

from . import database as db

# Popular catalog for fast autocomplete search & friendly display names
ASSET_CATALOG = [
    # BIST
    {"symbol": "TUPRS.IS", "name": "Tüpraş Türkiye Petrol Rafinerileri", "category": "BIST", "currency": "TRY"},
    {"symbol": "THYAO.IS", "name": "Türk Hava Yolları", "category": "BIST", "currency": "TRY"},
    {"symbol": "KRDMD.IS", "name": "Kardemir Karabük Demir Çelik (D)", "category": "BIST", "currency": "TRY"},
    {"symbol": "ASELS.IS", "name": "Aselsan Elektronik", "category": "BIST", "currency": "TRY"},
    {"symbol": "BIMAS.IS", "name": "BİM Birleşik Mağazalar", "category": "BIST", "currency": "TRY"},
    {"symbol": "EREGL.IS", "name": "Ereğli Demir ve Çelik Fabrikaları", "category": "BIST", "currency": "TRY"},
    {"symbol": "SISE.IS", "name": "Türkiye Şişe ve Cam Fabrikaları", "category": "BIST", "currency": "TRY"},
    {"symbol": "KCHOL.IS", "name": "Koç Holding", "category": "BIST", "currency": "TRY"},
    {"symbol": "AKBNK.IS", "name": "Akbank", "category": "BIST", "currency": "TRY"},
    {"symbol": "GARAN.IS", "name": "Garanti BBVA", "category": "BIST", "currency": "TRY"},
    {"symbol": "FROTO.IS", "name": "Ford Otosan", "category": "BIST", "currency": "TRY"},
    {"symbol": "TCELL.IS", "name": "Turkcell İletişim Hizmetleri", "category": "BIST", "currency": "TRY"},
    # US
    {"symbol": "NVDA", "name": "NVIDIA Corporation", "category": "US", "currency": "USD"},
    {"symbol": "RKLB", "name": "Rocket Lab USA Inc.", "category": "US", "currency": "USD"},
    {"symbol": "AAPL", "name": "Apple Inc.", "category": "US", "currency": "USD"},
    {"symbol": "MSFT", "name": "Microsoft Corporation", "category": "US", "currency": "USD"},
    {"symbol": "AMZN", "name": "Amazon.com Inc.", "category": "US", "currency": "USD"},
    {"symbol": "GOOGL", "name": "Alphabet Inc.", "category": "US", "currency": "USD"},
    {"symbol": "TSLA", "name": "Tesla Inc.", "category": "US", "currency": "USD"},
    {"symbol": "META", "name": "Meta Platforms Inc.", "category": "US", "currency": "USD"},
    {"symbol": "AMD", "name": "Advanced Micro Devices", "category": "US", "currency": "USD"},
    {"symbol": "PLTR", "name": "Palantir Technologies", "category": "US", "currency": "USD"},
    {"symbol": "SPY", "name": "SPDR S&P 500 ETF Trust", "category": "US", "currency": "USD"},
    {"symbol": "QQQ", "name": "Invesco QQQ Trust", "category": "US", "currency": "USD"},
    # TEFAS
    {"symbol": "MAC", "name": "Marmara Capital Portföy Hisse Senedi (TL) Fonu", "category": "TEFAS", "currency": "TRY"},
    {"symbol": "TI2", "name": "İş Portföy Para Piyasası (TL) Fonu", "category": "TEFAS", "currency": "TRY"},
    {"symbol": "AFT", "name": "Ak Portföy Yeni Teknolojiler Yabancı Hisse Senedi Fonu", "category": "TEFAS", "currency": "TRY"},
    {"symbol": "YAY", "name": "Yapı Kredi Portföy Yabancı Teknoloji Sektörü Hisse Senedi Fonu", "category": "TEFAS", "currency": "TRY"},
    {"symbol": "AFA", "name": "Ak Portföy Amerika Yabancı Hisse Senedi Fonu", "category": "TEFAS", "currency": "TRY"},
    {"symbol": "IIH", "name": "İstanbul Portföy Üçüncü Hisse Senedi Fonu", "category": "TEFAS", "currency": "TRY"},
    {"symbol": "IPJ", "name": "İş Portföy Elektrikli Araçlar Karma Fon", "category": "TEFAS", "currency": "TRY"},
    {"symbol": "TCD", "name": "Tacirler Portföy Değişken Fon", "category": "TEFAS", "currency": "TRY"},
    {"symbol": "GGK", "name": "Garanti Portföy Altın Fonu", "category": "TEFAS", "currency": "TRY"},
    {"symbol": "PPN", "name": "Nurol Portföy Para Piyasası (TL) Fonu", "category": "TEFAS", "currency": "TRY"},
    # CASH / GOLD
    {"symbol": "GAU", "name": "Gram Altın (24 Ayar)", "category": "CASH_GOLD", "currency": "TRY"},
    {"symbol": "USD", "name": "ABD Doları Nakit", "category": "CASH_GOLD", "currency": "USD"},
    {"symbol": "TRY", "name": "Türk Lirası Nakit", "category": "CASH_GOLD", "currency": "TRY"},
    {"symbol": "EUR", "name": "Euro Nakit", "category": "CASH_GOLD", "currency": "EUR"},
]

CATALOG_BY_SYMBOL = {item["symbol"]: item for item in ASSET_CATALOG}


def seed_initial_data() -> None:
    """Seed sample portfolio, watchlist, and baseline fallback cache on first run."""
    if db.get_meta("seeded_v1") != "1":
        _seed_v1_core()
        db.set_meta("seeded_v1", "1")

    if db.get_meta("seeded_multi_watchlists_v1") != "1":
        _seed_starter_watchlists()
        db.set_meta("seeded_multi_watchlists_v1", "1")


def _seed_starter_watchlists() -> None:
    """Add thematic starter watchlists alongside the default Genel Takip list."""
    existing_names = {w["name"] for w in db.list_watchlists()}
    starter_groups = [
        (
            "BIST Favoriler",
            "#38BDF8",
            [
                ("TUPRS.IS", "Tüpraş Türkiye Petrol Rafinerileri", "BIST"),
                ("THYAO.IS", "Türk Hava Yolları", "BIST"),
                ("ASELS.IS", "Aselsan Elektronik", "BIST"),
                ("KCHOL.IS", "Koç Holding", "BIST"),
            ],
        ),
        (
            "ABD Teknoloji",
            "#A78BFA",
            [
                ("NVDA", "NVIDIA Corporation", "US"),
                ("RKLB", "Rocket Lab USA Inc.", "US"),
                ("AAPL", "Apple Inc.", "US"),
                ("MSFT", "Microsoft Corporation", "US"),
            ],
        ),
        (
            "TEFAS Fonlarım",
            "#F59E0B",
            [
                ("MAC", "Marmara Capital Portföy Hisse Senedi (TL) Fonu", "TEFAS"),
                ("TI2", "İş Portföy Para Piyasası (TL) Fonu", "TEFAS"),
                ("AFT", "Ak Portföy Yeni Teknolojiler Yabancı Hisse Senedi Fonu", "TEFAS"),
                ("YAY", "Yapı Kredi Portföy Yabancı Teknoloji Sektörü Hisse Senedi Fonu", "TEFAS"),
            ],
        ),
    ]
    for group_name, color, items in starter_groups:
        if group_name in existing_names:
            continue
        created = db.create_watchlist(group_name, color)
        for sym, name, cat in items:
            db.add_watchlist_item(sym, name, cat, list_id=created["id"])


def _seed_v1_core() -> None:

    # Use an older timestamp for seed cache so the app immediately tries live fetch
    # while still having graceful fallback prices if offline.
    stale_ts = (datetime.now(timezone.utc) - timedelta(hours=6)).isoformat()

    # Baseline FX cache
    fx_seeds = [
        ("USDTRY", "Dolar / TL", 35.40, 0.18, "TRY"),
        ("GAUTRY", "Gram Altın", 3045.00, 0.42, "TRY"),
        ("EURTRY", "Euro / TL", 37.25, 0.11, "TRY"),
        ("XAUUSD", "Ons Altın", 2675.00, 0.25, "USD"),
    ]
    for pair, label, price, chg, curr in fx_seeds:
        if not db.get_fx_cache(pair):
            db.upsert_fx_cache(pair, label, price, chg, curr, updated_at=stale_ts)

    # Baseline Price Cache (fallback if APIs are momentarily offline on first boot)
    price_seeds = [
        ("TUPRS.IS", "BIST", "Tüpraş Türkiye Petrol Rafinerileri", 156.80, 154.20, "TRY",
         [151.0, 152.4, 151.8, 153.5, 154.9, 154.2, 156.8]),
        ("THYAO.IS", "BIST", "Türk Hava Yolları", 302.50, 298.00, "TRY",
         [291.0, 293.5, 296.0, 294.5, 299.0, 298.0, 302.5]),
        ("KRDMD.IS", "BIST", "Kardemir Karabük Demir Çelik (D)", 28.44, 28.80, "TRY",
         [29.10, 28.90, 29.20, 28.74, 28.60, 28.80, 28.44]),
        ("ASELS.IS", "BIST", "Aselsan Elektronik", 72.15, 70.60, "TRY",
         [67.8, 68.5, 69.2, 70.1, 70.9, 70.6, 72.15]),
        ("NVDA", "US", "NVIDIA Corporation", 138.60, 135.40, "USD",
         [131.2, 133.5, 132.8, 134.9, 136.1, 135.4, 138.6]),
        ("RKLB", "US", "Rocket Lab USA Inc.", 23.45, 22.80, "USD",
         [20.4, 21.1, 21.8, 22.0, 23.1, 22.8, 23.45]),
        ("AAPL", "US", "Apple Inc.", 234.20, 235.10, "USD",
         [232.0, 233.4, 235.8, 234.9, 235.6, 235.1, 234.2]),
        ("MAC", "TEFAS", "Marmara Capital Portföy Hisse Senedi (TL) Fonu", 0.4682, 0.4615, "TRY",
         [0.4510, 0.4542, 0.4538, 0.4580, 0.4601, 0.4615, 0.4682]),
        ("TI2", "TEFAS", "İş Portföy Para Piyasası (TL) Fonu", 1.8425, 1.8398, "TRY",
         [1.8270, 1.8295, 1.8321, 1.8347, 1.8372, 1.8398, 1.8425]),
        ("AFT", "TEFAS", "Ak Portföy Yeni Teknolojiler Yabancı Hisse Senedi Fonu", 0.6184, 0.6120, "TRY",
         [0.5980, 0.6025, 0.6040, 0.6095, 0.6110, 0.6120, 0.6184]),
        ("YAY", "TEFAS", "Yapı Kredi Portföy Yabancı Teknoloji Sektörü Hisse Senedi Fonu", 664.20, 658.40, "TRY",
         [642.0, 646.5, 651.2, 654.0, 656.8, 658.4, 664.2]),
    ]
    for sym, cat, name, price, prev, curr, spark in price_seeds:
        if not db.get_price_cache(sym):
            chg_amt = round(price - prev, 6)
            chg_pct = round(((price - prev) / prev) * 100.0, 2) if prev else 0.0
            db.upsert_price_cache(
                symbol=sym,
                category=cat,
                name=name,
                price=price,
                prev_close=prev,
                change_amount=chg_amt,
                change_percent=chg_pct,
                currency=curr,
                sparkline=spark,
                updated_at=stale_ts,
            )

    # Seed Watchlist
    if not db.list_watchlist_items():
        watchlist_seeds = [
            ("TUPRS.IS", "Tüpraş Türkiye Petrol Rafinerileri", "BIST"),
            ("THYAO.IS", "Türk Hava Yolları", "BIST"),
            ("KRDMD.IS", "Kardemir Karabük Demir Çelik (D)", "BIST"),
            ("ASELS.IS", "Aselsan Elektronik", "BIST"),
            ("NVDA", "NVIDIA Corporation", "US"),
            ("RKLB", "Rocket Lab USA Inc.", "US"),
            ("AAPL", "Apple Inc.", "US"),
            ("MAC", "Marmara Capital Portföy Hisse Senedi (TL) Fonu", "TEFAS"),
            ("TI2", "İş Portföy Para Piyasası (TL) Fonu", "TEFAS"),
            ("AFT", "Ak Portföy Yeni Teknolojiler Yabancı Hisse Senedi Fonu", "TEFAS"),
            ("YAY", "Yapı Kredi Portföy Yabancı Teknoloji Sektörü Hisse Senedi Fonu", "TEFAS"),
        ]
        for sym, name, cat in watchlist_seeds:
            db.add_watchlist_item(sym, name, cat)

    # Seed Sample Portfolio Holdings
    if not db.list_portfolio_items():
        portfolio_seeds = [
            ("TUPRS.IS", "Tüpraş Türkiye Petrol Rafinerileri", "BIST", 140.0, 144.50, "TRY", "Temettü uzun vade"),
            ("THYAO.IS", "Türk Hava Yolları", "BIST", 65.0, 276.00, "TRY", "BIST 30 çekirdek"),
            ("KRDMD.IS", "Kardemir Karabük Demir Çelik (D)", "BIST", 450.0, 26.80, "TRY", None),
            ("NVDA", "NVIDIA Corporation", "US", 10.0, 118.40, "USD", "Yapay zeka çekirdek"),
            ("RKLB", "Rocket Lab USA Inc.", "US", 75.0, 14.90, "USD", "Uzay teknolojileri"),
            ("MAC", "Marmara Capital Portföy Hisse Senedi (TL) Fonu", "TEFAS", 80000.0, 0.4150, "TRY", "Yerli hisse fonu"),
            ("AFT", "Ak Portföy Yeni Teknolojiler Yabancı Hisse Senedi Fonu", "TEFAS", 45000.0, 0.5620, "TRY", "Yabancı teknoloji fonu"),
            ("TI2", "İş Portföy Para Piyasası (TL) Fonu", "TEFAS", 15000.0, 1.7900, "TRY", "Likit yedek"),
            ("GAU", "Gram Altın (24 Ayar)", "CASH_GOLD", 14.0, 2810.00, "TRY", "Fiziki / banka altın"),
            ("USD", "ABD Doları Nakit", "CASH_GOLD", 1200.0, 1.00, "USD", "Yedek döviz nakit"),
        ]
        for sym, name, cat, qty, cost, curr, note in portfolio_seeds:
            db.create_portfolio_item(sym, name, cat, qty, cost, curr, note)
