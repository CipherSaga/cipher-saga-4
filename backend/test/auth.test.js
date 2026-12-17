// Run: node --test backend/test/auth.test.js
import { test, after } from 'node:test';
import assert from 'node:assert/strict';

Object.assign(process.env, {
    SUPABASE_URL: 'http://localhost:1', SUPABASE_SERVICE_ROLE_KEY: 'test',
    SESSION_SECRET: 'test', ADMIN_PASSWORD: 'right', PORT: '0', TRUST_PROXY: '',
});
const { supabase } = await import('../src/db.js');
const { ADMIN_EMAILS, adminToken } = await import('../src/auth.js');
const { server } = await import('../src/index.js');
after(() => server.close());

const versions = {};
let team = 'team-a';
supabase.from = (table) => {
    let id;
    const chain = new Proxy({}, {
        get: (_, k) => {
            if (k === 'eq') return (col, v) => { id = v; return chain; };
            if (k !== 'then') return () => chain;
            const data = table === 'session_versions' ? { version: versions[id] ?? 0 }
                : table === 'users' ? { team, teams: { banned: false } }
                : { game_start_time: '2000-01-01', game_end_time: '2999-01-01' };
            return (ok) => ok({ data, error: null });
        },
    });
    return chain;
};
supabase.rpc = async (fn, args) => {
    if (fn === 'revoke_sessions') versions[args.p_user] = (versions[args.p_user] ?? 0) + 1;
    return { data: false, error: null };
};
let user;
supabase.auth.getUser = async (token) => (token.startsWith('bad')
    ? { data: {}, error: new Error('bad') } : { data: { user }, error: null });

const token = (method) => ['x', Buffer.from(JSON.stringify({ amr: [{ method }] })).toString('base64url'), 'x'].join('.');
async function call(path, { method = 'POST', body, cookie = '', headers = {} } = {}) {
    const r = await fetch(`http://127.0.0.1:${server.address().port}/api${path}`, {
        method, headers: { 'Content-Type': 'application/json', Cookie: cookie, ...headers },
        body: body && JSON.stringify(body),
    });
    const set = r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
    return { status: r.status, body: await r.json(), cookie: set, retry: r.headers.get('retry-after') };
}
async function login(id, email = 'p@example.com', providers = ['google'], method = 'oauth') {
    user = { id, email, last_sign_in_at: new Date(), identities: providers.map((provider) => ({ provider })) };
    return call('/auth', { body: { accessToken: token(method) } });
}
const me = async (cookie) => (await call('/me', { method: 'GET', cookie })).body;

test('#24 only Google OAuth sessions get a cookie', async () => {
    for (const [providers, method] of [[['email'], 'password'], [['email', 'google'], 'password'], [['github'], 'oauth']]) {
        const r = await login('u0', 'p@example.com', providers, method);
        assert.equal(r.status, 403);
        assert.equal(r.cookie, '');
    }
    assert.equal((await login('u0')).status, 200);
    assert.equal((await login('u0', 'p@example.com', ['email', 'google'])).status, 200);
});

test('#27 logout kills a copied cookie, and a new login works', async () => {
    const { cookie } = await login('u1');
    assert.equal((await me(cookie)).userID, 'u1');
    await call('/auth', { method: 'DELETE', cookie });
    assert.equal((await me(cookie)).userID, null);
    assert.equal((await me((await login('u1')).cookie)).userID, 'u1');
});

test('#20 admin cookie expires on the server and dies with the password', async () => {
    const session = (await login('boss', ADMIN_EMAILS[0])).cookie;
    const ok = await call('/admin/login', { body: { password: 'right' }, cookie: session });
    const cookie = `${session}; ${ok.cookie}`;
    assert.equal((await me(cookie)).isAdmin, true);
    assert.ok(!decodeURIComponent(ok.cookie).includes('right'));

    const { sign } = (await import('cookie-signature')).default;
    const forge = (v) => `${session}; admin_verified=${encodeURIComponent('s:' + sign(v, 'test'))}`;
    assert.equal((await me(forge('j:' + JSON.stringify(adminToken('boss'))))).isAdmin, true);
    assert.equal((await me(forge('j:' + JSON.stringify({ ...adminToken('boss'), exp: 1 })))).isAdmin, false);
    assert.equal((await me(forge('boss'))).isAdmin, false);

    process.env.ADMIN_PASSWORD = 'changed';
    assert.equal((await me(cookie)).isAdmin, false);
    process.env.ADMIN_PASSWORD = 'right';
});

test('#21 sixth wrong admin password is blocked', async () => {
    const { cookie } = await login('boss2', ADMIN_EMAILS[0]);
    const tries = [];
    for (let i = 0; i < 6; i++) tries.push((await call('/admin/login', { body: { password: 'no' }, cookie })).status);
    assert.deepEqual(tries, [401, 401, 401, 401, 401, 429]);
});

test('#21 answers are limited per team, not per user or IP', async () => {
    const submit = (cookie) => call('/submit', { cookie, body: { questionId: 'q', answer: 'x' } });
    const one = (await login('p1')).cookie, two = (await login('p2')).cookie;
    for (let i = 0; i < 10; i++) assert.equal((await submit(one)).status, 200);
    const blocked = await submit(one);
    assert.equal(blocked.status, 429);
    assert.ok(blocked.retry);
    assert.equal((await submit(two)).status, 429);
    team = 'team-b';
    assert.equal((await submit(two)).status, 200);
});

test('#21 failed sign-ins are limited, and a spoofed X-Forwarded-For does not help', async () => {
    for (let i = 0; i < 30; i++) assert.equal((await login('many')).status, 200);
    let status;
    for (let i = 0; i < 25 && status !== 429; i++) {
        status = (await call('/auth', { body: { accessToken: 'bad' }, headers: { 'X-Forwarded-For': `10.0.0.${i}` } })).status;
    }
    assert.equal(status, 429);
});
