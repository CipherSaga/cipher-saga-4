import { z } from 'zod';
import { HttpError } from './db.js';

/** Validate a request body; unknown keys are dropped, anything invalid is a 400. */
export function parse(schema, body) {
    const r = schema.safeParse(body ?? {});
    if (!r.success) throw new HttpError(400, r.error.issues[0].message);
    return r.data;
}

const str = (label, max) => z.string({ error: `${label} is required.` }).trim()
    .max(max, `${label} must be at most ${max} characters.`);
const required = (label, max) => str(label, max).min(1, `${label} is required.`);
const optional = (label, max) => str(label, max).default('');
const matching = (label, max, re, allowed) => required(label, max).regex(re, `${label} can only contain ${allowed}.`);
const int = (label) => z.coerce.number({ error: `${label} must be a whole number.` })
    .int(`${label} must be a whole number.`).min(-1e6).max(1e6);
const requiredInt = (label) => z.preprocess((v) => (v === '' || v === null ? undefined : v), int(label));
const httpsUrl = z.url({ protocol: /^https$/, error: 'Links must be valid https:// URLs.' }).max(2000);
const date = (label) => z.string({ error: `${label} is required.` }).max(100)
    .refine((v) => !isNaN(new Date(v)), `${label} is not a valid date.`);

export const schemas = {
    profile: z.object({
        first: matching('First name', 50, /^[a-zA-Z]+$/, 'letters'),
        last: matching('Last name', 50, /^[a-zA-Z]+$/, 'letters'),
        username: matching('Username', 30, /^[a-zA-Z0-9]+$/, 'letters and numbers').toLowerCase(),
    }),
    teamCreate: z.object({
        teamName: matching('Team name', 50, /^[a-zA-Z0-9 ]+$/, 'letters, numbers and spaces').toLowerCase(),
    }),
    teamJoin: z.object({
        inviteCode: matching('Team code', 64, /^[a-zA-Z0-9]+$/, 'letters and numbers').toLowerCase(),
    }),
    submit: z.object({
        questionId: required('questionId', 100),
        answer: required('Answer', 500).toLowerCase(),
    }),
    bonusScan: z.object({ qrString: required('QR code', 500) }),
    bonusSolve: z.object({ questionId: required('questionId', 100), answer: required('Answer', 500) }),

    adminLogin: z.object({ password: z.string({ error: 'Password is required.' }).max(1000) }),
    level: z.object({
        prompt: required('Prompt', 10000),
        answer: required('Answer', 500).toLowerCase(),
        level: requiredInt('Level'),
        comment: optional('Comment', 10000),
        // Left out of an update = left unchanged.
        files: z.array(z.object({ name: required('File name', 200), url: httpsUrl })).max(20).optional(),
        images: z.array(httpsUrl).max(20).optional(),
    }),
    bonus: z.object({
        title: required('Title', 200),
        description: required('Description', 10000),
        hint: optional('Hint', 2000),
        answer: required('Answer', 500).toLowerCase(),
        qrString: required('QR string', 500),
        points: requiredInt('Points'),
        negative_points: z.preprocess((v) => (v === '' || v == null ? 0 : v), int('Negative points')),
        imageUrl: optional('Image URL', 2000),
    }),
    toggle: z.object({ isVisible: z.boolean({ error: 'isVisible must be true or false.' }) }),
    settings: z.object({
        gameStartTime: date('Start time'),
        gameEndTime: date('End time'),
        maintenanceMode: z.boolean().default(false),
        maintenanceMessage: optional('Maintenance message', 2000),
    }).refine((s) => new Date(s.gameEndTime) > new Date(s.gameStartTime), 'End time must be after start time.'),
};
