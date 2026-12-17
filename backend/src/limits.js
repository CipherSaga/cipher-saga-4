import { ipKeyGenerator, rateLimit } from 'express-rate-limit';

// ponytail: in-memory counters, correct for one backend instance. Use a shared store (Redis) if it scales out.
const limit = (limit, minutes, key, options = {}) => rateLimit({
    limit,
    windowMs: minutes * 60 * 1000,
    keyGenerator: (req) => key(req) || ipKeyGenerator(req.ip),
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { message: 'Too many attempts. Please wait a bit and try again.' },
    ...options,
});

const team = (req) => req.locals.userTeam;
const user = (req) => req.locals.userID;

export const limits = {
    submit: limit(10, 1, team),
    bonusSolve: limit(10, 1, team),
    bonusScan: limit(10, 1, team),
    join: limit(10, 15, user),
    adminLogin: limit(5, 15, user, { skipSuccessfulRequests: true }),
    // Failures only: a whole campus can share one IP, and real sign-ins must not use up the limit.
    auth: limit(20, 15, () => null, { skipSuccessfulRequests: true }),
};
