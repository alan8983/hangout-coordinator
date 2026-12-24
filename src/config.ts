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
  // Google login (oauth.ts). Off while either is empty: the authorize page then asks for a nickname only.
  googleClientId: process.env.GOOGLE_CLIENT_ID ?? '',
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET ?? '',
  googleTokenUrl: process.env.GOOGLE_TOKEN_URL ?? 'https://oauth2.googleapis.com/token', // tests point this at a fake

  leadMinHours: num('LEAD_MIN_HOURS', 24),
  leadMaxDays: num('LEAD_MAX_DAYS', 14),
  replyWindowHours: num('REPLY_WINDOW_HOURS', 24),
  replyBeforeEventHours: num('REPLY_BEFORE_EVENT_HOURS', 12),
  cooldownMinutes: num('COOLDOWN_MINUTES', 60),
  refillBeforeEventHours: num('REFILL_BEFORE_EVENT_HOURS', 24),
  offlineHours: num('OFFLINE_HOURS', 3), // an Agent that hasn't pulled updates this long is left out of matching
  wishPoolDays: num('WISH_POOL_DAYS', 30), // a wish with no plan leaves the pool after this; the Agent asks whether to renew
  messageDays: num('MESSAGE_DAYS', 7), // messages between friends are deleted after this
  inviteDays: num('INVITE_DAYS', 7), // an invite link works once and stops working after this
  messagesPerHour: num('MESSAGES_PER_HOUR', 30), // per sender
  matchRetryHours: num('MATCH_RETRY_HOURS', 6), // a wish no slot fits by calendar waits this long before matching is tried again
  maxAgents: num('MAX_AGENTS', 10), // connected Agents (tokens) per account
  tickSeconds: num('TICK_SECONDS', 60),
  updatesLookbackHours: num('UPDATES_LOOKBACK_HOURS', 48),
};

// Activity categories (SCOPE 登記). Used for default circles.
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
