import React from 'react';
import { BellRing, X, ArrowRight } from 'lucide-react';
import { useApp } from '../store/AppContext';

export const ReminderBanner: React.FC = () => {
  const { reminderVisible, reminderMessage, dismissReminder, setActiveTab } = useApp();
  if (!reminderVisible) return null;

  return (
    <div className="no-print fixed top-3 left-3 right-3 lg:left-[248px] z-50 flex justify-center pointer-events-none">
      <div
        className="pointer-events-auto max-w-xl w-full rounded-2xl p-4 shadow-2xl border flex items-start gap-3"
        style={{ background: '#0F2942', color: '#FFFFFF', borderColor: '#2DD4BF' }}
      >
        <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ background: 'rgba(45,212,191,0.2)' }}>
          <BellRing className="w-5 h-5 text-teal-300 animate-bounce" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="font-bold text-[14px]">KoePath 每日学习打卡提醒</div>
          <p className="text-[12.5px] text-slate-200 mt-0.5 leading-relaxed">{reminderMessage}</p>
          <div className="flex items-center gap-2 mt-2.5">
            <button
              onClick={() => {
                dismissReminder();
                setActiveTab('dashboard');
              }}
              className="px-3 py-1.5 rounded-lg text-[12px] font-semibold bg-teal-500 hover:bg-teal-400 text-slate-950 flex items-center gap-1 cursor-pointer"
            >
              <span>立刻开始今日任务</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={dismissReminder}
              className="px-2.5 py-1.5 rounded-lg text-[12px] text-slate-300 hover:text-white cursor-pointer"
            >
              稍后
            </button>
          </div>
        </div>
        <button onClick={dismissReminder} className="p-1 text-slate-400 hover:text-white cursor-pointer">
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
