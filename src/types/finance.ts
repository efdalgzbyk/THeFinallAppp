export type AssetCategory = 'BIST' | 'US' | 'TEFAS' | 'CASH_GOLD';
export type WatchlistCategory = 'BIST' | 'US' | 'TEFAS';
export type CurrencyCode = 'TRY' | 'USD' | 'EUR';
export type HistoryRange = '1D' | '1W' | '1M' | '6M' | '1Y';
export type NavTab = 'dashboard' | 'markets' | 'portfolio' | 'ai';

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
  realized_pnl_try: number;
  realized_pnl_usd: number;
  realized_sales_count: number;
  total_sales_proceeds_try: number;
  total_sales_proceeds_usd: number;
  combined_pnl_try: number;
  combined_pnl_usd: number;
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

export type SaleSourceType = 'portfolio' | 'historical';

export interface SaleTransactionItem {
  id: number;
  portfolio_item_id?: number | null;
  symbol: string;
  display_symbol: string;
  name: string;
  category: AssetCategory;
  quantity: number;
  buy_cost: number;
  sell_price: number;
  currency: string;
  sold_at: string;
  usd_try_at_sale: number;
  eur_try_at_sale: number;
  gram_gold_at_sale: number;
  total_proceeds_native: number;
  total_cost_native: number;
  realized_pnl_native: number;
  total_proceeds_try: number;
  total_proceeds_usd: number;
  realized_pnl_try: number;
  realized_pnl_usd: number;
  realized_pnl_percent: number;
  source_type: SaleSourceType;
  notes?: string | null;
  created_at: string;
}

export interface SalesSummaryResponse {
  total_sales_count: number;
  total_proceeds_try: number;
  total_proceeds_usd: number;
  total_cost_try: number;
  total_realized_pnl_try: number;
  total_realized_pnl_usd: number;
  total_realized_pnl_percent: number;
  winning_count: number;
  losing_count: number;
  usd_adjusted_total_proceeds_try: number;
  inflation_adjusted_total_proceeds_try: number;
  items: SaleTransactionItem[];
}

export interface HistoricalSaleContextResponse {
  date: string;
  usd_try: number;
  eur_try: number;
  gram_gold_try: number;
  asset_price?: number | null;
  asset_name?: string | null;
  currency: string;
  estimated_cumulative_inflation_percent: number;
  source_note: string;
}

export interface SaleTodayAnalysisResponse {
  sale: SaleTransactionItem;
  days_elapsed: number;
  years_elapsed: number;
  current_usd_try: number;
  current_gram_gold_try: number;
  current_asset_price?: number | null;
  usd_change_percent: number;
  usd_adjusted_proceeds_try: number;
  usd_adjusted_pnl_try: number;
  cpi_multiplier: number;
  cumulative_inflation_percent: number;
  effective_annual_inflation_percent: number;
  used_custom_inflation: boolean;
  inflation_adjusted_proceeds_try: number;
  inflation_adjusted_pnl_try: number;
  gold_grams_at_sale: number;
  gold_adjusted_proceeds_try: number;
  gold_change_percent: number;
  if_held_today_try?: number | null;
  if_held_today_usd?: number | null;
  if_held_diff_try?: number | null;
  if_held_diff_percent?: number | null;
  if_held_vs_usd_diff_try?: number | null;
  verdict_title: string;
  verdict_summary: string;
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

// ---- AI Analyst, Investor Profile & Chat Types ----

export type AiProvider = 'gemini' | 'openai' | 'ollama';
export type RiskTolerance = 'conservative' | 'moderate' | 'aggressive';
export type InvestHorizon = 'short' | 'medium' | 'long';
export type InvestGoal = 'growth' | 'income' | 'fx_hedge' | 'balanced';

export interface AiSettingsResponse {
  provider: AiProvider;
  model: string;
  base_url: string;
  has_api_key: boolean;
  api_key_masked: string;
  use_google_search: boolean;
  updated_at: string;
  effective_mode: string;
}

export interface AiTestResponse {
  ok: boolean;
  provider: string;
  model: string;
  message: string;
}

export interface ObservedInterest {
  symbol: string;
  category: string;
  count: number;
}

export interface InvestorProfileComputed {
  risk_tolerance: RiskTolerance;
  horizon: InvestHorizon;
  primary_goal: InvestGoal;
  preferred_markets: AssetCategory[];
  custom_notes: string;
  persona_title: string;
  persona_summary: string;
  risk_score: number;
  diversification_score: number;
  fx_exposure_percent: number;
  top_concentration_symbol?: string | null;
  top_concentration_percent: number;
  observed_interests: ObservedInterest[];
  recent_activity_count: number;
  watchlist_themes: string[];
  updated_at: string;
}

export interface MarketBenchmarkItem {
  symbol: string;
  label: string;
  price: number;
  change_percent: number;
  currency: string;
}

export interface PortfolioHighlight {
  symbol: string;
  action: 'TUT' | 'DENGELE' | 'IZLE' | 'FIRSAT';
  note: string;
}

export interface MarketRadarItem {
  title: string;
  impact: 'positive' | 'negative' | 'neutral';
  scope: string;
  portfolio_effect: string;
  related_symbols: string[];
  source?: string | null;
  url?: string | null;
}

export interface StockRecommendation {
  symbol: string;
  name: string;
  category: WatchlistCategory;
  fit_score: number;
  theme: string;
  rationale: string;
  risk_note: string;
}

export interface AiBriefingReport {
  generated_at: string;
  provider_used: string;
  model_used: string;
  is_llm_generated: boolean;
  headline: string;
  executive_summary: string;
  health_score: number;
  investor_persona: string;
  portfolio_strengths: string[];
  portfolio_risks: string[];
  portfolio_highlights: PortfolioHighlight[];
  market_pulse_summary: string;
  market_benchmarks: MarketBenchmarkItem[];
  market_radar: MarketRadarItem[];
  recommendations: StockRecommendation[];
  disclaimer: string;
}

export interface AiChatMessage {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  provider: string;
  model: string;
  created_at: string;
}

export interface AiChatResponse {
  user_message: AiChatMessage;
  assistant_message: AiChatMessage;
}

declare global {
  interface Window {
    electronAPI?: {
      backendUrl: string;
      openExternal: (url: string) => Promise<boolean>;
      getBackendUrl: () => Promise<string>;
      toggleWidget: () => Promise<{ open: boolean; alwaysOnTop: boolean }>;
      closeWidget: () => Promise<{ open: boolean; alwaysOnTop: boolean }>;
      getWidgetState: () => Promise<{ open: boolean; alwaysOnTop: boolean }>;
      setWidgetAlwaysOnTop: (flag: boolean) => Promise<{ open: boolean; alwaysOnTop: boolean }>;
      openMainWindow: (asset?: {
        symbol: string;
        display_symbol?: string;
        name?: string;
        category: string;
      }) => Promise<boolean>;
      onFocusAsset: (
        callback: (asset: {
          symbol: string;
          display_symbol?: string;
          name?: string;
          category: string;
        }) => void,
      ) => () => void;
    };
  }
}
