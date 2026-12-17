// Run: node --test backend/test/cleanup.test.js
import { test, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';

Object.assign(process.env, {
    SUPABASE_URL: 'http://localhost:1', SUPABASE_SERVICE_ROLE_KEY: 'test', SESSION_SECRET: 'test',
});
delete process.env.WEBHOOK;
const { supabase, HttpError } = await import('../src/db.js');
const { schemas } = await import('../src/validate.js');
const { default: game } = await import('../src/routes/game.js');
const { default: admin } = await import('../src/routes/admin.js');

let writes, levels;
beforeEach(() => { writes = []; levels = []; });
supabase.from = (table) => {
    const chain = new Proxy({}, {
        get: (_, k) => {
            if (k === 'then') return (ok) => ok({ data: table === 'levels' ? levels : null, error: null });
            return (...args) => {
                if (['insert', 'update', 'upsert'].includes(k)) writes.push(args[0]);
                return chain;
            };
        },
    });
    return chain;
};

const app = express();
app.use(express.json(), (req, res, next) => {
    req.locals = { userID: 'u', userTeam: null, userExists: true, banned: false, isAdmin: true, isAdminEmail: true };
    next();
});
app.use('/admin', admin);
app.use(game);
app.use((e, req, res, next) => res.status(e instanceof HttpError ? e.status : 500).json({ message: e.message }));
const server = app.listen(0);
after(() => server.close());

async function call(path, body, method = 'POST') {
    const r = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
        method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    return r.status;
}

test('#29 removed endpoints are gone', async () => {
    for (const path of ['/bonus/claim', '/bonus/submit', '/admin/seed_bonus']) assert.equal(await call(path, {}), 404);
});

test('#30 bad input is a 400 and nothing is written', async () => {
    const ok = { first: 'Ada', last: 'Lovelace', username: 'ada1' };
    for (const body of [
        { ...ok, username: 'a'.repeat(10000) }, { ...ok, first: 'Ada1' }, { ...ok, last: { x: 1 } }, { ...ok, username: ['a'] }, {},
    ]) assert.equal(await call('/create', body), 400);
    assert.equal(await call('/team/create', { teamName: '<script>' }), 400);
    assert.deepEqual(writes, []);
    assert.equal(await call('/create', { ...ok, username: 'Ada1' }), 200);
    assert.equal(writes[0].username, 'ada1');
});

test('#30 every schema accepts its normal input and rejects a wrong type', () => {
    const valid = {
        profile: { first: 'A', last: 'B', username: 'c1' },
        teamCreate: { teamName: 'the monarchs 2' },
        teamJoin: { inviteCode: 'abc12345' },
        submit: { questionId: 'q', answer: 'x' },
        bonusScan: { qrString: 'x' },
        bonusSolve: { questionId: 'q', answer: 'x' },
        adminLogin: { password: 'p' },
        level: { prompt: 'p', answer: 'a', level: '2' },
        bonus: { title: 't', description: 'd', answer: 'a', qrString: 'q', points: '50', negative_points: '' },
        toggle: { isVisible: true },
        settings: { gameStartTime: '2027-01-01', gameEndTime: '2027-01-02' },
    };
    assert.deepEqual(Object.keys(valid).sort(), Object.keys(schemas).sort());
    for (const [name, body] of Object.entries(valid)) {
        assert.ok(schemas[name].safeParse(body).success, name);
        assert.ok(!schemas[name].safeParse({ ...body, [Object.keys(body)[0]]: { bad: 1 } }).success, name);
    }
});

test('#38 the end time must be after the start time', async () => {
    const save = (gameStartTime, gameEndTime) => call('/admin/settings', { gameStartTime, gameEndTime }, 'PUT');
    assert.equal(await save('2027-01-02', '2027-01-01'), 400);
    assert.equal(await save('2027-01-01', '2027-01-01'), 400);
    assert.deepEqual(writes, []);
    assert.equal(await save('2027-01-01', '2027-01-02'), 200);
});

test('#39 files and images are saved, validated, and kept when not sent', async () => {
    const base = { prompt: 'p', answer: 'a', level: 1 };
    const files = [{ name: 'clue', url: 'https://x.test/a.zip' }];
    const images = ['https://x.test/1.png', 'https://x.test/2.png'];
    assert.equal(await call('/admin/questions', { ...base, files, images }), 200);
    assert.deepEqual(writes[0].files, files);
    assert.deepEqual(writes[0].images, images);
    for (const bad of ['javascript:alert(1)', 'http://x.test/a', 'nope']) {
        assert.equal(await call('/admin/questions', { ...base, images: [bad] }), 400);
    }
    levels = [{ id: 'l1', level: 1 }];
    writes = [];
    assert.equal(await call('/admin/questions/l1', { ...base, prompt: 'new' }, 'PUT'), 200);
    assert.ok(!('files' in writes[0]) && !('images' in writes[0]));
});
