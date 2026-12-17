import express from 'express';
import cookieParser from 'cookie-parser';
import { COOKIE, loadLocals } from './auth.js';
import { HttpError, supabase } from './db.js';
import game from './routes/game.js';
import admin from './routes/admin.js';

const app = express();
app.use(express.json());
app.use(cookieParser(process.env.SESSION_SECRET));
app.use(loadLocals);

const SESSION_MS = 5 * 24 * 60 * 60 * 1000;

app.get('/api/me', (req, res) => res.json(req.locals));

app.post('/api/auth', async (req, res) => {
    const { accessToken } = req.body ?? {};
    if (typeof accessToken !== 'string') throw new HttpError(400, 'Missing access token');

    const { data, error } = await supabase.auth.getUser(accessToken);
    if (error || !data.user) throw new HttpError(401, 'Invalid access token');

    if (Date.now() - new Date(data.user.last_sign_in_at).getTime() > 5 * 60 * 1000) {
        throw new HttpError(401, 'Recent sign-in required');
    }

    const session = { uid: data.user.id, email: data.user.email ?? '', exp: Date.now() + SESSION_MS };
    res.cookie('__session', session, { ...COOKIE, signed: true, maxAge: SESSION_MS });
    res.json({ status: 'signedIn' });
});

app.delete('/api/auth', (req, res) => {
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
app.listen(port, () => console.log(`Backend listening on http://localhost:${port}`));
