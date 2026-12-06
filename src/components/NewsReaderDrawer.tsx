import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Clock,
  ExternalLink,
  Loader2,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatDateTimeTr, openExternalUrl } from '../lib/format';
import { ArticleDetailResponse, NewsItem } from '../types/finance';

interface NewsReaderDrawerProps {
  newsItem: NewsItem | null;
  onClose: () => void;
}

export const NewsReaderDrawer: React.FC<NewsReaderDrawerProps> = ({ newsItem, onClose }) => {
  const [article, setArticle] = useState<ArticleDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fontSize, setFontSize] = useState<'sm' | 'md' | 'lg'>('md');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (newsItem) {
      window.addEventListener('keydown', onKeyDown);
    }
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [newsItem, onClose]);

  useEffect(() => {
    if (!newsItem) {
      setArticle(null);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    setArticle(null);

    api
      .getArticle({
        url: newsItem.url,
        title: newsItem.title,
        source: newsItem.source,
        published_at: newsItem.published_at,
        summary: newsItem.summary,
        symbol: newsItem.symbol,
      })
      .then((res) => {
        if (!cancelled) setArticle(res);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Makale yüklenemedi.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [newsItem]);

  if (!newsItem) return null;

  const textSizeClass =
    fontSize === 'sm'
      ? 'text-[14px] leading-relaxed'
      : fontSize === 'lg'
      ? 'text-[17px] leading-8'
      : 'text-[15.5px] leading-7';

  const targetUrl = article?.resolved_url || newsItem.url;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/60 backdrop-blur-[2px] transition-opacity"
      />

      {/* Slide-over Panel */}
      <aside className="relative w-full max-w-2xl h-full bg-surface-900 border-l border-white/[0.08] shadow-2xl shadow-black/70 flex flex-col z-10">
        {/* Top Toolbar */}
        <div className="h-14 px-5 border-b border-white/[0.07] flex items-center justify-between gap-3 shrink-0 bg-surface-900/95">
          <div className="flex items-center gap-2 text-xs text-slate-300 font-medium">
            <BookOpen className="w-4 h-4 text-emerald-400" />
            <span>Uygulama İçi Okuma Modu</span>
          </div>

          <div className="flex items-center gap-2">
            {/* Font size selector */}
            <div className="flex items-center bg-surface-850 border border-white/[0.06] rounded-lg p-0.5 text-xs">
              {(['sm', 'md', 'lg'] as const).map((sz, idx) => (
                <button
                  key={sz}
                  onClick={() => setFontSize(sz)}
                  className={`px-2 py-0.5 rounded-md transition-colors ${
                    fontSize === sz
                      ? 'bg-surface-700 text-white font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {idx === 0 ? 'A-' : idx === 1 ? 'A' : 'A+'}
                </button>
              ))}
            </div>

            <button
              onClick={() => openExternalUrl(targetUrl)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/25 text-xs font-medium transition-colors"
            >
              <span>Kaynağa Git</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors"
              aria-label="Kapat"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Reader Body */}
        <div className="flex-1 overflow-y-auto px-7 py-6">
          {/* Metadata */}
          <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-400 mb-3">
            <span className="px-2.5 py-0.5 rounded-full bg-white/[0.06] text-slate-200 font-medium">
              {article?.source || newsItem.source}
            </span>
            <span>•</span>
            <span>{formatDateTimeTr(article?.published_at || newsItem.published_at) || newsItem.published_label}</span>
            {article && (
              <>
                <span>•</span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  {article.reading_time_min} dk okuma
                </span>
              </>
            )}
          </div>

          {/* Headline */}
          <h2 className="text-2xl font-bold text-white leading-snug tracking-tight">
            {article?.title || newsItem.title}
          </h2>

          {loading && (
            <div className="mt-10 flex flex-col items-center justify-center gap-3 text-slate-400 py-12">
              <Loader2 className="w-7 h-7 animate-spin text-emerald-400" />
              <p className="text-sm">Haber metni temizleniyor ve hazırlanıyor...</p>
            </div>
          )}

          {error && !loading && (
            <div className="mt-6 rounded-xl bg-rose-500/10 border border-rose-500/25 p-4 text-sm text-rose-200 space-y-2">
              <div className="flex items-center gap-2 font-medium">
                <AlertCircle className="w-4 h-4 text-rose-400" />
                <span>İçerik getirilemedi</span>
              </div>
              <p className="text-xs text-rose-200/80">{error}</p>
              {newsItem.summary && (
                <p className="text-sm text-slate-200 pt-2 border-t border-white/[0.06]">
                  {newsItem.summary}
                </p>
              )}
            </div>
          )}

          {article && !loading && (
            <div className="mt-6 space-y-5">
              {article.lead_image && (
                <div className="rounded-xl overflow-hidden border border-white/[0.07] bg-surface-950 max-h-64">
                  <img
                    src={article.lead_image}
                    alt=""
                    className="w-full h-full object-cover max-h-64"
                    onError={(e) => {
                      (e.currentTarget.parentElement as HTMLElement).style.display = 'none';
                    }}
                  />
                </div>
              )}

              {!article.extraction_ok && article.fallback_note && (
                <div className="rounded-xl bg-amber-500/10 border border-amber-500/20 px-4 py-3 text-xs text-amber-200 flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>{article.fallback_note}</span>
                </div>
              )}

              <article className={`space-y-4 text-slate-200/95 ${textSizeClass}`}>
                {article.paragraphs.map((para, idx) => (
                  <p key={idx}>{para}</p>
                ))}
              </article>

              <div className="pt-6 mt-8 border-t border-white/[0.07] flex items-center justify-between gap-4">
                <div className="text-xs text-slate-400 truncate">
                  Kaynak: <span className="text-slate-300">{article.source}</span>
                </div>
                <button
                  onClick={() => openExternalUrl(targetUrl)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-surface-800 hover:bg-surface-700 text-slate-100 border border-white/[0.08] text-xs font-medium transition-colors shrink-0"
                >
                  <span>Orijinal Sayfada Aç</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
