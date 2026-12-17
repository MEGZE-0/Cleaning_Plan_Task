import type { FastifyInstance } from 'fastify';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { ApiError } from '../utils/errors.js';
import { parseInput } from '../utils/validation.js';

const emailSchema = z.string().email().max(254).transform((value) => value.trim().toLowerCase());
const registerSchema = z.object({ name: z.string().trim().min(1).max(120), email: emailSchema, password: z.string().min(12).max(128) }).strict();
const loginSchema = z.object({ email: emailSchema, password: z.string().min(1).max(128) }).strict();
const forgotSchema = z.object({ email: emailSchema }).strict();
const refreshTokenSchema = z.string().min(1).max(4096);
const refreshSchema = z.object({ refresh_token: refreshTokenSchema }).strict();
const completeResetSchema = z.object({ access_token: z.string().min(20).max(4096), refresh_token: refreshTokenSchema, password: z.string().min(12).max(128) }).strict();

export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.post('/auth/register', { config: { rateLimit: { max: 5, timeWindow: '15 minutes' } } }, async (request, reply) => {
    const input = parseInput(registerSchema, request.body);
    const { data, error } = await app.supabaseAnon.auth.signUp({ email: input.email, password: input.password, options: { data: { name: input.name } } });
    if (error) {
      if (/already registered|already exists/i.test(error.message)) throw new ApiError(409, 'Conflict', 'An account with this email already exists.');
      if (/password/i.test(error.message)) throw new ApiError(400, 'Bad Request', 'Choose a password that meets the account security requirements.');
      throw new ApiError(400, 'Bad Request', error.message);
    }
    if (!data.user) throw new ApiError(502, 'Bad Gateway', 'The identity provider did not create the account.');
    const { data: profile } = await app.supabase.from('profiles').select('id,name,email,role').eq('id', data.user.id).maybeSingle();
    const result: Record<string, unknown> = { user: profile ?? { id: data.user.id, name: input.name, email: input.email, role: 'staff' }, needs_email_confirmation: !data.session };
    if (data.session) Object.assign(result, { access_token: data.session.access_token, refresh_token: data.session.refresh_token, expires_at: data.session.expires_at });
    return reply.status(data.session ? 201 : 202).send(result);
  });

  app.post('/auth/login', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (request) => {
    const input = parseInput(loginSchema, request.body);
    const { data, error } = await app.supabaseAnon.auth.signInWithPassword({ email: input.email, password: input.password });
    if (error || !data.session || !data.user) throw new ApiError(401, 'Unauthorized', 'Email or password is incorrect.');
    const { data: profile, error: profileError } = await app.supabase.from('profiles').select('id,name,email,role').eq('id', data.user.id).maybeSingle();
    if (profileError || !profile) throw new ApiError(403, 'Forbidden', 'This account does not have an active application profile.');
    return { access_token: data.session.access_token, refresh_token: data.session.refresh_token, expires_at: data.session.expires_at, user: profile };
  });

  app.post('/auth/refresh', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (request) => {
    const input = parseInput(refreshSchema, request.body);
    const { data, error } = await app.supabaseAnon.auth.refreshSession({ refresh_token: input.refresh_token });
    if (error || !data.session || !data.user) throw new ApiError(401, 'Unauthorized', 'The session could not be renewed. Please sign in again.');
    const { data: profile } = await app.supabase.from('profiles').select('id,name,email,role').eq('id', data.user.id).maybeSingle();
    if (!profile) throw new ApiError(403, 'Forbidden', 'This account does not have an active application profile.');
    return { access_token: data.session.access_token, refresh_token: data.session.refresh_token, expires_at: data.session.expires_at, user: profile };
  });

  app.post('/auth/forgot-password', { config: { rateLimit: { max: 4, timeWindow: '15 minutes' } } }, async (request) => {
    const input = parseInput(forgotSchema, request.body);
    // Redirect destinations are operator-configured, never supplied by the caller.
    const redirectTo = app.config.passwordResetRedirectUrl;
    const { error } = await app.supabaseAnon.auth.resetPasswordForEmail(input.email, redirectTo ? { redirectTo } : undefined);
    if (error) request.log.warn({ code: error.status }, 'Password reset request did not complete');
    // Avoid account enumeration whether or not Auth sent a message.
    return { message: 'If an account exists for that address, password reset instructions will be sent.' };
  });

  app.post('/auth/complete-password-reset', { config: { rateLimit: { max: 5, timeWindow: '15 minutes' } } }, async (request) => {
    const input = parseInput(completeResetSchema, request.body);
    const temporaryClient = createClient(app.config.supabaseUrl, app.config.supabaseAnonKey, { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } });
    const { data: sessionData, error: sessionError } = await temporaryClient.auth.setSession({ access_token: input.access_token, refresh_token: input.refresh_token });
    if (sessionError || !sessionData.user) throw new ApiError(400, 'Bad Request', 'This password reset link is invalid or expired. Request a new link.');
    const { error } = await temporaryClient.auth.updateUser({ password: input.password });
    if (error) throw new ApiError(400, 'Bad Request', 'The new password could not be saved. Choose a valid password or request a new reset link.');
    return { message: 'Password updated. You can now sign in with your new password.' };
  });

  app.get('/auth/me', { preHandler: app.authenticate }, async (request) => ({ user: request.user }));
}
