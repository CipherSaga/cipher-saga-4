import { HttpError, q, supabase } from './db.js';

export const ADMIN_EMAILS = [
    'neerajkohli472@gmail.com',
    'shreyamohanty.p6@gmail.com',
    'pratikranjan3011@gmail.com',
];

export const COOKIE = {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
};

/** Equivalent of SvelteKit's hooks.server.ts: fills req.locals on every request. */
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

    const l = req.locals;
    l.userID = session.uid;
    l.email = session.email;
    l.isAdminEmail = ADMIN_EMAILS.includes(session.email);
    // Signed, and bound to this user, so it can't be set by hand in devtools.
    l.isAdmin = l.isAdminEmail && req.signedCookies.admin_verified === session.uid;

    const user = await q(
        supabase.from('users').select('team, teams(banned)').eq('id', session.uid).maybeSingle(),
    );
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
