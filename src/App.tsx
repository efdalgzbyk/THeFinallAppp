import React, { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { api } from './lib/api';
import {
  FxSummaryResponse,
  NavTab,
  NewsItem,
  PortfolioItemValuation,
  PortfolioSummary,
  SelectedAssetRef,
  WatchlistCategory,
  WatchlistGroup,
  WatchlistItem,
} from './types/finance';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { DashboardView } from './components/DashboardView';
import { MarketsView } from './components/MarketsView';
import { PortfolioView } from './components/PortfolioView';
import { AssetFormModal, AssetFormPrefill } from './components/AssetFormModal';
import { NewsReaderDrawer } from './components/NewsReaderDrawer';
import { WatchlistModal } from './components/WatchlistModal';

const ACTIVE_LIST_STORAGE_KEY = 'finpulse_active_watchlist_id';

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [backendOnline, setBackendOnline] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [fx, setFx] = useState<FxSummaryResponse | null>(null);
  const [portfolio, setPortfolio] = useState<PortfolioSummary | null>(null);

  // Multiple watchlists state
  const [watchlists, setWatchlists] = useState<WatchlistGroup[]>([]);
  const [activeWatchlistId, setActiveWatchlistId] = useState<number | null>(() => {
    const saved = localStorage.getItem(ACTIVE_LIST_STORAGE_KEY);
    return saved ? Number(saved) : null;
  });
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>([]);
  const [watchlistLoading, setWatchlistLoading] = useState(false);

  const [selectedAsset, setSelectedAsset] = useState<SelectedAssetRef | null>(null);

  // News Slide-over Reader State
  const [activeNewsItem, setActiveNewsItem] = useState<NewsItem | null>(null);

  // Add/Edit Portfolio Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<PortfolioItemValuation | null>(null);
  const [formPrefill, setFormPrefill] = useState<AssetFormPrefill | null>(null);

  // Create/Edit Watchlist Modal State
  const [watchlistModalOpen, setWatchlistModalOpen] = useState(false);
  const [editingWatchlist, setEditingWatchlist] = useState<WatchlistGroup | null>(null);

  const loadWatchlistItems = useCallback(async (listId: number, forceRefresh = false) => {
    setWatchlistLoading(true);
    try {
      const items = await api.getWatchlist(listId, forceRefresh);
      setWatchlist(items);
      return items;
    } finally {
      setWatchlistLoading(false);
    }
  }, []);

  const loadAll = useCallback(
    async (forceRefresh = false, preferredListId?: number | null) => {
      if (forceRefresh) setIsRefreshing(true);
      try {
        await api.health();
        setBackendOnline(true);

        const [fxData, portfolioData, groupsData] = await Promise.all([
          api.getFx(forceRefresh),
          api.getPortfolioSummary(forceRefresh),
          api.getWatchlistGroups(),
        ]);

        setFx(fxData);
        setPortfolio(portfolioData);
        setWatchlists(groupsData);

        const candidateId = preferredListId ?? activeWatchlistId;
        const resolvedId =
          groupsData.find((g) => g.id === candidateId)?.id ?? groupsData[0]?.id ?? null;

        setActiveWatchlistId(resolvedId);
        if (resolvedId !== null) {
          localStorage.setItem(ACTIVE_LIST_STORAGE_KEY, String(resolvedId));
          const items = await loadWatchlistItems(resolvedId, forceRefresh);
          setSelectedAsset((prev) => {
            if (prev) return prev;
            if (items.length > 0) {
              return {
                symbol: items[0].symbol,
                display_symbol: items[0].display_symbol,
                name: items[0].name,
                category: items[0].category,
              };
            }
            return null;
          });
        }
      } catch {
        setBackendOnline(false);
      } finally {
        setInitialLoading(false);
        setIsRefreshing(false);
      }
    },
    [activeWatchlistId, loadWatchlistItems],
  );

  useEffect(() => {
    loadAll(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (backendOnline) return;
    const retry = setInterval(() => {
      loadAll(false);
    }, 2000);
    return () => clearInterval(retry);
  }, [backendOnline, loadAll]);

  useEffect(() => {
    if (!backendOnline) return;
    const timer = setInterval(() => {
      loadAll(false);
    }, 180_000);
    return () => clearInterval(timer);
  }, [backendOnline, loadAll]);

  const handleSelectWatchlist = async (listId: number) => {
    setActiveWatchlistId(listId);
    localStorage.setItem(ACTIVE_LIST_STORAGE_KEY, String(listId));
    await loadWatchlistItems(listId, false);
  };

  const handleCreateWatchlist = async (name: string, color: string) => {
    const created = await api.createWatchlistGroup({ name, color });
    const groups = await api.getWatchlistGroups();
    setWatchlists(groups);
    setActiveWatchlistId(created.id);
    localStorage.setItem(ACTIVE_LIST_STORAGE_KEY, String(created.id));
    setWatchlist([]);
  };

  const handleUpdateWatchlist = async (id: number, name: string, color: string) => {
    await api.updateWatchlistGroup(id, { name, color });
    const groups = await api.getWatchlistGroups();
    setWatchlists(groups);
  };

  const handleDeleteWatchlist = async (id: number) => {
    await api.deleteWatchlistGroup(id);
    const groups = await api.getWatchlistGroups();
    setWatchlists(groups);
    const nextId = groups[0]?.id ?? null;
    setActiveWatchlistId(nextId);
    if (nextId !== null) {
      localStorage.setItem(ACTIVE_LIST_STORAGE_KEY, String(nextId));
      await loadWatchlistItems(nextId, false);
    } else {
      setWatchlist([]);
    }
  };

  const handleSelectAsset = (asset: SelectedAssetRef) => {
    setSelectedAsset(asset);
    setActiveTab('markets');
  };

  const handleAddWatchlist = async (
    symbol: string,
    category: WatchlistCategory,
    listId?: number,
  ) => {
    const targetListId = listId ?? activeWatchlistId ?? watchlists[0]?.id;
    const added = await api.addWatchlist({ symbol, category, list_id: targetListId });
    const groups = await api.getWatchlistGroups();
    setWatchlists(groups);
    if (targetListId !== undefined && targetListId === activeWatchlistId) {
      await loadWatchlistItems(targetListId, false);
    }
    setSelectedAsset({
      symbol: added.symbol,
      display_symbol: added.display_symbol,
      name: added.name,
      category: added.category,
    });
  };

  const handleRemoveWatchlist = async (symbol: string, listId?: number) => {
    const targetListId = listId ?? activeWatchlistId ?? undefined;
    await api.removeWatchlist(symbol, targetListId);
    const groups = await api.getWatchlistGroups();
    setWatchlists(groups);
    if (targetListId !== undefined && targetListId === activeWatchlistId) {
      await loadWatchlistItems(targetListId, false);
    }
  };

  const handleToggleInWatchlist = async (
    listId: number,
    asset: { symbol: string; name: string; category: WatchlistCategory },
    currentlyInList: boolean,
  ) => {
    if (currentlyInList) {
      await api.removeWatchlist(asset.symbol, listId);
    } else {
      await api.addWatchlist({
        symbol: asset.symbol,
        name: asset.name,
        category: asset.category,
        list_id: listId,
      });
    }
    const groups = await api.getWatchlistGroups();
    setWatchlists(groups);
    if (listId === activeWatchlistId) {
      await loadWatchlistItems(listId, false);
    }
  };

  const handleDeletePortfolio = async (id: number) => {
    await api.deletePortfolioItem(id);
    const updated = await api.getPortfolioSummary(false);
    setPortfolio(updated);
  };

  const openCreateModal = (prefill?: AssetFormPrefill) => {
    setEditingItem(null);
    setFormPrefill(prefill || null);
    setModalOpen(true);
  };

  const openEditModal = (item: PortfolioItemValuation) => {
    setFormPrefill(null);
    setEditingItem(item);
    setModalOpen(true);
  };

  const openCreateWatchlistModal = () => {
    setEditingWatchlist(null);
    setWatchlistModalOpen(true);
  };

  const openEditWatchlistModal = (list: WatchlistGroup) => {
    setEditingWatchlist(list);
    setWatchlistModalOpen(true);
  };

  const hasCachedData = Boolean(
    portfolio?.has_cached_prices ||
      fx?.usd_try.is_cached ||
      fx?.gram_gold_try.is_cached ||
      watchlist.some((w) => w.is_cached),
  );

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-surface-950 text-slate-100">
      {/* Left Fixed Navigation */}
      <Sidebar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        backendOnline={backendOnline}
        lastUpdated={portfolio?.last_updated || fx?.usd_try.updated_at}
        hasCachedData={hasCachedData}
        isRefreshing={isRefreshing}
        onRefresh={() => loadAll(true)}
      />

      {/* Right Main Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <TopBar fx={fx} onSelectAsset={handleSelectAsset} />

        <main className="flex-1 overflow-y-auto px-6 py-6">
          <div className="max-w-7xl mx-auto">
            {!backendOnline && initialLoading ? (
              <div className="h-[70vh] flex flex-col items-center justify-center gap-3 text-slate-400">
                <Loader2 className="w-8 h-8 animate-spin text-emerald-400" />
                <div className="text-base font-medium text-slate-200">
                  FinPulse yerel veri servisi başlatılıyor...
                </div>
                <p className="text-xs text-slate-500">
                  Python FastAPI ve SQLite önbellek katmanı hazırlanıyor.
                </p>
              </div>
            ) : (
              <>
                {activeTab === 'dashboard' && (
                  <DashboardView
                    portfolio={portfolio}
                    watchlists={watchlists}
                    activeWatchlistId={activeWatchlistId}
                    watchlist={watchlist}
                    watchlistLoading={watchlistLoading}
                    loading={initialLoading}
                    onSelectWatchlist={handleSelectWatchlist}
                    onOpenCreateWatchlist={openCreateWatchlistModal}
                    onOpenEditWatchlist={openEditWatchlistModal}
                    onSelectAsset={handleSelectAsset}
                    onOpenAddPortfolio={() => openCreateModal()}
                    onGoPortfolio={() => setActiveTab('portfolio')}
                    onGoMarkets={() => setActiveTab('markets')}
                  />
                )}

                {activeTab === 'markets' && (
                  <MarketsView
                    watchlists={watchlists}
                    activeWatchlistId={activeWatchlistId}
                    watchlist={watchlist}
                    watchlistLoading={watchlistLoading}
                    selectedAsset={selectedAsset}
                    onSelectWatchlist={handleSelectWatchlist}
                    onOpenCreateWatchlist={openCreateWatchlistModal}
                    onOpenEditWatchlist={openEditWatchlistModal}
                    onSelectAsset={(asset) => setSelectedAsset(asset)}
                    onAddWatchlist={handleAddWatchlist}
                    onRemoveWatchlist={handleRemoveWatchlist}
                    onToggleInWatchlist={handleToggleInWatchlist}
                    onAddToPortfolio={(prefill) => openCreateModal(prefill)}
                    onOpenArticle={(item) => setActiveNewsItem(item)}
                  />
                )}

                {activeTab === 'portfolio' && (
                  <PortfolioView
                    portfolio={portfolio}
                    onAdd={() => openCreateModal()}
                    onEdit={openEditModal}
                    onDelete={handleDeletePortfolio}
                    onSelectAsset={handleSelectAsset}
                  />
                )}
              </>
            )}
          </div>
        </main>
      </div>

      {/* Add / Edit Portfolio Asset Modal */}
      <AssetFormModal
        open={modalOpen}
        editingItem={editingItem}
        prefill={formPrefill}
        onClose={() => setModalOpen(false)}
        onSaved={async () => {
          const updated = await api.getPortfolioSummary(false);
          setPortfolio(updated);
        }}
      />

      {/* Create / Edit Watchlist Group Modal */}
      <WatchlistModal
        open={watchlistModalOpen}
        editingList={editingWatchlist}
        canDelete={watchlists.length > 1}
        onClose={() => setWatchlistModalOpen(false)}
        onCreate={handleCreateWatchlist}
        onUpdate={handleUpdateWatchlist}
        onDelete={handleDeleteWatchlist}
      />

      {/* Slide-over In-App News Reader */}
      <NewsReaderDrawer
        newsItem={activeNewsItem}
        onClose={() => setActiveNewsItem(null)}
      />
    </div>
  );
}
