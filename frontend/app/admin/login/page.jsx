'use client';
import { useEffect, useState } from 'react';
import { IconBrandGoogle } from '@tabler/icons-react';
import BackgroundBeams from '@/components/BackgroundBeams';
import { submit } from '@/components/admin';
import { api, useData } from '@/lib/api';
import { signInWithGoogle } from '@/lib/supabase';

export default function AdminLogin() {
    const [me] = useData('/me');
    const [error, setError] = useState('');
    useEffect(() => { document.title = 'Admin Login — CipherSaga'; }, []);
    useEffect(() => { if (me?.isAdmin) window.location.replace('/admin'); }, [me]);
    if (!me || me.isAdmin) return null;

    const unlock = submit(async ({ password }) => {
        const r = await api('/admin/login', 'POST', { password });
        if (r.ok) window.location.href = '/admin';
        else setError(r.data.message || 'Something went wrong.');
    });

    return (
        <div className="relative flex min-h-screen w-full flex-col items-center justify-center rounded-md px-4 antialiased">
            <BackgroundBeams />
            <div className="card w-full max-w-md bg-zinc-950/80 border border-zinc-800 shadow-2xl z-10 backdrop-blur-sm">
                <div className="card-body gap-4">
                    <div className="text-center mb-2">
                        <h1 className="text-3xl font-bold tracking-tight bg-gradient-to-b from-neutral-200 to-primary bg-clip-text text-transparent">Admin Access</h1>
                        <p className="text-neutral-400 mt-1 text-sm">CipherSaga Control Panel</p>
                    </div>
                    {!me.userID ? (
                        <>
                            <p className="text-center text-sm font-medium mb-2 text-neutral-300">You must sign in with an authorized Google account first.</p>
                            <button className="btn bg-zinc-900 border-zinc-800 text-neutral-300 w-full mb-2" onClick={() => signInWithGoogle('/admin/login')}>
                                <IconBrandGoogle className="h-5 w-5" /> Sign in with Google
                            </button>
                            <div className="divider text-xs text-neutral-500">or</div>
                            <a className="btn btn-ghost btn-sm w-full text-neutral-400 hover:text-white hover:bg-zinc-800" href="/">← Go Home</a>
                        </>
                    ) : !me.isAdminEmail ? (
                        <>
                            <div className="alert bg-red-950/50 border border-red-900 text-red-200">
                                <span>Access Denied. Your Google account is not authorised as an admin.</span>
                            </div>
                            <a className="btn btn-outline btn-sm border-zinc-700 text-neutral-300 hover:bg-zinc-800" href="/">← Go Home</a>
                        </>
                    ) : (
                        <>
                            {error && <div className="alert bg-red-950/50 border border-red-900 text-red-200 text-sm"><span>{error}</span></div>}
                            <form onSubmit={unlock} className="flex flex-col gap-3">
                                <label className="form-control">
                                    <span className="label"><span className="label-text font-medium text-neutral-300">Admin Password</span></span>
                                    <input name="password" type="password" placeholder="Enter admin password" className="input input-bordered w-full bg-zinc-900 border-zinc-700 text-white focus:border-primary focus:ring-1 focus:ring-primary" required autoFocus />
                                </label>
                                <button type="submit" className="btn bg-zinc-800 text-white mt-4">Unlock Admin Panel</button>
                            </form>
                            <div className="divider text-xs text-neutral-500">or</div>
                            <a href="/" className="btn btn-ghost btn-sm text-neutral-400 hover:text-white hover:bg-zinc-800">← Back to Home</a>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
