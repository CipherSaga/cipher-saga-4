import express from 'express';
import cookieParser from 'cookie-parser';
import { COOKIE, loadLocals, sessionVersion } from './auth.js';
import { HttpError, rpc, supabase } from './db.js';
import { limits } from './limits.js';
import game from './routes/game.js';
import admin from './routes/admin.js';

const app = express();
// Number of proxies in front of this server, so req.ip is the real client. Never `true`: that trusts spoofed headers.
if (process.env.TRUST_PROXY) {
    const v = process.env.TRUST_PROXY;
    if (v === 'true') throw new Error('TRUST_PROXY must be a hop count or a list of proxy addresses, not "true"');
    app.set('trust proxy', /^\d+$/.test(v) ? Number(v) : v);
}
app.use(express.json());
app.use(cookieParser(process.env.SESSION_SECRET));
app.use(loadLocals);

/** True only for a Google OAuth session. Call after getUser() has verified the token. */
function signedInWithGoogle(user, token) {
    const oauth = (user.identities ?? []).filter((x) => x.provider !== 'email' && x.provider !== 'phone');
    if (!oauth.length || !oauth.every((x) => x.provider === 'google')) return false;
    // How *this* session was created: a password login on a Google-linked account must not pass.
    try {
        const { amr } = JSON.parse(Buffer.from(token.split('.')[1], 'base64url'));
        const methods = (amr ?? []).map((m) => m.method ?? m);
        return methods.length > 0 && methods.every((m) => m === 'oauth');
    } catch {
        return false;
    }
}

const SESSION_MS = 5 * 24 * 60 * 60 * 1000;

app.get('/api/me', (req, res) => res.json(req.locals));

app.post('/api/auth', limits.auth, async (req, res) => {
    const { accessToken } = req.body ?? {};
    if (typeof accessToken !== 'string') throw new HttpError(400, 'Missing access token');

    const { data, error } = await supabase.auth.getUser(accessToken);
    if (error || !data.user) throw new HttpError(401, 'Invalid access token');

    if (!signedInWithGoogle(data.user, accessToken)) throw new HttpError(403, 'Please sign in with Google.');

    if (Date.now() - new Date(data.user.last_sign_in_at).getTime() > 5 * 60 * 1000) {
        throw new HttpError(401, 'Recent sign-in required');
    }

    const session = { uid: data.user.id, email: data.user.email ?? '', v: await sessionVersion(data.user.id), exp: Date.now() + SESSION_MS };
    res.cookie('__session', session, { ...COOKIE, signed: true, maxAge: SESSION_MS });
    res.json({ status: 'signedIn' });
});

app.delete('/api/auth', async (req, res) => {
    if (req.locals.userID) await rpc('revoke_sessions', { p_user: req.locals.userID });
    res.clearCookie('__session', COOKIE);
    res.clearCookie('admin_verified', COOKIE);
    res.json({ status: 'signedOut' });
});

app.use('/api/admin', admin);
app.use('/api', game);

app.use((err, req, res, next) => {
    if (err instanceof HttpError) return res.status(err.status).json({ message: err.message });
    console.error(err);
    res.status(err.status ?? 500).json({ message: 'Internal Server Error' });
});

const port = process.env.PORT || 4000;
export const server = app.listen(port, () => console.log(`Backend listening on http://localhost:${port}`));
