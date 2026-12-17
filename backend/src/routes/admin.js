import { Router } from 'express';
import { createHash, timingSafeEqual } from 'node:crypto';
import { adminToken, COOKIE, requireAdmin } from '../auth.js';
import { limits } from '../limits.js';
import { getSettings, HttpError, q, rpc, supabase } from '../db.js';
import { clearLeaderboardCache } from './game.js';

const r = Router();
const sha = (s) => createHash('sha256').update(String(s)).digest();
const str = (v) => (typeof v === 'string' ? v.trim() : '');

r.post('/login', limits.adminLogin, (req, res) => {
    const { isAdminEmail, userID } = req.locals;
    if (!isAdminEmail) throw new HttpError(403, 'Access denied. Your account is not authorised.');

    const expected = process.env.ADMIN_PASSWORD;
    if (!expected || !timingSafeEqual(sha(req.body?.password ?? ''), sha(expected))) {
        throw new HttpError(401, 'Incorrect password. Please try again.');
    }
    res.cookie('admin_verified', adminToken(userID), { ...COOKIE, signed: true, maxAge: 24 * 60 * 60 * 1000 });
    res.json({ success: true });
});

r.use(requireAdmin);

const displayName = (u) => (u.first && u.last ? `${u.first} ${u.last}` : u.username);

r.get('/stats', async (req, res) => {
    const count = async (table, filter = (x) => x) => {
        const { count: n, error } = await filter(supabase.from(table).select('*', { count: 'exact', head: true }));
        if (error) throw error;
        return n;
    };
    const [totalTeams, totalQuestions, bannedTeams, totalBonus, solvedBonus] = await Promise.all([
        count('teams'),
        count('levels'),
        count('teams', (x) => x.eq('banned', true)),
        count('bonus_questions'),
        count('bonus_questions', (x) => x.eq('is_solved', true)),
    ]);
    res.json({ stats: { totalTeams, totalQuestions, bannedTeams, totalBonus, solvedBonus } });
});

// ---------- levels ----------

function levelFields(body, message) {
    const fields = {
        prompt: str(body?.prompt),
        answer: str(body?.answer).toLowerCase(),
        level: parseInt(body?.level, 10),
        comment: str(body?.comment),
    };
    if (!fields.prompt || !fields.answer || isNaN(fields.level)) throw new HttpError(400, message);
    return fields;
}

// teams.level is a counter matched against levels.level, so numbers must stay 1..n.
// ponytail: check-then-write; the unique index stops racing duplicates, two admins racing could still leave a gap.
async function assertLevels(change) {
    const rows = await q(supabase.from('levels').select('id, level'));
    const next = change(rows);
    if (next === null) return;
    const nums = next.map((l) => l.level).sort((x, y) => x - y);
    if (new Set(nums).size !== nums.length) throw new HttpError(409, 'A question with this level number already exists.');
    if (!nums.every((n, i) => n === i + 1)) {
        throw new HttpError(400, 'Level numbers must run 1, 2, 3... with no gaps. Add or delete at the highest level.');
    }
}

const writeLevel = (query) => q(query).catch((e) => {
    throw e.code === '23505' ? new HttpError(409, 'A question with this level number already exists.') : e;
});

r.get('/questions', async (req, res) => {
    res.json({
        questions: await q(supabase.from('levels').select('id, prompt, answer, level, comment').order('level')),
    });
});

r.post('/questions', async (req, res) => {
    const fields = levelFields(req.body, 'Prompt, answer, and level are required.');
    await assertLevels((rows) => [...rows, fields]);
    await writeLevel(supabase.from('levels').insert({ ...fields, creator: req.locals.userID }));
    res.json({ success: true });
});

r.put('/questions/:id', async (req, res) => {
    const fields = levelFields(req.body, 'All fields are required.');
    await assertLevels((rows) => (rows.some((l) => l.id === req.params.id && l.level === fields.level)
        ? null // number unchanged: always allow fixing a prompt or answer
        : rows.map((l) => (l.id === req.params.id ? fields : l))));
    await writeLevel(supabase.from('levels').update({ ...fields, updated_at: new Date() }).eq('id', req.params.id));
    res.json({ success: true });
});

r.delete('/questions/:id', async (req, res) => {
    await assertLevels((rows) => rows.filter((l) => l.id !== req.params.id));
    await q(supabase.from('levels').delete().eq('id', req.params.id));
    res.json({ success: true });
});

// ---------- bonus questions ----------

function bonusFields(body) {
    const fields = {
        title: str(body?.title),
        description: str(body?.description),
        hint: str(body?.hint),
        answer: str(body?.answer).toLowerCase(),
        qr_string: str(body?.qrString),
        points: parseInt(body?.points, 10),
        negative_points: parseInt(body?.negative_points, 10) || 0,
        image_url: str(body?.imageUrl),
    };
    if (!fields.title || !fields.description || !fields.answer || !fields.qr_string || isNaN(fields.points)) {
        throw new HttpError(400, 'Title, description, answer, QR string, and points are required.');
    }
    return fields;
}

