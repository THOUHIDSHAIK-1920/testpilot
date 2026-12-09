import React, { useState } from 'react';
import {
  Bell,
  CheckCheck,
  ExternalLink,
  Menu,
  PlayCircle,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import type { HealthResponse, NavTab, NotificationItem, TestRunItem } from '../../types';

const ENVIRONMENTS = [
  { id: 'normal', label: 'Local Demo SUT (Normal)', locatorChange: false, bugInjection: false },
  { id: 'locator', label: 'Local Demo SUT (Locator-Change Mode)', locatorChange: true, bugInjection: false },
  { id: 'bugs', label: 'Local Demo SUT (Bug-Injection Mode)', locatorChange: false, bugInjection: true },
  { id: 'both', label: 'Local Demo SUT (Locator + Bugs)', locatorChange: true, bugInjection: true },
];

export function TopBar({
  health,
  latestRun,
  notifications,
  selectedEnv,
  onChangeEnv,
  onMarkNotificationsRead,
  onNavigate,
  onOpenMobile,
  userProfile,
}: {
  health: HealthResponse | null;
  latestRun: TestRunItem | null;
  notifications: NotificationItem[];
  selectedEnv: string;
  onChangeEnv: (envId: string, locatorChange: boolean, bugInjection: boolean, label: string) => void;
  onMarkNotificationsRead: () => void;
  onNavigate: (tab: NavTab) => void;
  onOpenMobile: () => void;
  userProfile: { name: string; role: string; avatar_initials: string } | null;
}) {
  const [notifOpen, setNotifOpen] = useState(false);
  const unreadCount = notifications.filter((n) => !n.read).length;

  const isRunning = Boolean(health?.activeRunId);
  const sutPreviewUrl =
    (import.meta.env.VITE_SUT_URL as string | undefined) ||
    health?.sut?.url ||
    'http://127.0.0.1:3100';

  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-[#09090b]/85 backdrop-blur-xl">
      <div className="flex h-14 items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <button
            onClick={onOpenMobile}
            className="rounded-lg border border-white/[0.08] p-1.5 text-zinc-400 hover:text-white lg:hidden"
            aria-label="Open navigation"
          >
            <Menu className="h-4 w-4" />
          </button>

          <div className="flex items-center gap-2.5">
            <span className="text-sm font-semibold text-white">CineBook QA Suite</span>
            <span className="hidden rounded border border-indigo-500/30 bg-indigo-500/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-indigo-300 sm:inline-block">
              HYBRID AI + PLAYWRIGHT
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-3">
          {/* Environment Selector */}
          <div className="hidden md:flex items-center gap-2">
            <select
              aria-label="Target Environment"
              value={selectedEnv}
              onChange={(e) => {
                const chosen = ENVIRONMENTS.find((x) => x.id === e.target.value);
                if (chosen) {
                  onChangeEnv(chosen.id, chosen.locatorChange, chosen.bugInjection, chosen.label);
                }
              }}
              className="rounded-lg border border-white/[0.09] bg-[#111218] px-2.5 py-1.5 text-xs font-medium text-zinc-200 focus:border-indigo-500 focus:outline-none"
            >
              {ENVIRONMENTS.map((env) => (
                <option key={env.id} value={env.id}>
                  {env.label}
                </option>
              ))}
            </select>
          </div>

          <a
            href={sutPreviewUrl}
            target="_blank"
            rel="noreferrer"
            className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-white/20 hover:text-white"
            title="Open Demo Movie Ticket Booking App (SUT)"
          >
            <span>Open Demo App</span>
            <ExternalLink className="h-3 w-3 text-cyan-400" />
          </a>

          {/* Execution Status Pill */}
          <button
            onClick={() => onNavigate('execution')}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition ${
              isRunning
                ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300'
                : latestRun
                  ? latestRun.failed_tests > 0
                    ? 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                    : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                  : 'border-white/[0.08] bg-white/[0.03] text-zinc-400'
            }`}
          >
            {isRunning ? (
              <>
                <span className="h-2 w-2 animate-ping rounded-full bg-cyan-400" />
                <span>Executing...</span>
              </>
            ) : latestRun ? (
              <>
                <PlayCircle className="h-3.5 w-3.5" />
                <span>
                  {latestRun.run_code}: {latestRun.passed_tests}/{latestRun.total_tests}
                </span>
              </>
            ) : (
              <>
                <ShieldCheck className="h-3.5 w-3.5 text-zinc-400" />
                <span>Idle</span>
              </>
            )}
          </button>

          {/* Notifications Bell */}
          <div className="relative">
            <button
              onClick={() => setNotifOpen((o) => !o)}
              className="relative rounded-lg border border-white/[0.08] bg-white/[0.03] p-1.5 text-zinc-300 transition hover:bg-white/[0.07] hover:text-white"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-indigo-500 px-1 font-mono text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-2 w-80 rounded-xl border border-white/[0.1] bg-[#111218] p-3 shadow-2xl">
                <div className="mb-2 flex items-center justify-between border-b border-white/[0.07] pb-2">
                  <span className="text-xs font-semibold text-white">Notifications</span>
                  <button
                    onClick={() => {
                      onMarkNotificationsRead();
                      setNotifOpen(false);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] text-indigo-400 hover:text-indigo-300"
                  >
                    <CheckCheck className="h-3 w-3" /> Mark all read
                  </button>
                </div>
                <div className="max-h-72 space-y-2 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <div className="py-6 text-center text-xs text-zinc-500">No notifications yet.</div>
                  ) : (
                    notifications.slice(0, 12).map((n) => (
                      <div
                        key={n.id}
                        className={`rounded-lg border p-2.5 text-xs ${
                          n.read
                            ? 'border-white/[0.04] bg-white/[0.01] text-zinc-400'
                            : 'border-indigo-500/20 bg-indigo-500/5 text-zinc-200'
                        }`}
                      >
                        <div className="font-medium text-white">{n.title}</div>
                        <div className="mt-0.5 text-[11px] text-zinc-400">{n.message}</div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* User Profile */}
          <div className="flex items-center gap-2 rounded-lg border border-white/[0.08] bg-white/[0.02] px-2.5 py-1">
            <div className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-cyan-500 text-[10px] font-bold text-white">
              {userProfile?.avatar_initials || <UserIcon className="h-3 w-3" />}
            </div>
            <div className="hidden sm:block text-left">
              <div className="text-xs font-medium leading-tight text-white">
                {userProfile?.name || 'QA Architect'}
              </div>
              <div className="text-[10px] leading-tight text-zinc-500">
                {userProfile?.role || 'Automation Lead'}
              </div>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
