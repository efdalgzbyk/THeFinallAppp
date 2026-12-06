import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Briefcase,
  Check,
  ChevronDown,
  Clock,
  Loader2,
  Newspaper,
  Plus,
  RefreshCw,
  Star,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../lib/api';
import {
  categoryBadgeClass,
  categoryLabel,
  formatCurrency,
  formatPercent,
  formatSignedCurrency,
  formatTimeShort,
} from '../lib/format';
import {
  HistoryRange,
  HistoryResponse,
  NewsFeedResponse,
  NewsItem,
  QuoteResponse,
  SelectedAssetRef,
  WatchlistCategory,
  WatchlistGroup,
} from '../types/finance';

interface AssetDetailPanelProps {
  asset: SelectedAssetRef;
  watchlists: WatchlistGroup[];
  onToggleInWatchlist: (
    listId: number,
    asset: { symbol: string; name: string; category: WatchlistCategory },
    currentlyInList: boolean,
  ) => Promise<void>;
  onOpenCreateWatchlist: () => void;
  onAddToPortfolio: (prefill: {
    symbol: string;
    name: string;
    category: SelectedAssetRef['category'];
    price?: number;
  }) => void;
  onOpenArticle: (item: NewsItem) => void;
}

const RANGES: { key: HistoryRange; label: string }[] = [
  { key: '1D', label: '1G' },
  { key: '1W', label: '1H' },
  { key: '1M', label: '1A' },
  { key: '6M', label: '6A' },
  { key: '1Y', label: '1Y' },
];

