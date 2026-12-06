import React, { useEffect, useRef, useState } from 'react';
import { Clock, Coins, DollarSign, PictureInPicture2, Search, TrendingDown, TrendingUp, X } from 'lucide-react';
import { api } from '../lib/api';
import { categoryBadgeClass, categoryLabel, formatCurrency, formatPercent, formatTimeShort } from '../lib/format';
import { AssetCategory, FxSummaryResponse, SearchResultItem, SelectedAssetRef } from '../types/finance';

interface TopBarProps {
  fx: FxSummaryResponse | null;
  onSelectAsset: (asset: SelectedAssetRef) => void;
}

export const TopBar: React.FC<TopBarProps> = ({ fx, onSelectAsset }) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      if (!open && !query.trim()) return;
      try {
        const res = await api.searchAssets(query.trim());
        if (active) setResults(res);
      } catch {
        if (active) setResults([]);
      }
    }, 150);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, open]);

  const handleChoose = (item: SearchResultItem) => {
    setOpen(false);
    setQuery('');
    onSelectAsset({
      symbol: item.symbol,
      display_symbol: item.display_symbol,
      name: item.name,
      category: item.category,
    });
  };

  const handleCustomOpen = (category: AssetCategory) => {
    const raw = query.trim().toUpperCase();
    if (!raw) return;
    setOpen(false);
    setQuery('');
    const symbol = category === 'BIST' && !raw.endsWith('.IS') ? `${raw}.IS` : raw;
    onSelectAsset({
      symbol,
      display_symbol: raw.replace('.IS', ''),
      category,
    });
  };

  const renderTickerChip = (
    icon: React.ReactNode,
    label: string,
    price?: number,
    changePct?: number,
    isCached?: boolean,
    updatedAt?: string,
    decimals = 2,
  ) => {
    const isUp = (changePct ?? 0) >= 0;
    return (
      <div
        className="flex items-center gap-2.5 px-3.5 py-1.5 rounded-xl bg-surface-850 border border-white/[0.06]"
        title={isCached ? `Önbellek • Son güncelleme: ${formatTimeShort(updatedAt)}` : `Son güncelleme: ${formatTimeShort(updatedAt)}`}
      >
        <div className="w-7 h-7 rounded-lg bg-white/[0.04] flex items-center justify-center text-slate-300">
          {icon}
        </div>
        <div className="leading-tight">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <span>{label}</span>
            {isCached && <Clock className="w-3 h-3 text-amber-400" />}
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold tabular-nums text-white">
              {price !== undefined ? formatCurrency(price, 'TRY', decimals) : '—'}
            </span>
            {changePct !== undefined && (
              <span
                className={`inline-flex items-center gap-0.5 text-[11px] font-medium tabular-nums ${
                  isUp ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {isUp ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                {formatPercent(changePct)}
              </span>
            )}
          </div>
        </div>
      </div>
    );
  };

  const trimmed = query.trim().toUpperCase();

  return (
    <header className="h-16 shrink-0 bg-surface-900/90 backdrop-blur border-b border-white/[0.06] px-6 flex items-center justify-between gap-4 z-30">
      {/* Live Market Tickers */}
      <div className="flex items-center gap-3">
        {renderTickerChip(
          <DollarSign className="w-4 h-4 text-emerald-400" />,
          'Dolar / TL',
          fx?.usd_try.price,
          fx?.usd_try.change_percent,
          fx?.usd_try.is_cached,
          fx?.usd_try.updated_at,
          2,
        )}
        {renderTickerChip(
          <Coins className="w-4 h-4 text-amber-400" />,
          'Gram Altın',
          fx?.gram_gold_try.price,
          fx?.gram_gold_try.change_percent,
          fx?.gram_gold_try.is_cached,
          fx?.gram_gold_try.updated_at,
          0,
        )}
      </div>

      {/* Global Search Bar & Desktop Widget Trigger */}
      <div className="flex items-center gap-3 flex-1 justify-end">
        <div ref={containerRef} className="relative w-full max-w-md">
        <div className="relative flex items-center">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
          <input
            type="text"
            value={query}
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            placeholder="Hisse veya TEFAS fonu ara (TUPRS, NVDA, MAC, AFT...)"
            className="w-full bg-surface-850 border border-white/[0.08] focus:border-emerald-500/50 focus:ring-2 focus:ring-emerald-500/15 rounded-xl pl-10 pr-9 py-2 text-sm text-slate-100 placeholder:text-slate-500 outline-none transition-all"
          />
          {query && (
            <button
              onClick={() => setQuery('')}
              className="absolute right-2.5 p-1 text-slate-400 hover:text-slate-200"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {open && (
          <div className="absolute right-0 left-0 mt-2 bg-surface-850 border border-white/[0.09] rounded-2xl shadow-2xl shadow-black/50 overflow-hidden z-50">
            <div className="max-h-72 overflow-y-auto divide-y divide-white/[0.04]">
              {results.map((item) => (
                <button
                  key={`${item.category}-${item.symbol}`}
                  onClick={() => handleChoose(item)}
                  className="w-full px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-white/[0.04] text-left transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-white">
                        {item.display_symbol}
                      </span>
                      <span
                        className={`text-[10px] font-medium px-2 py-0.5 rounded-full border ${categoryBadgeClass(
                          item.category,
                        )}`}
                      >
                        {categoryLabel(item.category)}
                      </span>
                    </div>
                    <div className="text-xs text-slate-400 truncate mt-0.5">{item.name}</div>
                  </div>
                  <span className="text-[11px] text-slate-500 shrink-0">{item.currency}</span>
                </button>
              ))}

              {results.length === 0 && !trimmed && (
                <div className="px-4 py-4 text-xs text-slate-400 text-center">
                  BIST, ABD veya TEFAS kodu yazarak arama yapın.
                </div>
              )}
            </div>

            {trimmed && (
              <div className="p-2.5 bg-surface-900/90 border-t border-white/[0.06]">
                <div className="text-[11px] text-slate-400 mb-2 px-1">
                  &ldquo;{trimmed}&rdquo; sembolünü doğrudan aç:
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleCustomOpen('BIST')}
                    className="flex-1 text-xs py-1.5 px-2.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/25 transition-colors"
                  >
                    BIST ({trimmed.replace('.IS', '')}.IS)
                  </button>
                  <button
                    onClick={() => handleCustomOpen('US')}
                    className="flex-1 text-xs py-1.5 px-2.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-500/25 transition-colors"
                  >
                    ABD ({trimmed.replace('.IS', '')})
                  </button>
                  <button
                    onClick={() => handleCustomOpen('TEFAS')}
                    className="flex-1 text-xs py-1.5 px-2.5 rounded-lg bg-violet-500/15 hover:bg-violet-500/25 text-violet-300 border border-violet-500/25 transition-colors"
                  >
                    TEFAS ({trimmed.replace('.IS', '')})
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
        </div>

        <button
          onClick={() => window.electronAPI?.toggleWidget()}
          className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-surface-850 hover:bg-surface-800 border border-white/[0.08] hover:border-emerald-500/35 text-xs font-medium text-slate-200 transition-colors"
          title="Masaüstü Mini Widget'ı Aç / Kapat"
        >
          <PictureInPicture2 className="w-4 h-4 text-emerald-400" />
          <span className="hidden md:inline">Widget</span>
        </button>
      </div>
    </header>
  );
};
