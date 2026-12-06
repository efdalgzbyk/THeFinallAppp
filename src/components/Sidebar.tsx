import React from 'react';
import {
  Activity,
  Briefcase,
  LayoutDashboard,
  Newspaper,
  RefreshCw,
  Sparkles,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { NavTab } from '../types/finance';
import { formatTimeShort } from '../lib/format';

interface SidebarProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  backendOnline: boolean;
  lastUpdated?: string | null;
  hasCachedData: boolean;
  isRefreshing: boolean;
  onRefresh: () => void;
}

const NAV_ITEMS: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Genel Bakış', icon: LayoutDashboard },
  { id: 'markets', label: 'Piyasalar & Haberler', icon: Newspaper },
  { id: 'portfolio', label: 'Portföyüm', icon: Briefcase },
  { id: 'ai', label: 'AI Analist', icon: Sparkles },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onTabChange,
  backendOnline,
  lastUpdated,
  hasCachedData,
  isRefreshing,
  onRefresh,
}) => {
  return (
    <aside className="w-[220px] shrink-0 bg-surface-900 border-r border-white/[0.06] flex flex-col justify-between select-none">
      <div>
        {/* Brand */}
        <div className="h-16 px-5 flex items-center gap-3 border-b border-white/[0.06]">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center shadow-lg shadow-emerald-500/20">
            <Activity className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="text-[15px] font-semibold tracking-tight text-white leading-tight">
              FinPulse
            </div>
            <div className="text-[11px] text-slate-400">BIST • ABD • TEFAS</div>
          </div>
        </div>

        {/* Navigation */}
        <nav className="p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onTabChange(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  active
                    ? 'bg-emerald-500/12 text-emerald-300 border border-emerald-500/25 shadow-sm'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.04] border border-transparent'
                }`}
              >
                <Icon className={`w-[18px] h-[18px] ${active ? 'text-emerald-400' : 'text-slate-400'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Connection & Sync Status */}
      <div className="p-3 border-t border-white/[0.06] space-y-2.5">
        <div className="px-3 py-2.5 rounded-xl bg-surface-850/90 border border-white/[0.05] space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-medium text-slate-300">
              {backendOnline ? (
                <>
                  <Wifi className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Veri Servisi Aktif</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-3.5 h-3.5 text-rose-400" />
                  <span>Bağlanıyor...</span>
                </>
              )}
            </span>
          </div>
          <div className="text-[11px] text-slate-400 flex items-center justify-between">
            <span>Son güncelleme</span>
            <span className="tabular-nums text-slate-300 font-medium">
              {formatTimeShort(lastUpdated)}
            </span>
          </div>
          {hasCachedData && (
            <div className="text-[10px] text-amber-300/90 bg-amber-500/10 border border-amber-500/20 rounded-md px-2 py-0.5">
              Bazı veriler önbellekten gösteriliyor
            </div>
          )}
        </div>

        <button
          onClick={onRefresh}
          disabled={isRefreshing || !backendOnline}
          className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-xs font-medium bg-surface-800 hover:bg-surface-700 text-slate-200 border border-white/[0.07] transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-emerald-400' : ''}`} />
          <span>{isRefreshing ? 'Güncelleniyor...' : 'Verileri Yenile'}</span>
        </button>
      </div>
    </aside>
  );
};
