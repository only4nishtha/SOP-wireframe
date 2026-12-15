import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';
import { JWT_SECRET } from './auth';

const COOKIE_NAME = 'sop_access';
const COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function getAccessCode(): string {
  return process.env.ACCESS_CODE || '';
}

export function isAccessCodeEnabled(): boolean {
  return getAccessCode().length > 0;
}

function expectedToken(): string {
  return crypto.createHmac('sha256', JWT_SECRET).update(getAccessCode()).digest('hex');
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function parseCookie(cookieHeader: string | undefined, name: string): string | undefined {
  if (!cookieHeader) return undefined;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return undefined;
}

export function hasValidAccessCookie(req: Request): boolean {
  if (!isAccessCodeEnabled()) return true;
  const token = parseCookie(req.headers.cookie, COOKIE_NAME);
  if (!token) return false;
  return safeEqual(token, expectedToken());
}

export function getAccessStatus(req: Request, res: Response): void {
  const required = isAccessCodeEnabled();
  res.json({
    required,
    unlocked: !required || hasValidAccessCookie(req),
  });
}

export function verifyAccessCode(req: Request, res: Response): void {
  if (!isAccessCodeEnabled()) {
    res.json({ ok: true });
    return;
  }

  const submitted = typeof req.body?.code === 'string' ? req.body.code : '';
  if (!safeEqual(submitted, getAccessCode())) {
    res.status(401).json({ error: 'Invalid access code' });
    return;
  }

  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.cookie(COOKIE_NAME, expectedToken(), {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttps,
    path: '/',
    maxAge: COOKIE_MAX_AGE_MS,
  });
  res.json({ ok: true });
}

export function requireAccessCode(req: Request, res: Response, next: NextFunction): void {
  if (!isAccessCodeEnabled()) {
    next();
    return;
  }
  if (req.path === '/health' || req.path.startsWith('/access/')) {
    next();
    return;
  }
  if (hasValidAccessCookie(req)) {
    next();
    return;
  }
  res.status(403).json({ error: 'Access code required', accessRequired: true });
}
