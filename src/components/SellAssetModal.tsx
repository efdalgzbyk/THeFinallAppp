import React, { useEffect, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Coins,
  History,
  Loader2,
  Sparkles,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  categoryBadgeClass,
  categoryLabel,
  formatCurrency,
  formatPercent,
  formatQuantity,
  formatSignedCurrency,
} from '../lib/format';
import {
  AssetCategory,
  CurrencyCode,
  PortfolioItemValuation,
} from '../types/finance';

interface SellAssetModalProps {
  open: boolean;
  holding: PortfolioItemValuation | null;
  currentUsdTry: number;
  currentGramGoldTry: number;
  onClose: () => void;
  onSold: () => Promise<void>;
}

const CATEGORY_OPTIONS: { id: AssetCategory; label: string; placeholder: string }[] = [
  { id: 'BIST', label: 'BIST Hisse', placeholder: 'Örn: TUPRS, THYAO' },
  { id: 'US', label: 'ABD Hisse', placeholder: 'Örn: NVDA, AAPL' },
  { id: 'TEFAS', label: 'TEFAS Fon', placeholder: 'Örn: MAC, AFT, TI2' },
  { id: 'CASH_GOLD', label: 'Altın / Döviz', placeholder: 'GAU, USD, EUR' },
];

function localDateTimeNow(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(
    now.getHours(),
  )}:${pad(now.getMinutes())}`;
}

export const SellAssetModal: React.FC<SellAssetModalProps> = ({
  open,
  holding,
  currentUsdTry,
  currentGramGoldTry,
  onClose,
  onSold,
}) => {
  const isFromPortfolio = Boolean(holding);

  const [category, setCategory] = useState<AssetCategory>('BIST');
  const [symbol, setSymbol] = useState('');
  const [name, setName] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('TRY');
  const [quantity, setQuantity] = useState('');
  const [buyCost, setBuyCost] = useState('');
  const [sellPrice, setSellPrice] = useState('');
  const [soldAt, setSoldAt] = useState(localDateTimeNow());
  const [usdTryAtSale, setUsdTryAtSale] = useState('');
  const [gramGoldAtSale, setGramGoldAtSale] = useState('');
  const [notes, setNotes] = useState('');

  const [loadingContext, setLoadingContext] = useState(false);
  const [contextNote, setContextNote] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setContextNote(null);
    setSoldAt(localDateTimeNow());
    setUsdTryAtSale(currentUsdTry > 0 ? String(Number(currentUsdTry.toFixed(4))) : '35.40');
    setGramGoldAtSale(currentGramGoldTry > 0 ? String(Number(currentGramGoldTry.toFixed(2))) : '3045');
    setNotes('');

    if (holding) {
      setCategory(holding.category);
      setSymbol(holding.symbol);
      setName(holding.name);
      setCurrency((holding.currency as CurrencyCode) || 'TRY');
      setQuantity(String(holding.quantity));
      setBuyCost(String(holding.avg_cost));
      setSellPrice(String(holding.current_price));
    } else {
      setCategory('BIST');
      setSymbol('');
      setName('');
      setCurrency('TRY');
      setQuantity('');
      setBuyCost('');
      setSellPrice('');
    }
  }, [open, holding, currentUsdTry, currentGramGoldTry]);

  if (!open) return null;

  const handleCategoryChange = (next: AssetCategory) => {
    setCategory(next);
    if (next === 'US') setCurrency('USD');
    else setCurrency('TRY');
  };

  const fetchHistoricalData = async () => {
    if (!soldAt) return;
    setLoadingContext(true);
    setContextNote(null);
    setError(null);
    try {
      const ctx = await api.getHistoricalSaleContext(
        soldAt,
        symbol.trim() || undefined,
        symbol.trim() ? category : undefined,
      );
      setUsdTryAtSale(String(ctx.usd_try));
      setGramGoldAtSale(String(ctx.gram_gold_try));
      if (ctx.asset_name && !name) setName(ctx.asset_name);
      if (ctx.asset_price !== null && ctx.asset_price !== undefined) {
        setSellPrice(String(ctx.asset_price));
      }
      if (ctx.currency === 'USD' || ctx.currency === 'EUR' || ctx.currency === 'TRY') {
        setCurrency(ctx.currency);
      }
      setContextNote(
        `${ctx.source_note}${
          ctx.estimated_cumulative_inflation_percent > 0
            ? ` • O tarihten bugüne tahmini TÜFE: +%${ctx.estimated_cumulative_inflation_percent.toFixed(1)}`
            : ''
        }`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Tarihsel kur bilgisi alınamadı.');
    } finally {
      setLoadingContext(false);
    }
  };

  const qtyNum = parseFloat(quantity.replace(',', '.')) || 0;
  const buyNum = parseFloat(buyCost.replace(',', '.')) || 0;
  const sellNum = parseFloat(sellPrice.replace(',', '.')) || 0;
  const usdRate = parseFloat(usdTryAtSale.replace(',', '.')) || currentUsdTry || 35.4;

  const totalProceedsNative = qtyNum * sellNum;
  const totalCostNative = qtyNum * buyNum;
  const realizedPnlNative = totalProceedsNative - totalCostNative;
  const realizedPnlPct =
    totalCostNative > 0 ? (realizedPnlNative / totalCostNative) * 100 : 0;

  const fxFactor = currency === 'USD' ? usdRate : currency === 'EUR' ? usdRate * 1.07 : 1;
  const totalProceedsTry = totalProceedsNative * fxFactor;
  const totalProceedsUsd = usdRate > 0 ? totalProceedsTry / usdRate : 0;
  const realizedPnlTry = realizedPnlNative * fxFactor;
  const pnlUp = realizedPnlTry >= 0;

  const availQty = holding ? holding.quantity : null;
  const remainingQty = availQty !== null ? Math.max(0, availQty - qtyNum) : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isFromPortfolio && !symbol.trim()) {
      setError('Lütfen sattığınız hisse veya fonun kodunu girin.');
      return;
    }
    if (qtyNum <= 0) {
      setError('Satış adedi 0’dan büyük olmalıdır.');
      return;
    }
    if (availQty !== null && qtyNum > availQty + 1e-6) {
      setError(`Portföydeki mevcut adetten (${formatQuantity(availQty)}) fazla satış yapamazsınız.`);
      return;
    }
    if (sellNum <= 0) {
      setError('Satış birim fiyatı 0’dan büyük olmalıdır.');
      return;
    }
    if (!soldAt) {
      setError('Lütfen satış tarihini ve saatini seçin.');
      return;
    }

    setSubmitting(true);
    try {
      await api.createSale({
        portfolio_item_id: holding?.id,
        symbol: holding ? holding.symbol : symbol.trim().toUpperCase(),
        name: name.trim() || undefined,
        category,
        quantity: qtyNum,
        buy_cost: buyNum,
        sell_price: sellNum,
        currency,
        sold_at: soldAt,
        usd_try_at_sale: usdRate > 0 ? usdRate : undefined,
        gram_gold_at_sale: parseFloat(gramGoldAtSale.replace(',', '.')) || undefined,
        notes: notes.trim() || undefined,
      });
      await onSold();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Satış kaydedilirken hata oluştu.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/70 backdrop-blur-[2px]"
      />
      <div className="relative w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-2xl bg-surface-900 border border-white/[0.09] shadow-2xl shadow-black/80 z-10">
        {/* Header */}
        <div className="px-6 py-4 border-b border-white/[0.06] flex items-center justify-between sticky top-0 bg-surface-900/95 backdrop-blur z-10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/25 flex items-center justify-center text-amber-300">
              {isFromPortfolio ? <Coins className="w-4 h-4" /> : <History className="w-4 h-4" />}
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">
                {isFromPortfolio
                  ? `${holding!.display_symbol} Satışı Gerçekleştir`
                  : 'Geçmiş Satış Kaydı Ekle'}
              </h2>
              <p className="text-xs text-slate-400">
                {isFromPortfolio
                  ? 'Satış adedi portföyünüzden düşülür ve gerçekleşen kar/zarara işlenir.'
                  : 'Eskiden sattığınız bir hisse/fonu tarih, saat ve o günkü kur ile kaydedin.'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* Active holding summary OR historical symbol input */}
          {isFromPortfolio && holding ? (
            <div className="rounded-xl bg-surface-850/90 border border-white/[0.06] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-white">{holding.display_symbol}</span>
                  <span
                    className={`text-[10px] font-medium px-2 py-0.5 rounded-full border ${categoryBadgeClass(
                      holding.category,
                    )}`}
                  >
                    {categoryLabel(holding.category)}
                  </span>
                </div>
                <div className="text-xs text-slate-400 mt-0.5">{holding.name}</div>
              </div>
              <div className="text-right text-xs tabular-nums">
                <div className="text-slate-400">
                  Mevcut: <strong className="text-white">{formatQuantity(holding.quantity)} adet</strong>
                </div>
                <div className="text-slate-400 mt-0.5">
                  Ort. Maliyet:{' '}
                  <strong className="text-slate-200">
                    {formatCurrency(holding.avg_cost, holding.currency)}
                  </strong>
                </div>
              </div>
            </div>
          ) : (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-2">
                  Varlık Kategorisi
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {CATEGORY_OPTIONS.map((opt) => (
                    <button
                      type="button"
                      key={opt.id}
                      onClick={() => handleCategoryChange(opt.id)}
                      className={`px-2.5 py-2 rounded-xl text-xs font-medium border transition-all ${
                        category === opt.id
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                          : 'bg-surface-850 text-slate-400 border-white/[0.06] hover:text-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Kod / Sembol
                  </label>
                  <input
                    type="text"
                    value={symbol}
                    onChange={(e) => setSymbol(e.target.value.toUpperCase())}
                    placeholder={
                      CATEGORY_OPTIONS.find((c) => c.id === category)?.placeholder
                    }
                    className="w-full bg-surface-850 border border-white/[0.08] focus:border-emerald-500/50 rounded-xl px-3.5 py-2.5 text-sm font-medium text-white outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Varlık Adı (Opsiyonel)
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Otomatik doldurulur"
                    className="w-full bg-surface-850 border border-white/[0.08] focus:border-emerald-500/50 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
                  />
                </div>
              </div>
            </>
          )}

          {/* Sale Date & Time (Required) + Historical FX/Price Auto-Fetch */}
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5 flex items-center gap-1.5">
              <CalendarClock className="w-3.5 h-3.5 text-emerald-400" />
              <span>Satış Tarihi ve Saati</span>
            </label>
            <div className="flex flex-wrap sm:flex-nowrap gap-2">
              <input
                type="datetime-local"
                value={soldAt}
                onChange={(e) => setSoldAt(e.target.value)}
                className="flex-1 bg-surface-850 border border-white/[0.08] focus:border-emerald-500/50 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
                required
              />
              <button
                type="button"
                onClick={fetchHistoricalData}
                disabled={loadingContext}
                className="px-3.5 py-2.5 rounded-xl bg-surface-800 hover:bg-surface-700 border border-white/[0.08] text-xs font-medium text-emerald-300 inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50"
                title="Seçili tarihteki Dolar kuru, Gram Altın ve kapanış fiyatını getir"
              >
                {loadingContext ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>O Tarihin Kur/Fiyatını Getir</span>
              </button>
            </div>
            {contextNote && (
              <div className="mt-2 px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-[11px] text-emerald-200 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>{contextNote}</span>
              </div>
            )}
          </div>

          {/* Quantity + Quick Fill Buttons */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-slate-300">
                Satılan Adet / Pay Miktarı
              </label>
              {availQty !== null && (
                <div className="flex items-center gap-1">
                  {[
                    { label: '%25', factor: 0.25 },
                    { label: '%50', factor: 0.5 },
                    { label: '%75', factor: 0.75 },
                    { label: 'Tümü', factor: 1 },
                  ].map((btn) => (
                    <button
                      type="button"
                      key={btn.label}
                      onClick={() => {
                        const val =
                          btn.factor === 1
                            ? availQty
                            : Number((availQty * btn.factor).toFixed(4));
                        setQuantity(String(val));
                      }}
                      className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-surface-850 hover:bg-surface-800 text-slate-300 border border-white/[0.07]"
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <input
              type="number"
              step="any"
              min="0"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              placeholder="Örn: 50"
              className="w-full bg-surface-850 border border-white/[0.08] focus:border-emerald-500/50 rounded-xl px-3.5 py-2.5 text-sm text-white tabular-nums outline-none"
              required
            />
          </div>

          {/* Buy Cost & Sell Price */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Alış Maliyeti (Birim • {currency})
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={buyCost}
                onChange={(e) => setBuyCost(e.target.value)}
                placeholder="Örn: 120.00"
                className="w-full bg-surface-850 border border-white/[0.08] focus:border-emerald-500/50 rounded-xl px-3.5 py-2.5 text-sm text-white tabular-nums outline-none"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Satış Birim Fiyatı ({currency})
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={sellPrice}
                onChange={(e) => setSellPrice(e.target.value)}
                placeholder="Örn: 165.50"
                className="w-full bg-surface-850 border border-white/[0.08] focus:border-emerald-500/50 rounded-xl px-3.5 py-2.5 text-sm text-white tabular-nums outline-none"
                required
              />
            </div>
          </div>

          {/* FX & Gram Gold Snapshot at Sale Time */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Satış Anındaki Dolar/TL Kuru
              </label>
              <input
                type="number"
                step="any"
                min="0.1"
                value={usdTryAtSale}
                onChange={(e) => setUsdTryAtSale(e.target.value)}
                className="w-full bg-surface-850 border border-white/[0.08] focus:border-emerald-500/50 rounded-xl px-3.5 py-2 text-xs text-white tabular-nums outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Satış Anındaki Gram Altın (₺)
              </label>
              <input
                type="number"
                step="any"
                min="1"
                value={gramGoldAtSale}
                onChange={(e) => setGramGoldAtSale(e.target.value)}
                className="w-full bg-surface-850 border border-white/[0.08] focus:border-emerald-500/50 rounded-xl px-3.5 py-2 text-xs text-white tabular-nums outline-none"
              />
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Satış Notu (Opsiyonel)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Örn: Hedef fiyata ulaşıldı, kademeli kar realizasyonu"
              className="w-full bg-surface-850 border border-white/[0.08] focus:border-emerald-500/50 rounded-xl px-3.5 py-2 text-xs text-white outline-none"
            />
          </div>

          {/* Live Sale Total & Realized P&L Preview */}
          {qtyNum > 0 && sellNum > 0 && (
            <div className="rounded-2xl bg-surface-950/80 border border-white/[0.07] p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[11px] text-slate-400">Toplam Satış Tutarı</div>
                  <div className="text-lg font-bold text-white tabular-nums">
                    {formatCurrency(totalProceedsTry, 'TRY', 2)}
                    <span className="text-xs font-medium text-slate-400 ml-2">
                      ({formatCurrency(totalProceedsUsd, 'USD', 2)})
                    </span>
                  </div>
                </div>

                <div className="text-right">
                  <div className="text-[11px] text-slate-400">Gerçekleşen Kar / Zarar</div>
                  <div
                    className={`text-lg font-bold tabular-nums inline-flex items-center gap-1 ${
                      pnlUp ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {pnlUp ? (
                      <TrendingUp className="w-4 h-4" />
                    ) : (
                      <TrendingDown className="w-4 h-4" />
                    )}
                    <span>{formatSignedCurrency(realizedPnlTry, 'TRY', 2)}</span>
                    <span className="text-xs">({formatPercent(realizedPnlPct)})</span>
                  </div>
                </div>
              </div>

              {remainingQty !== null && (
                <div className="pt-2 border-t border-white/[0.05] text-[11px] text-slate-400">
                  {remainingQty <= 1e-6 ? (
                    <span className="text-amber-300">
                      Tam satış: Bu pozisyon açık portföyden kapatılıp Satış Geçmişine aktarılacak.
                    </span>
                  ) : (
                    <span>
                      Kısmi satış sonrası açık portföyde kalacak adet:{' '}
                      <strong className="text-white">{formatQuantity(remainingQty)}</strong>
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          {error && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 px-3.5 py-2.5 text-xs text-rose-300">
              {error}
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-xs font-medium text-slate-300 bg-surface-850 hover:bg-surface-800 border border-white/[0.06]"
            >
              İptal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-surface-950 transition-colors disabled:opacity-50 inline-flex items-center gap-2"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{isFromPortfolio ? 'Satışı Onayla' : 'Geçmiş Satışı Kaydet'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
