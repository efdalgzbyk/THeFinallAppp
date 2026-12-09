import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Clock,
  Loader2,
  Pencil,
  PieChart as PieChartIcon,
  Plus,
  RefreshCw,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import {
  categoryBadgeClass,
  categoryLabel,
  formatCurrency,
  formatPercent,
  formatSignedCurrency,
  formatTimeShort,
} from '../lib/format';
import {
  AiBriefingReport,
  PortfolioSummary,
  SelectedAssetRef,
  WatchlistCategory,
  WatchlistGroup,
  WatchlistItem,
} from '../types/finance';
import { Sparkline } from './Sparkline';

interface DashboardViewProps {
  portfolio: PortfolioSummary | null;
  briefing: AiBriefingReport | null;
  briefingLoading: boolean;
  watchlists: WatchlistGroup[];
  activeWatchlistId: number | null;
  watchlist: WatchlistItem[];
  watchlistLoading: boolean;
  loading: boolean;
  onSelectWatchlist: (listId: number) => void;
  onOpenCreateWatchlist: () => void;
  onOpenEditWatchlist: (list: WatchlistGroup) => void;
  onSelectAsset: (asset: SelectedAssetRef) => void;
  onOpenAddPortfolio: () => void;
  onGoPortfolio: () => void;
  onGoMarkets: () => void;
  onGoAi: () => void;
  onRefreshBriefing: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  portfolio,
  briefing,
  briefingLoading,
  watchlists,
  activeWatchlistId,
  watchlist,
  watchlistLoading,
  loading,
  onSelectWatchlist,
  onOpenCreateWatchlist,
  onOpenEditWatchlist,
  onSelectAsset,
  onOpenAddPortfolio,
  onGoPortfolio,
  onGoMarkets,
  onGoAi,
  onRefreshBriefing,
}) => {
  const [watchFilter, setWatchFilter] = useState<'ALL' | WatchlistCategory>('ALL');

  const activeList = useMemo(
    () => watchlists.find((w) => w.id === activeWatchlistId) || watchlists[0] || null,
    [watchlists, activeWatchlistId],
  );

  const filteredWatchlist = useMemo(() => {
    if (watchFilter === 'ALL') return watchlist;
    return watchlist.filter((w) => w.category === watchFilter);
  }, [watchlist, watchFilter]);

  const nonEmptyAllocation = useMemo(() => {
    return (portfolio?.allocation || []).filter((s) => s.value_try > 0);
  }, [portfolio]);

  const dailyUp = (portfolio?.daily_change_try ?? 0) >= 0;
  const hasRealized = (portfolio?.realized_sales_count ?? 0) > 0;
  const displayTotalPnlTry = hasRealized
    ? portfolio?.combined_pnl_try ?? portfolio?.total_pnl_try ?? 0
    : portfolio?.total_pnl_try ?? 0;
  const displayTotalPnlUsd = hasRealized
    ? portfolio?.combined_pnl_usd ?? portfolio?.total_pnl_usd ?? 0
    : portfolio?.total_pnl_usd ?? 0;
  const totalPnlUp = displayTotalPnlTry >= 0;

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">Genel Bakış</h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Tüm varlıklarınız, anlık kur dönüşümü ve takip listeniz tek ekranda.
          </p>
        </div>
        <button
          onClick={onOpenAddPortfolio}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-surface-950 font-semibold text-sm transition-colors shadow-lg shadow-emerald-500/20"
        >
          <Plus className="w-4 h-4" />
          <span>Varlık Ekle</span>
        </button>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Total Wealth */}
        <div className="rounded-2xl bg-surface-900 border border-white/[0.06] p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Toplam Mal Varlığı
            </span>
            <div className="w-8 h-8 rounded-lg bg-emerald-500/12 text-emerald-400 flex items-center justify-center">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            {loading && !portfolio ? (
              <div className="h-9 w-44 rounded-lg bg-white/[0.05] animate-pulse" />
            ) : (
              <>
                <div className="text-3xl font-bold tracking-tight text-white tabular-nums">
                  {formatCurrency(portfolio?.total_value_try ?? 0, 'TRY', 2)}
                </div>
                <div className="mt-1.5 flex items-center justify-between text-sm">
                  <span className="text-slate-300 font-medium tabular-nums">
                    {formatCurrency(portfolio?.total_value_usd ?? 0, 'USD', 2)}
                  </span>
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    1 USD = ₺{(portfolio?.usd_try_rate ?? 0).toFixed(2)}
                  </span>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Daily Net Change */}
        <div className="rounded-2xl bg-surface-900 border border-white/[0.06] p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Günlük Net Değişim
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold tabular-nums ${
                dailyUp
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : 'bg-rose-500/15 text-rose-400'
              }`}
            >
              {dailyUp ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
              {formatPercent(portfolio?.daily_change_percent ?? 0)}
            </span>
          </div>
          <div className="mt-4">
            {loading && !portfolio ? (
              <div className="h-9 w-36 rounded-lg bg-white/[0.05] animate-pulse" />
            ) : (
              <>
                <div
                  className={`text-3xl font-bold tracking-tight tabular-nums ${
                    dailyUp ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {formatSignedCurrency(portfolio?.daily_change_try ?? 0, 'TRY', 2)}
                </div>
                <div className="mt-1.5 flex items-center justify-between text-sm">
                  <span className="text-slate-300 tabular-nums">
                    {formatSignedCurrency(portfolio?.daily_change_usd ?? 0, 'USD', 2)}
                  </span>
                  <span className="text-[11px] text-slate-500">Bugünkü tahmini etki</span>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Total Profit / Loss (Combined Open + Realized Sales) */}
        <div className="rounded-2xl bg-surface-900 border border-white/[0.06] p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              {hasRealized ? 'Toplam Kazanç (Açık + Satış)' : 'Toplam Kar / Zarar'}
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold tabular-nums ${
                totalPnlUp
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : 'bg-rose-500/15 text-rose-400'
              }`}
            >
              {formatPercent(portfolio?.total_pnl_percent ?? 0)}
            </span>
          </div>
          <div className="mt-4">
            {loading && !portfolio ? (
              <div className="h-9 w-36 rounded-lg bg-white/[0.05] animate-pulse" />
            ) : (
              <>
                <div
                  className={`text-3xl font-bold tracking-tight tabular-nums ${
                    totalPnlUp ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {formatSignedCurrency(displayTotalPnlTry, 'TRY', 2)}
                </div>
                <div className="mt-1.5 flex items-center justify-between text-sm">
                  <span className="text-slate-300 tabular-nums">
                    {formatSignedCurrency(displayTotalPnlUsd, 'USD', 2)}
                  </span>
                  {hasRealized ? (
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      Satıştan:{' '}
                      <strong
                        className={
                          (portfolio?.realized_pnl_try ?? 0) >= 0
                            ? 'text-emerald-400'
                            : 'text-rose-400'
                        }
                      >
                        {formatSignedCurrency(portfolio?.realized_pnl_try ?? 0, 'TRY', 0)}
                      </strong>
                    </span>
                  ) : (
                    <span className="text-[11px] text-slate-500 tabular-nums">
                      Maliyet: {formatCurrency(portfolio?.total_cost_try ?? 0, 'TRY', 0)}
                    </span>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* AI Daily Briefing Card */}
      <section className="rounded-2xl bg-gradient-to-r from-surface-900 via-surface-900 to-emerald-950/25 border border-emerald-500/20 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 flex-1 min-w-[260px]">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
                <Sparkles className="w-4 h-4 text-emerald-400" />
                <span>AI Günlük Brifing</span>
              </span>
              {briefing && (
                <>
                  <span className="px-2 py-0.5 rounded-full bg-white/[0.06] text-slate-300 text-[11px]">
                    {briefing.investor_persona}
                  </span>
                  <span className="text-slate-500 text-[11px]">
                    Sağlık: <strong className="text-emerald-400">{briefing.health_score}/100</strong> •{' '}
                    {briefing.provider_used}
                  </span>
                </>
              )}
            </div>

            {briefingLoading && !briefing ? (
              <div className="h-5 w-80 rounded bg-white/[0.05] animate-pulse mt-2" />
            ) : briefing ? (
              <>
                <h2 className="text-base font-semibold text-white">{briefing.headline}</h2>
                <p className="text-xs text-slate-300 leading-relaxed max-w-3xl">
                  {briefing.executive_summary}
                </p>

                {/* Quick Recommendation Preview Pills */}
                {briefing.recommendations.length > 0 && (
                  <div className="pt-2 flex flex-wrap items-center gap-2">
                    <span className="text-[11px] text-slate-400">Profilinize uygun öne çıkanlar:</span>
                    {briefing.recommendations.slice(0, 3).map((rec) => {
                      const disp = rec.symbol.replace('.IS', '');
                      return (
                        <button
                          key={rec.symbol}
                          onClick={() =>
                            onSelectAsset({
                              symbol: rec.symbol,
                              display_symbol: disp,
                              name: rec.name,
                              category: rec.category,
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface-850 hover:bg-surface-800 border border-white/[0.07] text-xs transition-colors"
                        >
                          <span className="font-semibold text-white">{disp}</span>
                          <span className="text-[10px] text-emerald-400">%{rec.fit_score}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            ) : (
              <p className="text-xs text-slate-400">
                Portföy analizi, piyasa radarı ve hisse önerilerini görüntülemek için AI Analist&rsquo;i açın.
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={onRefreshBriefing}
              disabled={briefingLoading}
              className="p-2 rounded-xl bg-surface-850 hover:bg-surface-800 border border-white/[0.07] text-slate-300 transition-colors disabled:opacity-50"
              title="Brifingi yenile"
            >
              <RefreshCw className={`w-4 h-4 ${briefingLoading ? 'animate-spin text-emerald-400' : ''}`} />
            </button>
            <button
              onClick={onGoAi}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 text-xs font-semibold transition-colors"
            >
              <span>AI Analist&rsquo;i Aç</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Main Content Grid: Allocation Donut + Watchlist */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Asset Allocation Donut */}
        <section className="xl:col-span-5 rounded-2xl bg-surface-900 border border-white/[0.06] p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <PieChartIcon className="w-4 h-4 text-emerald-400" />
              <h2 className="text-base font-semibold text-white">Varlık Dağılımı</h2>
            </div>
            <button
              onClick={onGoPortfolio}
              className="text-xs text-slate-400 hover:text-emerald-300 inline-flex items-center gap-1 transition-colors"
            >
              <span>Portföy Detayı</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {nonEmptyAllocation.length > 0 ? (
            <div className="flex-1 flex flex-col justify-between gap-4">
              <div className="relative h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={nonEmptyAllocation}
                      dataKey="value_try"
                      nameKey="label"
                      cx="50%"
                      cy="50%"
                      innerRadius={64}
                      outerRadius={92}
                      paddingAngle={3}
                      stroke="#0F1523"
                      strokeWidth={3}
                    >
                      {nonEmptyAllocation.map((entry) => (
                        <Cell key={entry.category} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: number) => formatCurrency(val, 'TRY', 2)}
                      contentStyle={{
                        backgroundColor: '#141C2E',
                        border: '1px solid rgba(255,255,255,0.1)',
                        borderRadius: '12px',
                        fontSize: '12px',
                        color: '#F8FAFC',
                      }}
                      itemStyle={{ color: '#F8FAFC' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-[11px] text-slate-400">Toplam</span>
                  <span className="text-base font-bold text-white tabular-nums">
                    {formatCurrency(portfolio?.total_value_try ?? 0, 'TRY', 0)}
                  </span>
                </div>
              </div>

              {/* Legend */}
              <div className="space-y-2.5">
                {(portfolio?.allocation || []).map((slice) => (
                  <div
                    key={slice.category}
                    className="flex items-center justify-between px-3 py-2 rounded-xl bg-surface-850/70 border border-white/[0.04]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: slice.color }}
                      />
                      <span className="text-sm text-slate-200 truncate">{slice.label}</span>
                    </div>
                    <div className="text-right shrink-0 ml-3">
                      <div className="text-sm font-semibold text-white tabular-nums">
                        {formatCurrency(slice.value_try, 'TRY', 0)}
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        %{slice.percent.toFixed(1)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center py-12 text-center">
              <p className="text-sm text-slate-400">Henüz portföyünüzde varlık bulunmuyor.</p>
              <button
                onClick={onOpenAddPortfolio}
                className="mt-3 text-xs font-medium text-emerald-400 hover:text-emerald-300"
              >
                + İlk varlığınızı ekleyin
              </button>
            </div>
          )}
        </section>

        {/* Fast Watchlist */}
        <section className="xl:col-span-7 rounded-2xl bg-surface-900 border border-white/[0.06] p-5 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-white">İzleme Listelerim</h2>
              {activeList && (
                <button
                  onClick={() => onOpenEditWatchlist(activeList)}
                  className="p-1 rounded-lg text-slate-500 hover:text-slate-200 hover:bg-white/[0.05] transition-colors"
                  title="Aktif listeyi düzenle"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 bg-surface-850 p-1 rounded-xl border border-white/[0.05]">
              {(['ALL', 'BIST', 'US', 'TEFAS'] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setWatchFilter(tab)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                    watchFilter === tab
                      ? 'bg-surface-700 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab === 'ALL' ? 'Tümü' : tab === 'US' ? 'ABD' : tab}
                </button>
              ))}
            </div>
          </div>

          {/* Multi-Watchlist Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pb-3 mb-2 border-b border-white/[0.06]">
            {watchlists.map((list) => {
              const selected = list.id === activeList?.id;
              return (
                <button
                  key={list.id}
                  onClick={() => onSelectWatchlist(list.id)}
                  className={`shrink-0 inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-medium border transition-all ${
                    selected
                      ? 'bg-surface-800 text-white border-white/15 shadow-sm'
                      : 'bg-surface-850/60 text-slate-400 border-white/[0.05] hover:text-slate-200 hover:bg-surface-850'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: list.color || '#10B981' }}
                  />
                  <span>{list.name}</span>
                  <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-white/[0.06] text-slate-300 tabular-nums">
                    {list.item_count}
                  </span>
                </button>
              );
            })}
            <button
              onClick={onOpenCreateWatchlist}
              className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/25 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Yeni Liste</span>
            </button>
          </div>

          <div className="divide-y divide-white/[0.04] flex-1">
            {watchlistLoading && filteredWatchlist.length === 0 ? (
              <div className="py-12 flex items-center justify-center gap-2 text-sm text-slate-400">
                <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
                <span>Liste yükleniyor...</span>
              </div>
            ) : (
              filteredWatchlist.map((item) => {
                const isUp = item.change_percent >= 0;
                return (
                  <button
                    key={`${item.list_id}-${item.symbol}`}
                    onClick={() =>
                      onSelectAsset({
                        symbol: item.symbol,
                        display_symbol: item.display_symbol,
                        name: item.name,
                        category: item.category,
                      })
                    }
                    className="w-full py-3 px-2.5 -mx-2.5 rounded-xl hover:bg-white/[0.03] flex items-center justify-between gap-4 transition-colors text-left group"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-white group-hover:text-emerald-300 transition-colors">
                          {item.display_symbol}
                        </span>
                        <span
                          className={`text-[10px] font-medium px-2 py-0.5 rounded-full border ${categoryBadgeClass(
                            item.category,
                          )}`}
                        >
                          {categoryLabel(item.category)}
                        </span>
                        {item.is_cached && (
                          <span
                            className="inline-flex items-center gap-1 text-[10px] text-amber-300/80"
                            title={`Son güncelleme: ${formatTimeShort(item.updated_at)}`}
                          >
                            <Clock className="w-3 h-3" />
                            {formatTimeShort(item.updated_at)}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-400 truncate mt-0.5">{item.name}</div>
                    </div>

                    {/* 7-day Sparkline */}
                    <div className="hidden sm:block shrink-0">
                      <Sparkline data={item.sparkline} positive={isUp} />
                    </div>

                    {/* Price & Daily % */}
                    <div className="text-right shrink-0 min-w-[105px]">
                      <div className="text-sm font-semibold text-white tabular-nums">
                        {formatCurrency(item.price, item.currency)}
                      </div>
                      <div
                        className={`text-xs font-medium tabular-nums mt-0.5 ${
                          isUp ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {formatPercent(item.change_percent)}
                      </div>
                    </div>
                  </button>
                );
              })
            )}

            {!watchlistLoading && filteredWatchlist.length === 0 && (
              <div className="py-12 text-center text-sm text-slate-400">
                Bu takip listesinde gösterilecek varlık yok.
              </div>
            )}
          </div>

          <div className="pt-3 mt-2 border-t border-white/[0.05] flex justify-end">
            <button
              onClick={onGoMarkets}
              className="text-xs font-medium text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1"
            >
              <span>Tüm Piyasalar & Haber Akışına Git</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