const writeBonus = (query) => q(query).catch((e) => {
    throw e.code === '23505' ? new HttpError(409, 'QR string is already used by another question') : e;
});

r.get('/bonus', async (req, res) => {
    const [questions, teams] = await Promise.all([
        q(supabase.from('bonus_questions').select('*').order('created_at')),
        q(supabase.from('teams').select('id, team_name, scanned_qr_codes, users(first, last, username)')),
    ]);
    const label = (t) => (t.users.length ? `${t.team_name} (${t.users.map(displayName).join(', ')})` : t.team_name);
    const byId = new Map(teams.map((t) => [t.id, t]));

    res.json({
        questions: questions.map((d) => {
            const scannedByTeams = teams.filter((t) => t.scanned_qr_codes.includes(d.qr_string)).map(label);
            const solver = byId.get(d.solved_by_team_id);
            return {
                id: d.id, title: d.title, description: d.description, hint: d.hint, answer: d.answer,
                qrString: d.qr_string, points: d.points, negative_points: d.negative_points,
                isSolved: d.is_solved, isVisible: d.is_visible, solvedByTeamId: d.solved_by_team_id,
                solvedByTeamName: solver ? label(solver) : null, solvedAt: d.solved_at,
                scannedByTeams, scannedByCount: scannedByTeams.length, imageUrl: d.image_url,
            };
        }),
    });
});

r.post('/bonus', async (req, res) => {
    await writeBonus(supabase.from('bonus_questions').insert({ ...bonusFields(req.body), creator: req.locals.userID }));
    res.json({ success: true });
});

r.put('/bonus/:id', async (req, res) => {
    await writeBonus(supabase.from('bonus_questions')
        .update({ ...bonusFields(req.body), updated_at: new Date() }).eq('id', req.params.id));
    res.json({ success: true });
});

r.post('/bonus/:id/toggle', async (req, res) => {
    await q(supabase.from('bonus_questions')
        .update({ is_visible: !req.body?.isVisible }).eq('id', req.params.id));
    res.json({ success: true });
});

r.post('/bonus/:id/reset', async (req, res) => {
    await rpc('reset_bonus', { p_question: req.params.id }, { QUESTION_NOT_FOUND: [404, 'Question not found.'] });
    clearLeaderboardCache();
    res.json({ success: true });
});

r.delete('/bonus/:id', async (req, res) => {
    await q(supabase.from('bonus_questions').delete().eq('id', req.params.id));
    res.json({ success: true });
});

r.post('/seed_bonus', async (req, res) => {
    await q(supabase.from('bonus_questions').upsert({
        id: 'sample_bonus_01',
        qr_string: 'secret_qr_code_xyz123',
        title: 'The Hidden Cipher',
        description: 'Find the message hidden in the main hall.',
        hint: 'Look under the blue carpet.',
        answer: 'blue',
        points: 50,
        is_solved: false,
        is_visible: true,
    }));
    res.json({ success: true, message: "Seeded 'sample_bonus_01' into bonus_questions." });
});

// ---------- teams ----------

r.get('/teams', async (req, res) => {
    const rows = await q(
        supabase.from('teams')
            .select('id, team_name, level, gsv_verified, banned, last_change, users(first, last, username)')
            .order('level', { ascending: false }),
    );
    res.json({
        teams: rows.map(({ team_name, users, ...t }) => ({ ...t, teamName: team_name, members: users.map(displayName) })),
    });
});

r.post('/teams/:id/ban', async (req, res) => {
    await q(supabase.from('teams').update({ banned: true }).eq('id', req.params.id));
    clearLeaderboardCache();
    res.json({ success: true });
});

r.post('/teams/:id/unban', async (req, res) => {
    await q(supabase.from('teams').update({ banned: false }).eq('id', req.params.id));
    clearLeaderboardCache();
    res.json({ success: true });
});

r.delete('/teams/:id', async (req, res) => {
    // users.team is cleared by the foreign key (on delete set null)
    await q(supabase.from('teams').delete().eq('id', req.params.id));
    clearLeaderboardCache();
    res.json({ success: true });
});

// ---------- settings ----------

r.get('/settings', async (req, res) => {
    const s = await getSettings();
    res.json({
        settings: {
            gameStartTime: s.game_start_time, gameEndTime: s.game_end_time,
            maintenanceMode: s.maintenance_mode, maintenanceMessage: s.maintenance_message,
        },
    });
});

r.put('/settings', async (req, res) => {
    const start = new Date(str(req.body?.gameStartTime));
    const end = new Date(str(req.body?.gameEndTime));
    if (isNaN(start) || isNaN(end)) throw new HttpError(400, 'Start and end times are required.');

    await q(supabase.from('site_settings').upsert({
        id: 'main',
        game_start_time: start, game_end_time: end,
        maintenance_mode: !!req.body.maintenanceMode,
        maintenance_message: str(req.body.maintenanceMessage),
        updated_at: new Date(), updated_by: req.locals.userID,
    }));
    res.json({ success: true });
});

export default r;
