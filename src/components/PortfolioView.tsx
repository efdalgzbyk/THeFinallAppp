import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BadgeDollarSign,
  Calculator,
  Check,
  Clock,
  History,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  categoryBadgeClass,
  categoryLabel,
  formatCurrency,
  formatDateTimeTr,
  formatPercent,
  formatQuantity,
  formatSignedCurrency,
  formatTimeShort,
} from '../lib/format';
import {
  AssetCategory,
  PortfolioItemValuation,
  PortfolioSummary,
  SalesSummaryResponse,
  SaleTransactionItem,
  SelectedAssetRef,
} from '../types/finance';

interface PortfolioViewProps {
  portfolio: PortfolioSummary | null;
  sales: SalesSummaryResponse | null;
  onAdd: () => void;
  onEdit: (item: PortfolioItemValuation) => void;
  onSellHolding: (item: PortfolioItemValuation) => void;
  onAddHistoricalSale: () => void;
  onInspectSaleToday: (sale: SaleTransactionItem) => void;
  onDelete: (id: number) => Promise<void>;
  onBulkDelete: (ids: number[]) => Promise<void>;
  onClearAll: () => Promise<void>;
  onDeleteSale: (id: number) => Promise<void>;
  onBulkDeleteSales: (ids: number[]) => Promise<void>;
  onClearAllSales: () => Promise<void>;
  onSelectAsset: (asset: SelectedAssetRef) => void;
}

type SortField =
  | 'symbol'
  | 'category'
  | 'quantity'
  | 'avg_cost'
  | 'current_price'
  | 'current_value_try'
  | 'profit_loss_try'
  | 'profit_loss_percent';

type PortfolioTab = 'open' | 'sales';

