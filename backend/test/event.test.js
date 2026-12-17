// Run: node --test backend/test/event.test.js
import { test, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';

Object.assign(process.env, {
    SUPABASE_URL: 'http://localhost:1', SUPABASE_SERVICE_ROLE_KEY: 'test', SESSION_SECRET: 'test',
});
const { supabase, HttpError } = await import('../src/db.js');
const { default: game, clearLeaderboardCache, md, webhook } = await import('../src/routes/game.js');
const { default: admin } = await import('../src/routes/admin.js');

let settings, tables, fail, calls, rpcs;
beforeEach(() => {
    settings = { game_start_time: '2000-01-01', game_end_time: '2999-01-01' };
    tables = { teams: [], bonus_questions: [{ hint: 'h' }] };
    fail = null; calls = []; rpcs = [];
    clearLeaderboardCache();
});
supabase.from = (table) => {
    const chain = new Proxy({}, {
        get: (_, k) => {
            if (k === 'then') return (ok) => ok({ data: table === 'site_settings' ? settings : tables[table], error: fail });
            return (...args) => { calls.push([table, k, ...args]); return chain; };
        },
    });
    return chain;
};
supabase.rpc = async (fn, args) => { rpcs.push([fn, args]); return { data: { correct: true, points: 5 }, error: null }; };

const app = express();
app.use(express.json(), (req, res, next) => {
    req.locals = { userID: 'u', userTeam: 't', userExists: true, banned: false, isAdmin: req.path.startsWith('/admin') };
    next();
});
app.use('/admin', admin);
app.use(game);
app.use((e, req, res, next) => res.status(e instanceof HttpError ? e.status : 500).json({ message: e.message }));
const server = app.listen(0);
after(() => server.close());

const realFetch = globalThis.fetch;
async function call(path, body, method = body ? 'POST' : 'GET') {
    const r = await realFetch(`http://127.0.0.1:${server.address().port}${path}`, {
        method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body),
    });
    return { status: r.status, body: await r.json() };
}
const scan = () => call('/bonus/scan', { qrString: 'x' });
const solve = () => call('/bonus/solve', { questionId: 'b', answer: 'x' });

test('#22 scan and solve follow the game window and maintenance mode', async () => {
    for (const [change, status] of [
        [{ game_start_time: '2999-01-01' }, 405],
        [{ game_start_time: '2000-01-01', game_end_time: '2001-01-01' }, 405],
        [{ game_end_time: '2999-01-01', maintenance_mode: true }, 503],
    ]) {
        Object.assign(settings, change);
        assert.equal((await scan()).status, status);
        assert.equal((await solve()).status, status);
    }
    assert.deepEqual(rpcs, []);
    settings.maintenance_mode = false;
    assert.equal((await scan()).status, 200);
    assert.equal((await solve()).status, 200);
});

test('S22 bonus questions are not readable outside the game window', async () => {
    tables.teams = { scanned_qr_codes: [] };
    tables.bonus_questions = [{ id: 'b', title: 'secret title', is_visible: true, qr_string: 'x' }];
    for (const change of [
        { game_start_time: '2999-01-01' },
        { game_start_time: '2000-01-01', game_end_time: '2001-01-01' },
        { game_end_time: '2999-01-01', maintenance_mode: true },
    ]) {
        Object.assign(settings, change);
        calls = [];
        assert.deepEqual((await call('/pages/bonus')).body, { questions: [] });
        assert.ok(!calls.some((c) => c[0] === 'bonus_questions'));
    }
    settings.maintenance_mode = false;
    assert.equal((await call('/pages/bonus')).body.questions[0].title, 'secret title');
});

test('#22 scanning only matches visible questions', async () => {
    tables.bonus_questions = [];
    assert.equal((await scan()).status, 404);
    assert.ok(calls.some((c) => c.join() === 'bonus_questions,eq,is_visible,true'));
    assert.deepEqual(rpcs, []);
});

const row = (name, level, bonus) => ({ team_name: name, level, bonus_points: bonus, users: [{ count: 1 }] });

test('#25 banned teams are filtered out, and a ban clears the cache', async () => {
    tables.teams = [row('a', 2, 0)];
    await call('/pages/leaderboard');
    assert.ok(calls.some((c) => c.join() === 'teams,eq,banned,false'));
    tables.teams = [row('b', 2, 0)];
    assert.equal((await call('/pages/leaderboard')).body.leaderboard[0].teamName, 'a');
    for (const [path, method] of [['/admin/teams/1/ban', 'POST'], ['/admin/teams/1/unban', 'POST'], ['/admin/teams/1', 'DELETE']]) {
        tables.teams = [row(path, 2, 0)];
        await call(path, undefined, method);
        assert.equal((await call('/pages/leaderboard')).body.leaderboard[0].teamName, path);
    }
});

test('#36 the top 70 is taken after bonus points are counted', async () => {
    tables.teams = [...Array.from({ length: 70 }, (_, i) => row(`t${i}`, 5, 0)), row('bonus king', 1, 9000)];
    const { leaderboard } = (await call('/pages/leaderboard')).body;
    assert.equal(leaderboard.length, 70);
    assert.equal(leaderboard[0].teamName, 'bonus king');
    assert.equal(leaderboard[1].teamName, 't0');
});

test('#28 database error text is not returned', async (t) => {
    t.mock.method(console, 'error', () => {});
    fail = new Error('relation "secret_table" does not exist');
    const { body } = await call('/pages/leaderboard');
    assert.ok(!JSON.stringify(body).includes('secret_table'));
    assert.equal(console.error.mock.callCount(), 1);
});

test('#34 reset goes through the reset_bonus transaction', async () => {
    assert.equal((await call('/admin/bonus/b1/reset', undefined, 'POST')).status, 200);
    assert.deepEqual(rpcs, [['reset_bonus', { p_question: 'b1' }]]);
});

test('#37 a duplicate QR string returns 409', async () => {
    fail = { code: '23505' };
    const r = await call('/admin/bonus', { title: 't', description: 'd', answer: 'a', qrString: 'dup', points: 5 });
    assert.equal(r.status, 409);
});

test('#26 webhook messages cannot ping or inject markdown', async (t) => {
    process.env.WEBHOOK = 'http://webhook.invalid';
    let sent;
    t.mock.method(globalThis, 'fetch', async (url, opts) => { sent = JSON.parse(opts.body); return {}; });
    webhook(`Name: ${md('@everyone')} ${md('**bold**')} ${md('[click](http://evil)')}`);
    delete process.env.WEBHOOK;
    assert.deepEqual(sent.allowed_mentions, { parse: [] });
    assert.ok(sent.content.includes('\\*\\*bold\\*\\*'));
    assert.ok(sent.content.includes('\\[click\\]\\('));
});
