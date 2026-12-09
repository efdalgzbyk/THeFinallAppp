# FinPulse — Kişisel Masaüstü Finans, Borsa (BIST/ABD), TEFAS, Portföy ve AI Analist Uygulaması

**FinPulse**, Türkiye (BIST hisseleri + TEFAS yatırım fonları) ve ABD borsalarını tek masaüstü uygulamasında birleştiren; çoklu takip listeleri, uygulama içi haber okuyucu, yapay zeka destekli portföy/piyasa analisti ve sabitlenebilir **Masaüstü Mini Widget** sunan modern, koyu mod (Dark Mode) finans uygulamasıdır.

> Tüm portföy kayıtlarınız, takip listeleriniz, API anahtarlarınız, kullanıcı profiliniz ve önbellek verileriniz **yalnızca kendi bilgisayarınızda (yerel SQLite)** saklanır.

---

## Öne Çıkan Özellikler

### 1. Genel Bakış (Dashboard) & Canlı Piyasa Şeridi
- **Anlık Üst Bar:** Canlı **Dolar/TL (`USD/TRY`)**, Ons Altın + kur üzerinden hesaplanan **Gram Altın** ve BIST/ABD/TEFAS genel arama çubuğu.
- **Özet KPI Kartları:** Toplam Mal Varlığı (**₺ TL** ve **$ USD** anlık dönüşüm), Günlük Net Değişim ve Toplam Kar/Zarar.
- **Varlık Dağılımı:** BIST Hisseleri, ABD Hisseleri, TEFAS Fonları ve Altın/Döviz/Nakit dağılımını gösteren interaktif halka grafik (Donut Chart).
- **AI Günlük Brifing Kartı:** Portföy sağlık puanı, yatırımcı personası, günün özeti ve profilinize uygun ilk 3 öne çıkan hisse/fon kısayolu.

### 2. Çoklu Takip Listeleri (Multi-Watchlist)
- **Genel Takip**, **BIST Favoriler**, **ABD Teknoloji**, **TEFAS Fonlarım** gibi sınırsız sayıda renk etiketli özel takip listesi oluşturma, yeniden adlandırma ve silme.
- Aynı hisse veya fon birden fazla takip listesinde yer alabilir; Varlık Detay ekranındaki **"Listeye Ekle / X Listede"** menüsünden tek tıkla yönetilebilir.
- **Toplu Seçim & Tek Seferde Temizleme:** Aktif takip listesindeki hisseleri çoklu seçip tek seferde silebilir veya **"Listeyi Temizle"** butonuyla tüm listeyi boşaltabilirsiniz.
- Her satırda anlık fiyat, günlük `%` değişim ve 7 günlük mini trend çizgisi (**Sparkline**).

### 3. Varlık Detay & Uygulama İçi Haber Okuyucu (Slide-over Reader)
- **Etkileşimli Fiyat Grafiği:** `1G`, `1H`, `1A`, `6A`, `1Y` zaman aralıkları, dönem getirisi ve en düşük/yüksek aralığı.
- **TEFAS Canlı Entegrasyonu:** Güncel TEFAS JSON API (`pytefas`) + yedek okuyucu + SQLite önbellek katmanı.
- **Otomatik Haber Akışı & Okuma Modu:** Seçilen BIST hissesi, ABD hissesi veya TEFAS fonu için Google News RSS ve Yahoo Finance üzerinden otomatik haber akışı. Bir habere tıklandığında dış tarayıcıya çıkmadan sağda açılan **Slide-over Okuma Paneli** içinde `readability-lxml` + `beautifulsoup4` ile temizlenmiş tam metin okuma (yazı boyutu `A- / A / A+` ayarı ve *"Kaynağa Git"* bağlantısı).

