// Run: node --test backend/test/levels.test.js
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';

process.env.SUPABASE_URL = 'http://localhost:1';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test';
process.env.SESSION_SECRET = 'test';
delete process.env.WEBHOOK;
const { supabase, HttpError } = await import('../src/db.js');
const { default: game } = await import('../src/routes/game.js');
const { default: admin } = await import('../src/routes/admin.js');

const db = {
    levels: [1, 2, 3, 4].map((n) => ({ id: `l${n}`, level: n, prompt: `p${n}` })),
    teams: { team_name: 't', level: 1, completed_levels: [] },
    logs: [],
    site_settings: { game_start_time: '2000-01-01', game_end_time: '2999-01-01' },
    bonus_questions: [{ id: 'b', answer: 'secret', is_visible: true }],
};
supabase.from = (table) => {
    const data = table === 'teams' ? { ...db.teams, scanned_qr_codes: [] } : db[table];
    const chain = new Proxy({}, {
        get: (_, k) => (k === 'then' ? (ok) => ok({ data, error: null }) : () => chain),
    });
    return chain;
};
supabase.rpc = async () => ({ error: { message: 'LEVEL_LOCKED' } });

let locals;
const app = express();
app.use(express.json(), (req, res, next) => { req.locals = locals; next(); });
app.use('/admin', admin);
app.use(game);
app.use((e, req, res, next) => res.status(e instanceof HttpError ? e.status : 500).json({ message: e.message }));
const server = app.listen(0);
after(() => server.close());

const player = { userID: 'u', userTeam: 't', userExists: true, banned: false, isAdmin: false, isAdminEmail: false };
const emailOnly = { ...player, isAdminEmail: true };
const fullAdmin = { ...emailOnly, isAdmin: true };
async function call(as, path, method = 'GET', body) {
    locals = as;
    const r = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
        method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body),
    });
    return { status: r.status, body: await r.json() };
}
const levels = async (as) => (await call(as, '/pages/play')).body.questions.map((q) => q.level);

test('#17 a team only receives levels up to its own', async () => {
    for (const n of [1, 3]) {
        db.teams.level = n;
        assert.deepEqual(await levels(player), [1, 2, 3, 4].slice(0, n));
    }
});

test('#18 LEVEL_LOCKED becomes 403', async () => {
    assert.equal((await call(player, '/submit', 'POST', { questionId: 'l4', answer: 'x' })).status, 403);
});

test('#19 an admin email without the password gets no privileges', async () => {
    db.teams.level = 1;
    assert.deepEqual(await levels(emailOnly), [1]);
    assert.deepEqual(await levels(fullAdmin), [1, 2, 3, 4]);
    assert.equal((await call(emailOnly, '/pages/bonus')).body.questions[0].answer, undefined);
    assert.equal((await call(fullAdmin, '/pages/bonus')).body.questions[0].answer, 'secret');
    assert.equal((await call({ ...emailOnly, banned: true }, '/pages/play')).body.redirect, '/team');
    db.site_settings.maintenance_mode = true;
    db.site_settings.maintenance_message = 'down';
    assert.equal((await call(emailOnly, '/submit', 'POST', { questionId: 'l1', answer: 'x' })).status, 503);
    db.site_settings.maintenance_mode = false;
});

test('#35 level numbers stay unique and contiguous', async () => {
    const f = (level) => ({ prompt: 'p', answer: 'a', level });
    const s = async (...a) => (await call(fullAdmin, ...a)).status;
    assert.equal(await s('/admin/questions', 'POST', f(2)), 409);
    assert.equal(await s('/admin/questions', 'POST', f(7)), 400);
    assert.equal(await s('/admin/questions', 'POST', f(5)), 200);
    assert.equal(await s('/admin/questions/l2', 'DELETE'), 400);
    assert.equal(await s('/admin/questions/l4', 'DELETE'), 200);
    assert.equal(await s('/admin/questions/l2', 'PUT', f(2)), 200);
    assert.equal(await s('/admin/questions/l2', 'PUT', f(3)), 409);
});
