import React, { useEffect, useState } from 'react';
import {
  Calculator,
  Coins,
  DollarSign,
  Flame,
  Loader2,
  Scale,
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
  formatDateTimeTr,
  formatPercent,
  formatQuantity,
  formatSignedCurrency,
} from '../lib/format';
import { SaleTodayAnalysisResponse, SaleTransactionItem } from '../types/finance';

interface SaleTodayModalProps {
  sale: SaleTransactionItem | null;
  onClose: () => void;
}

export const SaleTodayModal: React.FC<SaleTodayModalProps> = ({ sale, onClose }) => {
  const [analysis, setAnalysis] = useState<SaleTodayAnalysisResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [useCustomInf, setUseCustomInf] = useState(false);
  const [customInfInput, setCustomInfInput] = useState('45');

  const loadAnalysis = async (saleId: number, customRate?: number | null) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getSaleTodayValue(saleId, customRate);
      setAnalysis(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bugünkü değer analizi hesaplanamadı.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!sale) {
      setAnalysis(null);
      return;
    }
    setUseCustomInf(false);
    loadAnalysis(sale.id, null);
  }, [sale]);

  if (!sale) return null;

  const handleApplyInflation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!useCustomInf) {
      loadAnalysis(sale.id, null);
      return;
    }
    const parsed = parseFloat(customInfInput.replace(',', '.'));
    if (!Number.isNaN(parsed)) {
      loadAnalysis(sale.id, parsed);
    }
  };

  const nominalUp = sale.realized_pnl_try >= 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/70 backdrop-blur-[2px]"
      />
      <div className="relative w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-2xl bg-surface-900 border border-white/[0.09] shadow-2xl shadow-black/80 z-10">
        {/* Header */}
        <div className="px-6 py-4 border-b border-white/[0.06] flex items-center justify-between sticky top-0 bg-surface-900/95 backdrop-blur z-10">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center text-emerald-400 shrink-0">
              <Calculator className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-white truncate">
                  {sale.display_symbol} — Bugünkü Değer & Enflasyon Analizi
                </h2>
                <span
                  className={`text-[10px] font-medium px-2 py-0.5 rounded-full border ${categoryBadgeClass(
                    sale.category,
                  )}`}
                >
                  {categoryLabel(sale.category)}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Satış Tarihi: {formatDateTimeTr(sale.sold_at)} • {formatQuantity(sale.quantity)} adet @{' '}
                {formatCurrency(sale.sell_price, sale.currency)}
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

        <div className="p-6 space-y-5">
          {/* Original Nominal Sale Snapshot */}
          <div className="rounded-2xl bg-surface-850/90 border border-white/[0.06] p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <div className="text-slate-400">O Günkü Satış Tutarı</div>
              <div className="text-base font-bold text-white tabular-nums mt-0.5">
                {formatCurrency(sale.total_proceeds_try, 'TRY', 2)}
              </div>
              <div className="text-[11px] text-slate-400 tabular-nums">
                {formatCurrency(sale.total_proceeds_usd, 'USD', 2)}
              </div>
            </div>
            <div>
              <div className="text-slate-400">Nominal K/Z (Satış Anı)</div>
              <div
                className={`text-base font-bold tabular-nums mt-0.5 ${
                  nominalUp ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {formatSignedCurrency(sale.realized_pnl_try, 'TRY', 2)}
              </div>
              <div className={`text-[11px] tabular-nums ${nominalUp ? 'text-emerald-400' : 'text-rose-400'}`}>
                {formatPercent(sale.realized_pnl_percent)}
              </div>
            </div>
            <div>
              <div className="text-slate-400">O Günkü Dolar Kuru</div>
              <div className="text-base font-bold text-slate-100 tabular-nums mt-0.5">
                ₺{sale.usd_try_at_sale.toFixed(2)}
              </div>
              <div className="text-[11px] text-slate-400">
                Bugün: ₺{(analysis?.current_usd_try ?? 0).toFixed(2)}
              </div>
            </div>
            <div>
              <div className="text-slate-400">Geçen Süre</div>
              <div className="text-base font-bold text-slate-100 tabular-nums mt-0.5">
                {analysis ? `${analysis.days_elapsed} gün` : '—'}
              </div>
              <div className="text-[11px] text-slate-400">
                {analysis ? `~${analysis.years_elapsed} yıl` : ''}
              </div>
            </div>
          </div>

          {/* Inflation Mode Controls */}
          <form
            onSubmit={handleApplyInflation}
            className="rounded-xl bg-surface-950/70 border border-white/[0.06] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
          >
            <div className="flex items-center gap-3">
              <span className="text-slate-400 font-medium">Enflasyon Hesabı:</span>
              <button
                type="button"
                onClick={() => {
                  setUseCustomInf(false);
                  loadAnalysis(sale.id, null);
                }}
                className={`px-2.5 py-1 rounded-lg border transition-colors ${
                  !useCustomInf
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35 font-semibold'
                    : 'bg-surface-850 text-slate-400 border-white/[0.06]'
                }`}
              >
                Resmi Yıllık TÜFE
              </button>
              <button
                type="button"
                onClick={() => setUseCustomInf(true)}
                className={`px-2.5 py-1 rounded-lg border transition-colors ${
                  useCustomInf
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35 font-semibold'
                    : 'bg-surface-850 text-slate-400 border-white/[0.06]'
                }`}
              >
                Özel Yıllık Oran %
              </button>
            </div>

            {useCustomInf && (
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  step="any"
                  value={customInfInput}
                  onChange={(e) => setCustomInfInput(e.target.value)}
                  className="w-20 bg-surface-850 border border-white/[0.1] rounded-lg px-2.5 py-1 text-xs text-white tabular-nums outline-none"
                />
                <span className="text-slate-400">% / yıl</span>
                <button
                  type="submit"
                  className="px-3 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-surface-950 font-semibold"
                >
                  Hesapla
                </button>
              </div>
            )}
          </form>

          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-400 text-sm">
              <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
              <span>Güncel kur, enflasyon ve canlı fiyatla karşılaştırılıyor...</span>
            </div>
          ) : error ? (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 p-4 text-xs text-rose-300">
              {error}
            </div>
          ) : analysis ? (
            <>
              {/* 4 Purchasing Power & Opportunity Cost Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* 1. USD Equivalent Today */}
                <div className="rounded-2xl bg-surface-850/75 border border-white/[0.06] p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-sky-300 flex items-center gap-1.5">
                      <DollarSign className="w-4 h-4 text-sky-400" />
                      <span>Dolar Bazlı Bugünkü Karşılığı</span>
                    </span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 tabular-nums">
                      Kur {formatPercent(analysis.usd_change_percent)}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2.5 flex-wrap">
                    <span className="text-2xl font-bold text-white tabular-nums">
                      {formatCurrency(sale.total_proceeds_usd, 'USD', 2)}
                    </span>
                    <span className="text-sm font-semibold text-sky-300 tabular-nums">
                      = {formatCurrency(analysis.usd_adjusted_proceeds_try, 'TRY', 2)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Satış anındaki USD tutarının bugünkü kurla TL değeri. O günkü TL nakit bugüne
                    kalsaydı{' '}
                    <strong className="text-slate-200">
                      {formatCurrency(
                        analysis.current_usd_try > 0
                          ? sale.total_proceeds_try / analysis.current_usd_try
                          : 0,
                        'USD',
                        2,
                      )}
                    </strong>{' '}
                    alabilirdi.
                  </p>
                </div>

                {/* 2. Inflation Purchasing Power Today */}
                <div className="rounded-2xl bg-surface-850/75 border border-white/[0.06] p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-amber-300 flex items-center gap-1.5">
                      <Flame className="w-4 h-4 text-amber-400" />
                      <span>Enflasyon (TÜFE) Alım Gücü</span>
                    </span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 tabular-nums">
                      {formatPercent(analysis.cumulative_inflation_percent)} ({analysis.cpi_multiplier.toFixed(2)}x)
                    </span>
                  </div>
                  <div className="text-2xl font-bold text-white tabular-nums">
                    {formatCurrency(analysis.inflation_adjusted_proceeds_try, 'TRY', 2)}
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Yıllık ortalama ~%{analysis.effective_annual_inflation_percent.toFixed(1)} enflasyonla o
                    günkü paranın bugünkü alım gücü eşdeğeridir (reel K/Z:{' '}
                    <strong
                      className={
                        analysis.inflation_adjusted_pnl_try >= 0
                          ? 'text-emerald-400'
                          : 'text-rose-400'
                      }
                    >
                      {formatSignedCurrency(analysis.inflation_adjusted_pnl_try, 'TRY', 0)}
                    </strong>
                    ).
                  </p>
                </div>

                {/* 3. Gram Gold Equivalent Today */}
                <div className="rounded-2xl bg-surface-850/75 border border-white/[0.06] p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-yellow-300 flex items-center gap-1.5">
                      <Coins className="w-4 h-4 text-yellow-400" />
                      <span>Gram Altın Bazlı Karşılığı</span>
                    </span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-yellow-500/15 text-yellow-300 tabular-nums">
                      Altın {formatPercent(analysis.gold_change_percent)}
                    </span>
                  </div>
                  <div className="text-2xl font-bold text-white tabular-nums">
                    {formatCurrency(analysis.gold_adjusted_proceeds_try, 'TRY', 2)}
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    O günkü satış tutarıyla yaklaşık{' '}
                    <strong className="text-slate-200">
                      {analysis.gold_grams_at_sale.toFixed(2)} gr altın
                    </strong>{' '}
                    alınabilirdi; bugünkü değeri bu kadardır.
                  </p>
                </div>

                {/* 4. What-If: If Held Until Today */}
                <div className="rounded-2xl bg-surface-850/75 border border-white/[0.06] p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-violet-300 flex items-center gap-1.5">
                      <Scale className="w-4 h-4 text-violet-400" />
                      <span>Satmasaydın Bugün Ne Olurdu?</span>
                    </span>
                    {analysis.if_held_diff_percent !== null &&
                      analysis.if_held_diff_percent !== undefined && (
                        <span
                          className={`inline-flex items-center gap-0.5 text-[11px] font-semibold px-2 py-0.5 rounded-full tabular-nums ${
                            analysis.if_held_diff_percent >= 0
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-rose-500/15 text-rose-300'
                          }`}
                        >
                          {analysis.if_held_diff_percent >= 0 ? (
                            <TrendingUp className="w-3 h-3" />
                          ) : (
                            <TrendingDown className="w-3 h-3" />
                          )}
                          {formatPercent(analysis.if_held_diff_percent)}
                        </span>
                      )}
                  </div>
                  <div className="text-2xl font-bold text-white tabular-nums">
                    {analysis.if_held_today_try !== null && analysis.if_held_today_try !== undefined
                      ? formatCurrency(analysis.if_held_today_try, 'TRY', 2)
                      : 'Güncel fiyat yok'}
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    {analysis.current_asset_price !== null &&
                    analysis.current_asset_price !== undefined ? (
                      <>
                        Bugünkü fiyat:{' '}
                        <strong className="text-slate-200">
                          {formatCurrency(analysis.current_asset_price, sale.currency)}
                        </strong>{' '}
                        ({formatCurrency(analysis.if_held_today_usd ?? 0, 'USD', 2)}). Nominal
                        fark:{' '}
                        <strong
                          className={
                            (analysis.if_held_diff_try ?? 0) >= 0
                              ? 'text-emerald-400'
                              : 'text-rose-400'
                          }
                        >
                          {formatSignedCurrency(analysis.if_held_diff_try ?? 0, 'TRY', 0)}
                        </strong>
                        .
                      </>
                    ) : (
                      'Bu varlık için canlı güncel fiyat alınamadı.'
                    )}
                  </p>
                </div>
              </div>

              {/* Verdict Summary Banner */}
              <div className="rounded-2xl bg-gradient-to-r from-surface-950 via-surface-900 to-emerald-950/30 border border-emerald-500/25 p-4 flex items-start gap-3">
                <Sparkles className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-semibold text-white">{analysis.verdict_title}</div>
                  <p className="text-xs text-slate-300 leading-relaxed mt-1">
                    {analysis.verdict_summary}
                  </p>
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
};