### 4. Manuel Portföy, Satış İşlemleri & Gerçekleşen Kazanç (v3.0.0)
- **Otomatik Doğrulamalı Varlık Ekle / Düzenle Modalı:** `BIST Hisse` (otomatik `.IS` yönetimi), `ABD Hisse`, `TEFAS Fon`, `Altın / Döviz / Nakit` (`GAU`, `USD`, `EUR`, `TRY`). Sembol yazıldığında varlık adı ve güncel fiyatı otomatik doğrulanır.
- **Kısmi / Tam Hisse Satışı & Geçmiş Satış Kaydı:** Portföydeki açık pozisyonları **tarih, saat ve adet** girerek kısmen veya tamamen satabilir; ya da eskiden sattığınız hisse/fonları geçmiş satış olarak kaydedebilirsiniz.
- **Gerçekleşen Kar/Zarar & Toplam Kazanç Entegrasyonu:** Satışlardan elde edilen net kar/zarar hem **Genel Bakış** toplam kazanç kartına hem de **Portföyüm** özet kartlarına (Açık Pozisyon + Satıştan Gerçekleşen = Genel Toplam Kazanç) yansır ve ayrı **Satış Geçmişi** tablosunda listelenir.
- **Bugünkü Değer & Alım Gücü Analizi (Zaman Makinesi):** Herhangi bir satış kaydında tek tıkla **"Bugünkü Değer"** analizini açarak:
  - **Dolar (USD) Bazlı Bugünkü Karşılık** (o günkü kurdan bugünkü kura çevrim),
  - **Enflasyon (TÜFE) Alım Gücü** (yıllık resmi TÜFE bileşik hesabı veya kullanıcıya özel yıllık enflasyon `%` ayarı),
  - **Gram Altın Karşılığı** (o gün alınabilecek gram altının bugünkü TL değeri),
  - **"Satmasaydın Bugün Ne Olurdu?"** (canlı fiyatla fırsat maliyeti kıyası) verilerini görebilirsiniz.
- **Sıralanabilir Kar/Zarar Tablosu & Toplu Silme:** `₺ TL` / `$ USD` görünüm geçişi, kategori filtreleme, çoklu seçimle **"Seçilenleri Sil"** ve tek tıkla onaylı **"Tümünü Temizle"** özelliği.

### 5. AI Analist, Yatırımcı Profili & Piyasa Radarı
- **Çoklu AI Sağlayıcı Desteği (Uygulama İçi Ayarlar):**
  - **Google Gemini (`google-genai` Interactions API):** `gemini-4-hydrogen`, `gemini-4-argon`, `gemini-4-neon`, `gemini-3.5-flash-lite` + **Canlı Google Search Grounding**.
  - **OpenAI / OpenRouter / DeepSeek / Groq:** OpenAI-uyumlu özel Base URL ve model desteği.
  - **Yerel Ollama:** API anahtarsız, kurulu yerel modelleri otomatik tarayan tamamen lokal çalışma.
  - **Yerel Akıllı Analiz Motoru:** API anahtarı girilmeden de gerçek portföy rakamları, canlı endeksler ve RSS haberleriyle çalışır.
- **Kullanıcı Takibi & Profil Çıkarımı:** İncelenen varlıklar, okunan haberler, portföy ağırlıkları ve risk/vade tercihlerinden **Yatırımcı Personası**, **Risk Skoru**, **Çeşitlendirme Skoru** ve **Döviz/Altın Koruması (%)** hesaplar.
- **Piyasa Radarı:** BIST 100, S&P 500, NASDAQ 100, Dolar/TL, Gram Altın ve öne çıkan makro/şirket haberlerinin doğrudan portföyünüze etkisini özetler.
- **Profile Özel Hisse & Fon Önerileri:** Portföy boşluklarına ve profilinize uygun BIST/ABD/TEFAS fikirleri + tek tıkla inceleme ve takip listesine ekleme.
- **Bağlam Farkında AI Sohbet:** Canlı portföyünüzü, profilinizi ve güncel piyasa gelişmelerini bilen kalıcı sohbet ekranı.

