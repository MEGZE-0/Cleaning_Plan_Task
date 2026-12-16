import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import { createClient } from '@supabase/supabase-js';
import type { AppConfig } from './config/env.js';
import { loadConfig } from './config/env.js';
import { ApiError } from './utils/errors.js';
import { authRoutes } from './routes/auth.js';
import { roomRoutes } from './routes/rooms.js';
import { scanRoutes } from './routes/scans.js';
import { adminRoutes } from './routes/admin.js';

export interface AppDependencies { config?: AppConfig; supabase?: ReturnType<typeof createClient>; supabaseAnon?: ReturnType<typeof createClient>; }
export async function buildApp(dependencies: AppDependencies = {}): Promise<FastifyInstance> {
  const config = dependencies.config ?? loadConfig();
  const supabase = dependencies.supabase ?? createClient(config.supabaseUrl, config.supabaseServiceRoleKey, { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } });
  const supabaseAnon = dependencies.supabaseAnon ?? createClient(config.supabaseUrl, config.supabaseAnonKey, { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } });
  const app = Fastify({ logger: config.nodeEnv !== 'test', trustProxy: config.trustedProxyAddresses.length ? config.trustedProxyAddresses : false, bodyLimit: 1024 * 1024 });
  app.decorate('config', config);
  app.decorate('supabase', supabase);
  app.decorate('supabaseAnon', supabaseAnon);
  app.decorateRequest('user', null);

  app.decorate('authenticate', async (request, _reply) => {
    const authorization = request.headers.authorization;
    const token = authorization?.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
    if (!token) throw new ApiError(401, 'Unauthorized', 'A valid authenticated session is required.');
    const { data: authData, error: authError } = await app.supabase.auth.getUser(token);
    if (authError || !authData.user) throw new ApiError(401, 'Unauthorized', 'The session is invalid or has expired.');
    const { data: profile, error: profileError } = await app.supabase.from('profiles').select('id,name,email,role').eq('id', authData.user.id).maybeSingle();
    if (profileError || !profile || !['staff', 'admin'].includes(profile.role)) throw new ApiError(403, 'Forbidden', 'A valid application profile is required.');
    request.user = { id: profile.id, name: profile.name, email: profile.email, role: profile.role };
  });
  app.decorate('requireAdmin', async (request, _reply) => {
    if (!request.user) throw new ApiError(401, 'Unauthorized', 'A valid authenticated session is required.');
    if (request.user.role !== 'admin') throw new ApiError(403, 'Forbidden', 'Administrator access is required.');
  });

  await app.register(helmet, { contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: 'cross-origin' } });
  await app.register(cors, {
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type', 'Accept'],
    origin(origin, callback) {
      if (!origin || config.corsOrigins.includes(origin) || (config.nodeEnv !== 'production' && /^https:\/\/[a-z0-9-]+\.e2b\.app$/i.test(origin))) return callback(null, true);
      return callback(new Error('Origin is not allowed by CORS'), false);
    },
  });
  await app.register(rateLimit, { global: false, max: 100, timeWindow: '1 minute' });
  await app.register(multipart, { limits: { fileSize: config.maxUploadBytes, files: 1, fields: 4 } });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ApiError) {
      const body = { statusCode: error.statusCode, error: error.error, message: error.message, ...(error.details === undefined ? {} : { details: error.details }) };
      return reply.status(error.statusCode).send(body);
    }
    if (error instanceof Error && 'code' in error && error.code === 'FST_REQ_FILE_TOO_LARGE') return reply.status(413).send({ statusCode: 413, error: 'Payload Too Large', message: 'The proof image exceeds the configured size limit.' });
    if (error instanceof Error && 'statusCode' in error && error.statusCode === 429) return reply.status(429).send({ statusCode: 429, error: 'Too Many Requests', message: 'Too many requests. Please wait before trying again.' });
    if (error instanceof Error && 'validation' in error && error.validation) return reply.status(400).send({ statusCode: 400, error: 'Bad Request', message: 'The request did not match the expected format.' });
    request.log.error({ err: error }, 'Unhandled API error');
    return reply.status(500).send({ statusCode: 500, error: 'Internal Server Error', message: 'An unexpected server error occurred.' });
  });

  app.get('/health', async () => ({ status: 'ok', timestamp: new Date().toISOString() }));
  await app.register(authRoutes);
  await app.register(roomRoutes);
  await app.register(scanRoutes);
  await app.register(adminRoutes);
  return app;
}
