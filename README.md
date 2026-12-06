# FinPulse — Kişisel Masaüstü Finans, Borsa (BIST/ABD), TEFAS Fon ve Portföy Uygulaması

Electron + React + TypeScript + Tailwind CSS arayüzü ve arka planda otomatik başlayan/kapanan yerel Python FastAPI + SQLite veri servisi ile çalışan hibrit masaüstü finans uygulaması.

## Özellikler
- **Genel Bakış (Dashboard):** Toplam mal varlığı (₺ TL ve $ USD), günlük net değişim, toplam kar/zarar, kategori bazlı halka grafik (Donut Chart) ve 7 günlük mini trend çizgili (Sparkline) hızlı izleme listesi.
- **BIST, ABD, Kur & Gram Altın:** `yfinance` ile otomatik `.IS` eki yönetimi, canlı Dolar/TL (`USDTRY=X`) ve Ons Altın üzerinden anlık Gram Altın hesaplaması.
- **TEFAS Yatırım Fonları:** Doğrudan TEFAS API + HTML yedek okuyucu + SQLite önbellekleme ile günlük fiyat, getiri ve geçmiş performans grafiği.
- **Varlık Detay ve Uygulama İçi Haber Okuyucu:** 1G / 1H / 1A / 6A / 1Y fiyat grafiği, seçilen hisse veya fon için Google News RSS + Yahoo Finance haber akışı ve harici tarayıcıya çıkmadan sağda açılan **Slide-over Okuma Paneli** (`readability-lxml` + `beautifulsoup4`).
- **Portföy Yönetimi:** Kod girildiğinde otomatik doğrulamalı varlık ekleme/düzenleme modalı ve sıralanabilir kar/zarar tablosu.
- **Hata Toleransı ve Önbellek:** Dış API'lere geçici olarak erişilemediğinde SQLite'daki son başarılı fiyat gösterilir ve `"Son güncelleme: HH:MM"` bilgisi sunulur.

## Kurulum

### 1. Python Backend Ortamı (`uv` ile önerilen)
```powershell
cd backend
uv venv --python 3.12
uv pip install -r requirements.txt
```

### 2. Frontend & Electron Bağımlılıkları
```powershell
npm install
```

## Tek Komutla Çalıştırma
Electron başladığında `backend/.venv` içindeki Python FastAPI sunucusunu otomatik ayağa kaldırır ve uygulama kapandığında temiz biçimde sonlandırır:
```powershell
npm run dev
```

## Üretim Derlemesi
```powershell
npm run build
npm run dist
```
