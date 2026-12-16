import { z } from 'zod';

const blankToUndefined = (value: unknown) => typeof value === 'string' ? (value.trim() || undefined) : value;
const optionalString = z.preprocess(blankToUndefined, z.string().optional());
const optionalUrl = z.preprocess(blankToUndefined, z.string().url().optional());

const envSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  SUPABASE_URL: optionalUrl,
  SUPABASE_ANON_KEY: optionalString,
  SUPABASE_SERVICE_ROLE_KEY: optionalString,
  BUSINESS_TIMEZONE: z.string().default('Africa/Cairo'),
  CORS_ORIGINS: z.string().default('http://localhost:5173'),
  TRUSTED_PROXY_ADDRESSES: z.string().default(''),
  MAX_UPLOAD_BYTES: z.coerce.number().int().min(1024).max(25 * 1024 * 1024).default(8 * 1024 * 1024),
  PASSWORD_RESET_REDIRECT_URL: optionalUrl,
  ENABLE_OVERDUE_NOTIFICATIONS: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
  OVERDUE_NOTIFICATION_INTERVAL_MS: z.coerce.number().int().min(30_000).max(3_600_000).default(60_000),
  EXPO_PUSH_ACCESS_TOKEN: optionalString,
});

export type AppConfig = {
  port: number;
  nodeEnv: 'development' | 'test' | 'production';
  supabaseUrl: string;
  supabaseAnonKey: string;
  supabaseServiceRoleKey: string;
  businessTimezone: string;
  corsOrigins: string[];
  trustedProxyAddresses: string[];
  maxUploadBytes: number;
  overdueNotificationsEnabled: boolean;
  overdueNotificationIntervalMs: number;
  expoPushAccessToken?: string;
  passwordResetRedirectUrl?: string;
};

export function loadConfig(source: NodeJS.ProcessEnv = process.env, requireSecrets = true): AppConfig {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    throw new Error(`Invalid backend environment: ${parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ')}`);
  }
  const value = parsed.data;
  const missing = ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY']
    .filter((key) => !source[key]);
  if (requireSecrets && missing.length) throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  const timezone = value.BUSINESS_TIMEZONE;
  try { new Intl.DateTimeFormat('en-US', { timeZone: timezone }).format(new Date()); }
  catch { throw new Error(`BUSINESS_TIMEZONE is not a valid IANA time zone: ${timezone}`); }
  const result: AppConfig = {
    port: value.PORT,
    nodeEnv: value.NODE_ENV,
    supabaseUrl: value.SUPABASE_URL ?? 'https://configuration-required.supabase.co',
    supabaseAnonKey: value.SUPABASE_ANON_KEY ?? 'configuration-required-anon-key',
    supabaseServiceRoleKey: value.SUPABASE_SERVICE_ROLE_KEY ?? 'configuration-required-service-key',
    businessTimezone: timezone,
    corsOrigins: value.CORS_ORIGINS.split(',').map((origin) => origin.trim()).filter(Boolean),
    trustedProxyAddresses: value.TRUSTED_PROXY_ADDRESSES.split(',').map((address) => address.trim()).filter(Boolean),
    maxUploadBytes: value.MAX_UPLOAD_BYTES,
    overdueNotificationsEnabled: value.ENABLE_OVERDUE_NOTIFICATIONS,
    overdueNotificationIntervalMs: value.OVERDUE_NOTIFICATION_INTERVAL_MS,
  };
  if (value.EXPO_PUSH_ACCESS_TOKEN) result.expoPushAccessToken = value.EXPO_PUSH_ACCESS_TOKEN;
  if (value.PASSWORD_RESET_REDIRECT_URL) result.passwordResetRedirectUrl = value.PASSWORD_RESET_REDIRECT_URL;
  return result;
}
