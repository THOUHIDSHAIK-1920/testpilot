import React from 'react';
import {
  Activity,
  BarChart3,
  Cpu,
  Eye,
  LayoutDashboard,
  Play,
  Settings,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import type { HealthResponse, NavTab } from '../../types';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: string }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'generator', label: 'Test Case Generator', icon: Sparkles },
  { id: 'execution', label: 'Test Execution', icon: Play },
  { id: 'healing', label: 'Self-Healing Locators', icon: Wrench },
  { id: 'visual', label: 'Visual Seat Validation', icon: Eye },
  { id: 'rca', label: 'Root-Cause Analysis', icon: Cpu },
  { id: 'analytics', label: 'Reports & Analytics', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function Sidebar({
  activeTab,
  onSelect,
  health,
  mobileOpen,
  onCloseMobile,
}: {
  activeTab: NavTab;
  onSelect: (tab: NavTab) => void;
  health: HealthResponse | null;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}) {
  const navContent = (
    <div className="flex h-full flex-col justify-between bg-[#0c0d12] px-3 py-4">
      <div>
        <div className="mb-6 flex items-center justify-between px-2.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 via-violet-500 to-cyan-500 shadow-lg shadow-indigo-500/20">
              <Activity className="h-4 w-4 text-white" />
            </div>
            <div>
              <div className="text-sm font-semibold tracking-tight text-white">CineTest AI</div>
              <div className="text-[11px] text-zinc-500">Hybrid QA Platform</div>
            </div>
          </div>
          <button
            onClick={onCloseMobile}
            className="rounded-lg p-1 text-zinc-400 hover:bg-white/5 hover:text-white lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mb-2 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
          Workspace
        </div>

        <nav className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  onSelect(item.id);
                  onCloseMobile();
                }}
                className={`group flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium transition ${
                  active
                    ? 'bg-gradient-to-r from-indigo-500/15 to-cyan-500/5 text-white shadow-[inset_0_0_0_1px_rgba(99,102,241,0.3)]'
                    : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 transition ${
                    active ? 'text-indigo-400' : 'text-zinc-500 group-hover:text-zinc-300'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3 text-xs">
        <div className="mb-2 text-[11px] font-medium text-zinc-400">Live Stack Status</div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-zinc-500">Backend API</span>
            <span className="flex items-center gap-1.5 text-[11px] text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              {health ? 'Online' : 'Offline'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-zinc-500">Movie SUT</span>
            <span
              className={`flex items-center gap-1.5 text-[11px] ${
                health?.sut?.online ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  health?.sut?.online ? 'bg-emerald-400' : 'bg-rose-400'
                }`}
              />
              {health?.sut?.online ? 'Online' : 'Offline'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-zinc-500">FastAPI ML</span>
            <span
              className={`flex items-center gap-1.5 text-[11px] ${
                health?.aiService?.online ? 'text-cyan-400' : 'text-amber-400'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  health?.aiService?.online ? 'bg-cyan-400' : 'bg-amber-400'
                }`}
              />
              {health?.aiService?.online ? 'Online' : 'Offline'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden w-64 shrink-0 border-r border-white/[0.07] lg:block">{navContent}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm" onClick={onCloseMobile} />
          <aside className="relative z-10 w-64 border-r border-white/[0.07]">{navContent}</aside>
        </div>
      )}
    </>
  );
}
