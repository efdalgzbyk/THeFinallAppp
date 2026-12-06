import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Bot,
  CheckCircle2,
  Compass,
  Info,
  Loader2,
  MessageSquare,
  Plus,
  Radar,
  RefreshCw,
  Send,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  UserCheck,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  categoryBadgeClass,
  categoryLabel,
  formatPercent,
  formatTimeShort,
} from '../lib/format';
import {
  AiBriefingReport,
  AiChatMessage,
  AiSettingsResponse,
  AssetCategory,
  InvestGoal,
  InvestHorizon,
  InvestorProfileComputed,
  NewsItem,
  RiskTolerance,
  SelectedAssetRef,
  WatchlistCategory,
} from '../types/finance';

interface AiAnalystViewProps {
  briefing: AiBriefingReport | null;
  briefingLoading: boolean;
  aiSettings: AiSettingsResponse | null;
  profile: InvestorProfileComputed | null;
  onGenerateBriefing: () => Promise<void>;
  onOpenSettings: () => void;
  onProfileUpdated: (updated: InvestorProfileComputed) => void;
  onSelectAsset: (asset: SelectedAssetRef) => void;
  onAddWatchlist: (symbol: string, category: WatchlistCategory) => Promise<void>;
  onOpenArticle: (item: NewsItem) => void;
}

type AiSubTab = 'briefing' | 'recommendations' | 'profile' | 'chat';

const QUICK_PROMPTS = [
  'Portföyümdeki en büyük risk ve konsantrasyon noktası nedir?',
  'Dolar/TL yükselirse veya yatay kalırsa portföyüm nasıl etkilenir?',
  'Yatırımcı profilime göre portföyümdeki eksikliği kapatacak 3 hisse veya TEFAS fonu öner.',
  'Bugün piyasadaki öne çıkan gelişmeler hangi hisselerimi doğrudan etkiliyor?',
];

const ACTION_BADGES: Record<string, string> = {
  TUT: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25',
  DENGELE: 'bg-amber-500/15 text-amber-300 border-amber-500/25',
  IZLE: 'bg-rose-500/15 text-rose-300 border-rose-500/25',
  FIRSAT: 'bg-sky-500/15 text-sky-300 border-sky-500/25',
};

