import { createHmac } from 'node:crypto';
import { HttpError, q, supabase } from './db.js';

export const ADMIN_EMAILS = [
    'shashanksavarkar17@gmail.com'];

export const COOKIE = {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
};

const ADMIN_MS = 24 * 60 * 60 * 1000;

// Changes whenever ADMIN_PASSWORD does, which invalidates every admin cookie.
const passwordVersion = () => createHmac('sha256', process.env.SESSION_SECRET)
    .update(`admin:${process.env.ADMIN_PASSWORD}`).digest('base64url');

export const adminToken = (uid) => ({ uid, exp: Date.now() + ADMIN_MS, v: passwordVersion() });

const validAdminToken = (t, uid) =>
    !!process.env.ADMIN_PASSWORD && t?.uid === uid && t.exp > Date.now() && t.v === passwordVersion();

/** Bumped on logout and on team ban; a session cookie carrying an older number is dead. */
export async function sessionVersion(uid) {
    const row = await q(supabase.from('session_versions').select('version').eq('user_id', uid).maybeSingle());
    return row?.version ?? 0;
}

/** Fills req.locals on every request. */
export async function loadLocals(req, res, next) {
    req.locals = {
        userID: null, email: '', userExists: false, userTeam: null,
        banned: false, isAdmin: false, isAdminEmail: false,
    };

    const session = req.signedCookies.__session;
    if (session === undefined) return next();
    if (!session || !(session.exp > Date.now())) {
        res.clearCookie('__session', COOKIE);
        res.clearCookie('admin_verified', COOKIE);
        return next();
    }

    const [version, user] = await Promise.all([
        sessionVersion(session.uid),
        q(supabase.from('users').select('team, teams(banned)').eq('id', session.uid).maybeSingle()),
    ]);
    if ((session.v ?? 0) !== version) {
        res.clearCookie('__session', COOKIE);
        res.clearCookie('admin_verified', COOKIE);
        return next();
    }

    const l = req.locals;
    l.userID = session.uid;
    l.email = session.email;
    l.isAdminEmail = ADMIN_EMAILS.includes(session.email);
    // Signed, and bound to this user, so it can't be set by hand in devtools.
    l.isAdmin = l.isAdminEmail && validAdminToken(req.signedCookies.admin_verified, session.uid);

    if (user) {
        l.userExists = true;
        l.userTeam = user.team;
        l.banned = user.teams?.banned ?? false;
    }
    next();
}

export function requireAdmin(req, res, next) {
    if (!req.locals.isAdmin) throw new HttpError(401, 'Admin access required');
    next();
}