### 6. Masaüstü Mini Widget & Sistem Tepsisi (System Tray)
- Windows masaüstünde her zaman üstte tutulabilen (`Always on Top`), sürüklenebilir, kompakt koyu cam (**Mini Widget**) penceresi.
- Toplam portföy değeri, günlük değişim, Dolar/TL, Gram Altın ve aktif takip listenizi ana pencereyi açmadan takip edebilme.
- Windows Sistem Tepsisi (Tray) menüsünden ana pencereyi ve widget'ı tek tıkla açıp kapatabilme.

---

## Teknoloji Yığını

| Katman | Teknolojiler |
| :--- | :--- |
| **Masaüstü Kabuğu** | Electron 33, TypeScript, System Tray & Floating Widget Window |
| **Frontend Arayüz** | React 18, TypeScript, Tailwind CSS, Recharts, Lucide Icons, Vite |
| **Yerel Veri & AI Servisi** | Python 3.12, FastAPI, Uvicorn (Electron ile otomatik başlar ve kapanır) |
| **Finans & Haber Kaynakları** | `yfinance`, `pytefas`, Google News RSS, `readability-lxml`, `beautifulsoup4` |
| **Yapay Zeka Motoru** | `google-genai` (Interactions API + Google Search), OpenAI-uyumlu REST, Yerel Ollama |
| **Veritabanı & Önbellek** | Yerel SQLite (WAL modu + çevrimdışı hata toleranslı önbellek) |
| **Windows Paketleme** | PyInstaller (`finpulse-backend.exe`) + `electron-builder` (`.exe` Kurulum / Portable) |

---

## Proje Klasör Yapısı

```text
THeFinallAppp/
├── electron/
│   ├── main.ts                 # Electron ana pencere, Widget penceresi, Tray & backend yaşam döngüsü
│   └── preload.ts              # Güvenli IPC köprüsü (widget kontrolleri, harici linkler)
├── backend/
│   ├── run_server.py           # PyInstaller bağımsız .exe giriş noktası
│   ├── requirements.txt        # Python bağımlılıkları
│   └── app/
│       ├── main.py             # FastAPI uygulaması
│       ├── database.py         # SQLite şema, migrasyon ve CRUD katmanı
│       ├── seed.py             # İlk açılış örnek portföy ve çoklu takip listeleri
│       ├── models.py           # Pydantic veri şemaları
│       ├── routers/            # market, portfolio, sales, watchlist, news, ai uç noktaları
│       └── services/           # market_service, tefas_service, news_service, portfolio_service, sales_service, ai_service
├── src/
│   ├── App.tsx                 # Ana uygulama & #widget pencere yönlendirmesi
│   ├── lib/                    # API istemcisi ve para/yüzde biçimleyiciler
│   └── components/             # Dashboard, Markets, AssetDetail, NewsReaderDrawer, Portfolio, SellAssetModal, SaleTodayModal, AiAnalyst, WidgetView
├── build/                      # Uygulama ikonları (icon.ico, icon.png)
├── package.json
└── README.md
```

---

## Geliştirme Ortamı Kurulumu

### 1. Python Backend Ortamı (`uv` ile önerilen)
```powershell
uv venv --python 3.12 backend\.venv
uv pip install --python backend\.venv\Scripts\python.exe -r backend\requirements.txt
```

### 2. Frontend & Electron Bağımlılıkları
```powershell
npm.cmd install
```

### 3. Geliştirme Modunda Tek Komutla Çalıştırma
Electron başladığında arka plandaki Python FastAPI sunucusunu (`127.0.0.1:8765`) otomatik ayağa kaldırır ve uygulama kapandığında temiz biçimde sonlandırır:
```powershell
npm.cmd run dev
```

---

## Windows Bağımsız `.exe` Oluşturma

FinPulse, Python FastAPI servisini **PyInstaller** ile kendi `finpulse-backend.exe` ikilisine dönüştürüp Electron içine gömebilir; böylece oluşturulan Windows `.exe` dosyası Python veya Node.js kurulu olmayan bilgisayarlarda bile tek tıkla çalışır.

```powershell
# 1. Python backend'i bağımsız ikiliye (backend-dist/finpulse-backend/) derle
npm.cmd run build:backend-exe

# 2. Frontend + Electron + Windows .exe paketini (release/ klasörüne) oluştur
npm.cmd run dist:win
```

