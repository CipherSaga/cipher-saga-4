import { createClient } from '@supabase/supabase-js';

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SESSION_SECRET } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !SESSION_SECRET) {
    console.error('Set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and SESSION_SECRET in backend/.env');
    process.exit(1);
}

export const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
});

export class HttpError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

/** Unwrap a supabase-js result, throwing on error. */
export async function q(query) {
    const { data, error } = await query;
    if (error) throw error;
    return data;
}

/** Call a SQL function; `errors` maps its `raise exception` codes to [status, message]. */
export async function rpc(fn, args, errors = {}) {
    const { data, error } = await supabase.rpc(fn, args);
    if (error) {
        const known = errors[error.message];
        throw known ? new HttpError(...known) : error;
    }
    return data;
}

export async function getSettings() {
    return q(supabase.from('site_settings').select('*').eq('id', 'main').single());
}
