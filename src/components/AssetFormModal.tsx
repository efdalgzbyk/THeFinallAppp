import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Sparkles,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatCurrency } from '../lib/format';
import {
  AssetCategory,
  AssetValidateResponse,
  CurrencyCode,
  PortfolioItemValuation,
} from '../types/finance';

export interface AssetFormPrefill {
  symbol?: string;
  name?: string;
  category?: AssetCategory;
  price?: number;
}

interface AssetFormModalProps {
  open: boolean;
  editingItem: PortfolioItemValuation | null;
  prefill?: AssetFormPrefill | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

const CATEGORY_OPTIONS: { id: AssetCategory; label: string; placeholder: string }[] = [
  { id: 'BIST', label: 'BIST Hisse', placeholder: 'Örn: TUPRS veya TUPRS.IS' },
  { id: 'US', label: 'ABD Hisse', placeholder: 'Örn: NVDA, AAPL, RKLB' },
  { id: 'TEFAS', label: 'TEFAS Fon', placeholder: 'Örn: MAC, TI2, AFT, YAY' },
  { id: 'CASH_GOLD', label: 'Altın / Döviz / Nakit', placeholder: 'GAU, USD, EUR, TRY' },
];

const CASH_GOLD_PRESETS: { symbol: string; name: string; currency: CurrencyCode; defaultCost?: string }[] = [
  { symbol: 'GAU', name: 'Gram Altın (24 Ayar)', currency: 'TRY' },
  { symbol: 'USD', name: 'ABD Doları Nakit', currency: 'USD', defaultCost: '1' },
  { symbol: 'EUR', name: 'Euro Nakit', currency: 'EUR', defaultCost: '1' },
  { symbol: 'TRY', name: 'Türk Lirası Nakit', currency: 'TRY', defaultCost: '1' },
];

export const AssetFormModal: React.FC<AssetFormModalProps> = ({
  open,
  editingItem,
  prefill,
  onClose,
  onSaved,
}) => {
  const [category, setCategory] = useState<AssetCategory>('BIST');
  const [symbol, setSymbol] = useState('');
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('');
  const [avgCost, setAvgCost] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('TRY');
  const [notes, setNotes] = useState('');

  const [validating, setValidating] = useState(false);
  const [validation, setValidation] = useState<AssetValidateResponse | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setValidation(null);

    if (editingItem) {
      setCategory(editingItem.category);
      setSymbol(editingItem.symbol);
      setName(editingItem.name);
      setQuantity(String(editingItem.quantity));
      setAvgCost(String(editingItem.avg_cost));
      setCurrency((editingItem.currency as CurrencyCode) || 'TRY');
      setNotes(editingItem.notes || '');
    } else if (prefill) {
      const cat = prefill.category || 'BIST';
      setCategory(cat);
      setSymbol(prefill.symbol || '');
      setName(prefill.name || '');
      setQuantity('');
      setAvgCost(prefill.price !== undefined ? String(prefill.price) : '');
      setCurrency(cat === 'US' ? 'USD' : 'TRY');
      setNotes('');
    } else {
      setCategory('BIST');
      setSymbol('');
      setName('');
      setQuantity('');
      setAvgCost('');
      setCurrency('TRY');
      setNotes('');
    }
  }, [open, editingItem, prefill]);

  // Adjust default currency when category changes (in create mode)
  const handleCategoryChange = (nextCat: AssetCategory) => {
    setCategory(nextCat);
    setValidation(null);
    if (nextCat === 'US') {
      setCurrency('USD');
    } else if (nextCat === 'BIST' || nextCat === 'TEFAS') {
      setCurrency('TRY');
    } else if (nextCat === 'CASH_GOLD') {
      if (!symbol) {
        setSymbol('GAU');
        setName('Gram Altın (24 Ayar)');
        setCurrency('TRY');
      }
    }
  };

  const runValidation = async (symToCheck: string, catToCheck: AssetCategory) => {
    const clean = symToCheck.trim();
    if (clean.length < 2) return;
    setValidating(true);
    try {
      const res = await api.validateAsset(clean, catToCheck);
      setValidation(res);
      if (res.name) setName(res.name);
      if (res.currency === 'USD' || res.currency === 'EUR' || res.currency === 'TRY') {
        setCurrency(res.currency);
      }
      if (!editingItem && res.price !== null && !avgCost) {
        setAvgCost(String(res.price));
      }
    } catch {
      setValidation(null);
    } finally {
      setValidating(false);
    }
  };

  // Automatic debounced symbol validation while typing
  useEffect(() => {
    if (!open || !symbol.trim() || symbol.trim().length < 2) {
      setValidation(null);
      return;
    }
    const timer = setTimeout(() => {
      runValidation(symbol, category);
    }, 550);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol, category, open]);

  if (!open) return null;

  const qtyNum = parseFloat(quantity.replace(',', '.')) || 0;
  const costNum = parseFloat(avgCost.replace(',', '.')) || 0;
  const totalCostPreview = qtyNum * costNum;
  const livePrice = validation?.price ?? editingItem?.current_price ?? null;
  const estValuePreview = livePrice !== null ? qtyNum * livePrice : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!symbol.trim()) {
      setError('Lütfen bir sembol veya fon kodu girin.');
      return;
    }
    if (qtyNum <= 0) {
      setError('Miktar / pay adedi 0’dan büyük olmalıdır.');
      return;
    }
    if (costNum < 0) {
      setError('Ortalama alış maliyeti negatif olamaz.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        symbol: symbol.trim().toUpperCase(),
        name: name.trim() || undefined,
        category,
        quantity: qtyNum,
        avg_cost: costNum,
        currency,
        notes: notes.trim() || undefined,
      };
      if (editingItem) {
        await api.updatePortfolioItem(editingItem.id, payload);
      } else {
        await api.createPortfolioItem(payload);
      }
      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kayıt sırasında hata oluştu.');
    } finally {
      setSubmitting(false);
    }
  };

  const activePlaceholder =
    CATEGORY_OPTIONS.find((c) => c.id === category)?.placeholder || 'Sembol girin';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/65 backdrop-blur-[2px]"
      />
      <div className="relative w-full max-w-lg rounded-2xl bg-surface-900 border border-white/[0.09] shadow-2xl shadow-black/70 overflow-hidden z-10">
        {/* Header */}
        <div className="px-6 py-4 border-b border-white/[0.06] flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-white">
              {editingItem ? 'Varlığı Düzenle' : 'Yeni Varlık Ekle'}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Kod girildiğinde varlık adı ve güncel piyasa fiyatı otomatik doğrulanır.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* Category Picker */}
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

          {/* Quick presets for Cash/Gold */}
          {category === 'CASH_GOLD' && (
            <div className="flex flex-wrap gap-1.5">
              {CASH_GOLD_PRESETS.map((preset) => (
                <button
                  type="button"
                  key={preset.symbol}
                  onClick={() => {
                    setSymbol(preset.symbol);
                    setName(preset.name);
                    setCurrency(preset.currency);
                    if (preset.defaultCost) setAvgCost(preset.defaultCost);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs border transition-colors ${
                    symbol.toUpperCase() === preset.symbol
                      ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                      : 'bg-surface-850 text-slate-300 border-white/[0.07] hover:bg-surface-800'
                  }`}
                >
                  {preset.name} ({preset.symbol})
                </button>
              ))}
            </div>
          )}

          {/* Symbol + Auto Validation */}
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Kod / Sembol
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={symbol}
                onChange={(e) => setSymbol(e.target.value.toUpperCase())}
                placeholder={activePlaceholder}
                className="flex-1 bg-surface-850 border border-white/[0.08] focus:border-emerald-500/50 rounded-xl px-3.5 py-2.5 text-sm font-medium text-white placeholder:text-slate-500 outline-none"
                required
              />
              <button
                type="button"
                onClick={() => runValidation(symbol, category)}
                disabled={validating || symbol.trim().length < 2}
                className="px-3.5 py-2.5 rounded-xl bg-surface-800 hover:bg-surface-700 border border-white/[0.08] text-xs font-medium text-slate-200 disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                {validating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                )}
                <span>Doğrula</span>
              </button>
            </div>

            {/* Validation feedback box */}
            {validation && (
              <div
                className={`mt-2 px-3 py-2 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                  validation.valid
                    ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-200'
                    : 'bg-amber-500/10 border-amber-500/25 text-amber-200'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {validation.valid ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                  )}
                  <div className="truncate">
                    <span className="font-semibold">{validation.name}</span>
                    {validation.price !== null && (
                      <span className="ml-2 text-slate-300 tabular-nums">
                        Güncel: {formatCurrency(validation.price, validation.currency)}
                      </span>
                    )}
                  </div>
                </div>
                {validation.price !== null && (
                  <button
                    type="button"
                    onClick={() => setAvgCost(String(validation.price))}
                    className="shrink-0 text-[11px] font-medium text-emerald-300 hover:text-emerald-200 underline"
                  >
                    Maliyete aktar
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Asset Name */}
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Varlık Adı (Otomatik doldurulur)
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Örn: Tüpraş Türkiye Petrol Rafinerileri"
              className="w-full bg-surface-850 border border-white/[0.08] focus:border-emerald-500/50 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 outline-none"
            />
          </div>

          {/* Quantity & Average Cost */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Miktar / Pay Adedi
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder="Örn: 100"
                className="w-full bg-surface-850 border border-white/[0.08] focus:border-emerald-500/50 rounded-xl px-3.5 py-2.5 text-sm text-white tabular-nums placeholder:text-slate-500 outline-none"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Ortalama Alış Maliyeti ({currency})
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={avgCost}
                onChange={(e) => setAvgCost(e.target.value)}
                placeholder="Örn: 145.50"
                className="w-full bg-surface-850 border border-white/[0.08] focus:border-emerald-500/50 rounded-xl px-3.5 py-2.5 text-sm text-white tabular-nums placeholder:text-slate-500 outline-none"
                required
              />
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Not (Opsiyonel)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Örn: Uzun vadeli temettü yatırımı"
              className="w-full bg-surface-850 border border-white/[0.08] focus:border-emerald-500/50 rounded-xl px-3.5 py-2 text-sm text-white placeholder:text-slate-500 outline-none"
            />
          </div>

          {/* Live Summary Preview */}
          {qtyNum > 0 && (
            <div className="rounded-xl bg-surface-850/90 border border-white/[0.05] px-4 py-3 flex items-center justify-between text-xs">
              <div>
                <div className="text-slate-400">Toplam Maliyet</div>
                <div className="text-sm font-semibold text-white tabular-nums mt-0.5">
                  {formatCurrency(totalCostPreview, currency)}
                </div>
              </div>
              {estValuePreview !== null && (
                <div className="text-right">
                  <div className="text-slate-400">Tahmini Güncel Değer</div>
                  <div className="text-sm font-semibold text-emerald-400 tabular-nums mt-0.5">
                    {formatCurrency(estValuePreview, currency)}
                  </div>
                </div>
              )}
            </div>
          )}

          {error && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 px-3.5 py-2.5 text-xs text-rose-300">
              {error}
            </div>
          )}

          {/* Actions */}
          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-xs font-medium text-slate-300 hover:text-white bg-surface-850 hover:bg-surface-800 border border-white/[0.06]"
            >
              İptal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-surface-950 transition-colors disabled:opacity-50 inline-flex items-center gap-2"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{editingItem ? 'Değişiklikleri Kaydet' : 'Portföye Ekle'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