Derleme sonunda `release/` klasöründe Windows kurulum dosyası (`FinPulse-Setup-3.0.0.exe`) ve anında açılan kurulumsuz klasör (`win-unpacked/FinPulse.exe`) çıktıları hazır olur.

---

## Sürüm Notları (Changelog)

### v3.0.0
- **Hisse/Fon Satış İşlemi (Kısmi & Tam Satış):** Portföydeki açık pozisyonlar için **tarih, saat, adet, alış maliyeti ve satış fiyatı** ile anlık toplam satış tutarı ve gerçekleşen kar/zarar hesaplayan satış modalı (`SellAssetModal`). Kısmi satışta kalan adet güncellenir, tam satışta pozisyon kapatılarak satış geçmişine aktarılır.
- **Geçmiş Satış Kaydı & Otomatik Tarihsel Kur/Fiyat:** Eskiden satılmış hisse ve fonlar için satış tarihindeki Dolar/TL kuru, Gram Altın fiyatı ve kapanış fiyatını otomatik getiren tarihsel veri servisi (`/api/sales/historical-context`).
- **Gerçekleşen Kar/Zarar (Realized P&L) Listesi & Toplam Kazanç:** Satış işlemleri yeni `sales_transactions` SQLite tablosunda saklanır; Genel Bakış ve Portföyüm ekranlarındaki toplam kazanç kartlarına hem açık pozisyon hem satıştan gerçekleşen kazanç birlikte yansır.
- **Bugünkü Değer, Dolar, Enflasyon & Altın Analizi (`SaleTodayModal`):** Her satış kaydı için o günkü satış tutarının **bugünkü Dolar karşılığı**, **yıllık resmi/özel TÜFE enflasyon alım gücü**, **Gram Altın karşılığı** ve **"Satmasaydın Bugün Ne Olurdu?"** fırsat maliyeti kıyaslaması eklendi.

### v1.0.1
- **Hızlı `.exe` Açılış Optimizasyonu:** Electron ana penceresi artık backend beklenmeden anında açılır; Python ağır kütüphaneleri (`yfinance`, `pandas`, `pytefas`, `google-genai`, `readability`) geç yükleme (lazy import) ile açılış hızını belirgin şekilde artırır.
- **Anında Önbellek Çizimi (Stale-While-Revalidate):** Uygulama ve Widget ilk açılışta verileri yerel SQLite önbelleğinden milisaniyeler içinde yükler, canlı fiyatları hemen ardından arka planda sessizce yeniler.
- **Hızlı Windows Kurulum Sihirbazı (`FinPulse-Setup-1.0.1.exe`):** Her açılışta geçici klasöre açma beklemesi yapan Portable yapı yerine tek sefer kurulan, Masaüstü ve Başlat Menüsü kısayolu oluşturan hızlı NSIS kurulum paketine geçildi.
- **Toplu Silme & Tek Seferde Temizleme:** Hem **Portföyüm** tablosuna hem de **Takip Listeleri** paneline çoklu seçimle silme ve tek tıkla **"Tümünü Temizle / Listeyi Temizle"** özellikleri eklendi.
- **Windows Sistem Tepsisi (Tray) İkon İyileştirmesi:** Windows görev çubuğu tepsi ikonu için doğrudan `.ico` desteği iyileştirildi.

### v1.0.0
- İlk kararlı masaüstü sürüm: BIST/ABD/TEFAS (`pytefas`) veri motoru, çoklu takip listeleri, uygulama içi haber okuyucu, çoklu sağlayıcılı AI Analist ve Masaüstü Mini Widget.

---

## Sorumluluk Reddi
Uygulamada yer alan tüm fiyat, haber ve yapay zeka analiz/öneri çıktıları yalnızca kişisel takip ve bilgilendirme amaçlıdır; SPK kapsamında yatırım danışmanlığı veya al/sat tavsiyesi niteliği taşımaz.
