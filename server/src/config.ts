import {z} from '@cinema/contracts';
import {randomBytes} from 'node:crypto';

const optional = z
  .string()
  .optional()
  .transform(value => (value && value.trim() !== '' ? value.trim() : undefined));

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().default(8787),
  // Without DATABASE_URL the server uses PGlite (Postgres in the process).
  DATABASE_URL: optional,
  PGLITE_DATA_DIR: optional,
  // Without REDIS_URL the cache is in the memory of the process.
  REDIS_URL: optional,
  SESSION_SECRET: optional,
  // The value of the header x-admin-token for GET /v1/health/metrics.
  ADMIN_TOKEN: optional,
  REGIONS: z.string().default('IN'),
  FLAGS_ON: z.string().default(''),

  TMDB_READ_ACCESS_TOKEN: optional,
  OMDB_API_KEY: optional,
  WATCHMODE_API_KEY: optional,
  TRAKT_CLIENT_ID: optional,
  TRAKT_CLIENT_SECRET: optional,
  TASTEDIVE_API_KEY: optional,

  LLM_API_KEY: optional,
  LLM_BASE_URL: z.string().default('https://api.anthropic.com'),
  LLM_MODEL: z.string().default('claude-haiku-5-5'),

  EMBEDDINGS_API_KEY: optional,
  EMBEDDINGS_BASE_URL: optional,
  EMBEDDINGS_MODEL: z.string().default('mock-hash-v1'),
  EMBEDDINGS_DIM: z.coerce.number().int().positive().default(1024),
});

export type Config = ReturnType<typeof loadConfig>;

export const loadConfig = (env: NodeJS.ProcessEnv = process.env) => {
  const parsed = EnvSchema.parse(env);
  if (parsed.NODE_ENV === 'production' && !parsed.SESSION_SECRET) {
    throw new Error('SESSION_SECRET is required in production');
  }
  return {
    ...parsed,
    // A secret for one run of the process: sessions end at a restart.
    SESSION_SECRET: parsed.SESSION_SECRET ?? randomBytes(32).toString('hex'),
    regions: parsed.REGIONS.split(',')
      .map(region => region.trim().toUpperCase())
      .filter(Boolean),
    flagsOn: parsed.FLAGS_ON.split(',')
      .map(flag => flag.trim())
      .filter(Boolean),
  };
};
