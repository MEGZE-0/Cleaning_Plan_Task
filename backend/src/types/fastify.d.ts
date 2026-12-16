import type { SupabaseClient } from '@supabase/supabase-js';
import type { AppConfig } from '../config/env.js';
import type { AuthenticatedUser } from './domain.js';

declare module 'fastify' {
  interface FastifyInstance {
    config: AppConfig;
    supabase: SupabaseClient;
    supabaseAnon: SupabaseClient;
    authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
    requireAdmin: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
  interface FastifyRequest { user: AuthenticatedUser | null; }
}
