import {
  ArticleDetailResponse,
  AssetCategory,
  AssetValidateResponse,
  CurrencyCode,
  FxSummaryResponse,
  HistoryRange,
  HistoryResponse,
  NewsFeedResponse,
  PortfolioSummary,
  QuoteResponse,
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

  getFx: (refresh = false) =>
    request<FxSummaryResponse>(`/api/market/fx?refresh=${refresh}`),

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

  getPortfolioSummary: (refresh = false) =>
    request<PortfolioSummary>(`/api/portfolio/summary?refresh=${refresh}`),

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

  getSymbolMemberships: (symbol: string) =>
    request<number[]>(
      `/api/watchlist/memberships?symbol=${encodeURIComponent(symbol)}`,
    ),

  getWatchlist: (listId?: number | null, refresh = false) => {
    const params = new URLSearchParams({ refresh: String(refresh) });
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
  }) => {
    const q = new URLSearchParams(params);
    return request<ArticleDetailResponse>(`/api/news/article?${q.toString()}`);
  },
};
