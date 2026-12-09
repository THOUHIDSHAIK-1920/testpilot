import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { api } from './api/client';
import { Sidebar } from './components/layout/Sidebar';
import { TopBar } from './components/layout/TopBar';
import { OverviewPage } from './pages/OverviewPage';
import { ReportsAnalyticsPage } from './pages/ReportsAnalyticsPage';
import { RootCauseAnalysisPage } from './pages/RootCauseAnalysisPage';
import { SelfHealingPage } from './pages/SelfHealingPage';
import { SettingsPage } from './pages/SettingsPage';
import { TestCaseGeneratorPage } from './pages/TestCaseGeneratorPage';
import { TestExecutionPage } from './pages/TestExecutionPage';
import { VisualValidationPage } from './pages/VisualValidationPage';
import type { DashboardMetrics, HealthResponse, NavTab, NotificationItem } from './types';

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [mobileOpen, setMobileOpen] = useState(false);

  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [selectedEnv, setSelectedEnv] = useState('normal');
  const [userProfile, setUserProfile] = useState<{
    name: string;
    role: string;
    avatar_initials: string;
  } | null>(null);

  const refreshGlobalState = useCallback(async () => {
    try {
      const [h, m, n, s] = await Promise.all([
        api.getHealth(),
        api.getMetrics(),
        api.getNotifications(),
        api.getSettings(),
      ]);
      setHealth(h);
      setMetrics(m);
      setNotifications(n.notifications);
      if (s.user) setUserProfile(s.user);
      if (h.sut) {
        if (h.sut.locatorChange && h.sut.bugInjection) setSelectedEnv('both');
        else if (h.sut.locatorChange) setSelectedEnv('locator');
        else if (h.sut.bugInjection) setSelectedEnv('bugs');
        else setSelectedEnv('normal');
      }
    } catch {
      // Backend might be offline in standalone preview mode; UI stays responsive
    }
  }, []);

  useEffect(() => {
    void refreshGlobalState();
    const interval = setInterval(() => {
      void refreshGlobalState();
    }, 5000);
    return () => clearInterval(interval);
  }, [refreshGlobalState]);

  const handleEnvironmentChange = async (
    envId: string,
    locatorChange: boolean,
    bugInjection: boolean,
    label: string
  ) => {
    setSelectedEnv(envId);
    try {
      await Promise.all([
        api.configureSut({ locatorChange, bugInjection }),
        api.saveSettings({ settings: { environment_name: label } }),
      ]);
      await refreshGlobalState();
    } catch {
      // ignore if SUT is offline
    }
  };

  const handleMarkNotificationsRead = async () => {
    try {
      await api.markNotificationsRead();
      await refreshGlobalState();
    } catch {
      // ignore
    }
  };

  return (
    <div className="flex min-h-screen bg-[#09090b] text-zinc-100">
      <Sidebar
        activeTab={activeTab}
        onSelect={setActiveTab}
        health={health}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          health={health}
          latestRun={metrics?.latestRun || null}
          notifications={notifications}
          selectedEnv={selectedEnv}
          onChangeEnv={handleEnvironmentChange}
          onMarkNotificationsRead={handleMarkNotificationsRead}
          onNavigate={setActiveTab}
          onOpenMobile={() => setMobileOpen(true)}
          userProfile={userProfile}
        />

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16 }}
            >
              {activeTab === 'overview' && (
                <OverviewPage metrics={metrics} health={health} onNavigate={setActiveTab} />
              )}
              {activeTab === 'generator' && <TestCaseGeneratorPage onDataChanged={refreshGlobalState} />}
              {activeTab === 'execution' && <TestExecutionPage onDataChanged={refreshGlobalState} />}
              {activeTab === 'healing' && <SelfHealingPage onDataChanged={refreshGlobalState} />}
              {activeTab === 'visual' && <VisualValidationPage onDataChanged={refreshGlobalState} />}
              {activeTab === 'rca' && <RootCauseAnalysisPage onDataChanged={refreshGlobalState} />}
              {activeTab === 'analytics' && <ReportsAnalyticsPage metrics={metrics} />}
              {activeTab === 'settings' && <SettingsPage onDataChanged={refreshGlobalState} />}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
