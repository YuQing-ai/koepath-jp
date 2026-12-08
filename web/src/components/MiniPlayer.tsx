import React from 'react';
import { Play, Pause, SkipBack, SkipForward, RotateCcw, Maximize2, Repeat } from 'lucide-react';
import { useApp } from '../store/AppContext';
import { formatTime } from '../lib/format';

export const MiniPlayer: React.FC = () => {
  const {
    activeTab,
    currentTrack,
    queueBookTitle,
    isPlaying,
    currentTime,
    duration,
    speed,
    abActive,
    togglePlay,
    skipBy,
    playPrev,
    playNext,
    seekTo,
    openInStudio,
  } = useApp();

  // Hide inside Studio page on desktop (Studio has the full pro audio panel!)
  if (!currentTrack || activeTab === 'studio') return null;

  const pct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      className="no-print fixed left-0 right-0 lg:left-[228px] bottom-[58px] lg:bottom-0 z-30 border-t px-3 lg:px-5 py-2"
      style={{
        background: 'color-mix(in srgb, var(--surface) 95%, transparent)',
        backdropFilter: 'blur(12px)',
        borderColor: 'var(--border)',
        boxShadow: '0 -4px 16px rgba(15, 41, 66, 0.06)',
      }}
    >
      {/* Thin clickable progress bar */}
      <div
        className="absolute top-0 left-0 right-0 h-[3px] cursor-pointer"
        style={{ background: 'var(--border)' }}
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
          seekTo(ratio * duration);
        }}
      >
        <div className="h-full transition-all duration-100" style={{ width: `${pct}%`, background: 'var(--teal)' }} />
      </div>

      <div className="flex items-center gap-3 max-w-6xl mx-auto">
        <button
          onClick={() => openInStudio({ bookId: currentTrack.bookId, trackId: currentTrack.id })}
          className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer group"
        >
          <div
            className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 text-xs font-bold tabular-nums"
            style={{ background: 'var(--indigo-soft)', color: 'var(--indigo)' }}
          >
            {String(currentTrack.trackNum).padStart(2, '0')}
          </div>
          <div className="min-w-0">
            <div className="text-[13px] font-semibold truncate group-hover:underline font-jp">
              {currentTrack.title}
            </div>
            <div className="text-[11px] truncate flex items-center gap-2" style={{ color: 'var(--text-soft)' }}>
              <span>{queueBookTitle}</span>
              <span className="tabular-nums">{formatTime(currentTime)} / {formatTime(duration || currentTrack.estSec)}</span>
              {speed !== 1 && (
                <span className="px-1 rounded text-[10px] font-bold" style={{ background: 'var(--amber-soft)', color: 'var(--amber)' }}>
                  {speed}x
                </span>
              )}
              {abActive && (
                <span className="px-1 rounded text-[10px] font-bold flex items-center gap-0.5" style={{ background: 'var(--teal-soft)', color: 'var(--teal)' }}>
                  <Repeat className="w-2.5 h-2.5" /> A-B
                </span>
              )}
            </div>
          </div>
        </button>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            onClick={() => skipBy(-3)}
            className="hidden sm:flex p-1.5 rounded-lg kp-btn-ghost cursor-pointer"
            title="后退 3 秒"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button onClick={playPrev} className="p-1.5 rounded-lg kp-btn-ghost cursor-pointer" title="上一轨">
            <SkipBack className="w-4 h-4" />
          </button>
          <button
            onClick={togglePlay}
            className="w-9 h-9 rounded-full flex items-center justify-center kp-btn-primary cursor-pointer"
            title={isPlaying ? '暂停' : '播放'}
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
          </button>
          <button onClick={playNext} className="p-1.5 rounded-lg kp-btn-ghost cursor-pointer" title="下一轨">
            <SkipForward className="w-4 h-4" />
          </button>
          <button
            onClick={() => openInStudio({ bookId: currentTrack.bookId, trackId: currentTrack.id })}
            className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[12px] font-medium kp-btn-ghost cursor-pointer ml-1"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>工作台</span>
          </button>
        </div>
      </div>
    </div>
  );
};
