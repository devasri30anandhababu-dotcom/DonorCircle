import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { getDb } from './db.ts';

export type UserRole = 'DONOR' | 'ORGANIZER' | 'ADMIN';

export interface AuthUser {
  id: number;
  fullName: string;
  email: string;
  mobileNumber: string;
  role: UserRole;
  accountStatus: string;
  organizerStatus?: string | null;
  organizationName?: string | null;
}

export interface AuthedRequest extends Request {
  user?: AuthUser;
  sessionTokenHash?: string;
}

const SESSION_TTL_HOURS = 24;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.startsWith('scrypt$')) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3) return false;
  const [, salt, hashHex] = parts;
  if (!salt || !hashHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const storedBuf = Buffer.from(hashHex, 'hex');
    if (derived.length !== storedBuf.length) return false;
    return crypto.timingSafeEqual(derived, storedBuf);
  } catch {
    return false;
  }
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function createSession(userId: number): { token: string; expiresAt: string } {
  const db = getDb();
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_HOURS * 60 * 60 * 1000).toISOString();

  // Clean expired sessions opportunistically
  db.prepare(`DELETE FROM auth_sessions WHERE expires_at <= ?`).run(new Date().toISOString());

  db.prepare(
    `INSERT INTO auth_sessions (user_id, token_hash, expires_at) VALUES (?, ?, ?)`
  ).run(userId, tokenHash, expiresAt);

  return { token, expiresAt };
}

export function revokeSession(tokenHash: string): void {
  const db = getDb();
  db.prepare(`DELETE FROM auth_sessions WHERE token_hash = ?`).run(tokenHash);
}

export function revokeUserSessions(userId: number): void {
  const db = getDb();
  db.prepare(`DELETE FROM auth_sessions WHERE user_id = ?`).run(userId);
}

export function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || typeof authHeader !== 'string') return null;
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  return token.length > 10 ? token : null;
}

export function resolveUserFromRequest(req: Request): { user: AuthUser; tokenHash: string } | null {
  const token = extractBearerToken(req);
  if (!token) return null;
  const tokenHash = hashToken(token);
  const db = getDb();
  const now = new Date().toISOString();

  const row = db
    .prepare(
      `SELECT u.id, u.full_name, u.email, u.mobile_number, u.role, u.account_status,
              op.verification_status AS organizer_status,
              op.organization_name AS organization_name,
              s.expires_at
       FROM auth_sessions s
       JOIN users u ON u.id = s.user_id
       LEFT JOIN organizer_profiles op ON op.user_id = u.id
       WHERE s.token_hash = ?`
    )
    .get(tokenHash) as Record<string, unknown> | undefined;

  if (!row) return null;
  if (String(row.expires_at) <= now) {
    db.prepare(`DELETE FROM auth_sessions WHERE token_hash = ?`).run(tokenHash);
    return null;
  }
  if (row.account_status !== 'ACTIVE') return null;
  if (row.role === 'ORGANIZER' && row.organizer_status !== 'APPROVED') return null;

  return {
    tokenHash,
    user: {
      id: Number(row.id),
      fullName: String(row.full_name),
      email: String(row.email),
      mobileNumber: String(row.mobile_number),
      role: row.role as UserRole,
      accountStatus: String(row.account_status),
      organizerStatus: row.organizer_status ? String(row.organizer_status) : null,
      organizationName: row.organization_name ? String(row.organization_name) : null,
    },
  };
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const resolved = resolveUserFromRequest(req);
  if (!resolved) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  req.user = resolved.user;
  req.sessionTokenHash = resolved.tokenHash;
  next();
}

export function requireRole(...roles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ error: 'You do not have permission to access this resource.' });
      return;
    }
    next();
  };
}

export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export function isValidMobile(mobile: string): boolean {
  const digits = mobile.replace(/[\s\-()+]/g, '');
  return /^\d{10,15}$/.test(digits);
}

export function isStrongPassword(password: string): boolean {
  return (
    password.length >= 8 &&
    /[A-Za-z]/.test(password) &&
    /\d/.test(password)
  );
}

export function isValidDateStr(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export function isValidTimeStr(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(value);
}

export function todayDateStr(): string {
  return new Date().toISOString().slice(0, 10);
}

export function cleanText(value: unknown, maxLen = 2000): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

export function generateRegistrationCode(): string {
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  const year = new Date().getFullYear();
  return `DC-${year}-${suffix}`;
}
