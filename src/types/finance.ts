export type AssetCategory = 'BIST' | 'US' | 'TEFAS' | 'CASH_GOLD';
export type WatchlistCategory = 'BIST' | 'US' | 'TEFAS';
export type CurrencyCode = 'TRY' | 'USD' | 'EUR';
export type HistoryRange = '1D' | '1W' | '1M' | '6M' | '1Y';
export type NavTab = 'dashboard' | 'markets' | 'portfolio';

export interface SelectedAssetRef {
  symbol: string;
  display_symbol?: string;
  name?: string;
  category: AssetCategory;
}

export interface FxRate {
  pair: string;
  label: string;
  price: number;
  change_percent: number;
  currency: string;
  updated_at: string;
  is_cached: boolean;
}

export interface FxSummaryResponse {
  usd_try: FxRate;
  gram_gold_try: FxRate;
  eur_try?: FxRate | null;
  xau_usd?: FxRate | null;
}

export interface QuoteResponse {
  symbol: string;
  display_symbol: string;
  name: string;
  category: AssetCategory;
  price: number;
  prev_close: number;
  change_amount: number;
  change_percent: number;
  currency: string;
  sparkline: number[];
  updated_at: string;
  is_cached: boolean;
  market_note?: string | null;
}

export interface HistoryPoint {
  date: string;
  label: string;
  price: number;
  open?: number | null;
  high?: number | null;
  low?: number | null;
  volume?: number | null;
}

export interface HistoryResponse {
  symbol: string;
  category: AssetCategory;
  range_key: HistoryRange;
  currency: string;
  points: HistoryPoint[];
  period_change_amount: number;
  period_change_percent: number;
  min_price: number;
  max_price: number;
  updated_at: string;
  is_cached: boolean;
}

export interface AssetValidateResponse {
  valid: boolean;
  symbol: string;
  display_symbol: string;
  name: string;
  category: AssetCategory;
  price: number | null;
  currency: string;
  change_percent: number;
  is_cached: boolean;
  message?: string | null;
}

export interface PortfolioItemValuation {
  id: number;
  symbol: string;
  display_symbol: string;
  name: string;
  category: AssetCategory;
  quantity: number;
  avg_cost: number;
  currency: string;
  current_price: number;
  daily_change_percent: number;
  cost_basis_native: number;
  current_value_native: number;
  cost_basis_try: number;
  current_value_try: number;
  current_value_usd: number;
  profit_loss_native: number;
  profit_loss_try: number;
  profit_loss_usd: number;
  profit_loss_percent: number;
  daily_pnl_try: number;
  daily_pnl_usd: number;
  updated_at: string;
  is_cached: boolean;
  notes?: string | null;
}

export interface AllocationSlice {
  category: AssetCategory;
  label: string;
  value_try: number;
  value_usd: number;
  percent: number;
  color: string;
}

export interface PortfolioSummary {
  total_value_try: number;
  total_value_usd: number;
  total_cost_try: number;
  total_cost_usd: number;
  total_pnl_try: number;
  total_pnl_usd: number;
  total_pnl_percent: number;
  daily_change_try: number;
  daily_change_usd: number;
  daily_change_percent: number;
  usd_try_rate: number;
  gram_gold_try: number;
  allocation: AllocationSlice[];
  items: PortfolioItemValuation[];
  last_updated: string;
  has_cached_prices: boolean;
}

export interface WatchlistGroup {
  id: number;
  name: string;
  color: string;
  item_count: number;
  sort_order: number;
  created_at: string;
}

export interface WatchlistItem {
  id: number;
  list_id: number;
  symbol: string;
  display_symbol: string;
  name: string;
  category: WatchlistCategory;
  price: number;
  prev_close: number;
  change_amount: number;
  change_percent: number;
  currency: string;
  sparkline: number[];
  updated_at: string;
  is_cached: boolean;
}

export interface SearchResultItem {
  symbol: string;
  display_symbol: string;
  name: string;
  category: AssetCategory;
  currency: string;
}

export interface NewsItem {
  id: string;
  title: string;
  source: string;
  published_at: string;
  published_label: string;
  url: string;
  summary: string;
  symbol: string;
}

export interface NewsFeedResponse {
  symbol: string;
  query: string;
  items: NewsItem[];
  updated_at: string;
  is_cached: boolean;
}

export interface ArticleDetailResponse {
  url: string;
  resolved_url: string;
  title: string;
  source: string;
  published_at: string;
  reading_time_min: number;
  paragraphs: string[];
  lead_image?: string | null;
  extraction_ok: boolean;
  fallback_note?: string | null;
}

declare global {
  interface Window {
    electronAPI?: {
      backendUrl: string;
      openExternal: (url: string) => Promise<boolean>;
      getBackendUrl: () => Promise<string>;
    };
  }
}
