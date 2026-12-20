import React from 'react';
import { Cloud, HardDrive, Moon, RefreshCw, Sun, Timer } from 'lucide-react';
import { AppProvider, useApp } from './store/AppContext';
import { Sidebar } from './components/Sidebar';
import { MiniPlayer } from './components/MiniPlayer';
import { ReminderBanner } from './components/ReminderBanner';
import { ServerConfigModal } from './components/ServerConfigModal';
import { Logo } from './components/Logo';
import { formatTime } from './lib/format';
import { DashboardPage } from './pages/DashboardPage';
import { LibraryPage } from './pages/LibraryPage';
import { StudioPage } from './pages/StudioPage';
import { PlanPage } from './pages/PlanPage';
import { CobolHubPage } from './pages/CobolHubPage';
import { VaultPage } from './pages/VaultPage';
import { SyncSettingsPage } from './pages/SyncSettingsPage';

const Shell: React.FC = () => {
  const { activeTab, setActiveTab, theme, toggleTheme, timer, toggleTimer, toasts, runtimeMode, cloudUser, syncStatus, syncNow } = useApp();

  return (
    <div className="flex h-full w-full overflow-hidden">
      <Sidebar />

      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Mobile Slim Top Header */}
        <header
          className="no-print lg:hidden pt-safe px-3.5 h-12 border-b flex items-center justify-between shrink-0"
          style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Logo size={26} />
            <span className="font-extrabold text-[14.5px] tracking-tight">KoePath</span>
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded font-jp" style={{ background: 'var(--teal-soft)', color: 'var(--teal)' }}>
              声道
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {cloudUser ? (
              <button
                onClick={() => syncNow(false)}
                className="px-2 py-1 rounded-lg text-[10.5px] font-bold flex items-center gap-1 cursor-pointer"
                style={
                  syncStatus === 'error'
                    ? { background: 'var(--amber-soft)', color: 'var(--amber)' }
                    : syncStatus === 'offline'
                      ? { background: 'var(--bg-subtle)', color: 'var(--text-muted)' }
                      : { background: 'var(--teal-soft)', color: 'var(--teal)' }
                }
                title={`${cloudUser.email} · 点击立即同步`}
              >
                {syncStatus === 'syncing' ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Cloud className="w-3 h-3" />}
                <span>
                  {syncStatus === 'syncing'
                    ? '同步中'
                    : syncStatus === 'error'
                      ? '待重试'
                      : syncStatus === 'offline'
                        ? '离线中'
                        : '已同步'}
                </span>
              </button>
            ) : runtimeMode === 'standalone' ? (
              <button
                onClick={() => setActiveTab('settings')}
                className="px-2 py-1 rounded-lg text-[10.5px] font-semibold flex items-center gap-1 cursor-pointer"
                style={{ background: 'var(--indigo-soft)', color: 'var(--indigo)' }}
              >
                <HardDrive className="w-3 h-3" /> 独立版
              </button>
            ) : null}
            {timer.running && (
              <button
                onClick={toggleTimer}
                className="px-2 py-1 rounded-lg text-[11px] font-bold tabular-nums flex items-center gap-1 cursor-pointer"
                style={{ background: 'var(--teal-soft)', color: 'var(--teal)' }}
              >
                <Timer className="w-3 h-3 animate-pulse" />
                {formatTime(timer.remainingSec)}
              </button>
            )}
            <button onClick={toggleTheme} className="p-1.5 rounded-lg kp-btn-ghost cursor-pointer" title="切换暗色/日间模式">
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Active Page Canvas */}
        <main className={`flex-1 min-h-0 ${activeTab === 'studio' ? 'overflow-hidden' : 'overflow-y-auto'}`}>
          {activeTab === 'dashboard' && <DashboardPage />}
          {activeTab === 'library' && <LibraryPage />}
          {activeTab === 'studio' && <StudioPage />}
          {activeTab === 'plan' && <PlanPage />}
          {activeTab === 'cobol' && <CobolHubPage />}
          {activeTab === 'vault' && <VaultPage />}
          {activeTab === 'settings' && <SyncSettingsPage />}
        </main>
      </div>

      <MiniPlayer />
      <ReminderBanner />
      <ServerConfigModal />

      {/* Toast Stack */}
      {toasts.length > 0 && (
        <div className="no-print fixed bottom-[122px] lg:bottom-16 right-3 lg:right-5 z-50 flex flex-col gap-2 pointer-events-none max-w-xs">
          {toasts.map((t) => (
            <div
              key={t.id}
              className="px-3.5 py-2.5 rounded-xl text-[12.5px] font-semibold shadow-xl border text-white"
              style={{
                background: t.kind === 'success' ? '#0F766E' : t.kind === 'warn' ? '#B45309' : '#0F2942',
                borderColor: 'rgba(255,255,255,0.18)',
              }}
            >
              {t.text}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const App: React.FC = () => (
  <AppProvider>
    <Shell />
  </AppProvider>
);

export default App;
