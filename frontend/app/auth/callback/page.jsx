'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { getSupabase } from '@/lib/supabase';

export default function AuthCallback() {
    const [error, setError] = useState('');
    useEffect(() => {
        (async () => {
            // getSession() waits for supabase-js to finish the PKCE code exchange.
            const { data, error: e } = await getSupabase().auth.getSession();
            if (e || !data.session) return setError(e?.message || 'Sign-in failed. Please try again.');
            const r = await api('/auth', 'POST', { accessToken: data.session.access_token });
            if (!r.ok) return setError(r.data.message || 'Sign-in failed. Please try again.');
            const next = sessionStorage.getItem('auth_next');
            window.location.replace(next === '/admin/login' ? next : '/ready');
        })();
    }, []);
    return (
        <div className="flex min-h-screen flex-col items-center justify-center gap-4">
            {error ? (
                <>
                    <p className="text-error">{error}</p>
                    <a className="btn btn-ghost" href="/ready">Back</a>
                </>
            ) : (
                <span className="loading loading-ring loading-lg text-primary" />
            )}
        </div>
    );
}
