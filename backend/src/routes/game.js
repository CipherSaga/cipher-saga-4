import { Router } from 'express';
import { randomInt } from 'node:crypto';
import { limits } from '../limits.js';
import { getSettings, HttpError, q, rpc, supabase } from '../db.js';

const r = Router();

function webhook(content) {
    if (!process.env.WEBHOOK) return;
    fetch(process.env.WEBHOOK, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content, allowed_mentions: { parse: [] } }),
    }).catch((e) => console.error('Webhook error:', e));
}

/** User-supplied text for a Discord message: one line, no markdown. */
const md = (s) => s.replace(/\s+/g, ' ').replace(/[\\`*_~|<>[\]()#-]/g, '\\$&');

function teamCode() {
    const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    return Array.from({ length: 8 }, () => chars[randomInt(chars.length)]).join('');
}

function gameIsLive(s) {
    const now = new Date();
    return now >= new Date(s.game_start_time) && now <= new Date(s.game_end_time);
}

async function requireGameOpen(req, res, next) {
    if (req.locals.isAdmin) return next();
    const settings = await getSettings();
    if (settings.maintenance_mode) throw new HttpError(503, settings.maintenance_message);
    if (!gameIsLive(settings)) throw new HttpError(405, 'Event not active');
    next();
}

function assertNotBanned({ banned, isAdmin }) {
    if (banned && !isAdmin) throw new HttpError(403, 'Your team is banned.');
}

function requireTeam(req, res, next) {
    if (!req.locals.userID || !req.locals.userTeam) {
        throw new HttpError(401, 'Unauthorized: You must be in a team.');
    }
    assertNotBanned(req.locals);
    next();
}

// ---------- account & teams ----------

r.post('/create', async (req, res) => {
    const { userID, email } = req.locals;
    if (!userID) throw new HttpError(401, 'Unauthorized');

    let { first, last, username } = req.body ?? {};
    if (typeof first !== 'string' || typeof last !== 'string' || typeof username !== 'string') {
        throw new HttpError(400, 'Invalid request');
    }
    username = username.toLowerCase().trim();
    if (!first || !last || !username) throw new HttpError(400, 'Invalid request');

    const { error } = await supabase.from('users').insert({ id: userID, first, last, username, email });
    if (error?.code === '23505') throw new HttpError(409, 'Username already exists');
    if (error) throw error;

    webhook(`**New User**\nName: ${md(first)} ${md(last)}\nUsername: ${md(username)}`);
    res.json({ success: true });
});

r.post('/team/create', async (req, res) => {
    const { userID, userExists, userTeam } = req.locals;
    if (!userID || !userExists || userTeam !== null) throw new HttpError(401, 'Unauthorized');

    let { teamName } = req.body ?? {};
    if (typeof teamName !== 'string' || teamName.trim() === '') throw new HttpError(400, 'Bad Request');
    teamName = teamName.toLowerCase();

    await rpc('create_team', { p_user: userID, p_name: teamName, p_code: teamCode() }, {
        UNAUTHORIZED: [401, 'Unauthorized'],
        NAME_TAKEN: [429, 'Team name is already taken'],
        COLLISION: [409, 'System busy, please try again'],
    });

    webhook(`**New Team Created**\nName: ${md(teamName)}`);
    res.json({ success: true });
});

r.post('/team/join', limits.join, async (req, res) => {
    const { userID, userExists, userTeam } = req.locals;
    if (!userID || !userExists) throw new HttpError(401, 'Unauthorized');

    let { inviteCode } = req.body ?? {};
    if (typeof inviteCode !== 'string' || inviteCode.trim() === '') throw new HttpError(400, 'Bad Request');
    inviteCode = inviteCode.toLowerCase().trim();

    if (userTeam !== null) throw new HttpError(403, 'Already in a team');

    const teamID = await rpc('join_team', { p_user: userID, p_code: inviteCode }, {
        UNAUTHORIZED: [401, 'Unauthorized'],
        NOT_FOUND: [404, 'Team not found'],
        FULL: [419, 'Team is full'],
        ALREADY_IN_THIS_TEAM: [418, 'Already in this team'],
        ALREADY_IN_A_TEAM: [403, 'Already in a team'],
    });
    res.json({ success: true, teamID });
});

r.post('/team/leave', async (req, res) => {
    const { userID, userExists, userTeam } = req.locals;
    if (!userID || !userExists || userTeam === null) throw new HttpError(401, 'Unauthorized');

    assertNotBanned(req.locals);

    const user = await q(supabase.from('users').select('role').eq('id', userID).single());
    const exempt = user.role === 'admin' || user.role === 'exception';
    const settings = await getSettings();
    if (new Date() > new Date(settings.game_start_time) && !exempt) {
        throw new HttpError(405, 'Method Not Allowed');
    }

    await rpc('leave_team', { p_user: userID }, { NO_TEAM: [400, 'User not in a team'] });
    res.json({ success: true, message: 'Successfully left the team' });
});

// ---------- main game ----------

r.post('/submit', limits.submit, requireTeam, requireGameOpen, async (req, res) => {
    const { userID, userExists, userTeam } = req.locals;
    if (!userTeam || !userExists || !userID) throw new HttpError(401, 'Join a team first');
    assertNotBanned(req.locals);

    let { questionId, answer } = req.body ?? {};
    if (!questionId || typeof questionId !== 'string') throw new HttpError(400, 'Invalid questionId');
    if (!answer || typeof answer !== 'string') throw new HttpError(400, 'Invalid answer');
    answer = answer.toLowerCase().trim();

    const correct = await rpc(
        'submit_answer',
        { p_user: userID, p_team: userTeam, p_question: questionId, p_answer: answer },
        {
            QUESTION_NOT_FOUND: [404, 'Question not found'],
            TEAM_MISSING: [500, 'Team missing'],
            LEVEL_LOCKED: [403, 'This is not your current level.'],
        },
    );
    res.json({ correct });
});

// ---------- bonus hunt ----------

r.post('/bonus/scan', limits.bonusScan, requireTeam, requireGameOpen, async (req, res) => {
    const { qrString } = req.body ?? {};
    if (!qrString || typeof qrString !== 'string') {
        throw new HttpError(400, 'Bad Request: Missing or invalid qrString.');
    }

    const [question] = await q(
        supabase.from('bonus_questions').select('hint').eq('qr_string', qrString).eq('is_visible', true).limit(1),
    );
    if (!question) throw new HttpError(404, 'Invalid QR Code.');

    await rpc('scan_qr', { p_team: req.locals.userTeam, p_qr: qrString });
    res.json({ success: true, message: 'QR Code scanned successfully.', hint: question.hint });
});

r.post('/bonus/solve', limits.bonusSolve, requireTeam, requireGameOpen, async (req, res) => {
    const { questionId, answer } = req.body ?? {};
    if (!questionId || typeof questionId !== 'string') {
        throw new HttpError(400, 'Bad Request: Missing or invalid questionId.');
    }
    if (!answer || typeof answer !== 'string') {
        throw new HttpError(400, 'Bad Request: Missing or invalid answer.');
    }

    const result = await rpc(
        'solve_bonus',
        { p_team: req.locals.userTeam, p_question: questionId, p_answer: answer },
        {
            QUESTION_NOT_FOUND: [400, 'Question not found.'],
            ALREADY_SOLVED: [400, 'This question has already been solved by another team.'],
            NOT_ACTIVE: [400, 'This question is not currently active.'],
            NOT_SCANNED: [403, 'Scan the QR code for this question first.'],
        },
    );

    if (!result.correct) {
        return res.status(400).json({ success: false, message: `Incorrect answer. Penalty: -${result.penalty} pts.` });
    }
    res.json({ success: true, message: `Correct answer! +${result.points} points added.` });
});

r.post('/bonus/claim', limits.bonusScan, requireTeam, requireGameOpen, async (req, res) => {
    const { qrCode } = req.body ?? {};
    if (!qrCode || typeof qrCode !== 'string') throw new HttpError(400, 'Missing QR code');

    const result = await rpc(
        'claim_bonus',
        { p_user: req.locals.userID, p_team: req.locals.userTeam, p_qr: qrCode },
        {
            BONUS_NOT_FOUND: [404, 'Invalid QR Code'],
            ALREADY_CLAIMED: [409, 'This bonus has already been snatched by another team!'],
        },
    );
    res.json({
        success: true,
        message: result.alreadyClaimedByUs
            ? 'You already scanned this! Check your active bonuses.'
            : 'Bonus Locked! Answer the question now.',
        hint: result.hint,
        question: result.question,
    });
});

r.post('/bonus/submit', limits.bonusSolve, requireTeam, requireGameOpen, async (req, res) => {
    const { qrCode, answer } = req.body ?? {};
    if (!qrCode || !answer || typeof qrCode !== 'string' || typeof answer !== 'string') {
        throw new HttpError(400, 'Missing ID or Answer');
    }

    const result = await rpc(
        'submit_bonus',
        { p_user: req.locals.userID, p_team: req.locals.userTeam, p_qr: qrCode, p_answer: answer },
        { BONUS_NOT_FOUND: [404, 'Bonus not found'], NOT_OWNER: [403, 'You have not scanned this bonus yet.'] },
    );
    if (result.alreadySolved) return res.json({ success: true, message: 'Already solved!' });
    res.json({
        success: true,
        correct: result.correct,
        message: result.correct ? `Correct! +${result.points} points.` : `Wrong! -${result.penalty} points.`,
    });
});

// ---------- page data (the old +page.server.ts loaders) ----------

r.get('/pages/team', async (req, res) => {
    const { userTeam, isAdmin } = req.locals;
    if (isAdmin) return res.json({ teamInfo: null });
    if (!userTeam) return res.json({ redirect: '/ready' });

    const t = await q(
        supabase.from('teams')
            .select('team_name, level, code, owner, banned, users(id, username, joined_at)')
            .eq('id', userTeam)
            .order('joined_at', { referencedTable: 'users' })
            .maybeSingle(),
    );
    if (!t) return res.json({ redirect: '/ready' });

    res.json({
        teamInfo: {
            teamName: t.team_name, level: t.level, code: t.code, owner: t.owner, banned: t.banned,
            members: t.users.map(({ id, username }) => ({ id, username })),
        },
    });
});

r.get('/pages/play', async (req, res) => {
    const { userID, userTeam, banned, isAdmin } = req.locals;
    const empty = { questions: [], teamData: {}, logs: [] };
    if (!userID || !userTeam) return res.json(empty);

    const t = await q(
        supabase.from('teams').select('team_name, level, completed_levels').eq('id', userTeam).maybeSingle(),
    );
    if (!t) return res.json(empty);

    const teamData = { teamName: t.team_name, level: t.level, completed_levels: t.completed_levels };
    const logs = (await q(
        supabase.from('logs').select('data').eq('team_id', userTeam).order('id'),
    )).map((row) => row.data);

    if (!isAdmin) {
        if (banned) return res.json({ redirect: '/team' });
        const settings = await getSettings();
        if (settings.maintenance_mode) return res.json({ ...empty, maintenance: settings.maintenance_message });
        if (!gameIsLive(settings)) return res.json({ questions: [], teamData, logs });
    }

    // `answer` is deliberately not selected.
    const all = (await q(
        supabase.from('levels').select('id, level, prompt, files, images, comment').order('level'),
    )).map(({ id, ...rest }) => ({ uid: id, ...rest }));

    res.json({
        questions: isAdmin ? all : all.filter((l) => l.level <= t.level),
        totalLevels: all.length,
        teamData,
        logs,
    });
});

r.get('/pages/bonus', async (req, res) => {
    const { userID, userTeam, isAdmin } = req.locals;
    if (!isAdmin && (!userID || !userTeam)) return res.json({ questions: [] });
    if (!isAdmin && req.locals.banned) return res.json({ redirect: '/team' });

    const all = await q(supabase.from('bonus_questions').select('*').order('created_at'));

    if (isAdmin) {
        return res.json({
            questions: all.map((d) => ({
                id: d.id, title: d.title, description: d.description, points: d.points,
                isSolved: d.is_solved, solvedByTeamId: d.solved_by_team_id,
                isUnlocked: true, isSolvedByMe: false, hint: d.hint, isVisible: d.is_visible,
                negative_points: d.negative_points, answer: d.answer, imageUrl: d.image_url,
            })),
        });
    }

    const team = await q(supabase.from('teams').select('scanned_qr_codes').eq('id', userTeam).single());
    const questions = all
        .filter((d) => d.is_visible || d.solved_by_team_id === userTeam)
        .map((d) => {
            const solvedByMe = d.solved_by_team_id === userTeam;
            const isUnlocked = team.scanned_qr_codes.includes(d.qr_string) || solvedByMe;
            return {
                id: d.id, title: d.title, description: d.description, points: d.points,
                isSolved: d.is_solved, solvedByTeamId: d.solved_by_team_id,
                isUnlocked, isSolvedByMe: solvedByMe,
                hint: isUnlocked ? d.hint : null,
                imageUrl: isUnlocked ? d.image_url : '',
            };
        })
        .sort((a, b) => a.isSolved - b.isSolved);
    res.json({ questions });
});

let leaderboardCache = [];
let lastFetch = 0;
const CACHE_TTL = 10 * 60 * 1000;

export function clearLeaderboardCache() {
    leaderboardCache = [];
    lastFetch = 0;
}

r.get('/pages/leaderboard', async (req, res) => {
    try {
        if (!leaderboardCache.length || Date.now() - lastFetch > CACHE_TTL) {
            // Ranked here because score includes bonus points; the sort is stable, so ties keep last_change order.
            // ponytail: reads every team, PostgREST caps that at 1000 rows. Move score into a generated column if it grows.
            const rows = await q(
                supabase.from('teams')
                    .select('team_name, level, bonus_points, gsv_verified, users(count)')
                    .eq('banned', false)
                    .order('last_change'),
            );
            leaderboardCache = rows
                .map((t) => {
                    const baseScore = ((t.level || 1) - 1) * 100;
                    return {
                        teamName: t.team_name,
                        score: baseScore + t.bonus_points,
                        baseScore,
                        bonusPoints: t.bonus_points,
                        members: t.users[0]?.count ?? 0,
                        gsv: t.gsv_verified,
                    };
                })
                .sort((a, b) => b.score - a.score)
                .slice(0, 70);
            lastFetch = Date.now();
        }
        res.json({ leaderboard: leaderboardCache });
    } catch (e) {
        console.error('Leaderboard Load Error:', e);
        res.json({ leaderboard: leaderboardCache, error: 'Could not load the leaderboard. Please try again later.' });
    }
});

export default r;
