import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_REGION: z.string().default('ap-south-1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  API_PREFIX: z.string().default('api/v1'),
  CORS_ORIGINS: z.string().default('http://localhost:5173'),
  PUBLIC_WEB_URL: z.string().url().default('http://localhost:5173'),
  ENABLE_OPENAPI: z
    .string()
    .optional()
    .transform((v) => v === 'true'),

  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().default('redis://127.0.0.1:6379'),

  SESSION_COOKIE_NAME: z.string().default('zevora_sid'),
  SESSION_COOKIE_DOMAIN: z.string().optional(),
  COOKIE_SECURE: z
    .string()
    .optional()
    .transform((v) => v === 'true'),

  FIELD_ENCRYPTION_KEY_V1: z.string().regex(/^[0-9a-fA-F]{64}$/, 'Must be 64 hex chars (32 bytes)'),
  ACTIVE_ENCRYPTION_KEY_VERSION: z.coerce.number().int().min(1).default(1),
  HMAC_INDEX_SECRET: z.string().min(32),
  CSRF_SECRET: z.string().min(32),

  S3_ENDPOINT: z.string().url().optional(),
  S3_REGION: z.string().default('ap-south-1'),
  S3_BUCKET: z.string().min(1).default('zevora-private-uploads'),
  S3_ACCESS_KEY_ID: z.string().default(''),
  S3_SECRET_ACCESS_KEY: z.string().default(''),
  S3_FORCE_PATH_STYLE: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  S3_SIGNED_URL_TTL_SECONDS: z.coerce.number().int().min(60).max(600).default(180),

  CLAMAV_ENABLED: z
    .string()
    .optional()
    .transform((v) => v !== 'false'),
  CLAMAV_HOST: z.string().default('127.0.0.1'),
  CLAMAV_PORT: z.coerce.number().int().default(3310),
  CLAMAV_TIMEOUT_MS: z.coerce.number().int().default(8000),

  SMTP_HOST: z.string().default('127.0.0.1'),
  SMTP_PORT: z.coerce.number().int().default(1025),
  SMTP_SECURE: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  EMAIL_FROM: z.string().default('Zevora <no-reply@zevora.example>'),

  GRIEVANCE_OFFICER_NAME: z.string().default('Zevora Grievance Officer (Placeholder)'),
  GRIEVANCE_OFFICER_EMAIL: z.string().email().default('privacy@zevora.example'),
});

export type AppEnv = z.infer<typeof envSchema>;

let cachedEnv: AppEnv | null = null;

export function loadEnv(): AppEnv {
  if (cachedEnv) return cachedEnv;
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `${i.path.join('.')}: ${i.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  if (parsed.data.NODE_ENV === 'production') {
    if (!parsed.data.COOKIE_SECURE) {
      throw new Error('COOKIE_SECURE must be true in production');
    }
    if (parsed.data.CORS_ORIGINS.includes('*')) {
      throw new Error('CORS_ORIGINS must never contain "*" in production');
    }
    if (parsed.data.ENABLE_OPENAPI) {
      throw new Error('ENABLE_OPENAPI must be false in production');
    }
  }
  cachedEnv = parsed.data;
  return cachedEnv;
}
