import React, { useEffect, useMemo, useState } from 'react';
import { CheckSquare, FolderPlus, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { categoryBadgeClass, formatCurrency, formatPercent } from '../lib/format';
import {
  NewsItem,
  SelectedAssetRef,
  WatchlistCategory,
  WatchlistGroup,
  WatchlistItem,
} from '../types/finance';
import { AssetDetailPanel } from './AssetDetailPanel';

interface MarketsViewProps {
  watchlists: WatchlistGroup[];
  activeWatchlistId: number | null;
  watchlist: WatchlistItem[];
  watchlistLoading: boolean;
  selectedAsset: SelectedAssetRef | null;
  onSelectWatchlist: (listId: number) => void;
  onOpenCreateWatchlist: () => void;
  onOpenEditWatchlist: (list: WatchlistGroup) => void;
  onSelectAsset: (asset: SelectedAssetRef) => void;
  onAddWatchlist: (symbol: string, category: WatchlistCategory, listId?: number) => Promise<void>;
  onRemoveWatchlist: (symbol: string, listId?: number) => Promise<void>;
  onBulkRemoveWatchlist: (symbols: string[], listId: number) => Promise<void>;
  onClearWatchlist: (listId: number) => Promise<void>;
  onToggleInWatchlist: (
    listId: number,
    asset: { symbol: string; name: string; category: WatchlistCategory },
    currentlyInList: boolean,
  ) => Promise<void>;
  onAddToPortfolio: (prefill: {
    symbol: string;
    name: string;
    category: SelectedAssetRef['category'];
    price?: number;
  }) => void;
  onOpenArticle: (item: NewsItem) => void;
}

export const MarketsView: React.FC<MarketsViewProps> = ({
  watchlists,
  activeWatchlistId,
  watchlist,
  watchlistLoading,
  selectedAsset,
  onSelectWatchlist,
  onOpenCreateWatchlist,
  onOpenEditWatchlist,
  onSelectAsset,
  onAddWatchlist,
  onRemoveWatchlist,
  onBulkRemoveWatchlist,
  onClearWatchlist,
  onToggleInWatchlist,
  onAddToPortfolio,
  onOpenArticle,
}) => {
  const [filter, setFilter] = useState<'ALL' | WatchlistCategory>('ALL');
  const [showAdd, setShowAdd] = useState(false);
  const [newSymbol, setNewSymbol] = useState('');
  const [newCategory, setNewCategory] = useState<WatchlistCategory>('BIST');
  const [adding, setAdding] = useState(false);

  const [selectMode, setSelectMode] = useState(false);
  const [selectedSymbols, setSelectedSymbols] = useState<string[]>([]);
  const [confirmClearList, setConfirmClearList] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);

  useEffect(() => {
    setSelectMode(false);
    setSelectedSymbols([]);
    setConfirmClearList(false);
  }, [activeWatchlistId]);

  const activeList = useMemo(
    () => watchlists.find((w) => w.id === activeWatchlistId) || watchlists[0] || null,
    [watchlists, activeWatchlistId],
  );

  const filtered = useMemo(() => {
    if (filter === 'ALL') return watchlist;
    return watchlist.filter((w) => w.category === filter);
  }, [watchlist, filter]);

  const activeAsset: SelectedAssetRef | null =
    selectedAsset ||
    (watchlist[0]
      ? {
          symbol: watchlist[0].symbol,
          display_symbol: watchlist[0].display_symbol,
          name: watchlist[0].name,
          category: watchlist[0].category,
        }
      : null);

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSymbol.trim()) return;
    setAdding(true);
    try {
      await onAddWatchlist(newSymbol.trim().toUpperCase(), newCategory, activeList?.id);
      setNewSymbol('');
      setShowAdd(false);
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left Asset List */}
      <aside className="lg:col-span-4 rounded-2xl bg-surface-900 border border-white/[0.06] overflow-hidden flex flex-col">
        <div className="p-4 border-b border-white/[0.06] space-y-3">
          {/* Header + Actions */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-base font-semibold text-white truncate">Takip Listeleri</h2>
              {activeList && (
                <button
                  onClick={() => onOpenEditWatchlist(activeList)}
                  className="p-1 rounded-lg text-slate-500 hover:text-slate-200 hover:bg-white/[0.06] transition-colors shrink-0"
                  title="Seçili listeyi düzenle veya sil"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                onClick={onOpenCreateWatchlist}
                className="p-1.5 rounded-lg bg-surface-850 hover:bg-surface-800 text-slate-300 border border-white/[0.07] transition-colors"
                title="Yeni takip listesi oluştur"
              >
                <FolderPlus className="w-3.5 h-3.5 text-emerald-400" />
              </button>
              <button
                onClick={() => setShowAdd((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/25 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Sembol</span>
              </button>
            </div>
          </div>

          {/* Watchlist Pills */}
          <div className="flex flex-wrap gap-1.5">
            {watchlists.map((list) => {
              const selected = list.id === activeList?.id;
              return (
                <button
                  key={list.id}
                  onClick={() => onSelectWatchlist(list.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-all ${
                    selected
                      ? 'bg-surface-800 text-white border-white/15 shadow-sm'
                      : 'bg-surface-850/70 text-slate-400 border-white/[0.05] hover:text-slate-200'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: list.color || '#10B981' }}
                  />
                  <span className="truncate max-w-[115px]">{list.name}</span>
                  <span className="text-[10px] text-slate-400 tabular-nums">
                    {list.item_count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Quick Add Symbol to Active List */}
          {showAdd && (
            <form
              onSubmit={handleQuickAdd}
              className="p-3 rounded-xl bg-surface-850 border border-white/[0.07] space-y-2.5"
            >
              <div className="text-[11px] text-slate-400">
                <strong className="text-slate-200">{activeList?.name}</strong> listesine ekle:
              </div>
              <div className="flex gap-1.5">
                {(['BIST', 'US', 'TEFAS'] as const).map((cat) => (
                  <button
                    type="button"
                    key={cat}
                    onClick={() => setNewCategory(cat)}
                    className={`flex-1 py-1 text-xs font-medium rounded-lg border transition-colors ${
                      newCategory === cat
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                        : 'bg-surface-900 text-slate-400 border-white/[0.06]'
                    }`}
                  >
                    {cat === 'US' ? 'ABD' : cat}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newSymbol}
                  onChange={(e) => setNewSymbol(e.target.value)}
                  placeholder={
                    newCategory === 'BIST'
                      ? 'Örn: EREGL'
                      : newCategory === 'US'
                      ? 'Örn: MSFT'
                      : 'Örn: IIH'
                  }
                  className="flex-1 bg-surface-900 border border-white/[0.08] rounded-lg px-3 py-1.5 text-xs text-white placeholder:text-slate-500 outline-none focus:border-emerald-500/50"
                />
                <button
                  type="submit"
                  disabled={adding || !newSymbol.trim()}
                  className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-surface-950 font-semibold text-xs disabled:opacity-50"
                >
                  {adding ? '...' : 'Ekle'}
                </button>
              </div>
            </form>
          )}

          {/* Category Sub-filter + Bulk Actions */}
          <div className="flex items-center gap-1.5">
            <div className="flex-1 flex items-center gap-1 bg-surface-850 p-1 rounded-xl border border-white/[0.05]">
              {(['ALL', 'BIST', 'US', 'TEFAS'] as const).map((cat) => (
                <button
                  key={cat}
                  onClick={() => setFilter(cat)}
                  className={`flex-1 py-1 rounded-lg text-xs font-medium transition-colors ${
                    filter === cat
                      ? 'bg-surface-700 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {cat === 'ALL' ? 'Tümü' : cat === 'US' ? 'ABD' : cat}
                </button>
              ))}
            </div>

            {watchlist.length > 0 && activeList && (
              <>
                <button
                  onClick={() => {
                    setConfirmClearList(false);
                    setSelectMode((v) => !v);
                    setSelectedSymbols([]);
                  }}
                  className={`p-1.5 rounded-lg border transition-colors ${
                    selectMode
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/35'
                      : 'bg-surface-850 text-slate-400 hover:text-white border-white/[0.06]'
                  }`}
                  title="Çoklu seçimle sil"
                >
                  <CheckSquare className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => {
                    setSelectMode(false);
                    setSelectedSymbols([]);
                    setConfirmClearList((v) => !v);
                  }}
                  className={`p-1.5 rounded-lg border transition-colors ${
                    confirmClearList
                      ? 'bg-rose-500/20 text-rose-300 border-rose-500/35'
                      : 'bg-surface-850 text-slate-400 hover:text-rose-400 border-white/[0.06]'
                  }`}
                  title="Bu listedeki tüm hisseleri tek seferde temizle"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>

          {/* One-Shot Clear Active Watchlist Confirmation */}
          {confirmClearList && activeList && (
            <div className="p-2.5 rounded-xl bg-rose-500/12 border border-rose-500/30 flex items-center justify-between gap-2 text-xs">
              <span className="text-rose-200">
                <strong>{activeList.name}</strong> içindeki {watchlist.length} sembol silinsin mi?
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  disabled={bulkBusy}
                  onClick={async () => {
                    setBulkBusy(true);
                    try {
                      await onClearWatchlist(activeList.id);
                      setConfirmClearList(false);
                    } finally {
                      setBulkBusy(false);
                    }
                  }}
                  className="px-2.5 py-1 rounded-lg bg-rose-500 hover:bg-rose-400 text-white font-semibold disabled:opacity-50"
                >
                  Temizle
                </button>
                <button
                  onClick={() => setConfirmClearList(false)}
                  className="px-2 py-1 rounded-lg bg-surface-850 text-slate-300"
                >
                  İptal
                </button>
              </div>
            </div>
          )}

          {/* Multi-Select Action Bar */}
          {selectMode && activeList && (
            <div className="p-2.5 rounded-xl bg-surface-850 border border-white/[0.08] flex items-center justify-between gap-2 text-xs">
              <button
                onClick={() => {
                  const allSyms = filtered.map((i) => i.symbol);
                  const allSelected =
                    allSyms.length > 0 && allSyms.every((s) => selectedSymbols.includes(s));
                  setSelectedSymbols(allSelected ? [] : allSyms);
                }}
                className="text-slate-300 hover:text-white font-medium"
              >
                {filtered.length > 0 && filtered.every((i) => selectedSymbols.includes(i.symbol))
                  ? 'Seçimi Kaldır'
                  : 'Tümünü Seç'}
              </button>

              <button
                disabled={bulkBusy || selectedSymbols.length === 0}
                onClick={async () => {
                  setBulkBusy(true);
                  try {
                    await onBulkRemoveWatchlist(selectedSymbols, activeList.id);
                    setSelectedSymbols([]);
                    setSelectMode(false);
                  } finally {
                    setBulkBusy(false);
                  }
                }}
                className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30 font-semibold disabled:opacity-40"
              >
                Seçilenleri Sil ({selectedSymbols.length})
              </button>
            </div>
          )}
        </div>

        {/* List Items */}
        <div className="divide-y divide-white/[0.04] max-h-[calc(100vh-300px)] overflow-y-auto">
          {watchlistLoading && filtered.length === 0 ? (
            <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-400">
              <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
              <span>Liste yükleniyor...</span>
            </div>
          ) : (
            filtered.map((item) => {
              const selected =
                activeAsset?.symbol.toUpperCase() === item.symbol.toUpperCase();
              const isChecked = selectedSymbols.includes(item.symbol);
              const isUp = item.change_percent >= 0;
              return (
                <div
                  key={`${item.list_id}-${item.symbol}`}
                  onClick={() => {
                    if (selectMode) {
                      setSelectedSymbols((prev) =>
                        prev.includes(item.symbol)
                          ? prev.filter((s) => s !== item.symbol)
                          : [...prev, item.symbol],
                      );
                      return;
                    }
                    onSelectAsset({
                      symbol: item.symbol,
                      display_symbol: item.display_symbol,
                      name: item.name,
                      category: item.category,
                    });
                  }}
                  className={`px-4 py-3 flex items-center justify-between gap-3 cursor-pointer transition-colors group ${
                    selectMode && isChecked
                      ? 'bg-rose-500/10 border-l-2 border-l-rose-400'
                      : selected
                      ? 'bg-emerald-500/10 border-l-2 border-l-emerald-400'
                      : 'hover:bg-white/[0.03] border-l-2 border-l-transparent'
                  }`}
                >
                  {selectMode && (
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => undefined}
                      className="w-3.5 h-3.5 rounded accent-rose-500 shrink-0 pointer-events-none"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-white">
                        {item.display_symbol}
                      </span>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded-full border ${categoryBadgeClass(
                          item.category,
                        )}`}
                      >
                        {item.category === 'US' ? 'ABD' : item.category}
                      </span>
                    </div>
                    <div className="text-xs text-slate-400 truncate mt-0.5">{item.name}</div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right">
                      <div className="text-sm font-semibold text-white tabular-nums">
                        {formatCurrency(item.price, item.currency)}
                      </div>
                      <div
                        className={`text-xs font-medium tabular-nums ${
                          isUp ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {formatPercent(item.change_percent)}
                      </div>
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveWatchlist(item.symbol, activeList?.id);
                      }}
                      className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-all"
                      title="Bu listeden çıkar"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}

          {!watchlistLoading && filtered.length === 0 && (
            <div className="py-10 px-4 text-center text-xs text-slate-400 space-y-2">
              <p>Bu listede henüz varlık yok.</p>
              <button
                onClick={() => setShowAdd(true)}
                className="text-emerald-400 hover:text-emerald-300 font-medium"
              >
                + İlk sembolü ekle
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Right Detail & News Column */}
      <div className="lg:col-span-8">
        {activeAsset ? (
          <AssetDetailPanel
            asset={activeAsset}
            watchlists={watchlists}
            onToggleInWatchlist={onToggleInWatchlist}
            onOpenCreateWatchlist={onOpenCreateWatchlist}
            onAddToPortfolio={onAddToPortfolio}
            onOpenArticle={onOpenArticle}
          />
        ) : (
          <div className="rounded-2xl bg-surface-900 border border-white/[0.06] p-12 text-center text-sm text-slate-400">
            Detay grafiği ve haberleri görmek için soldan bir varlık seçin veya üst çubuktan arama yapın.
          </div>
        )}
      </div>
    </div>
  );
};
