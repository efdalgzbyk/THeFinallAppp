import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Globe,
  KeyRound,
  Loader2,
  RefreshCw,
  Server,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import { api } from '../lib/api';
import { AiProvider, AiSettingsResponse, AiTestResponse } from '../types/finance';

interface AiSettingsModalProps {
  open: boolean;
  settings: AiSettingsResponse | null;
  onClose: () => void;
  onSaved: (updated: AiSettingsResponse) => void;
}

const GEMINI_MODELS = [
  { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen (Önerilen — Hızlı & Dengeli)' },
  { id: 'gemini-4-argon', label: 'Gemini 4 Argon (Derin Analiz & Araştırma)' },
  { id: 'gemini-4-neon', label: 'Gemini 4 Neon (Üst Düzey Muhakeme)' },
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite (Ultra Hızlı / Ekonomik)' },
];

const OPENAI_PRESETS = [
  { label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  { label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', model: 'google/gemini-2.5-flash' },
  { label: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
  { label: 'Groq', baseUrl: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile' },
];

export const AiSettingsModal: React.FC<AiSettingsModalProps> = ({
  open,
  settings,
  onClose,
  onSaved,
}) => {
  const [provider, setProvider] = useState<AiProvider>('gemini');
  const [model, setModel] = useState('gemini-4-hydrogen');
  const [baseUrl, setBaseUrl] = useState('');
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [clearKey, setClearKey] = useState(false);
  const [useGoogleSearch, setUseGoogleSearch] = useState(true);

  const [ollamaModels, setOllamaModels] = useState<string[]>([]);
  const [scanningOllama, setScanningOllama] = useState(false);

  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<AiTestResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setTestResult(null);
    setApiKeyInput('');
    setClearKey(false);
    if (settings) {
      setProvider(settings.provider);
      setModel(settings.model);
      setBaseUrl(settings.base_url || '');
      setUseGoogleSearch(settings.use_google_search);
    }
  }, [open, settings]);

  const handleProviderSelect = (next: AiProvider) => {
    setProvider(next);
    setTestResult(null);
    setError(null);
    if (next === 'gemini') {
      setModel('gemini-4-hydrogen');
      setBaseUrl('');
    } else if (next === 'openai') {
      setBaseUrl('https://api.openai.com/v1');
      setModel('gpt-4o-mini');
    } else if (next === 'ollama') {
      setBaseUrl('http://127.0.0.1:11434');
      setModel('llama3.1');
      scanOllama('http://127.0.0.1:11434');
    }
  };

  const scanOllama = async (urlToScan: string) => {
    setScanningOllama(true);
    try {
      const models = await api.getOllamaModels(urlToScan);
      setOllamaModels(models);
      if (models.length > 0) {
        setModel(models[0]);
      }
    } catch {
      setOllamaModels([]);
    } finally {
      setScanningOllama(false);
    }
  };

  const persistCurrent = async (): Promise<AiSettingsResponse> => {
    const updated = await api.updateAiSettings({
      provider,
      model: model.trim() || (provider === 'gemini' ? 'gemini-4-hydrogen' : 'gpt-4o-mini'),
      base_url: baseUrl.trim(),
      api_key: apiKeyInput.trim() ? apiKeyInput.trim() : undefined,
      clear_api_key: clearKey,
      use_google_search: useGoogleSearch,
    });
    onSaved(updated);
    setApiKeyInput('');
    setClearKey(false);
    return updated;
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await persistCurrent();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ayarlar kaydedilemedi.');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    setError(null);
    try {
      await persistCurrent();
      const res = await api.testAiConnection();
      setTestResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bağlantı test edilemedi.');
    } finally {
      setTesting(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/65 backdrop-blur-[2px]"
      />
      <div className="relative w-full max-w-xl rounded-2xl bg-surface-900 border border-white/[0.09] shadow-2xl shadow-black/70 overflow-hidden z-10">
        <div className="px-6 py-4 border-b border-white/[0.06] flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-400" />
              <span>AI Sağlayıcı & Model Ayarları</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Anahtarınız yalnızca yerel SQLite veritabanınızda saklanır; anahtar yoksa yerleşik akıllı motor çalışır.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-6 space-y-4">
          {/* Provider Selector */}
          <div className="grid grid-cols-3 gap-2.5">
            {(
              [
                {
                  id: 'gemini',
                  title: 'Google Gemini',
                  desc: 'Canlı Google Arama',
                  icon: Sparkles,
                },
                {
                  id: 'openai',
                  title: 'OpenAI / Router',
                  desc: 'OpenAI-uyumlu API',
                  icon: Server,
                },
                {
                  id: 'ollama',
                  title: 'Yerel Ollama',
                  desc: 'Anahtarsız / Lokal',
                  icon: Cpu,
                },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const selected = provider === opt.id;
              return (
                <button
                  type="button"
                  key={opt.id}
                  onClick={() => handleProviderSelect(opt.id)}
                  className={`p-3 rounded-xl border text-left transition-all ${
                    selected
                      ? 'bg-emerald-500/12 border-emerald-500/40 text-white'
                      : 'bg-surface-850 border-white/[0.06] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 mb-1.5 ${
                      selected ? 'text-emerald-400' : 'text-slate-400'
                    }`}
                  />
                  <div className="text-xs font-semibold">{opt.title}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{opt.desc}</div>
                </button>
              );
            })}
          </div>

          {/* Provider-specific fields */}
          {provider === 'gemini' && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Gemini Modeli
                </label>
                <select
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className="w-full bg-surface-850 border border-white/[0.08] focus:border-emerald-500/50 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
                >
                  {GEMINI_MODELS.map((m) => (
                    <option key={m.id} value={m.id} className="bg-surface-900">
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-surface-850/80 border border-white/[0.06] cursor-pointer">
                <div className="flex items-center gap-2.5">
                  <Globe className="w-4 h-4 text-sky-400 shrink-0" />
                  <div>
                    <div className="text-xs font-medium text-slate-200">
                      Canlı Google Search Grounding
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Gemini, piyasadaki son dakika gelişmelerini gerçek zamanlı web aramasıyla doğrular.
                    </div>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={useGoogleSearch}
                  onChange={(e) => setUseGoogleSearch(e.target.checked)}
                  className="w-4 h-4 accent-emerald-500 rounded"
                />
              </label>
            </>
          )}

          {provider === 'openai' && (
            <>
              <div className="flex flex-wrap gap-1.5">
                {OPENAI_PRESETS.map((p) => (
                  <button
                    type="button"
                    key={p.label}
                    onClick={() => {
                      setBaseUrl(p.baseUrl);
                      setModel(p.model);
                    }}
                    className="px-2.5 py-1 rounded-lg text-xs bg-surface-850 hover:bg-surface-800 border border-white/[0.07] text-slate-300"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Base URL
                  </label>
                  <input
                    type="text"
                    value={baseUrl}
                    onChange={(e) => setBaseUrl(e.target.value)}
                    placeholder="https://api.openai.com/v1"
                    className="w-full bg-surface-850 border border-white/[0.08] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-emerald-500/50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Model Adı
                  </label>
                  <input
                    type="text"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    placeholder="gpt-4o-mini"
                    className="w-full bg-surface-850 border border-white/[0.08] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-emerald-500/50"
                  />
                </div>
              </div>
            </>
          )}

          {provider === 'ollama' && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Ollama Adresi
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={baseUrl}
                    onChange={(e) => setBaseUrl(e.target.value)}
                    placeholder="http://127.0.0.1:11434"
                    className="flex-1 bg-surface-850 border border-white/[0.08] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-emerald-500/50"
                  />
                  <button
                    type="button"
                    onClick={() => scanOllama(baseUrl)}
                    disabled={scanningOllama}
                    className="px-3 py-2 rounded-xl bg-surface-800 hover:bg-surface-700 text-xs text-slate-200 border border-white/[0.07] inline-flex items-center gap-1.5"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${scanningOllama ? 'animate-spin' : ''}`} />
                    <span>Modelleri Tara</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Yerel Model
                </label>
                {ollamaModels.length > 0 ? (
                  <select
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    className="w-full bg-surface-850 border border-white/[0.08] rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
                  >
                    {ollamaModels.map((m) => (
                      <option key={m} value={m} className="bg-surface-900">
                        {m}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    placeholder="Örn: llama3.1, qwen2.5, gemma3"
                    className="w-full bg-surface-850 border border-white/[0.08] rounded-xl px-3.5 py-2 text-sm text-white outline-none focus:border-emerald-500/50"
                  />
                )}
              </div>
            </div>
          )}

          {/* API Key Input for Gemini / OpenAI */}
          {provider !== 'ollama' && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-emerald-400" />
                  <span>API Anahtarı</span>
                </label>
                {settings?.has_api_key && !clearKey && (
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="text-emerald-300/90 font-mono">
                      Kayıtlı: {settings.api_key_masked}
                    </span>
                    <button
                      type="button"
                      onClick={() => setClearKey(true)}
                      className="text-rose-400 hover:text-rose-300 underline"
                    >
                      Temizle
                    </button>
                  </div>
                )}
              </div>
              <input
                type="password"
                value={apiKeyInput}
                onChange={(e) => {
                  setApiKeyInput(e.target.value);
                  setClearKey(false);
                }}
                placeholder={
                  settings?.has_api_key && !clearKey
                    ? 'Değiştirmek için yeni API anahtarı girin (boş bırakırsanız mevcut korunur)'
                    : provider === 'gemini'
                    ? 'AIza... (Google AI Studio API anahtarınız)'
                    : 'sk-... (API anahtarınız)'
                }
                className="w-full bg-surface-850 border border-white/[0.08] focus:border-emerald-500/50 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 outline-none"
              />
            </div>
          )}

          {testResult && (
            <div
              className={`rounded-xl px-3.5 py-2.5 text-xs border flex items-start gap-2 ${
                testResult.ok
                  ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-200'
                  : 'bg-rose-500/10 border-rose-500/25 text-rose-200'
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              )}
              <span>{testResult.message}</span>
            </div>
          )}

          {error && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 px-3.5 py-2.5 text-xs text-rose-300">
              {error}
            </div>
          )}

          <div className="pt-2 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleTest}
              disabled={testing || saving}
              className="px-3.5 py-2 rounded-xl text-xs font-medium bg-surface-800 hover:bg-surface-700 text-slate-200 border border-white/[0.08] inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              {testing && <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400" />}
              <span>Bağlantıyı Test Et</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-medium text-slate-300 bg-surface-850 hover:bg-surface-800 border border-white/[0.06]"
              >
                İptal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-surface-950 disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Kaydet</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
