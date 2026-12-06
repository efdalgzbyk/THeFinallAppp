import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  Clock,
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
  formatPercent,
  formatQuantity,
  formatSignedCurrency,
  formatTimeShort,
} from '../lib/format';
import {
  AssetCategory,
  PortfolioItemValuation,
  PortfolioSummary,
  SelectedAssetRef,
} from '../types/finance';

interface PortfolioViewProps {
  portfolio: PortfolioSummary | null;
  onAdd: () => void;
  onEdit: (item: PortfolioItemValuation) => void;
  onDelete: (id: number) => Promise<void>;
  onBulkDelete: (ids: number[]) => Promise<void>;
  onClearAll: () => Promise<void>;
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

export const PortfolioView: React.FC<PortfolioViewProps> = ({
  portfolio,
  onAdd,
  onEdit,
  onDelete,
  onBulkDelete,
  onClearAll,
  onSelectAsset,
}) => {
  const [displayCurr, setDisplayCurr] = useState<'TRY' | 'USD'>('TRY');
  const [catFilter, setCatFilter] = useState<'ALL' | AssetCategory>('ALL');
  const [search, setSearch] = useState('');
  const [sortField, setSortField] = useState<SortField>('current_value_try');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);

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

  const visibleIds = useMemo(() => rows.map((r) => r.id), [rows]);
  const allVisibleSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));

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

  const totalCount = portfolio?.items.length ?? 0;

  const totalValue =
    displayCurr === 'TRY'
      ? portfolio?.total_value_try ?? 0
      : portfolio?.total_value_usd ?? 0;
  const totalCost =
    displayCurr === 'TRY'
      ? portfolio?.total_cost_try ?? 0
      : portfolio?.total_cost_usd ?? 0;
  const totalPnl =
    displayCurr === 'TRY'
      ? portfolio?.total_pnl_try ?? 0
      : portfolio?.total_pnl_usd ?? 0;
  const pnlUp = totalPnl >= 0;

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
            Varlık maliyetleri, anlık piyasa değerleri ve net kar/zarar takibi.
          </p>
        </div>

        <div className="flex items-center gap-3">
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
            onClick={onAdd}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-surface-950 font-semibold text-sm transition-colors shadow-lg shadow-emerald-500/20"
          >
            <Plus className="w-4 h-4" />
            <span>Varlık Ekle</span>
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-surface-900 border border-white/[0.06] px-5 py-4">
          <div className="text-xs text-slate-400">Güncel Portföy Değeri</div>
          <div className="text-2xl font-bold text-white tabular-nums mt-1">
            {formatCurrency(totalValue, displayCurr, 2)}
          </div>
        </div>
        <div className="rounded-2xl bg-surface-900 border border-white/[0.06] px-5 py-4">
          <div className="text-xs text-slate-400">Toplam Maliyet</div>
          <div className="text-2xl font-bold text-slate-200 tabular-nums mt-1">
            {formatCurrency(totalCost, displayCurr, 2)}
          </div>
        </div>
        <div className="rounded-2xl bg-surface-900 border border-white/[0.06] px-5 py-4">
          <div className="text-xs text-slate-400">Net Kar / Zarar</div>
          <div className="flex items-baseline gap-2.5 mt-1">
            <span
              className={`text-2xl font-bold tabular-nums ${
                pnlUp ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {formatSignedCurrency(totalPnl, displayCurr, 2)}
            </span>
            <span
              className={`text-xs font-semibold px-2 py-0.5 rounded-full tabular-nums ${
                pnlUp
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : 'bg-rose-500/15 text-rose-400'
              }`}
            >
              {formatPercent(portfolio?.total_pnl_percent ?? 0)}
            </span>
          </div>
        </div>
      </div>

      {/* Filters, Bulk Delete & Search */}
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
            {/* Bulk delete selected */}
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

            {/* Clear entire portfolio in one shot */}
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

        {/* Sortable Table */}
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
                        <div className="text-xs text-slate-400 truncate max-w-[220px]">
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
                    Gösterilecek portföy kaydı bulunamadı.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
