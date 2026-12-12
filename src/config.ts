// All tunable values. Alpha compresses the time ones via env vars (see PLAN.md).
function num(key: string, fallback: number): number {
  const v = Number(process.env[key] ?? fallback);
  if (!Number.isFinite(v)) throw new Error(`${key} must be a number`);
  return v;
}

export const config = {
  port: num('PORT', 3000),
  dbPath: process.env.DB_PATH ?? 'data.db',
  // The whole database file is encrypted with this key. Lives only in the VM env file: not in the repo, the DB, or backups.
  dbKey: process.env.DB_KEY ?? '',
  publicUrl: (process.env.PUBLIC_URL ?? 'http://localhost:3000').replace(/\/$/, ''),
  // Shown on /privacy and /terms. Kept out of the repo; set it in the VM env file.
  contactEmail: process.env.CONTACT_EMAIL ?? '',

  leadMinHours: num('LEAD_MIN_HOURS', 24),
  leadMaxDays: num('LEAD_MAX_DAYS', 14),
  replyWindowHours: num('REPLY_WINDOW_HOURS', 24),
  replyBeforeEventHours: num('REPLY_BEFORE_EVENT_HOURS', 12),
  cooldownMinutes: num('COOLDOWN_MINUTES', 60),
  refillBeforeEventHours: num('REFILL_BEFORE_EVENT_HOURS', 24),
  weeklyPushCap: num('WEEKLY_PUSH_CAP', 2),
  weeklySeedCap: num('WEEKLY_SEED_CAP', 3), // proposals one person can trigger as seed per 7 days
  minCircleSize: num('MIN_CIRCLE_SIZE', 3), // people with a weekly template set
  matchDelayMaxMinutes: num('MATCH_DELAY_MAX_MINUTES', 360), // random delay after the circle is ready, so the creator can't time who joined
  offlineHours: num('OFFLINE_HOURS', 3), // an Agent that hasn't pulled updates this long is left out of matching
  wishActiveDays: num('WISH_ACTIVE_DAYS', 14), // active wishes turn passive after this
  tickSeconds: num('TICK_SECONDS', 60),
  updatesLookbackHours: num('UPDATES_LOOKBACK_HOURS', 48),
};

// Activity categories (SCOPE 興趣). "其他" is never filtered on.
export const CATEGORIES = ['吃飯', '咖啡甜點', '喝一杯', '電影', 'KTV', '運動', '戶外', '展覽演出', '桌遊密室', '其他'] as const;
export type Category = (typeof CATEGORIES)[number];

// Seven daily slots, start hour in Asia/Taipei.
export const SLOTS = {
  breakfast: 7, morning: 9, lunch: 12, afternoon: 14, dinner: 18, night: 21, late_night: 0,
} as const;
export type Slot = keyof typeof SLOTS;
export const SLOT_LABELS: Record<Slot, string> = {
  breakfast: '早餐', morning: '上午', lunch: '午餐', afternoon: '下午', dinner: '晚餐', night: '夜間', late_night: '凌晨',
};
