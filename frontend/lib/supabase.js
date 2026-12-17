'use client';
import { createClient } from '@supabase/supabase-js';
import { api } from './api';

let client;
export function getSupabase() {
    return (client ??= createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
        { auth: { flowType: 'pkce' } },
    ));
}

/** Leaves the page for Google, comes back via /auth/callback, then lands on `next`. */
export function signInWithGoogle(next) {
    sessionStorage.setItem('auth_next', next);
    return getSupabase().auth.signInWithOAuth({
        provider: 'google',
        options: {
            redirectTo: `${window.location.origin}/auth/callback`,
            queryParams: { prompt: 'select_account' },
        },
    });
}

export async function signOut() {
    await api('/auth', 'DELETE');
    await getSupabase().auth.signOut({ scope: 'local' });
}
