import type { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { User, type Role, AuditLog } from '../models/index.js';
import { HttpError, forbidden } from './http.js';

declare module 'express-session' {
  interface SessionData {
    userId?: string;
    role?: Role;
    institutionId?: string;
    sid?: string;
    loginAt?: number;
  }
}

export interface AuthUser {
  id: string;
  role: Role;
  institutionId: string;
  name: string;
}
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export const hashPassword = (pw: string) => bcrypt.hash(pw, 12);
export const verifyPassword = (pw: string, hash: string) => bcrypt.compare(pw, hash);

export function tempPassword() {
  // readable temp password: 4 letters + 4 digits
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz';
  const pick = (s: string) => s[crypto.randomInt(s.length)];
  return Array.from({ length: 4 }, () => pick(letters)).join('') + '@' + crypto.randomInt(1000, 9999);
}

export const PASSWORD_RULE = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;

/** Loads the session user from DB on every request (so deactivation takes effect immediately). */
export async function loadUser(req: Request, _res: Response, next: NextFunction) {
  try {
    if (req.session?.userId) {
      const u = await User.findById(req.session.userId).select('+currentSessionId').lean();
      if (!u || !u.active || (u.sessionsRevokedAt && (req.session.loginAt ?? 0) < new Date(u.sessionsRevokedAt).getTime())) {
        req.session.destroy(() => undefined);
      } else if (u.currentSessionId && req.session.sid && u.currentSessionId !== req.session.sid && u.role === 'STUDENT') {
        // Student logged in elsewhere: this older session is invalidated (multiple-session detection)
        req.session.destroy(() => undefined);
      } else {
        req.user = { id: String(u._id), role: u.role as Role, institutionId: String(u.institutionId), name: u.name };
      }
    }
    next();
  } catch (e) {
    next(e);
  }
}

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) return next(new HttpError(401, 'Please sign in', 'UNAUTHENTICATED'));
  next();
}

export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(new HttpError(401, 'Please sign in', 'UNAUTHENTICATED'));
    if (!roles.includes(req.user.role)) return next(forbidden());
    next();
  };
}

export const isAdmin = (u?: AuthUser) => u?.role === 'HEAD_ADMIN' || u?.role === 'ADMIN';
export const STAFF: Role[] = ['HEAD_ADMIN', 'ADMIN', 'TEACHER'];
export const ADMINS: Role[] = ['HEAD_ADMIN', 'ADMIN'];

/** Institution scoping: HEAD_ADMIN may cross institutions, everyone else is pinned to their own. */
export function instScope(u: AuthUser, requested?: unknown) {
  if (u.role === 'HEAD_ADMIN' && typeof requested === 'string' && requested) return requested;
  return u.institutionId;
}

export function sameInstitution(u: AuthUser, institutionId: unknown) {
  return u.role === 'HEAD_ADMIN' || String(institutionId) === u.institutionId;
}

export async function audit(req: Request | null, action: string, opts: { targetType?: string; targetId?: unknown; reason?: string; meta?: unknown; actor?: AuthUser } = {}) {
  const actor = opts.actor ?? req?.user;
  await AuditLog.create({
    institutionId: actor?.institutionId,
    actorId: actor?.id,
    actorRole: actor?.role,
    action,
    targetType: opts.targetType,
    targetId: opts.targetId ? String(opts.targetId) : undefined,
    reason: opts.reason,
    meta: opts.meta,
    ip: req?.ip,
  });
}
