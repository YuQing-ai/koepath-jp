// Native offline mobile reminders via Capacitor LocalNotifications plugin (Android/iOS)
// Rings at 21:00 even when the app is closed, phone is offline, and PC is powered off!

interface CapLocalNotifPlugin {
  requestPermissions: () => Promise<{ display: string }>;
  checkPermissions: () => Promise<{ display: string }>;
  cancel: (opts: { notifications: { id: number }[] }) => Promise<void>;
  schedule: (opts: { notifications: unknown[] }) => Promise<void>;
}

function getPlugin(): CapLocalNotifPlugin | null {
  const w = window as unknown as {
    Capacitor?: {
      isNativePlatform?: () => boolean;
      Plugins?: { LocalNotifications?: CapLocalNotifPlugin };
    };
  };
  if (!w.Capacitor?.isNativePlatform?.()) return null;
  return w.Capacitor.Plugins?.LocalNotifications || null;
}

export function hasNativeNotifications(): boolean {
  return Boolean(getPlugin());
}

function parseHHMM(hhmm: string): [number, number] {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm || '');
  if (!m) return [21, 0];
  return [Math.max(0, Math.min(23, Number(m[1]))), Math.max(0, Math.min(59, Number(m[2])))];
}

export async function syncNativeReminders(opts: {
  enabled: boolean;
  weekdayTime: string;
  sundayTime: string;
  monthlyEnabled?: boolean;
}): Promise<{ supported: boolean; scheduled: number; granted: boolean }> {
  const plugin = getPlugin();
  if (!plugin) return { supported: false, scheduled: 0, granted: false };

  // Cancel all existing KoePath scheduled notification IDs (2001..2010)
  try {
    await plugin.cancel({
      notifications: [2001, 2002, 2003, 2004, 2005, 2006, 2007, 2008].map((id) => ({ id })),
    });
  } catch {}

  if (!opts.enabled) {
    return { supported: true, scheduled: 0, granted: true };
  }

  const perm = await plugin.requestPermissions();
  if (perm.display !== 'granted') {
    return { supported: true, scheduled: 0, granted: false };
  }

  const [wh, wm] = parseHHMM(opts.weekdayTime);
  const [sh, sm] = parseHHMM(opts.sundayTime || opts.weekdayTime);

  // Capacitor weekday: 1 = Sunday, 2 = Monday ... 7 = Saturday
  const notifications: unknown[] = [2, 3, 4, 5, 6, 7].map((wd, idx) => ({
    id: 2001 + idx,
    title: 'KoePath 声道 · 日语口语打卡',
    body: '今日 60 分钟口语蜕变时间到！加班太累可一键切换「30 分钟不断电保底版」。',
    schedule: { on: { weekday: wd, hour: wh, minute: wm }, repeats: true, allowWhileIdle: true },
  }));

  // Sunday review reminder
  notifications.push({
    id: 2007,
    title: 'KoePath 声道 · 周日 45 分钟复盘',
    body: '20m 串刷本周 Shadowing 音轨 + 25m AI 语音情景/面试模拟！',
    schedule: { on: { weekday: 1, hour: sh, minute: sm }, repeats: true, allowWhileIdle: true },
  });

  // Monthly 1st 20:30 recording reminder
  if (opts.monthlyEnabled !== false) {
    notifications.push({
      id: 2008,
      title: 'KoePath · 每月 1 号对比录音日 ★',
      body: '重录 2 分钟日语自我介绍存档，与 Day 1 对比感受蜕变！',
      schedule: { on: { day: 1, hour: 20, minute: 30 }, repeats: true, allowWhileIdle: true },
    });
  }

  await plugin.schedule({ notifications });
  return { supported: true, scheduled: notifications.length, granted: true };
}
