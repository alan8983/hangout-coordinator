// All tunable values. Alpha compresses the time ones via env vars (see PLAN.md).
function num(key: string, fallback: number): number {
  const v = Number(process.env[key] ?? fallback);
  if (!Number.isFinite(v)) throw new Error(`${key} must be a number`);
  return v;
}

export const config = {
  port: num('PORT', 3000),
  dbPath: process.env.DB_PATH ?? 'data.db',
  publicUrl: (process.env.PUBLIC_URL ?? 'http://localhost:3000').replace(/\/$/, ''),
  googleClientId: process.env.GOOGLE_CLIENT_ID ?? '',
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET ?? '',
  // Local testing only: /auth/dev logs in without Google. Never set in production.
  devLogin: process.env.DEV_LOGIN === '1',
  // Shown on /privacy and /terms. Kept out of the repo; set it in the VM env file.
  contactEmail: process.env.CONTACT_EMAIL ?? '',

  leadMinHours: num('LEAD_MIN_HOURS', 24),
  leadMaxDays: num('LEAD_MAX_DAYS', 14),
  replyWindowHours: num('REPLY_WINDOW_HOURS', 24),
  replyBeforeEventHours: num('REPLY_BEFORE_EVENT_HOURS', 12),
  cooldownMinutes: num('COOLDOWN_MINUTES', 60),
  refillBeforeEventHours: num('REFILL_BEFORE_EVENT_HOURS', 24),
  weeklyPushCap: num('WEEKLY_PUSH_CAP', 2),
  minCircleSize: num('MIN_CIRCLE_SIZE', 3),
  tickSeconds: num('TICK_SECONDS', 60),
  updatesLookbackHours: num('UPDATES_LOOKBACK_HOURS', 48),
};

// Seven daily slots, start hour in Asia/Taipei.
export const SLOTS = {
  breakfast: 7, morning: 9, lunch: 12, afternoon: 14, dinner: 18, night: 21, late_night: 0,
} as const;
export type Slot = keyof typeof SLOTS;
export const SLOT_LABELS: Record<Slot, string> = {
  breakfast: '早餐', morning: '上午', lunch: '午餐', afternoon: '下午', dinner: '晚餐', night: '夜間', late_night: '凌晨',
};