export const AssetDetailPanel: React.FC<AssetDetailPanelProps> = ({
  asset,
  watchlists,
  onToggleInWatchlist,
  onOpenCreateWatchlist,
  onAddToPortfolio,
  onOpenArticle,
}) => {
  const [quote, setQuote] = useState<QuoteResponse | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(true);
  const [quoteError, setQuoteError] = useState<string | null>(null);

  const [range, setRange] = useState<HistoryRange>('1M');
  const [history, setHistory] = useState<HistoryResponse | null>(null);
  const [historyLoading, setHistoryLoading] = useState(true);

  const [news, setNews] = useState<NewsFeedResponse | null>(null);
  const [newsLoading, setNewsLoading] = useState(true);

  const [memberListIds, setMemberListIds] = useState<number[]>([]);
  const [listMenuOpen, setListMenuOpen] = useState(false);
  const [togglingListId, setTogglingListId] = useState<number | null>(null);
  const listMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (listMenuRef.current && !listMenuRef.current.contains(e.target as Node)) {
        setListMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const refreshMemberships = async (sym: string) => {
    try {
      const ids = await api.getSymbolMemberships(sym);
      setMemberListIds(ids);
    } catch {
      setMemberListIds([]);
    }
  };

  useEffect(() => {
    if (asset.category !== 'CASH_GOLD') {
      refreshMemberships(asset.symbol);
    } else {
      setMemberListIds([]);
    }
  }, [asset.symbol, asset.category, watchlists]);

  const loadQuoteAndNews = async (force = false) => {
    setQuoteLoading(true);
    setQuoteError(null);
    setNewsLoading(true);

    let resolvedName = asset.name;
    try {
      const q = await api.getQuote(asset.symbol, asset.category, force);
      setQuote(q);
      resolvedName = q.name;
    } catch (err) {
      setQuoteError(err instanceof Error ? err.message : 'Fiyat alınamadı.');
    } finally {
      setQuoteLoading(false);
    }

    try {
      const nf = await api.getNewsFeed(asset.symbol, asset.category, resolvedName, force);
      setNews(nf);
    } catch {
      setNews(null);
    } finally {
      setNewsLoading(false);
    }
  };

  const loadHistory = async (targetRange: HistoryRange, force = false) => {
    setHistoryLoading(true);
    try {
      const h = await api.getHistory(asset.symbol, asset.category, targetRange, force);
      setHistory(h);
    } catch {
      setHistory(null);
    } finally {
      setHistoryLoading(false);
    }
  };

  useEffect(() => {
    setQuote(null);
    setHistory(null);
    setNews(null);
    loadQuoteAndNews(false);
    loadHistory(range, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asset.symbol, asset.category]);

  useEffect(() => {
    loadHistory(range, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range]);

  const periodPositive = (history?.period_change_percent ?? quote?.change_percent ?? 0) >= 0;
  const chartColor = periodPositive ? '#10B981' : '#F43F5E';
  const gradientId = useMemo(
    () => `priceGrad-${asset.symbol.replace(/[^a-zA-Z0-9]/g, '')}-${range}`,
    [asset.symbol, range],
  );

  const dailyUp = (quote?.change_percent ?? 0) >= 0;
  const currency = quote?.currency || (asset.category === 'US' ? 'USD' : 'TRY');
  const displaySym = quote?.display_symbol || asset.display_symbol || asset.symbol.replace('.IS', '');
  const displayName = quote?.name || asset.name || displaySym;

  return (
    <div className="space-y-5">
      {/* Header Card */}
      <div className="rounded-2xl bg-surface-900 border border-white/[0.06] p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-2xl font-bold tracking-tight text-white">{displaySym}</h2>
              <span
                className={`text-xs font-medium px-2.5 py-0.5 rounded-full border ${categoryBadgeClass(
                  asset.category,
                )}`}
              >
                {categoryLabel(asset.category)}
              </span>
              {quote && (
                <span
                  className={`inline-flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-full border ${
                    quote.is_cached
                      ? 'bg-amber-500/12 text-amber-300 border-amber-500/25'
                      : 'bg-white/[0.04] text-slate-400 border-white/[0.06]'
                  }`}
                >
                  <Clock className="w-3 h-3" />
                  <span>Son güncelleme: {formatTimeShort(quote.updated_at)}</span>
                </span>
              )}
            </div>
            <p className="text-sm text-slate-400 mt-1 truncate">{displayName}</p>
          </div>

          <div className="flex items-center gap-2">
            {asset.category !== 'CASH_GOLD' && (
              <div ref={listMenuRef} className="relative">
                <button
                  onClick={() => setListMenuOpen((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border transition-colors ${
                    memberListIds.length > 0
                      ? 'bg-amber-500/15 text-amber-300 border-amber-500/30 hover:bg-amber-500/20'
                      : 'bg-surface-850 text-slate-300 border-white/[0.07] hover:bg-surface-800'
                  }`}
                >
                  <Star
                    className={`w-3.5 h-3.5 ${
                      memberListIds.length > 0 ? 'fill-amber-400 text-amber-400' : ''
                    }`}
                  />
                  <span>
                    {memberListIds.length > 0
                      ? `${memberListIds.length} Listede`
                      : 'Listeye Ekle'}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 opacity-70" />
                </button>

                {listMenuOpen && (
                  <div className="absolute right-0 mt-2 w-60 rounded-2xl bg-surface-850 border border-white/[0.09] shadow-2xl shadow-black/60 overflow-hidden z-40">
                    <div className="px-3.5 py-2.5 border-b border-white/[0.06] text-[11px] font-medium text-slate-400">
                      Takip Listeleri
                    </div>
                    <div className="max-h-56 overflow-y-auto p-1.5 space-y-0.5">
                      {watchlists.map((wl) => {
                        const inList = memberListIds.includes(wl.id);
                        const busy = togglingListId === wl.id;
                        return (
                          <button
                            key={wl.id}
                            disabled={busy}
                            onClick={async () => {
                              setTogglingListId(wl.id);
                              try {
                                await onToggleInWatchlist(
                                  wl.id,
                                  {
                                    symbol: quote?.symbol || asset.symbol,
                                    name: displayName,
                                    category: asset.category as WatchlistCategory,
                                  },
                                  inList,
                                );
                                await refreshMemberships(quote?.symbol || asset.symbol);
                              } finally {
                                setTogglingListId(null);
                              }
                            }}
                            className="w-full px-2.5 py-2 rounded-xl hover:bg-white/[0.05] flex items-center justify-between gap-2 text-left text-xs transition-colors"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: wl.color || '#10B981' }}
                              />
                              <span className="text-slate-200 truncate">{wl.name}</span>
                            </div>
                            {busy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400 shrink-0" />
                            ) : (
                              <span
                                className={`w-4 h-4 rounded-md flex items-center justify-center border shrink-0 ${
                                  inList
                                    ? 'bg-emerald-500 border-emerald-500 text-surface-950'
                                    : 'border-white/20'
                                }`}
                              >
                                {inList && <Check className="w-3 h-3 stroke-[3]" />}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                    <div className="p-1.5 border-t border-white/[0.06]">
                      <button
                        onClick={() => {
                          setListMenuOpen(false);
                          onOpenCreateWatchlist();
                        }}
                        className="w-full px-2.5 py-2 rounded-xl text-xs font-medium text-emerald-300 hover:bg-emerald-500/10 flex items-center gap-1.5 transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Yeni Liste Oluştur</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            <button
              onClick={() =>
                onAddToPortfolio({
                  symbol: quote?.symbol || asset.symbol,
                  name: displayName,
                  category: asset.category,
                  price: quote?.price,
                })
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-surface-950 transition-colors"
            >
              <Briefcase className="w-3.5 h-3.5" />
              <span>Portföye Ekle</span>
            </button>

            <button
              onClick={() => {
                loadQuoteAndNews(true);
                loadHistory(range, true);
              }}
              className="p-2 rounded-xl bg-surface-850 hover:bg-surface-800 border border-white/[0.07] text-slate-300 transition-colors"
              title="Yenile"
            >
              <RefreshCw className={`w-4 h-4 ${quoteLoading ? 'animate-spin text-emerald-400' : ''}`} />
            </button>
          </div>
        </div>

        {/* Live Price Row */}
        <div className="mt-5 flex flex-wrap items-baseline gap-4">
          {quoteLoading && !quote ? (
            <div className="h-10 w-44 rounded-lg bg-white/[0.05] animate-pulse" />
          ) : quoteError && !quote ? (
            <div className="text-sm text-rose-400">{quoteError}</div>
          ) : quote ? (
            <>
              <span className="text-4xl font-bold tracking-tight text-white tabular-nums">
                {formatCurrency(quote.price, quote.currency)}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-semibold tabular-nums ${
                  dailyUp
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : 'bg-rose-500/15 text-rose-400'
                }`}
              >
                {dailyUp ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
                <span>{formatSignedCurrency(quote.change_amount, quote.currency)}</span>
                <span>({formatPercent(quote.change_percent)})</span>
              </span>
            </>
          ) : null}
        </div>
      </div>

      {/* Interactive Price History Chart */}
      <div className="rounded-2xl bg-surface-900 border border-white/[0.06] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <h3 className="text-sm font-semibold text-white">Fiyat Geçmişi</h3>
            {history && history.points.length > 0 && (
              <span
                className={`text-xs font-semibold tabular-nums px-2 py-0.5 rounded-md ${
                  periodPositive
                    ? 'bg-emerald-500/12 text-emerald-400'
                    : 'bg-rose-500/12 text-rose-400'
                }`}
              >
                Dönem: {formatPercent(history.period_change_percent)}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 bg-surface-850 p-1 rounded-xl border border-white/[0.05]">
            {RANGES.map((r) => (
              <button
                key={r.key}
                onClick={() => setRange(r.key)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                  range === r.key
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    : 'text-slate-400 hover:text-slate-100 border border-transparent'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        <div className="h-72 w-full">
          {historyLoading ? (
            <div className="h-full flex items-center justify-center text-slate-400 gap-2 text-sm">
              <Loader2 className="w-5 h-5 animate-spin text-emerald-400" />
              <span>Grafik verisi yükleniyor...</span>
            </div>
          ) : history && history.points.length > 1 ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={history.points} margin={{ top: 10, right: 12, left: 4, bottom: 0 }}>
                <defs>
                  <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={chartColor} stopOpacity={0.32} />
                    <stop offset="95%" stopColor={chartColor} stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#94A3B8', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={28}
                />
                <YAxis
                  domain={['auto', 'auto']}
                  tick={{ fill: '#94A3B8', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={68}
                  tickFormatter={(v) => formatCurrency(Number(v), currency)}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#141C2E',
                    border: '1px solid rgba(255,255,255,0.1)',
                    borderRadius: '12px',
                    fontSize: '12px',
                    color: '#F8FAFC',
                  }}
                  labelStyle={{ color: '#94A3B8', marginBottom: '4px' }}
                  formatter={(value: number) => [formatCurrency(value, currency), 'Fiyat']}
                />
                <Area
                  type="monotone"
                  dataKey="price"
                  stroke={chartColor}
                  strokeWidth={2.2}
                  fill={`url(#${gradientId})`}
                  activeDot={{ r: 4.5, strokeWidth: 2, stroke: '#090D16', fill: chartColor }}
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full flex items-center justify-center text-sm text-slate-400">
              Bu zaman aralığı için geçmiş veri bulunamadı.
            </div>
          )}
        </div>

        {history && history.points.length > 0 && (
          <div className="mt-3 pt-3 border-t border-white/[0.05] flex flex-wrap items-center justify-between gap-4 text-xs text-slate-400">
            <div className="flex items-center gap-4 tabular-nums">
              <span>
                En Düşük:{' '}
                <strong className="text-slate-200">{formatCurrency(history.min_price, currency)}</strong>
              </span>
              <span>
                En Yüksek:{' '}
                <strong className="text-slate-200">{formatCurrency(history.max_price, currency)}</strong>
              </span>
            </div>
            {history.is_cached && (
              <span className="text-amber-300/80">
                Önbellek grafiği • {formatTimeShort(history.updated_at)}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Automatic News Feed */}
      <div className="rounded-2xl bg-surface-900 border border-white/[0.06] p-5">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <Newspaper className="w-4 h-4 text-emerald-400" />
            <h3 className="text-base font-semibold text-white">
              {displaySym} ile İlgili Güncel Haberler
            </h3>
          </div>
          <span className="text-xs text-slate-400">
            Uygulama içinde okumak için habere tıklayın
          </span>
        </div>

        {newsLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-20 rounded-xl bg-surface-850/80 animate-pulse border border-white/[0.04]"
              />
            ))}
          </div>
        ) : news && news.items.length > 0 ? (
          <div className="space-y-2.5">
            {news.items.map((item) => (
              <button
                key={item.id}
                onClick={() => onOpenArticle(item)}
                className="w-full text-left p-4 rounded-xl bg-surface-850/75 hover:bg-surface-800 border border-white/[0.05] hover:border-emerald-500/30 transition-all group"
              >
                <div className="flex items-center justify-between gap-3 text-[11px] text-slate-400 mb-1.5">
                  <span className="font-medium text-emerald-300/90">{item.source}</span>
                  <span>{item.published_label}</span>
                </div>
                <h4 className="text-sm font-semibold text-slate-100 group-hover:text-white leading-snug">
                  {item.title}
                </h4>
                {item.summary && (
                  <p className="text-xs text-slate-400 mt-1.5 line-clamp-2 leading-relaxed">
                    {item.summary}
                  </p>
                )}
              </button>
            ))}
          </div>
        ) : (
          <div className="py-10 text-center text-sm text-slate-400">
            Bu varlık için güncel haber bulunamadı.
          </div>
        )}
      </div>
    </div>
  );
};
