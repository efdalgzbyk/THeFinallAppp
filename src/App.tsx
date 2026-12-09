import React, { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { api } from './lib/api';
import {
  AiBriefingReport,
  AiSettingsResponse,
  FxSummaryResponse,
  InvestorProfileComputed,
  NavTab,
  NewsItem,
  PortfolioItemValuation,
  PortfolioSummary,
  SalesSummaryResponse,
  SaleTransactionItem,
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
import { AiAnalystView } from './components/AiAnalystView';
import { AiSettingsModal } from './components/AiSettingsModal';
import { AssetFormModal, AssetFormPrefill } from './components/AssetFormModal';
import { SellAssetModal } from './components/SellAssetModal';
import { SaleTodayModal } from './components/SaleTodayModal';
import { NewsReaderDrawer } from './components/NewsReaderDrawer';
import { WatchlistModal } from './components/WatchlistModal';
import { WidgetView } from './components/WidgetView';

const ACTIVE_LIST_STORAGE_KEY = 'finpulse_active_watchlist_id';

export default function App() {
  if (window.location.hash === '#widget') {
    return <WidgetView />;
  }

  return <MainApp />;
}

function MainApp() {
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [backendOnline, setBackendOnline] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [fx, setFx] = useState<FxSummaryResponse | null>(null);
  const [portfolio, setPortfolio] = useState<PortfolioSummary | null>(null);
  const [sales, setSales] = useState<SalesSummaryResponse | null>(null);

  // Sell & Today's Value Modals
  const [sellModalOpen, setSellModalOpen] = useState(false);
  const [sellingHolding, setSellingHolding] = useState<PortfolioItemValuation | null>(null);
  const [inspectingSale, setInspectingSale] = useState<SaleTransactionItem | null>(null);

  // AI Analyst State
  const [aiSettings, setAiSettings] = useState<AiSettingsResponse | null>(null);
  const [investorProfile, setInvestorProfile] = useState<InvestorProfileComputed | null>(null);
  const [aiBriefing, setAiBriefing] = useState<AiBriefingReport | null>(null);
  const [aiBriefingLoading, setAiBriefingLoading] = useState(false);
  const [aiSettingsModalOpen, setAiSettingsModalOpen] = useState(false);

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

  const loadWatchlistItems = useCallback(
    async (listId: number, forceRefresh = false, cacheOnly = false) => {
      if (!cacheOnly) setWatchlistLoading(true);
      try {
        const items = await api.getWatchlist(listId, forceRefresh, cacheOnly);
        setWatchlist(items);
        return items;
      } finally {
        if (!cacheOnly) setWatchlistLoading(false);
      }
    },
    [],
  );

  const loadAiData = useCallback(async (forceGenerate = false) => {
    setAiBriefingLoading(true);
    try {
      const [settingsRes, profileRes] = await Promise.all([
        api.getAiSettings(),
        api.getInvestorProfile(),
      ]);
      setAiSettings(settingsRes);
      setInvestorProfile(profileRes);

      const briefingRes = forceGenerate
        ? await api.generateAiBriefing(true)
        : await api.getAiBriefing();
      setAiBriefing(briefingRes);
    } catch {
      /* non-fatal */
    } finally {
      setAiBriefingLoading(false);
    }
  }, []);

  const loadAll = useCallback(
    async (forceRefresh = false, preferredListId?: number | null, fastBoot = false) => {
      if (forceRefresh) setIsRefreshing(true);
      try {
        await api.health();
        setBackendOnline(true);

        const [fxData, portfolioData, groupsData, salesData] = await Promise.all([
          api.getFx(forceRefresh, fastBoot),
          api.getPortfolioSummary(forceRefresh, fastBoot),
          api.getWatchlistGroups(),
          api.getSales(),
        ]);

        setFx(fxData);
        setPortfolio(portfolioData);
        setWatchlists(groupsData);
        setSales(salesData);

        const candidateId = preferredListId ?? activeWatchlistId;
        const resolvedId =
          groupsData.find((g) => g.id === candidateId)?.id ?? groupsData[0]?.id ?? null;

        setActiveWatchlistId(resolvedId);
        if (resolvedId !== null) {
          localStorage.setItem(ACTIVE_LIST_STORAGE_KEY, String(resolvedId));
          const items = await loadWatchlistItems(resolvedId, forceRefresh, fastBoot);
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

        setInitialLoading(false);

        if (fastBoot) {
          // Immediately refresh live market prices & AI briefing in background without blocking UI!
          void loadAll(false, resolvedId, false);
        } else {
          loadAiData(false);
        }
      } catch {
        setBackendOnline(false);
      } finally {
        if (!fastBoot) {
          setIsRefreshing(false);
        }
      }
    },
    [activeWatchlistId, loadWatchlistItems, loadAiData],
  );

  useEffect(() => {
    loadAll(false, null, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (backendOnline) return;
    // Fast 250ms retry while backend boots in parallel with window creation
    const retry = setInterval(() => {
      loadAll(false, null, true);
    }, 250);
    return () => clearInterval(retry);
  }, [backendOnline, loadAll]);

  useEffect(() => {
    if (!backendOnline) return;
    const timer = setInterval(() => {
      loadAll(false);
    }, 180_000);
    return () => clearInterval(timer);
  }, [backendOnline, loadAll]);

  // Listen for asset clicks forwarded from the floating Desktop Widget
  useEffect(() => {
    if (!window.electronAPI?.onFocusAsset) return;
    return window.electronAPI.onFocusAsset((asset) => {
      setSelectedAsset({
        symbol: asset.symbol,
        display_symbol: asset.display_symbol,
        name: asset.name,
        category: asset.category as SelectedAssetRef['category'],
      });
      setActiveTab('markets');
    });
  }, []);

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
    // Track user interest for AI investor profiling
    api.trackActivity({
      event_type: 'view_asset',
      symbol: asset.symbol,
      category: asset.category,
      detail: { name: asset.name || '' },
    });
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

  const handleBulkRemoveWatchlist = async (symbols: string[], listId: number) => {
    await api.bulkDeleteWatchlistItems(listId, symbols);
    const groups = await api.getWatchlistGroups();
    setWatchlists(groups);
    if (listId === activeWatchlistId) {
      await loadWatchlistItems(listId, false, true);
    }
  };

  const handleClearWatchlist = async (listId: number) => {
    await api.clearWatchlistItems(listId);
    const groups = await api.getWatchlistGroups();
    setWatchlists(groups);
    if (listId === activeWatchlistId) {
      setWatchlist([]);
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
    const updated = await api.getPortfolioSummary(false, true);
    setPortfolio(updated);
    api.getInvestorProfile().then(setInvestorProfile).catch(() => undefined);
  };

  const handleBulkDeletePortfolio = async (ids: number[]) => {
    await api.bulkDeletePortfolioItems(ids);
    const updated = await api.getPortfolioSummary(false, true);
    setPortfolio(updated);
    api.getInvestorProfile().then(setInvestorProfile).catch(() => undefined);
  };

  const handleClearPortfolio = async () => {
    await api.clearPortfolio();
    const updated = await api.getPortfolioSummary(false, true);
    setPortfolio(updated);
    api.getInvestorProfile().then(setInvestorProfile).catch(() => undefined);
  };

  const refreshPortfolioAndSales = async () => {
    const [updatedPf, updatedSales] = await Promise.all([
      api.getPortfolioSummary(false, true),
      api.getSales(),
    ]);
    setPortfolio(updatedPf);
    setSales(updatedSales);
    api.getInvestorProfile().then(setInvestorProfile).catch(() => undefined);
  };

  const handleDeleteSale = async (id: number) => {
    await api.deleteSale(id);
    await refreshPortfolioAndSales();
  };

  const handleBulkDeleteSales = async (ids: number[]) => {
    await api.bulkDeleteSales(ids);
    await refreshPortfolioAndSales();
  };

  const handleClearAllSales = async () => {
    await api.clearAllSales();
    await refreshPortfolioAndSales();
  };

  const openSellHoldingModal = (item: PortfolioItemValuation) => {
    setSellingHolding(item);
    setSellModalOpen(true);
  };

  const openHistoricalSaleModal = () => {
    setSellingHolding(null);
    setSellModalOpen(true);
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
                    briefing={aiBriefing}
                    briefingLoading={aiBriefingLoading}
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
                    onGoAi={() => setActiveTab('ai')}
                    onRefreshBriefing={() => loadAiData(true)}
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
                    onSelectAsset={(asset) => {
                      setSelectedAsset(asset);
                      api.trackActivity({
                        event_type: 'view_asset',
                        symbol: asset.symbol,
                        category: asset.category,
                        detail: { name: asset.name || '' },
                      });
                    }}
                    onAddWatchlist={handleAddWatchlist}
                    onRemoveWatchlist={handleRemoveWatchlist}
                    onBulkRemoveWatchlist={handleBulkRemoveWatchlist}
                    onClearWatchlist={handleClearWatchlist}
                    onToggleInWatchlist={handleToggleInWatchlist}
                    onAddToPortfolio={(prefill) => openCreateModal(prefill)}
                    onOpenArticle={(item) => setActiveNewsItem(item)}
                  />
                )}

                {activeTab === 'portfolio' && (
                  <PortfolioView
                    portfolio={portfolio}
                    sales={sales}
                    onAdd={() => openCreateModal()}
                    onEdit={openEditModal}
                    onSellHolding={openSellHoldingModal}
                    onAddHistoricalSale={openHistoricalSaleModal}
                    onInspectSaleToday={(s) => setInspectingSale(s)}
                    onDelete={handleDeletePortfolio}
                    onBulkDelete={handleBulkDeletePortfolio}
                    onClearAll={handleClearPortfolio}
                    onDeleteSale={handleDeleteSale}
                    onBulkDeleteSales={handleBulkDeleteSales}
                    onClearAllSales={handleClearAllSales}
                    onSelectAsset={handleSelectAsset}
                  />
                )}

                {activeTab === 'ai' && (
                  <AiAnalystView
                    briefing={aiBriefing}
                    briefingLoading={aiBriefingLoading}
                    aiSettings={aiSettings}
                    profile={investorProfile}
                    onGenerateBriefing={() => loadAiData(true)}
                    onOpenSettings={() => setAiSettingsModalOpen(true)}
                    onProfileUpdated={(updated) => setInvestorProfile(updated)}
                    onSelectAsset={handleSelectAsset}
                    onAddWatchlist={async (sym, cat) => {
                      await handleAddWatchlist(sym, cat);
                    }}
                    onOpenArticle={(item) => setActiveNewsItem(item)}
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
          api.getInvestorProfile().then(setInvestorProfile).catch(() => undefined);
        }}
      />

      {/* Sell Active Holding or Record Historical Past Sale Modal */}
      <SellAssetModal
        open={sellModalOpen}
        holding={sellingHolding}
        currentUsdTry={fx?.usd_try.price ?? portfolio?.usd_try_rate ?? 35.4}
        currentGramGoldTry={fx?.gram_gold_try.price ?? portfolio?.gram_gold_try ?? 3045}
        onClose={() => setSellModalOpen(false)}
        onSold={refreshPortfolioAndSales}
      />

      {/* Historical Sale Today's Purchasing Power & Opportunity Cost Modal */}
      <SaleTodayModal
        sale={inspectingSale}
        onClose={() => setInspectingSale(null)}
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

      {/* Multi-Provider AI Settings Modal */}
      <AiSettingsModal
        open={aiSettingsModalOpen}
        settings={aiSettings}
        onClose={() => setAiSettingsModalOpen(false)}
        onSaved={(updated) => setAiSettings(updated)}
      />

      {/* Slide-over In-App News Reader */}
      <NewsReaderDrawer
        newsItem={activeNewsItem}
        onClose={() => setActiveNewsItem(null)}
      />
    </div>
  );
}
