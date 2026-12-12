import type { Request, Response, NextFunction } from "express";
import { adminAuth } from "../lib/firebase-admin.ts";

export interface AuthenticatedUser {
  uid: string;
  email: string;
  name?: string;
  emailVerified: boolean;
}

export interface AuthedRequest extends Request {
  user?: AuthenticatedUser;
}

async function decodeBearer(req: Request): Promise<AuthenticatedUser | null> {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) return null;
  const token = header.slice(7).trim();
  if (!token) return null;
  const decoded = await adminAuth.verifyIdToken(token);
  return {
    uid: decoded.uid,
    email: decoded.email ?? `${decoded.uid}@users.auctum.coffee`,
    name: decoded.name,
    emailVerified: Boolean(decoded.email_verified),
  };
}

export async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = await decodeBearer(req);
    if (!user) {
      res.status(401).json({ error: "Sign in with Google to access your cloud ledger." });
      return;
    }
    req.user = user;
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired authentication token." });
  }
}

export async function optionalAuth(req: AuthedRequest, _res: Response, next: NextFunction): Promise<void> {
  try {
    const user = await decodeBearer(req);
    if (user) req.user = user;
  } catch {
    // Allow unauthenticated preview/guest calls on public AI tools
  }
  next();
}
