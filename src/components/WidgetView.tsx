import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Coins,
  DollarSign,
  ExternalLink,
  Pin,
  PinOff,
  RefreshCw,
  Sparkles,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  formatCurrency,
  formatPercent,
  formatSignedCurrency,
  formatTimeShort,
} from '../lib/format';
import {
  AiBriefingReport,
  FxSummaryResponse,
  PortfolioSummary,
  WatchlistGroup,
  WatchlistItem,
} from '../types/finance';

const ACTIVE_LIST_STORAGE_KEY = 'finpulse_active_watchlist_id';

export const WidgetView: React.FC = () => {
  const [fx, setFx] = useState<FxSummaryResponse | null>(null);
  const [portfolio, setPortfolio] = useState<PortfolioSummary | null>(null);
  const [briefing, setBriefing] = useState<AiBriefingReport | null>(null);
  const [watchlists, setWatchlists] = useState<WatchlistGroup[]>([]);
  const [activeListId, setActiveListId] = useState<number | null>(() => {
    const saved = localStorage.getItem(ACTIVE_LIST_STORAGE_KEY);
    return saved ? Number(saved) : null;
  });
  const [items, setItems] = useState<WatchlistItem[]>([]);
  const [pinned, setPinned] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadWidgetData = useCallback(
    async (force = false, targetListId?: number | null, cacheOnly = false) => {
      if (force) setRefreshing(true);
      try {
        const [fxData, pfData, groups] = await Promise.all([
          api.getFx(force, cacheOnly),
          api.getPortfolioSummary(force, cacheOnly),
          api.getWatchlistGroups(),
        ]);
        setFx(fxData);
        setPortfolio(pfData);
        setWatchlists(groups);

        const chosenId =
          groups.find((g) => g.id === (targetListId ?? activeListId))?.id ??
          groups[0]?.id ??
          null;
        setActiveListId(chosenId);
        if (chosenId !== null) {
          const listItems = await api.getWatchlist(chosenId, force, cacheOnly);
          setItems(listItems);
        }

        if (!cacheOnly) {
          api.getAiBriefing().then(setBriefing).catch(() => undefined);
        }
      } catch {
        /* wait for backend */
      } finally {
        setRefreshing(false);
      }
    },
    [activeListId],
  );

  useEffect(() => {
    window.electronAPI?.getWidgetState().then((st) => setPinned(st.alwaysOnTop));
    // Instant paint from SQLite cache, then silent live refresh
    loadWidgetData(false, null, true).then(() => loadWidgetData(false, null, false));
    const timer = setInterval(() => loadWidgetData(false, null, false), 60_000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSwitchList = async (id: number) => {
    setActiveListId(id);
    localStorage.setItem(ACTIVE_LIST_STORAGE_KEY, String(id));
    const listItems = await api.getWatchlist(id, false);
    setItems(listItems);
  };

  const handleTogglePin = async () => {
    const next = !pinned;
    setPinned(next);
    await window.electronAPI?.setWidgetAlwaysOnTop(next);
  };

  const dailyUp = (portfolio?.daily_change_try ?? 0) >= 0;

  return (
    <div className="h-screen w-screen bg-surface-950 text-slate-100 flex flex-col border border-emerald-500/25 overflow-hidden select-none">
      {/* Draggable Custom Title Bar */}
      <header
        className="h-10 px-3 bg-surface-900 border-b border-white/[0.07] flex items-center justify-between gap-2 shrink-0"
        style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
      >
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-5 h-5 rounded-md bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center shrink-0">
            <Activity className="w-3.5 h-3.5 text-white" />
          </div>
          <span className="text-xs font-semibold tracking-tight text-white truncate">
            FinPulse Widget
          </span>
        </div>

        <div
          className="flex items-center gap-1"
          style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
        >
          <button
            onClick={() => loadWidgetData(true)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors"
            title="Yenile"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-emerald-400' : ''}`} />
          </button>

          <button
            onClick={handleTogglePin}
            className={`p-1.5 rounded-lg transition-colors ${
              pinned
                ? 'text-emerald-400 bg-emerald-500/15 hover:bg-emerald-500/25'
                : 'text-slate-400 hover:text-white hover:bg-white/[0.06]'
            }`}
            title={pinned ? 'Üstte sabitlemeyi kaldır' : 'Her zaman üstte tut'}
          >
            {pinned ? <Pin className="w-3.5 h-3.5" /> : <PinOff className="w-3.5 h-3.5" />}
          </button>

          <button
            onClick={() => window.electronAPI?.openMainWindow()}
            className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-300 hover:bg-white/[0.06] transition-colors"
            title="Ana uygulamayı aç"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={() => window.electronAPI?.closeWidget()}
            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
            title="Widget'ı kapat"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Portfolio Compact Summary */}
      <div className="px-3.5 py-3 bg-gradient-to-r from-surface-900 to-emerald-950/20 border-b border-white/[0.06] shrink-0">
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400">
              Toplam Portföy
            </div>
            <div className="text-xl font-bold text-white tabular-nums leading-tight mt-0.5">
              {formatCurrency(portfolio?.total_value_try ?? 0, 'TRY', 0)}
            </div>
          </div>

          <div className="text-right">
            <span
              className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums ${
                dailyUp
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : 'bg-rose-500/15 text-rose-400'
              }`}
            >
              {dailyUp ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
              {formatPercent(portfolio?.daily_change_percent ?? 0)}
            </span>
            <div className="text-[11px] text-slate-400 tabular-nums mt-0.5">
              {formatCurrency(portfolio?.total_value_usd ?? 0, 'USD', 0)} •{' '}
              <span className={dailyUp ? 'text-emerald-400' : 'text-rose-400'}>
                {formatSignedCurrency(portfolio?.daily_change_try ?? 0, 'TRY', 0)}
              </span>
            </div>
          </div>
        </div>

        {/* Live USD/TRY & Gram Gold Strip */}
        <div className="mt-2.5 grid grid-cols-2 gap-2">
          <div className="px-2.5 py-1.5 rounded-xl bg-surface-950/75 border border-white/[0.05] flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <DollarSign className="w-3 h-3 text-emerald-400" />
              <span>USD/TL</span>
            </div>
            <span className="text-xs font-semibold text-white tabular-nums">
              {fx ? formatCurrency(fx.usd_try.price, 'TRY', 2) : '—'}
            </span>
          </div>

          <div className="px-2.5 py-1.5 rounded-xl bg-surface-950/75 border border-white/[0.05] flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <Coins className="w-3 h-3 text-amber-400" />
              <span>Gram</span>
            </div>
            <span className="text-xs font-semibold text-white tabular-nums">
              {fx ? formatCurrency(fx.gram_gold_try.price, 'TRY', 0) : '—'}
            </span>
          </div>
        </div>
      </div>

      {/* Watchlist Tabs */}
      {watchlists.length > 0 && (
        <div className="px-3 py-2 border-b border-white/[0.06] flex items-center gap-1.5 overflow-x-auto shrink-0 bg-surface-900/50">
          {watchlists.map((wl) => {
            const active = wl.id === activeListId;
            return (
              <button
                key={wl.id}
                onClick={() => handleSwitchList(wl.id)}
                className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
                  active
                    ? 'bg-surface-800 text-white border-white/15'
                    : 'bg-surface-900 text-slate-400 border-white/[0.05] hover:text-slate-200'
                }`}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: wl.color || '#10B981' }}
                />
                <span>{wl.name}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Live Watchlist Rows */}
      <div className="flex-1 overflow-y-auto divide-y divide-white/[0.04]">
        {items.map((item) => {
          const isUp = item.change_percent >= 0;
          return (
            <button
              key={`${item.list_id}-${item.symbol}`}
              onClick={() =>
                window.electronAPI?.openMainWindow({
                  symbol: item.symbol,
                  display_symbol: item.display_symbol,
                  name: item.name,
                  category: item.category,
                })
              }
              className="w-full px-3.5 py-2.5 hover:bg-white/[0.035] flex items-center justify-between gap-2 text-left transition-colors"
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white">{item.display_symbol}</div>
                <div className="text-[10px] text-slate-400 truncate max-w-[155px]">
                  {item.name}
                </div>
              </div>

              <div className="text-right shrink-0">
                <div className="text-xs font-semibold text-white tabular-nums">
                  {formatCurrency(item.price, item.currency)}
                </div>
                <div
                  className={`text-[10px] font-semibold tabular-nums ${
                    isUp ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {formatPercent(item.change_percent)}
                </div>
              </div>
            </button>
          );
        })}

        {items.length === 0 && (
          <div className="py-8 text-center text-xs text-slate-500">
            Takip listesi yükleniyor...
          </div>
        )}
      </div>

      {/* Footer AI Health & Sync Clock */}
      <footer className="px-3.5 py-2 bg-surface-900 border-t border-white/[0.06] flex items-center justify-between gap-2 text-[10px] text-slate-400 shrink-0">
        <button
          onClick={() => window.electronAPI?.openMainWindow()}
          className="inline-flex items-center gap-1.5 text-emerald-300/90 hover:text-emerald-300 truncate"
        >
          <Sparkles className="w-3 h-3 shrink-0" />
          <span className="truncate">
            {briefing ? `AI Sağlık: ${briefing.health_score}/100` : 'AI Analist Hazır'}
          </span>
        </button>
        <span className="tabular-nums shrink-0">
          {formatTimeShort(portfolio?.last_updated || fx?.usd_try.updated_at)}
        </span>
      </footer>
    </div>
  );
};