export const PortfolioView: React.FC<PortfolioViewProps> = ({
  portfolio,
  sales,
  onAdd,
  onEdit,
  onSellHolding,
  onAddHistoricalSale,
  onInspectSaleToday,
  onDelete,
  onBulkDelete,
  onClearAll,
  onDeleteSale,
  onBulkDeleteSales,
  onClearAllSales,
  onSelectAsset,
}) => {
  const [subTab, setSubTab] = useState<PortfolioTab>('open');
  const [displayCurr, setDisplayCurr] = useState<'TRY' | 'USD'>('TRY');
  const [catFilter, setCatFilter] = useState<'ALL' | AssetCategory>('ALL');
  const [search, setSearch] = useState('');
  const [sortField, setSortField] = useState<SortField>('current_value_try');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  // Open holdings delete state
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);

  // Sales history delete/filter state
  const [saleSearch, setSaleSearch] = useState('');
  const [saleCatFilter, setSaleCatFilter] = useState<'ALL' | AssetCategory>('ALL');
  const [selectedSaleIds, setSelectedSaleIds] = useState<number[]>([]);
  const [confirmDeleteSaleId, setConfirmDeleteSaleId] = useState<number | null>(null);
  const [confirmClearSales, setConfirmClearSales] = useState(false);
  const [confirmBulkSales, setConfirmBulkSales] = useState(false);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'symbol' || field === 'category' ? 'asc' : 'desc');
    }
  };

  const rows = useMemo(() => {
    const items = portfolio?.items || [];
    const q = search.trim().toLowerCase();
    const filtered = items.filter((item) => {
      if (catFilter !== 'ALL' && item.category !== catFilter) return false;
      if (
        q &&
        !item.display_symbol.toLowerCase().includes(q) &&
        !item.name.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      const mul = sortDir === 'asc' ? 1 : -1;
      if (sortField === 'symbol') return a.display_symbol.localeCompare(b.display_symbol) * mul;
      if (sortField === 'category') return a.category.localeCompare(b.category) * mul;
      return ((a[sortField] as number) - (b[sortField] as number)) * mul;
    });
  }, [portfolio, catFilter, search, sortField, sortDir]);

  const saleRows = useMemo(() => {
    const items = sales?.items || [];
    const q = saleSearch.trim().toLowerCase();
    return items.filter((item) => {
      if (saleCatFilter !== 'ALL' && item.category !== saleCatFilter) return false;
      if (
        q &&
        !item.display_symbol.toLowerCase().includes(q) &&
        !item.name.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [sales, saleCatFilter, saleSearch]);

  const visibleIds = useMemo(() => rows.map((r) => r.id), [rows]);
  const allVisibleSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));

  const visibleSaleIds = useMemo(() => saleRows.map((r) => r.id), [saleRows]);
  const allSalesSelected =
    visibleSaleIds.length > 0 && visibleSaleIds.every((id) => selectedSaleIds.includes(id));

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
    setConfirmBulkDelete(false);
  };

  const toggleSelectOne = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
    setConfirmBulkDelete(false);
  };

  const toggleSelectAllSales = () => {
    if (allSalesSelected) {
      setSelectedSaleIds((prev) => prev.filter((id) => !visibleSaleIds.includes(id)));
    } else {
      setSelectedSaleIds((prev) => Array.from(new Set([...prev, ...visibleSaleIds])));
    }
    setConfirmBulkSales(false);
  };

  const toggleSelectOneSale = (id: number) => {
    setSelectedSaleIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
    setConfirmBulkSales(false);
  };

  const handleConfirmBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      await onBulkDelete(selectedIds);
      setSelectedIds([]);
      setConfirmBulkDelete(false);
    } finally {
      setBulkBusy(false);
    }
  };

  const handleConfirmClearAll = async () => {
    setBulkBusy(true);
    try {
      await onClearAll();
      setSelectedIds([]);
      setConfirmClearAll(false);
    } finally {
      setBulkBusy(false);
    }
  };

  const handleConfirmBulkDeleteSales = async () => {
    if (selectedSaleIds.length === 0) return;
    setBulkBusy(true);
    try {
      await onBulkDeleteSales(selectedSaleIds);
      setSelectedSaleIds([]);
      setConfirmBulkSales(false);
    } finally {
      setBulkBusy(false);
    }
  };

  const handleConfirmClearSales = async () => {
    setBulkBusy(true);
    try {
      await onClearAllSales();
      setSelectedSaleIds([]);
      setConfirmClearSales(false);
    } finally {
      setBulkBusy(false);
    }
  };

  const totalCount = portfolio?.items.length ?? 0;
  const totalSalesCount = sales?.total_sales_count ?? portfolio?.realized_sales_count ?? 0;

  const totalValue =
    displayCurr === 'TRY'
      ? portfolio?.total_value_try ?? 0
      : portfolio?.total_value_usd ?? 0;
  const totalCost =
    displayCurr === 'TRY'
      ? portfolio?.total_cost_try ?? 0
      : portfolio?.total_cost_usd ?? 0;
  const openPnl =
    displayCurr === 'TRY'
      ? portfolio?.total_pnl_try ?? 0
      : portfolio?.total_pnl_usd ?? 0;
  const realizedPnl =
    displayCurr === 'TRY'
      ? portfolio?.realized_pnl_try ?? 0
      : portfolio?.realized_pnl_usd ?? 0;
  const combinedPnl =
    displayCurr === 'TRY'
      ? portfolio?.combined_pnl_try ?? openPnl
      : portfolio?.combined_pnl_usd ?? openPnl;

  const openPnlUp = openPnl >= 0;
  const realizedPnlUp = realizedPnl >= 0;
  const combinedPnlUp = combinedPnl >= 0;

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) return <ArrowUpDown className="w-3 h-3 opacity-40" />;
    return sortDir === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-emerald-400" />
    ) : (
      <ArrowDown className="w-3 h-3 text-emerald-400" />
    );
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">Portföyüm</h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Açık pozisyonlarınız, satış geçmişiniz, gerçekleşen kar/zarar ve bugünkü değer analizi.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Currency toggle */}
          <div className="flex items-center bg-surface-900 border border-white/[0.07] p-1 rounded-xl text-xs font-semibold">
            <button
              onClick={() => setDisplayCurr('TRY')}
              className={`px-3 py-1.5 rounded-lg transition-colors ${
                displayCurr === 'TRY'
                  ? 'bg-surface-700 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              ₺ TL
            </button>
            <button
              onClick={() => setDisplayCurr('USD')}
              className={`px-3 py-1.5 rounded-lg transition-colors ${
                displayCurr === 'USD'
                  ? 'bg-surface-700 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              $ USD
            </button>
          </div>

          <button
            onClick={onAddHistoricalSale}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 font-semibold text-xs transition-colors"
          >
            <History className="w-4 h-4" />
            <span>Geçmiş Satış Ekle</span>
          </button>

          <button
            onClick={onAdd}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-surface-950 font-semibold text-sm transition-colors shadow-lg shadow-emerald-500/20"
          >
            <Plus className="w-4 h-4" />
            <span>Varlık Ekle</span>
          </button>
        </div>
      </div>

      {/* 4-Card Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-surface-900 border border-white/[0.06] px-5 py-4">
          <div className="text-xs text-slate-400">Güncel Portföy Değeri</div>
          <div className="text-2xl font-bold text-white tabular-nums mt-1">
            {formatCurrency(totalValue, displayCurr, 2)}
          </div>
          <div className="text-[11px] text-slate-500 tabular-nums mt-1">
            Maliyet: {formatCurrency(totalCost, displayCurr, 2)}
          </div>
        </div>

        <div className="rounded-2xl bg-surface-900 border border-white/[0.06] px-5 py-4">
          <div className="text-xs text-slate-400">Açık Pozisyon K/Z</div>
          <div className="flex items-baseline gap-2 mt-1">
            <span
              className={`text-2xl font-bold tabular-nums ${
                openPnlUp ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {formatSignedCurrency(openPnl, displayCurr, 2)}
            </span>
          </div>
          <div className={`text-[11px] font-medium tabular-nums mt-1 ${openPnlUp ? 'text-emerald-400/90' : 'text-rose-400/90'}`}>
            {formatPercent(portfolio?.total_pnl_percent ?? 0)} ({totalCount} açık varlık)
          </div>
        </div>

        <div className="rounded-2xl bg-surface-900 border border-white/[0.06] px-5 py-4">
          <div className="text-xs text-slate-400">Satıştan Gerçekleşen K/Z</div>
          <div
            className={`text-2xl font-bold tabular-nums mt-1 ${
              realizedPnlUp ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {formatSignedCurrency(realizedPnl, displayCurr, 2)}
          </div>
          <div className="text-[11px] text-slate-400 tabular-nums mt-1">
            {totalSalesCount} satış • Hacim:{' '}
            {formatCurrency(
              displayCurr === 'TRY'
                ? portfolio?.total_sales_proceeds_try ?? 0
                : portfolio?.total_sales_proceeds_usd ?? 0,
              displayCurr,
              0,
            )}
          </div>
        </div>

        <div className="rounded-2xl bg-gradient-to-br from-surface-900 to-emerald-950/20 border border-emerald-500/20 px-5 py-4">
          <div className="text-xs text-slate-300 font-medium">Genel Toplam Kazanç</div>
          <div
            className={`text-2xl font-bold tabular-nums mt-1 ${
              combinedPnlUp ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {formatSignedCurrency(combinedPnl, displayCurr, 2)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            Açık pozisyon + gerçekleşen satışlar
          </div>
        </div>
      </div>

      {/* Sub-Tabs Switcher */}
      <div className="flex flex-wrap items-center gap-2 bg-surface-900 p-1.5 rounded-2xl border border-white/[0.06] w-fit">
        <button
          onClick={() => setSubTab('open')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
            subTab === 'open'
              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
              : 'text-slate-400 hover:text-slate-100 border border-transparent'
          }`}
        >
          <span>Açık Pozisyonlar</span>
          <span className="px-1.5 py-0.2 rounded-full bg-white/[0.06] text-[10px] tabular-nums">
            {totalCount}
          </span>
        </button>

        <button
          onClick={() => setSubTab('sales')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
            subTab === 'sales'
              ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
              : 'text-slate-400 hover:text-slate-100 border border-transparent'
          }`}
        >
          <History className="w-3.5 h-3.5" />
          <span>Satış Geçmişi & Gerçekleşen Kazanç</span>
          <span className="px-1.5 py-0.2 rounded-full bg-white/[0.06] text-[10px] tabular-nums">
            {totalSalesCount}
          </span>
        </button>
      </div>

      {/* TAB 1: OPEN POSITIONS */}
      {subTab === 'open' && (
        <div className="rounded-2xl bg-surface-900 border border-white/[0.06] overflow-hidden">
          <div className="p-4 border-b border-white/[0.06] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['ALL', 'BIST', 'US', 'TEFAS', 'CASH_GOLD'] as const).map((cat) => (
                <button
                  key={cat}
                  onClick={() => setCatFilter(cat)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                    catFilter === cat
                      ? 'bg-surface-700 text-white'
                      : 'bg-surface-850 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {cat === 'ALL' ? 'Tümü' : categoryLabel(cat)}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {selectedIds.length > 0 && (
                confirmBulkDelete ? (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs">
                    <span className="text-rose-200">{selectedIds.length} varlık silinsin mi?</span>
                    <button
                      disabled={bulkBusy}
                      onClick={handleConfirmBulkDelete}
                      className="px-2 py-0.5 rounded-lg bg-rose-500 hover:bg-rose-400 text-white font-semibold disabled:opacity-50"
                    >
                      Evet
                    </button>
                    <button
                      onClick={() => setConfirmBulkDelete(false)}
                      className="px-2 py-0.5 rounded-lg bg-surface-850 text-slate-300"
                    >
                      İptal
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => {
                      setConfirmClearAll(false);
                      setConfirmBulkDelete(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-xs font-medium transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Seçilenleri Sil ({selectedIds.length})</span>
                  </button>
                )
              )}

              {totalCount > 0 && (
                confirmClearAll ? (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs">
                    <span className="text-rose-200">Tüm {totalCount} varlık silinsin mi?</span>
                    <button
                      disabled={bulkBusy}
                      onClick={handleConfirmClearAll}
                      className="px-2 py-0.5 rounded-lg bg-rose-500 hover:bg-rose-400 text-white font-semibold disabled:opacity-50"
                    >
                      Evet, Temizle
                    </button>
                    <button
                      onClick={() => setConfirmClearAll(false)}
                      className="px-2 py-0.5 rounded-lg bg-surface-850 text-slate-300"
                    >
                      İptal
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => {
                      setConfirmBulkDelete(false);
                      setConfirmClearAll(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface-850 hover:bg-rose-500/15 text-slate-400 hover:text-rose-300 border border-white/[0.07] hover:border-rose-500/30 text-xs font-medium transition-colors"
                    title="Portföydeki tüm varlıkları tek seferde sil"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Tümünü Temizle</span>
                  </button>
                )
              )}

              <div className="relative w-full sm:w-56">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Portföyde filtrele..."
                  className="w-full bg-surface-850 border border-white/[0.07] rounded-xl pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-slate-500 outline-none focus:border-emerald-500/50"
                />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/[0.06] text-[11px] uppercase tracking-wider text-slate-400 bg-surface-950/40">
                  <th className="py-3 pl-4 pr-1 w-9">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAll}
                      aria-label="Tümünü seç"
                      className="w-3.5 h-3.5 rounded accent-emerald-500 cursor-pointer"
                    />
                  </th>
                  <th className="py-3 px-3">
                    <button
                      onClick={() => handleSort('symbol')}
                      className="inline-flex items-center gap-1.5 hover:text-white"
                    >
                      <span>Varlık</span>
                      {renderSortIcon('symbol')}
                    </button>
                  </th>
                  <th className="py-3 px-3">
                    <button
                      onClick={() => handleSort('category')}
                      className="inline-flex items-center gap-1.5 hover:text-white"
                    >
                      <span>Kategori</span>
                      {renderSortIcon('category')}
                    </button>
                  </th>
                  <th className="py-3 px-3 text-right">
                    <button
                      onClick={() => handleSort('quantity')}
                      className="inline-flex items-center gap-1.5 hover:text-white ml-auto"
                    >
                      <span>Miktar</span>
                      {renderSortIcon('quantity')}
                    </button>
                  </th>
                  <th className="py-3 px-3 text-right">
                    <button
                      onClick={() => handleSort('avg_cost')}
                      className="inline-flex items-center gap-1.5 hover:text-white ml-auto"
                    >
                      <span>Alış Maliyeti</span>
                      {renderSortIcon('avg_cost')}
                    </button>
                  </th>
                  <th className="py-3 px-3 text-right">
                    <button
                      onClick={() => handleSort('current_price')}
                      className="inline-flex items-center gap-1.5 hover:text-white ml-auto"
                    >
                      <span>Güncel Fiyat</span>
                      {renderSortIcon('current_price')}
                    </button>
                  </th>
                  <th className="py-3 px-3 text-right">
                    <button
                      onClick={() => handleSort('current_value_try')}
                      className="inline-flex items-center gap-1.5 hover:text-white ml-auto"
                    >
                      <span>Toplam Değer ({displayCurr})</span>
                      {renderSortIcon('current_value_try')}
                    </button>
                  </th>
                  <th className="py-3 px-3 text-right">
                    <button
                      onClick={() => handleSort('profit_loss_try')}
                      className="inline-flex items-center gap-1.5 hover:text-white ml-auto"
                    >
                      <span>Kar / Zarar</span>
                      {renderSortIcon('profit_loss_try')}
                    </button>
                  </th>
                  <th className="py-3 px-4 text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04] text-sm">
                {rows.map((item) => {
                  const isUp = item.profit_loss_try >= 0;
                  const isChecked = selectedIds.includes(item.id);
                  const rowVal =
                    displayCurr === 'TRY' ? item.current_value_try : item.current_value_usd;
                  const rowPnl =
                    displayCurr === 'TRY' ? item.profit_loss_try : item.profit_loss_usd;

                  return (
                    <tr
                      key={item.id}
                      className={`transition-colors group ${
                        isChecked ? 'bg-emerald-500/[0.06]' : 'hover:bg-white/[0.025]'
                      }`}
                    >
                      <td className="py-3.5 pl-4 pr-1 w-9">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleSelectOne(item.id)}
                          aria-label={`${item.display_symbol} seç`}
                          className="w-3.5 h-3.5 rounded accent-emerald-500 cursor-pointer"
                        />
                      </td>
                      <td className="py-3.5 px-3">
                        <button
                          onClick={() =>
                            onSelectAsset({
                              symbol: item.symbol,
                              display_symbol: item.display_symbol,
                              name: item.name,
                              category: item.category,
                            })
                          }
                          className="text-left group/btn"
                        >
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-white group-hover/btn:text-emerald-300 transition-colors">
                              {item.display_symbol}
                            </span>
                            {item.is_cached && (
                              <span
                                title={`Önbellek • Son güncelleme: ${formatTimeShort(item.updated_at)}`}
                              >
                                <Clock className="w-3 h-3 text-amber-400" />
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-400 truncate max-w-[200px]">
                            {item.name}
                          </div>
                        </button>
                      </td>

                      <td className="py-3.5 px-3">
                        <span
                          className={`text-[11px] font-medium px-2.5 py-0.5 rounded-full border whitespace-nowrap ${categoryBadgeClass(
                            item.category,
                          )}`}
                        >
                          {categoryLabel(item.category)}
                        </span>
                      </td>

                      <td className="py-3.5 px-3 text-right tabular-nums text-slate-200">
                        {formatQuantity(item.quantity)}
                      </td>

                      <td className="py-3.5 px-3 text-right tabular-nums text-slate-300">
                        {formatCurrency(item.avg_cost, item.currency)}
                      </td>

                      <td className="py-3.5 px-3 text-right tabular-nums">
                        <div className="text-white font-medium">
                          {formatCurrency(item.current_price, item.currency)}
                        </div>
                        <div
                          className={`text-[11px] ${
                            item.daily_change_percent >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {formatPercent(item.daily_change_percent)}
                        </div>
                      </td>

                      <td className="py-3.5 px-3 text-right tabular-nums font-semibold text-white">
                        {formatCurrency(rowVal, displayCurr, 2)}
                      </td>

                      <td className="py-3.5 px-3 text-right tabular-nums">
                        <div
                          className={`font-semibold ${
                            isUp ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {formatSignedCurrency(rowPnl, displayCurr, 2)}
                        </div>
                        <div
                          className={`text-[11px] ${
                            isUp ? 'text-emerald-400/90' : 'text-rose-400/90'
                          }`}
                        >
                          {formatPercent(item.profit_loss_percent)}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        {confirmDeleteId === item.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={async () => {
                                await onDelete(item.id);
                                setSelectedIds((prev) => prev.filter((x) => x !== item.id));
                                setConfirmDeleteId(null);
                              }}
                              className="p-1.5 rounded-lg bg-rose-500/20 text-rose-300 hover:bg-rose-500/30"
                              title="Silmeyi onayla"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => setConfirmDeleteId(null)}
                              className="p-1.5 rounded-lg bg-surface-800 text-slate-300 hover:text-white"
                              title="İptal"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() => onSellHolding(item)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/25 text-xs font-semibold transition-colors mr-1"
                              title="Bu varlıktan satış yap"
                            >
                              <BadgeDollarSign className="w-3.5 h-3.5" />
                              <span>Sat</span>
                            </button>
                            <button
                              onClick={() => onEdit(item)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors"
                              title="Düzenle"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => setConfirmDeleteId(item.id)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                              title="Sil"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}

                {rows.length === 0 && (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-sm text-slate-400">
                      Gösterilecek açık portföy kaydı bulunamadı.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: REALIZED SALES HISTORY & TODAY'S PURCHASING POWER */}
      {subTab === 'sales' && (
        <div className="space-y-4">
          {/* Aggregate Purchasing Power Banner */}
          {sales && sales.total_sales_count > 0 && (() => {
            const liveUsd = portfolio?.usd_try_rate && portfolio.usd_try_rate > 0 ? portfolio.usd_try_rate : 35.4;
            const nominalPrimary =
              displayCurr === 'TRY'
                ? formatCurrency(sales.total_proceeds_try, 'TRY', 2)
                : formatCurrency(sales.total_proceeds_usd, 'USD', 2);
            const nominalSecondary =
              displayCurr === 'TRY'
                ? formatCurrency(sales.total_proceeds_usd, 'USD', 2)
                : formatCurrency(sales.total_proceeds_try, 'TRY', 2);
            const todayUsdOfNominalTry = sales.total_proceeds_try / liveUsd;
            const infUsd = sales.inflation_adjusted_total_proceeds_try / liveUsd;

            return (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div className="rounded-2xl bg-surface-900 border border-white/[0.06] px-4 py-3.5">
                  <div className="text-[11px] text-slate-400">Toplam Satış Tutarı (Satış Anı)</div>
                  <div className="text-lg font-bold text-white tabular-nums mt-0.5">
                    {nominalPrimary}
                  </div>
                  <div className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                    {nominalSecondary} •{' '}
                    <span className="text-emerald-400">{sales.winning_count} kârlı</span> /{' '}
                    <span className="text-rose-400">{sales.losing_count} zararlı</span>
                  </div>
                </div>

                <div className="rounded-2xl bg-surface-900 border border-sky-500/20 px-4 py-3.5">
                  <div className="text-[11px] text-sky-300">Tüm Satışların Dolar ($) Karşılığı</div>
                  <div className="flex items-baseline gap-2 mt-0.5">
                    <span className="text-lg font-bold text-white tabular-nums">
                      {formatCurrency(sales.total_proceeds_usd, 'USD', 2)}
                    </span>
                    <span className="text-xs font-semibold text-sky-300/90 tabular-nums">
                      ({formatCurrency(sales.usd_adjusted_total_proceeds_try, 'TRY', 2)})
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                    Satış anı USD&rsquo;nin bugünkü TL değeri • Bugünkü kurla nakit TL:{' '}
                    <span className="text-slate-200">{formatCurrency(todayUsdOfNominalTry, 'USD', 2)}</span>
                  </div>
                </div>

                <div className="rounded-2xl bg-surface-900 border border-amber-500/20 px-4 py-3.5">
                  <div className="text-[11px] text-amber-300">Tüm Satışların Enflasyon (TÜFE) Karşılığı</div>
                  <div className="flex items-baseline gap-2 mt-0.5">
                    <span className="text-lg font-bold text-white tabular-nums">
                      {displayCurr === 'TRY'
                        ? formatCurrency(sales.inflation_adjusted_total_proceeds_try, 'TRY', 2)
                        : formatCurrency(infUsd, 'USD', 2)}
                    </span>
                    <span className="text-xs font-medium text-amber-300/80 tabular-nums">
                      ({displayCurr === 'TRY'
                        ? formatCurrency(infUsd, 'USD', 2)
                        : formatCurrency(sales.inflation_adjusted_total_proceeds_try, 'TRY', 2)})
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Satış tarihlerinden bugüne bileşik TÜFE alım gücü
                  </div>
                </div>
              </div>
            );
          })()}

          <div className="rounded-2xl bg-surface-900 border border-white/[0.06] overflow-hidden">
            {/* Sales Toolbar */}
            <div className="p-4 border-b border-white/[0.06] flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(['ALL', 'BIST', 'US', 'TEFAS', 'CASH_GOLD'] as const).map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setSaleCatFilter(cat)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                      saleCatFilter === cat
                        ? 'bg-surface-700 text-white'
                        : 'bg-surface-850 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {cat === 'ALL' ? 'Tümü' : categoryLabel(cat)}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {selectedSaleIds.length > 0 && (
                  confirmBulkSales ? (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs">
                      <span className="text-rose-200">{selectedSaleIds.length} satış silinsin mi?</span>
                      <button
                        disabled={bulkBusy}
                        onClick={handleConfirmBulkDeleteSales}
                        className="px-2 py-0.5 rounded-lg bg-rose-500 text-white font-semibold"
                      >
                        Evet
                      </button>
                      <button
                        onClick={() => setConfirmBulkSales(false)}
                        className="px-2 py-0.5 rounded-lg bg-surface-850 text-slate-300"
                      >
                        İptal
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => {
                        setConfirmClearSales(false);
                        setConfirmBulkSales(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-xs font-medium"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Seçilenleri Sil ({selectedSaleIds.length})</span>
                    </button>
                  )
                )}

                {totalSalesCount > 0 && (
                  confirmClearSales ? (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs">
                      <span className="text-rose-200">Tüm {totalSalesCount} satış silinsin mi?</span>
                      <button
                        disabled={bulkBusy}
                        onClick={handleConfirmClearSales}
                        className="px-2 py-0.5 rounded-lg bg-rose-500 text-white font-semibold"
                      >
                        Temizle
                      </button>
                      <button
                        onClick={() => setConfirmClearSales(false)}
                        className="px-2 py-0.5 rounded-lg bg-surface-850 text-slate-300"
                      >
                        İptal
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => {
                        setConfirmBulkSales(false);
                        setConfirmClearSales(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface-850 hover:bg-rose-500/15 text-slate-400 hover:text-rose-300 border border-white/[0.07] text-xs font-medium"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Geçmişi Temizle</span>
                    </button>
                  )
                )}

                <div className="relative w-full sm:w-52">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={saleSearch}
                    onChange={(e) => setSaleSearch(e.target.value)}
                    placeholder="Satışlarda ara..."
                    className="w-full bg-surface-850 border border-white/[0.07] rounded-xl pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-slate-500 outline-none focus:border-emerald-500/50"
                  />
                </div>
              </div>
            </div>

            {/* Realized Sales Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/[0.06] text-[11px] uppercase tracking-wider text-slate-400 bg-surface-950/40">
                    <th className="py-3 pl-4 pr-1 w-9">
                      <input
                        type="checkbox"
                        checked={allSalesSelected}
                        onChange={toggleSelectAllSales}
                        aria-label="Tüm satışları seç"
                        className="w-3.5 h-3.5 rounded accent-amber-400 cursor-pointer"
                      />
                    </th>
                    <th className="py-3 px-3">Varlık</th>
                    <th className="py-3 px-3">Satış Tarihi & Saati</th>
                    <th className="py-3 px-3 text-right">Adet</th>
                    <th className="py-3 px-3 text-right">Alış → Satış</th>
                    <th className="py-3 px-3 text-right">Satış Tutarı ({displayCurr})</th>
                    <th className="py-3 px-3 text-right">Gerçekleşen K/Z</th>
                    <th className="py-3 px-4 text-right">Bugünkü Değer & İşlem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.04] text-sm">
                  {saleRows.map((sale) => {
                    const isUp = sale.realized_pnl_try >= 0;
                    const isChecked = selectedSaleIds.includes(sale.id);
                    const proceedsVal =
                      displayCurr === 'TRY' ? sale.total_proceeds_try : sale.total_proceeds_usd;
                    const pnlVal =
                      displayCurr === 'TRY' ? sale.realized_pnl_try : sale.realized_pnl_usd;

                    return (
                      <tr
                        key={sale.id}
                        className={`transition-colors ${
                          isChecked ? 'bg-amber-500/[0.06]' : 'hover:bg-white/[0.025]'
                        }`}
                      >
                        <td className="py-3.5 pl-4 pr-1 w-9">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSelectOneSale(sale.id)}
                            className="w-3.5 h-3.5 rounded accent-amber-400 cursor-pointer"
                          />
                        </td>

                        <td className="py-3.5 px-3">
                          <button
                            onClick={() =>
                              onSelectAsset({
                                symbol: sale.symbol,
                                display_symbol: sale.display_symbol,
                                name: sale.name,
                                category: sale.category,
                              })
                            }
                            className="text-left group/btn"
                          >
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-white group-hover/btn:text-emerald-300">
                                {sale.display_symbol}
                              </span>
                              <span
                                className={`text-[10px] px-2 py-0.5 rounded-full border ${categoryBadgeClass(
                                  sale.category,
                                )}`}
                              >
                                {categoryLabel(sale.category)}
                              </span>
                              {sale.source_type === 'historical' && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/[0.06] text-slate-300">
                                  Geçmiş
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-400 truncate max-w-[200px]">
                              {sale.name}
                            </div>
                          </button>
                        </td>

                        <td className="py-3.5 px-3 text-xs text-slate-300 whitespace-nowrap">
                          <div>{formatDateTimeTr(sale.sold_at) || sale.sold_at}</div>
                          <div className="text-[11px] text-slate-500 tabular-nums">
                            Kur: ₺{sale.usd_try_at_sale.toFixed(2)}
                          </div>
                        </td>

                        <td className="py-3.5 px-3 text-right tabular-nums text-slate-200">
                          {formatQuantity(sale.quantity)}
                        </td>

                        <td className="py-3.5 px-3 text-right tabular-nums text-xs">
                          <div className="text-slate-400">
                            {formatCurrency(sale.buy_cost, sale.currency)}
                          </div>
                          <div className="text-white font-semibold">
                            → {formatCurrency(sale.sell_price, sale.currency)}
                          </div>
                        </td>

                        <td className="py-3.5 px-3 text-right tabular-nums font-semibold text-white">
                          {formatCurrency(proceedsVal, displayCurr, 2)}
                        </td>

                        <td className="py-3.5 px-3 text-right tabular-nums">
                          <div
                            className={`font-semibold ${
                              isUp ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {formatSignedCurrency(pnlVal, displayCurr, 2)}
                          </div>
                          <div
                            className={`text-[11px] ${
                              isUp ? 'text-emerald-400/90' : 'text-rose-400/90'
                            }`}
                          >
                            {formatPercent(sale.realized_pnl_percent)}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          {confirmDeleteSaleId === sale.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                onClick={async () => {
                                  await onDeleteSale(sale.id);
                                  setSelectedSaleIds((prev) => prev.filter((x) => x !== sale.id));
                                  setConfirmDeleteSaleId(null);
                                }}
                                className="p-1.5 rounded-lg bg-rose-500/20 text-rose-300"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => setConfirmDeleteSaleId(null)}
                                className="p-1.5 rounded-lg bg-surface-800 text-slate-300"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                onClick={() => onInspectSaleToday(sale)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/25 text-xs font-semibold transition-colors"
                                title="Dolar, enflasyon ve altın bazlı bugünkü değerini gör"
                              >
                                <Calculator className="w-3.5 h-3.5" />
                                <span>Bugünkü Değer</span>
                              </button>
                              <button
                                onClick={() => setConfirmDeleteSaleId(sale.id)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                                title="Satış kaydını sil"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}

                  {saleRows.length === 0 && (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-sm text-slate-400 space-y-2">
                        <div>Henüz kaydedilmiş satış işlemi bulunmuyor.</div>
                        <div className="text-xs text-slate-500">
                          Açık pozisyonlardan <strong>&ldquo;Sat&rdquo;</strong> butonuna basabilir veya{' '}
                          <button
                            onClick={onAddHistoricalSale}
                            className="text-amber-300 hover:underline font-medium"
                          >
                            Geçmiş Satış Ekle
                          </button>{' '}
                          ile eski satışlarınızı kaydedip bugünkü dolar/enflasyon karşılığını görebilirsiniz.
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
