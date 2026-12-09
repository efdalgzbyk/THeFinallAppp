import {
  AiBriefingReport,
  AiChatMessage,
  AiChatResponse,
  AiProvider,
  AiSettingsResponse,
  AiTestResponse,
  ArticleDetailResponse,
  AssetCategory,
  AssetValidateResponse,
  CurrencyCode,
  FxSummaryResponse,
  HistoricalSaleContextResponse,
  HistoryRange,
  HistoryResponse,
  InvestGoal,
  InvestHorizon,
  InvestorProfileComputed,
  NewsFeedResponse,
  PortfolioSummary,
  QuoteResponse,
  RiskTolerance,
  SalesSummaryResponse,
  SaleTodayAnalysisResponse,
  SaleTransactionItem,
  SearchResultItem,
  WatchlistCategory,
  WatchlistGroup,
  WatchlistItem,
} from '../types/finance';

const BASE_URL = window.electronAPI?.backendUrl || 'http://127.0.0.1:8765';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      if (body?.detail) detail = String(body.detail);
    } catch {
      /* ignore parse error */
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () => request<{ status: string; service: string }>('/api/health'),

  getFx: (refresh = false, cacheOnly = false) =>
    request<FxSummaryResponse>(`/api/market/fx?refresh=${refresh}&cache_only=${cacheOnly}`),

  getQuote: (symbol: string, category: AssetCategory, refresh = false) =>
    request<QuoteResponse>(
      `/api/market/quote?symbol=${encodeURIComponent(symbol)}&category=${category}&refresh=${refresh}`,
    ),

  getHistory: (
    symbol: string,
    category: AssetCategory,
    range: HistoryRange,
    refresh = false,
  ) =>
    request<HistoryResponse>(
      `/api/market/history?symbol=${encodeURIComponent(symbol)}&category=${category}&range=${range}&refresh=${refresh}`,
    ),

  validateAsset: (symbol: string, category: AssetCategory) =>
    request<AssetValidateResponse>(
      `/api/market/validate?symbol=${encodeURIComponent(symbol)}&category=${category}`,
    ),

  searchAssets: (query: string) =>
    request<SearchResultItem[]>(`/api/market/search?q=${encodeURIComponent(query)}`),

  getPortfolioSummary: (refresh = false, cacheOnly = false) =>
    request<PortfolioSummary>(
      `/api/portfolio/summary?refresh=${refresh}&cache_only=${cacheOnly}`,
    ),

  createPortfolioItem: (payload: {
    symbol: string;
    name?: string;
    category: AssetCategory;
    quantity: number;
    avg_cost: number;
    currency?: CurrencyCode;
    notes?: string;
  }) =>
    request('/api/portfolio', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updatePortfolioItem: (
    id: number,
    payload: {
      symbol?: string;
      name?: string;
      category?: AssetCategory;
      quantity?: number;
      avg_cost?: number;
      currency?: CurrencyCode;
      notes?: string;
    },
  ) =>
    request(`/api/portfolio/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deletePortfolioItem: (id: number) =>
    request(`/api/portfolio/${id}`, { method: 'DELETE' }),

  bulkDeletePortfolioItems: (ids: number[]) =>
    request<{ deleted: boolean; deleted_count: number }>('/api/portfolio/bulk-delete', {
      method: 'POST',
      body: JSON.stringify({ ids }),
    }),

  clearPortfolio: () =>
    request<{ cleared: boolean; deleted_count: number }>('/api/portfolio', {
      method: 'DELETE',
    }),

  // ---- Sales & Realized P&L ----

  getSales: () => request<SalesSummaryResponse>('/api/sales'),

  getHistoricalSaleContext: (
    date: string,
    symbol?: string,
    category?: AssetCategory,
  ) => {
    const params = new URLSearchParams({ date });
    if (symbol) params.set('symbol', symbol);
    if (category) params.set('category', category);
    return request<HistoricalSaleContextResponse>(
      `/api/sales/historical-context?${params.toString()}`,
    );
  },

  createSale: (payload: {
    portfolio_item_id?: number;
    symbol?: string;
    name?: string;
    category?: AssetCategory;
    quantity: number;
    buy_cost?: number;
    sell_price: number;
    currency?: CurrencyCode;
    sold_at: string;
    usd_try_at_sale?: number;
    gram_gold_at_sale?: number;
    notes?: string;
  }) =>
    request<SaleTransactionItem>('/api/sales', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getSaleTodayValue: (saleId: number, customInflation?: number | null) => {
    const q =
      customInflation !== undefined && customInflation !== null
        ? `?custom_inflation=${encodeURIComponent(String(customInflation))}`
        : '';
    return request<SaleTodayAnalysisResponse>(`/api/sales/${saleId}/today-value${q}`);
  },

  deleteSale: (id: number) => request(`/api/sales/${id}`, { method: 'DELETE' }),

  bulkDeleteSales: (ids: number[]) =>
    request<{ deleted: boolean; deleted_count: number }>('/api/sales/bulk-delete', {
      method: 'POST',
      body: JSON.stringify({ ids }),
    }),

  clearAllSales: () =>
    request<{ cleared: boolean; deleted_count: number }>('/api/sales', {
      method: 'DELETE',
    }),

  getWatchlistGroups: () => request<WatchlistGroup[]>('/api/watchlist/lists'),

  createWatchlistGroup: (payload: { name: string; color: string }) =>
    request<WatchlistGroup>('/api/watchlist/lists', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateWatchlistGroup: (id: number, payload: { name?: string; color?: string }) =>
    request<WatchlistGroup>(`/api/watchlist/lists/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteWatchlistGroup: (id: number) =>
    request<{ deleted: boolean; id: number }>(`/api/watchlist/lists/${id}`, {
      method: 'DELETE',
    }),

  clearWatchlistItems: (listId: number) =>
    request<{ cleared: boolean; list_id: number; deleted_count: number }>(
      `/api/watchlist/lists/${listId}/items`,
      { method: 'DELETE' },
    ),

  bulkDeleteWatchlistItems: (listId: number, symbols: string[]) =>
    request<{ deleted: boolean; list_id: number; deleted_count: number }>(
      `/api/watchlist/lists/${listId}/bulk-delete`,
      {
        method: 'POST',
        body: JSON.stringify({ symbols }),
      },
    ),

  getSymbolMemberships: (symbol: string) =>
    request<number[]>(
      `/api/watchlist/memberships?symbol=${encodeURIComponent(symbol)}`,
    ),

  getWatchlist: (listId?: number | null, refresh = false, cacheOnly = false) => {
    const params = new URLSearchParams({
      refresh: String(refresh),
      cache_only: String(cacheOnly),
    });
    if (listId !== undefined && listId !== null) {
      params.set('list_id', String(listId));
    }
    return request<WatchlistItem[]>(`/api/watchlist?${params.toString()}`);
  },

  addWatchlist: (payload: {
    symbol: string;
    name?: string;
    category: WatchlistCategory;
    list_id?: number;
  }) =>
    request<WatchlistItem>('/api/watchlist', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  removeWatchlist: (symbol: string, listId?: number | null) => {
    const q = listId !== undefined && listId !== null ? `?list_id=${listId}` : '';
    return request(`/api/watchlist/${encodeURIComponent(symbol)}${q}`, {
      method: 'DELETE',
    });
  },

  getNewsFeed: (
    symbol: string,
    category: AssetCategory,
    name?: string,
    refresh = false,
  ) => {
    const params = new URLSearchParams({
      symbol,
      category,
      refresh: String(refresh),
    });
    if (name) params.set('name', name);
    return request<NewsFeedResponse>(`/api/news/feed?${params.toString()}`);
  },

  getArticle: (params: {
    url: string;
    title: string;
    source: string;
    published_at: string;
    summary: string;
    symbol?: string;
  }) => {
    const q = new URLSearchParams({
      url: params.url,
      title: params.title,
      source: params.source,
      published_at: params.published_at,
      summary: params.summary,
      symbol: params.symbol || '',
    });
    return request<ArticleDetailResponse>(`/api/news/article?${q.toString()}`);
  },

  // ---- AI Analyst & Investor Profile ----

  getAiSettings: () => request<AiSettingsResponse>('/api/ai/settings'),

  updateAiSettings: (payload: {
    provider: AiProvider;
    model: string;
    base_url: string;
    api_key?: string;
    clear_api_key?: boolean;
    use_google_search: boolean;
  }) =>
    request<AiSettingsResponse>('/api/ai/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  testAiConnection: () =>
    request<AiTestResponse>('/api/ai/settings/test', { method: 'POST' }),

  getOllamaModels: (baseUrl = '') =>
    request<string[]>(`/api/ai/ollama/models?base_url=${encodeURIComponent(baseUrl)}`),

  getInvestorProfile: () => request<InvestorProfileComputed>('/api/ai/profile'),

  updateInvestorProfile: (payload: {
    risk_tolerance: RiskTolerance;
    horizon: InvestHorizon;
    primary_goal: InvestGoal;
    preferred_markets: AssetCategory[];
    custom_notes: string;
  }) =>
    request<InvestorProfileComputed>('/api/ai/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  trackActivity: (payload: {
    event_type: string;
    symbol?: string;
    category?: string;
    detail?: Record<string, unknown>;
  }) =>
    request('/api/ai/activity', {
      method: 'POST',
      body: JSON.stringify(payload),
    }).catch(() => undefined),

  getAiBriefing: () => request<AiBriefingReport>('/api/ai/briefing'),

  generateAiBriefing: (refreshMarket = false) =>
    request<AiBriefingReport>(`/api/ai/briefing/generate?refresh_market=${refreshMarket}`, {
      method: 'POST',
    }),

  getAiChat: () => request<AiChatMessage[]>('/api/ai/chat'),

  sendAiChat: (message: string) =>
    request<AiChatResponse>('/api/ai/chat', {
      method: 'POST',
      body: JSON.stringify({ message }),
    }),

  clearAiChat: () => request('/api/ai/chat', { method: 'DELETE' }),
};
