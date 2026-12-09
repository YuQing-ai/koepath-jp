import React from 'react';
import {
  LayoutDashboard,
  Library,
  Headphones,
  CalendarCheck2,
  Briefcase,
  Mic,
  Cloud,
  CloudOff,
  Moon,
  Sun,
  Timer,
  RefreshCw,
  HardDrive,
} from 'lucide-react';
import { useApp } from '../store/AppContext';
import { Logo } from './Logo';
import { formatTime } from '../lib/format';
import type { NavTab } from '../types';

const NAV_ITEMS: { id: NavTab; label: string; short: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'dashboard', label: '今日任务', short: '今日', icon: LayoutDashboard },
  { id: 'library', label: '教材书架', short: '书架', icon: Library },
  { id: 'studio', label: '精听工作台', short: '工作台', icon: Headphones },
  { id: 'plan', label: '42周路线图', short: '计划', icon: CalendarCheck2 },
  { id: 'cobol', label: 'COBOL 实战', short: '职场', icon: Briefcase },
  { id: 'vault', label: '录音与句本', short: '录音', icon: Mic },
  { id: 'settings', label: '账号与同步', short: '账号', icon: Cloud },
];

export const Sidebar: React.FC = () => {
  const {
    activeTab,
    setActiveTab,
    theme,
    toggleTheme,
    timer,
    toggleTimer,
    settings,
    runtimeMode,
    cloudUser,
    syncStatus,
    syncNow,
  } = useApp();

  return (
    <>
      {/* Desktop Left Rail */}
      <aside
        className="no-print hidden lg:flex flex-col w-[228px] shrink-0 h-full border-r select-none"
        style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="px-4 pt-5 pb-4 flex items-center gap-3 border-b" style={{ borderColor: 'var(--border)' }}>
          <Logo size={36} />
          <div className="min-w-0">
            <div className="font-bold text-[15px] tracking-tight leading-tight flex items-center gap-1.5">
              <span>KoePath</span>
              <span
                className="text-[10px] font-semibold px-1.5 py-0.5 rounded font-jp"
                style={{ background: 'var(--teal-soft)', color: 'var(--teal)' }}
              >
                声道
              </span>
            </div>
            <div className="text-[11px] truncate mt-0.5" style={{ color: 'var(--text-soft)' }}>
              COBOL × 云迁移赴日
            </div>
          </div>
        </div>

        <nav className="flex-1 px-2.5 py-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13.5px] font-medium transition-all cursor-pointer text-left"
                style={{
                  background: active ? 'var(--indigo-soft)' : 'transparent',
                  color: active ? 'var(--indigo)' : 'var(--text-muted)',
                  fontWeight: active ? 700 : 500,
                }}
              >
                <Icon className="w-[18px] h-[18px] shrink-0" />
                <span className="truncate">{item.label}</span>
                {item.id === 'settings' && settings?.reminderEnabled && (
                  <span
                    className="ml-auto text-[10px] tabular-nums px-1.5 py-0.5 rounded-full font-semibold"
                    style={{ background: 'var(--teal-soft)', color: 'var(--teal)' }}
                  >
                    {settings.reminderTime}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Status & Timer */}
        <div className="p-3 space-y-2 border-t" style={{ borderColor: 'var(--border)' }}>
          {cloudUser ? (
            <button
              onClick={() => syncNow(false)}
              className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-[11.5px] font-semibold cursor-pointer"
              style={{ background: 'var(--teal-soft)', color: 'var(--teal)' }}
              title={`${cloudUser.email} · 点击立即同步`}
            >
              <span className="flex items-center gap-1.5 min-w-0">
                <Cloud className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{cloudUser.email?.split('@')[0]}</span>
              </span>
              <RefreshCw className={`w-3 h-3 shrink-0 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
            </button>
          ) : (
            <button
              onClick={() => setActiveTab('settings')}
              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-[11.5px] font-medium cursor-pointer"
              style={{ background: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
            >
              {runtimeMode === 'standalone' ? <HardDrive className="w-3.5 h-3.5 shrink-0" /> : <CloudOff className="w-3.5 h-3.5 shrink-0" />}
              <span className="truncate">{runtimeMode === 'standalone' ? '独立模式 · 登录云同步' : '未登录 · 邮箱云同步'}</span>
            </button>
          )}

          {timer.running && (
            <button
              onClick={toggleTimer}
              className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-[12px] font-semibold cursor-pointer"
              style={{ background: 'var(--teal-soft)', color: 'var(--teal)' }}
              title="点击暂停专注计时"
            >
              <span className="flex items-center gap-1.5 truncate">
                <Timer className="w-3.5 h-3.5 animate-pulse" />
                <span className="truncate">{timer.label}</span>
              </span>
              <span className="tabular-nums font-bold ml-1">{formatTime(timer.remainingSec)}</span>
            </button>
          )}

          <div className="flex items-center justify-between gap-2">
            <button
              onClick={toggleTheme}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl text-[12px] font-medium kp-btn-ghost cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{theme === 'dark' ? '和纸日间' : '21:00 护眼暗色'}</span>
            </button>
          </div>
          <div className="text-[10.5px] text-center tabular-nums" style={{ color: 'var(--text-soft)' }}>
            目标 2027.10 日本入职 · 42周
          </div>
        </div>
      </aside>

      {/* Mobile Bottom Tab Bar */}
      <nav
        className="no-print lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t pb-safe flex items-center justify-around px-1"
        style={{
          background: 'color-mix(in srgb, var(--surface) 94%, transparent)',
          backdropFilter: 'blur(14px)',
          borderColor: 'var(--border)',
        }}
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className="flex flex-col items-center justify-center py-2 px-0 min-w-0 flex-1 cursor-pointer transition-colors"
              style={{ color: active ? 'var(--teal)' : 'var(--text-soft)' }}
            >
              <Icon className={`w-[18px] h-[18px] ${active ? 'stroke-[2.4]' : 'stroke-[1.8]'}`} />
              <span className={`text-[9.5px] mt-0.5 truncate leading-tight ${active ? 'font-bold' : 'font-medium'}`}>
                {item.short}
              </span>
            </button>
          );
        })}
      </nav>
    </>
  );
};