export const AiAnalystView: React.FC<AiAnalystViewProps> = ({
  briefing,
  briefingLoading,
  aiSettings,
  profile,
  onGenerateBriefing,
  onOpenSettings,
  onProfileUpdated,
  onSelectAsset,
  onAddWatchlist,
  onOpenArticle,
}) => {
  const [subTab, setSubTab] = useState<AiSubTab>('briefing');
  const [addedRecs, setAddedRecs] = useState<Record<string, boolean>>({});

  // Profile Editor state
  const [riskTolerance, setRiskTolerance] = useState<RiskTolerance>('moderate');
  const [horizon, setHorizon] = useState<InvestHorizon>('long');
  const [primaryGoal, setPrimaryGoal] = useState<InvestGoal>('balanced');
  const [preferredMarkets, setPreferredMarkets] = useState<AssetCategory[]>([
    'BIST',
    'US',
    'TEFAS',
    'CASH_GOLD',
  ]);
  const [customNotes, setCustomNotes] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSavedToast, setProfileSavedToast] = useState(false);

  // Chat state
  const [chatMessages, setChatMessages] = useState<AiChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatSending, setChatSending] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!profile) return;
    setRiskTolerance(profile.risk_tolerance);
    setHorizon(profile.horizon);
    setPrimaryGoal(profile.primary_goal);
    setPreferredMarkets(profile.preferred_markets);
    setCustomNotes(profile.custom_notes || '');
  }, [profile]);

  useEffect(() => {
    api
      .getAiChat()
      .then(setChatMessages)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (subTab === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatMessages, subTab]);

  const handleToggleMarket = (cat: AssetCategory) => {
    setPreferredMarkets((prev) => {
      if (prev.includes(cat)) {
        if (prev.length === 1) return prev;
        return prev.filter((c) => c !== cat);
      }
      return [...prev, cat];
    });
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileSavedToast(false);
    try {
      const updated = await api.updateInvestorProfile({
        risk_tolerance: riskTolerance,
        horizon,
        primary_goal: primaryGoal,
        preferred_markets: preferredMarkets,
        custom_notes: customNotes,
      });
      onProfileUpdated(updated);
      setProfileSavedToast(true);
      setTimeout(() => setProfileSavedToast(false), 3000);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSendChat = async (textOverride?: string) => {
    const text = (textOverride ?? chatInput).trim();
    if (!text || chatSending) return;
    setChatInput('');
    setChatSending(true);

    // Optimistic user bubble
    const tempId = Date.now();
    setChatMessages((prev) => [
      ...prev,
      {
        id: tempId,
        role: 'user',
        content: text,
        provider: '',
        model: '',
        created_at: new Date().toISOString(),
      },
    ]);

    try {
      const res = await api.sendAiChat(text);
      setChatMessages((prev) => [
        ...prev.filter((m) => m.id !== tempId),
        res.user_message,
        res.assistant_message,
      ]);
    } catch {
      setChatMessages((prev) => [
        ...prev,
        {
          id: tempId + 1,
          role: 'assistant',
          content: 'Yanıt alınırken geçici bir hata oluştu. Lütfen AI Ayarları bağlantınızı kontrol edin.',
          provider: 'Sistem',
          model: '',
          created_at: new Date().toISOString(),
        },
      ]);
    } finally {
      setChatSending(false);
    }
  };

  const handleClearChat = async () => {
    await api.clearAiChat();
    setChatMessages([]);
  };

  const providerBadge = (() => {
    if (!aiSettings) return 'Yerel Akıllı Motor';
    if (aiSettings.effective_mode === 'gemini') return `Google Gemini • ${aiSettings.model}`;
    if (aiSettings.effective_mode === 'openai') return `OpenAI-Uyumlu • ${aiSettings.model}`;
    if (aiSettings.effective_mode === 'ollama') return `Yerel Ollama • ${aiSettings.model}`;
    return 'Yerel Akıllı Motor (API Anahtarı Yok)';
  })();

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-white flex items-center gap-2">
              <Sparkles className="w-6 h-6 text-emerald-400" />
              <span>AI Analist & Piyasa Radarı</span>
            </h1>
            <span
              className={`text-[11px] font-medium px-2.5 py-1 rounded-full border ${
                aiSettings?.effective_mode === 'local_engine'
                  ? 'bg-amber-500/12 text-amber-300 border-amber-500/25'
                  : 'bg-emerald-500/12 text-emerald-300 border-emerald-500/25'
              }`}
            >
              {providerBadge}
            </span>
          </div>
          <p className="text-sm text-slate-400 mt-0.5">
            Portföyünüzü, davranışsal profilinizi ve canlı piyasa gelişmelerini birleştirerek kişisel analiz ve hisse önerileri üretir.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={onOpenSettings}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-surface-900 hover:bg-surface-800 text-slate-200 border border-white/[0.08] text-xs font-medium transition-colors"
          >
            <Settings className="w-4 h-4 text-slate-400" />
            <span>AI Ayarları</span>
          </button>

          <button
            onClick={onGenerateBriefing}
            disabled={briefingLoading}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-surface-950 font-semibold text-xs transition-colors shadow-lg shadow-emerald-500/20 disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${briefingLoading ? 'animate-spin' : ''}`} />
            <span>{briefingLoading ? 'Analiz Ediliyor...' : 'Yeni Analiz Oluştur'}</span>
          </button>
        </div>
      </div>

      {/* Prompt banner if API key not configured yet */}
      {aiSettings?.effective_mode === 'local_engine' && (
        <div className="rounded-2xl bg-gradient-to-r from-indigo-500/10 via-surface-900 to-emerald-500/10 border border-emerald-500/20 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs text-slate-200">
            <Bot className="w-5 h-5 text-emerald-400 shrink-0" />
            <span>
              Şu an <strong>Yerel Akıllı Analiz Motoru</strong> ile gerçek portföy ve canlı haber verileriniz yorumlanıyor.{' '}
              <strong>Google Gemini</strong> (canlı Google aramalı), <strong>OpenAI/OpenRouter</strong> veya <strong>Yerel Ollama</strong> bağlayarak tam yapay zeka derinliğini açabilirsiniz.
            </span>
          </div>
          <button
            onClick={onOpenSettings}
            className="shrink-0 px-3.5 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 text-xs font-semibold transition-colors"
          >
            Sağlayıcı Bağla
          </button>
        </div>
      )}

      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 bg-surface-900 p-1.5 rounded-2xl border border-white/[0.06] w-fit">
        {(
          [
            { id: 'briefing', label: 'Portföy Yorumu & Radar', icon: Radar },
            { id: 'recommendations', label: 'Hisse & Fon Önerileri', icon: Compass },
            { id: 'profile', label: 'Yatırımcı Profilim', icon: UserCheck },
            { id: 'chat', label: 'AI Sohbet', icon: MessageSquare },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setSubTab(t.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                active
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                  : 'text-slate-400 hover:text-slate-100 border border-transparent'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: BRIEFING & MARKET RADAR */}
      {subTab === 'briefing' && (
        <div className="space-y-5">
          {briefingLoading && !briefing ? (
            <div className="rounded-2xl bg-surface-900 border border-white/[0.06] p-14 flex flex-col items-center justify-center gap-3 text-slate-400">
              <Loader2 className="w-8 h-8 animate-spin text-emerald-400" />
              <div className="text-sm font-medium text-slate-200">
                Portföyünüz, profiliniz ve piyasa haberleri analiz ediliyor...
              </div>
            </div>
          ) : briefing ? (
            <>
              {/* Executive Hero Card */}
              <div className="rounded-2xl bg-gradient-to-br from-surface-900 via-surface-900 to-emerald-950/25 border border-white/[0.07] p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-2 max-w-3xl">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/25 font-medium">
                        {briefing.investor_persona}
                      </span>
                      <span className="text-slate-400">
                        {briefing.provider_used} • {formatTimeShort(briefing.generated_at)}
                      </span>
                    </div>
                    <h2 className="text-xl font-bold text-white leading-snug">
                      {briefing.headline}
                    </h2>
                    <p className="text-sm text-slate-300 leading-relaxed">
                      {briefing.executive_summary}
                    </p>
                  </div>

                  {/* Health Score Ring */}
                  <div className="shrink-0 rounded-2xl bg-surface-950/70 border border-white/[0.07] px-5 py-4 text-center min-w-[130px]">
                    <div className="text-[11px] uppercase tracking-wider text-slate-400">
                      Portföy Sağlığı
                    </div>
                    <div className="text-3xl font-bold text-emerald-400 tabular-nums mt-1">
                      {briefing.health_score}
                      <span className="text-sm text-slate-500 font-normal">/100</span>
                    </div>
                  </div>
                </div>

                {/* Live Benchmarks Strip */}
                {briefing.market_benchmarks.length > 0 && (
                  <div className="mt-5 pt-4 border-t border-white/[0.06] flex flex-wrap gap-2.5">
                    {briefing.market_benchmarks.map((b) => {
                      const up = b.change_percent >= 0;
                      return (
                        <div
                          key={b.symbol}
                          className="px-3 py-1.5 rounded-xl bg-surface-950/60 border border-white/[0.05] flex items-center gap-2 text-xs"
                        >
                          <span className="text-slate-400">{b.label}</span>
                          <span className="font-semibold text-white tabular-nums">
                            {new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 }).format(b.price)}
                          </span>
                          <span
                            className={`font-semibold tabular-nums ${
                              up ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {formatPercent(b.change_percent)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Strengths vs Risks */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <section className="rounded-2xl bg-surface-900 border border-white/[0.06] p-5 space-y-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    <span>Portföyün Güçlü Yönleri</span>
                  </div>
                  <ul className="space-y-2.5">
                    {briefing.portfolio_strengths.map((s, i) => (
                      <li key={i} className="flex items-start gap-2.5 text-sm text-slate-200 leading-relaxed">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        <span>{s}</span>
                      </li>
                    ))}
                  </ul>
                </section>

                <section className="rounded-2xl bg-surface-900 border border-white/[0.06] p-5 space-y-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-amber-300">
                    <AlertTriangle className="w-4 h-4 text-amber-400" />
                    <span>Riskler ve Dikkat Noktaları</span>
                  </div>
                  <ul className="space-y-2.5">
                    {briefing.portfolio_risks.map((r, i) => (
                      <li key={i} className="flex items-start gap-2.5 text-sm text-slate-200 leading-relaxed">
                        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                        <span>{r}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              </div>

              {/* Position-by-Position Action Highlights */}
              {briefing.portfolio_highlights.length > 0 && (
                <section className="rounded-2xl bg-surface-900 border border-white/[0.06] p-5">
                  <h3 className="text-sm font-semibold text-white mb-3.5">
                    Öne Çıkan Pozisyon Değerlendirmeleri
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {briefing.portfolio_highlights.map((h, i) => (
                      <div
                        key={`${h.symbol}-${i}`}
                        className="p-3.5 rounded-xl bg-surface-850/80 border border-white/[0.05] space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-sm text-white">{h.symbol}</span>
                          <span
                            className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                              ACTION_BADGES[h.action] || ACTION_BADGES.TUT
                            }`}
                          >
                            {h.action}
                          </span>
                        </div>
                        <p className="text-xs text-slate-300 leading-relaxed">{h.note}</p>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Market Radar / Key Developments */}
              <section className="rounded-2xl bg-surface-900 border border-white/[0.06] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-white flex items-center gap-2">
                      <Radar className="w-4 h-4 text-sky-400" />
                      <span>Piyasa Radarı & Öne Çıkan Gelişmeler</span>
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {briefing.market_pulse_summary}
                    </p>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {briefing.market_radar.map((item, idx) => {
                    const impactStyle =
                      item.impact === 'positive'
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25'
                        : item.impact === 'negative'
                        ? 'bg-rose-500/15 text-rose-300 border-rose-500/25'
                        : 'bg-slate-500/15 text-slate-300 border-slate-500/25';
                    const ImpactIcon =
                      item.impact === 'positive'
                        ? TrendingUp
                        : item.impact === 'negative'
                        ? TrendingDown
                        : Activity;

                    return (
                      <div
                        key={idx}
                        className="p-4 rounded-xl bg-surface-850/75 border border-white/[0.05] hover:border-white/[0.1] transition-colors space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border ${impactStyle}`}
                            >
                              <ImpactIcon className="w-3 h-3" />
                              {item.impact === 'positive'
                                ? 'Pozitif'
                                : item.impact === 'negative'
                                ? 'Risk / Negatif'
                                : 'Nötr'}
                            </span>
                            <span className="text-[11px] text-slate-400">{item.scope}</span>
                            {item.source && (
                              <span className="text-[11px] text-slate-500">• {item.source}</span>
                            )}
                          </div>

                          {item.url && (
                            <button
                              onClick={() =>
                                onOpenArticle({
                                  id: `radar-${idx}`,
                                  title: item.title,
                                  source: item.source || 'Piyasa Radarı',
                                  published_at: briefing.generated_at,
                                  published_label: 'Güncel',
                                  url: item.url!,
                                  summary: item.portfolio_effect,
                                  symbol: item.related_symbols[0] || '',
                                })
                              }
                              className="text-xs text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1"
                            >
                              <span>Haberi Oku</span>
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        <h4 className="text-sm font-semibold text-white leading-snug">
                          {item.title}
                        </h4>
                        <p className="text-xs text-slate-300 leading-relaxed">
                          <strong className="text-slate-200">Portföy Etkisi:</strong>{' '}
                          {item.portfolio_effect}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </section>
            </>
          ) : null}
        </div>
      )}

      {/* TAB 2: PERSONALIZED STOCK & FUND RECOMMENDATIONS */}
      {subTab === 'recommendations' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-surface-900 border border-white/[0.06] p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-white">
                Profilinize Özel Hisse ve TEFAS Fon Fikirleri
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {profile?.persona_title || 'Yatırımcı profiliniz'} ve portföyünüzdeki çeşitlendirme boşluklarına göre seçildi.
              </p>
            </div>
            <button
              onClick={() => setSubTab('profile')}
              className="text-xs font-medium text-emerald-400 hover:text-emerald-300"
            >
              Profil Tercihlerini Düzenle →
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(briefing?.recommendations || []).map((rec) => {
              const dispSym = rec.symbol.replace('.IS', '');
              const alreadyAdded = addedRecs[rec.symbol];
              return (
                <div
                  key={rec.symbol}
                  className="rounded-2xl bg-surface-900 border border-white/[0.06] hover:border-emerald-500/30 p-5 flex flex-col justify-between gap-4 transition-colors"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-lg font-bold text-white">{dispSym}</span>
                          <span
                            className={`text-[10px] font-medium px-2 py-0.5 rounded-full border ${categoryBadgeClass(
                              rec.category,
                            )}`}
                          >
                            {categoryLabel(rec.category)}
                          </span>
                        </div>
                        <div className="text-xs text-slate-400 mt-0.5">{rec.name}</div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-[10px] uppercase tracking-wider text-slate-400">
                          Profil Uyumu
                        </div>
                        <div className="text-base font-bold text-emerald-400 tabular-nums">
                          %{rec.fit_score}
                        </div>
                      </div>
                    </div>

                    <div className="inline-block text-[11px] font-medium px-2.5 py-1 rounded-lg bg-white/[0.04] text-sky-300 border border-white/[0.06]">
                      {rec.theme}
                    </div>

                    <p className="text-sm text-slate-200 leading-relaxed">{rec.rationale}</p>

                    <div className="rounded-xl bg-amber-500/8 border border-amber-500/20 px-3 py-2 text-xs text-amber-200/90">
                      <strong>Risk / Takip Notu:</strong> {rec.risk_note}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-white/[0.06] flex items-center gap-2">
                    <button
                      onClick={() =>
                        onSelectAsset({
                          symbol: rec.symbol,
                          display_symbol: dispSym,
                          name: rec.name,
                          category: rec.category,
                        })
                      }
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-surface-850 hover:bg-surface-800 text-slate-100 border border-white/[0.07] text-xs font-medium transition-colors"
                    >
                      <span>Grafik & Haberleri İncele</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>

                    <button
                      disabled={alreadyAdded}
                      onClick={async () => {
                        await onAddWatchlist(rec.symbol, rec.category);
                        setAddedRecs((prev) => ({ ...prev, [rec.symbol]: true }));
                      }}
                      className={`inline-flex items-center gap-1.5 py-2 px-3.5 rounded-xl text-xs font-semibold transition-colors ${
                        alreadyAdded
                          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                          : 'bg-emerald-500 hover:bg-emerald-400 text-surface-950'
                      }`}
                    >
                      {alreadyAdded ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Eklendi</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5" />
                          <span>Takip Et</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="rounded-xl bg-surface-900/70 border border-white/[0.05] px-4 py-3 text-xs text-slate-400 flex items-center gap-2">
            <Info className="w-4 h-4 text-slate-400 shrink-0" />
            <span>
              {briefing?.disclaimer ||
                'Bu öneriler bilgilendirme ve analiz amaçlıdır; SPK kapsamında yatırım tavsiyesi değildir.'}
            </span>
          </div>
        </div>
      )}

      {/* TAB 3: INVESTOR PROFILE & BEHAVIORAL TRACKING */}
      {subTab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Computed Live Persona */}
          <section className="lg:col-span-5 rounded-2xl bg-surface-900 border border-white/[0.06] p-5 space-y-5">
            <div>
              <div className="text-xs font-medium text-emerald-400 uppercase tracking-wider">
                AI Tarafından Çıkarılan Profil
              </div>
              <h2 className="text-xl font-bold text-white mt-1">
                {profile?.persona_title || 'Hesaplanıyor...'}
              </h2>
              <p className="text-xs text-slate-300 leading-relaxed mt-2">
                {profile?.persona_summary}
              </p>
            </div>

            {/* Scores */}
            <div className="space-y-3">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-400">Risk İştahı Skoru</span>
                  <span className="font-semibold text-white tabular-nums">
                    {profile?.risk_score ?? 50}/100
                  </span>
                </div>
                <div className="h-2 rounded-full bg-surface-850 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-amber-400 to-rose-500"
                    style={{ width: `${profile?.risk_score ?? 50}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-400">Çeşitlendirme Skoru</span>
                  <span className="font-semibold text-white tabular-nums">
                    {profile?.diversification_score ?? 60}/100
                  </span>
                </div>
                <div className="h-2 rounded-full bg-surface-850 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-500"
                    style={{ width: `${profile?.diversification_score ?? 60}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <div className="rounded-xl bg-surface-850/80 border border-white/[0.05] p-3">
                  <div className="text-[11px] text-slate-400">Döviz & Altın Koruması</div>
                  <div className="text-lg font-bold text-white tabular-nums mt-0.5">
                    %{(profile?.fx_exposure_percent ?? 0).toFixed(1)}
                  </div>
                </div>
                <div className="rounded-xl bg-surface-850/80 border border-white/[0.05] p-3">
                  <div className="text-[11px] text-slate-400">En Yüksek Tekil Pay</div>
                  <div className="text-lg font-bold text-white tabular-nums mt-0.5">
                    {profile?.top_concentration_symbol || '—'}{' '}
                    <span className="text-xs text-slate-400">
                      %{(profile?.top_concentration_percent ?? 0).toFixed(0)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Observed Behavior */}
            <div className="pt-4 border-t border-white/[0.06] space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-200">Gözlemlenen İlgi Alanlarınız</span>
                <span className="text-slate-500 tabular-nums">
                  {profile?.recent_activity_count ?? 0} etkileşim kaydı
                </span>
              </div>
              {profile && profile.observed_interests.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {profile.observed_interests.map((intItem) => (
                    <span
                      key={intItem.symbol}
                      className="px-2.5 py-1 rounded-lg bg-surface-850 border border-white/[0.07] text-xs text-slate-200"
                    >
                      {intItem.symbol}{' '}
                      <span className="text-emerald-400 font-semibold">×{intItem.count}</span>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400">
                  Hisse inceledikçe, haber okudukça ve portföyünüzü güncelledikçe AI ilgi alanlarınızı otomatik öğrenecektir.
                </p>
              )}
            </div>
          </section>

          {/* Editable Preferences Form */}
          <form
            onSubmit={handleSaveProfile}
            className="lg:col-span-7 rounded-2xl bg-surface-900 border border-white/[0.06] p-5 space-y-5"
          >
            <div>
              <h3 className="text-base font-semibold text-white">Yatırım Tercihleriniz</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                AI önerileri bu tercihlerinizi gerçek portföy ve izleme davranışlarınızla birleştirir.
              </p>
            </div>

            {/* Risk Tolerance */}
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-2">
                Risk Toleransı
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'conservative', label: 'Düşük / Muhafazakar' },
                    { id: 'moderate', label: 'Orta / Dengeli' },
                    { id: 'aggressive', label: 'Yüksek / Büyüme' },
                  ] as const
                ).map((opt) => (
                  <button
                    type="button"
                    key={opt.id}
                    onClick={() => setRiskTolerance(opt.id)}
                    className={`py-2.5 px-3 rounded-xl text-xs font-medium border transition-colors ${
                      riskTolerance === opt.id
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                        : 'bg-surface-850 text-slate-400 border-white/[0.06] hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Horizon */}
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-2">
                Yatırım Vadesi
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'short', label: 'Kısa Vade (<1 Yıl)' },
                    { id: 'medium', label: 'Orta Vade (1-3 Yıl)' },
                    { id: 'long', label: 'Uzun Vade (3+ Yıl)' },
                  ] as const
                ).map((opt) => (
                  <button
                    type="button"
                    key={opt.id}
                    onClick={() => setHorizon(opt.id)}
                    className={`py-2.5 px-3 rounded-xl text-xs font-medium border transition-colors ${
                      horizon === opt.id
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                        : 'bg-surface-850 text-slate-400 border-white/[0.06] hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Primary Goal */}
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-2">
                Ana Yatırım Hedefi
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    { id: 'growth', label: 'Büyüme' },
                    { id: 'income', label: 'Temettü / Gelir' },
                    { id: 'fx_hedge', label: 'Döviz Koruması' },
                    { id: 'balanced', label: 'Dengeli Karma' },
                  ] as const
                ).map((opt) => (
                  <button
                    type="button"
                    key={opt.id}
                    onClick={() => setPrimaryGoal(opt.id)}
                    className={`py-2 px-2.5 rounded-xl text-xs font-medium border transition-colors ${
                      primaryGoal === opt.id
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                        : 'bg-surface-850 text-slate-400 border-white/[0.06] hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Preferred Markets */}
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-2">
                Öneri Almak İstediğiniz Piyasalar
              </label>
              <div className="flex flex-wrap gap-2">
                {(['BIST', 'US', 'TEFAS', 'CASH_GOLD'] as const).map((cat) => {
                  const active = preferredMarkets.includes(cat);
                  return (
                    <button
                      type="button"
                      key={cat}
                      onClick={() => handleToggleMarket(cat)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors ${
                        active
                          ? 'bg-sky-500/15 text-sky-300 border-sky-500/35'
                          : 'bg-surface-850 text-slate-400 border-white/[0.06]'
                      }`}
                    >
                      {categoryLabel(cat)}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Custom Notes */}
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                AI için Özel Notlarınız / Kısıtlarınız
              </label>
              <textarea
                rows={3}
                value={customNotes}
                onChange={(e) => setCustomNotes(e.target.value)}
                placeholder="Örn: Aylık düzenli ekleme yapıyorum, teknoloji ve ihracat şirketlerini tercih ediyorum..."
                className="w-full bg-surface-850 border border-white/[0.08] focus:border-emerald-500/50 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 outline-none resize-none"
              />
            </div>

            <div className="flex items-center justify-between pt-1">
              {profileSavedToast ? (
                <span className="text-xs text-emerald-400 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  Profil güncellendi! Yeni öneriler için &ldquo;Yeni Analiz Oluştur&rdquo;a basabilirsiniz.
                </span>
              ) : (
                <span />
              )}

              <button
                type="submit"
                disabled={savingProfile}
                className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-surface-950 font-semibold text-xs inline-flex items-center gap-2 disabled:opacity-50"
              >
                {savingProfile && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Profili Kaydet</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 4: CONTEXT-AWARE AI CHAT */}
      {subTab === 'chat' && (
        <div className="rounded-2xl bg-surface-900 border border-white/[0.06] overflow-hidden flex flex-col h-[calc(100vh-280px)] min-h-[460px]">
          <div className="px-5 py-3.5 border-b border-white/[0.06] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bot className="w-4 h-4 text-emerald-400" />
              <span className="text-sm font-semibold text-white">
                Portföy ve Piyasa AI Sohbeti
              </span>
              <span className="text-[11px] text-slate-400">
                (Canlı portföy + profil + güncel haber bağlamıyla)
              </span>
            </div>
            {chatMessages.length > 0 && (
              <button
                onClick={handleClearChat}
                className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-rose-400 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Sohbeti Temizle</span>
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {chatMessages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center max-w-xl mx-auto space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center">
                  <Sparkles className="w-6 h-6 text-emerald-400" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-white">
                    FinPulse AI Analistinize Sorun
                  </h3>
                  <p className="text-xs text-slate-400 mt-1">
                    Portföy ağırlıklarınız, kur riski, TEFAS fonları, ABD/BIST hisseleri veya güncel piyasa gelişmeleri hakkında doğrudan soru sorabilirsiniz.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full">
                  {QUICK_PROMPTS.map((q) => (
                    <button
                      key={q}
                      onClick={() => handleSendChat(q)}
                      className="text-left p-3 rounded-xl bg-surface-850 hover:bg-surface-800 border border-white/[0.06] text-xs text-slate-200 transition-colors"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              chatMessages.map((msg) => {
                const isUser = msg.role === 'user';
                return (
                  <div
                    key={msg.id}
                    className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                        isUser
                          ? 'bg-emerald-500/20 text-emerald-50 border border-emerald-500/30'
                          : 'bg-surface-850 text-slate-100 border border-white/[0.06]'
                      }`}
                    >
                      <div>{msg.content}</div>
                      {!isUser && msg.provider && (
                        <div className="mt-2 pt-1.5 border-t border-white/[0.05] text-[10px] text-slate-500">
                          {msg.provider} • {formatTimeShort(msg.created_at)}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}

            {chatSending && (
              <div className="flex justify-start">
                <div className="rounded-2xl px-4 py-3 bg-surface-850 border border-white/[0.06] text-xs text-slate-300 flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
                  <span>Portföy ve piyasa verileri inceleniyor...</span>
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendChat();
            }}
            className="p-3.5 border-t border-white/[0.06] bg-surface-950/60 flex items-center gap-2.5"
          >
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Örn: TUPRS ağırlığım fazla mı? Veya profilime göre ABD hissesi öner..."
              className="flex-1 bg-surface-850 border border-white/[0.08] focus:border-emerald-500/50 rounded-xl px-4 py-2.5 text-sm text-white placeholder:text-slate-500 outline-none"
            />
            <button
              type="submit"
              disabled={chatSending || !chatInput.trim()}
              className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-surface-950 font-semibold text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              <span>Gönder</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
