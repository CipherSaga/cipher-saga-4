'use client';
import { useEffect, useRef, useState } from 'react';
import { IconBrandGoogle } from '@tabler/icons-react';
import { Input, Label } from '@/components/ui';
import { api, sendErrorToast, sendSuccessToast, useData } from '@/lib/api';
import { signInWithGoogle, signOut } from '@/lib/supabase';

const STATES = { GOOGLE_SIGN_IN: 0, USERNAME_NAME: 33.3, TEAM_SELECT: 66.6, DONE: 100 };

function accountState(me) {
    if (!me.userID) return 'GOOGLE_SIGN_IN';
    if (!me.userExists) return 'USERNAME_NAME';
    if (!me.userTeam) return 'TEAM_SELECT';
    return 'DONE';
}

const clean = {
    firstname: (v) => v.replace(/[^a-zA-Z]/g, ''),
    lastname: (v) => v.replace(/[^a-zA-Z]/g, ''),
    username: (v) => v.replace(/[^a-zA-Z0-9]/g, ''),
    teamname: (v) => v.replace(/[^a-zA-Z0-9 ]/g, ''),
    teamcode: (v) => v.replace(/[^a-zA-Z0-9]/g, '').substring(0, 8),
};

const glow = (
    <>
        <span className="absolute inset-x-0 -bottom-px block h-px w-full bg-gradient-to-r from-transparent via-cyan-500 to-transparent opacity-0 transition duration-500 group-hover/btn:opacity-100" />
        <span className="absolute inset-x-10 -bottom-px mx-auto block h-px w-1/2 bg-gradient-to-r from-transparent via-indigo-500 to-transparent opacity-0 blur-sm transition duration-500 group-hover/btn:opacity-100" />
    </>
);

export default function Ready() {
    const [me, reload] = useData('/me');
    const [form, setForm] = useState({ firstname: '', lastname: '', username: '', teamname: '', teamcode: '' });
    const [loading, setLoading] = useState(false);
    const [joined, setJoined] = useState(false);
    const createModal = useRef(null);
    const joinModal = useRef(null);
    useEffect(() => { document.title = 'Cipher Saga 3.0 - Ready'; }, []);

    if (!me) return null;
    const state = joined ? 'DONE' : accountState(me);
    const progVal = STATES[state];

    const bind = (key) => ({
        value: form[key],
        onChange: (e) => setForm({ ...form, [key]: clean[key](e.target.value) }),
    });

    async function joinTeam() {
        setLoading(true);
        const r = await api('/team/join', 'POST', { inviteCode: form.teamcode });
        const errors = {
            404: ['Team not found', 'Please check the code and try again.'],
            419: ['Team full', 'Please try another team.'],
            418: ['Already in this team', "You're already in this team."],
            403: ['Already in a team', 'Leave that team first.'],
            429: ['Too many attempts', 'Please wait a while and try again.'],
        };
        if (r.ok) {
            sendSuccessToast('Team joined', "You're all set!");
            setJoined(true);
        } else {
            sendErrorToast(...(errors[r.status] || ['Something went wrong', 'Please try again later.']));
        }
        setLoading(false);
        joinModal.current?.close();
    }

    async function createTeam() {
        setLoading(true);
        const r = await api('/team/create', 'POST', { teamName: form.teamname });
        if (r.ok) {
            sendSuccessToast('Team created', "You're all set!");
            location.reload();
        } else if (r.status === 429) sendErrorToast('Team name taken', 'Please try a different one.');
        else if (r.status === 400) sendErrorToast('Invalid request', 'Please check your inputs.');
        else sendErrorToast('Something went wrong', 'Please try again later.');
        setLoading(false);
        createModal.current?.close();
    }

    async function updateNameUsername() {
        const { username, firstname, lastname } = form;
        if (!username || !firstname || !lastname) return sendErrorToast('required fields', 'please fill all the fields.');
        setLoading(true);
        const r = await api('/create', 'POST', { username, first: firstname, last: lastname });
        if (r.status === 429 || r.status === 409) sendErrorToast('username taken', 'please try a different one');
        else if (r.ok) {
            sendSuccessToast('Account created');
            location.reload();
        } else sendErrorToast('Error', 'Failed to create account. Please try again.');
        setLoading(false);
    }

    async function logout() {
        await signOut();
        setJoined(false);
        await reload();
    }

    return (
        <>
            <h2 className="mt-8 bg-gradient-to-br from-slate-300 to-slate-500 bg-clip-text py-4 text-center text-7xl font-medium tracking-tight text-transparent">
                Gear up hunters!
            </h2>

            <div className="center">
                <div
                    className={`radial-progress font-mono ${progVal === 100 ? 'text-success' : 'text-sky-500'}`}
                    style={{ '--value': progVal }}
                    role="progressbar"
                >
                    {progVal}%
                </div>
                {me.isAdminEmail && (
                    <div className="mt-6 mb-2">
                        <a className="btn btn-sm border-cyan-500/50 text-cyan-400 bg-cyan-950/20 hover:bg-cyan-900/40 hover:border-cyan-400 transition-colors" href={me.isAdmin ? '/admin' : '/admin/login'}>
                            👑 Enter Admin Panel
                        </a>
                    </div>
                )}
            </div>

            {state === 'GOOGLE_SIGN_IN' && (
                <div className="center">
                    <h2 className="font-sans text-4xl mt-4 mb-2">Create your account</h2>
                    <p className="font-medium mb-4">
                        Use your <b>GSV Email ID</b>. <br />If you don't have one, you can still play but you won't be considered for the prizes.
                    </p>
                    <button
                        className="group/btn relative flex h-10 items-center justify-start space-x-2 rounded-md px-4 font-medium bg-zinc-900 shadow-[0px_0px_1px_1px_var(--neutral-800)] w-[50%]"
                        style={{ zIndex: 1 }}
                        onClick={() => signInWithGoogle('/ready')}
                    >
                        <IconBrandGoogle className="h-4 w-4 text-neutral-300" />
                        <span className="text-sm text-neutral-300">Sign in with google</span>
                        {glow}
                    </button>
                </div>
            )}

            {state === 'USERNAME_NAME' && (
                <div className="center">
                    <div className="w-[50%]">
                        <div className="mb-4 flex flex-col space-y-2 md:flex-row md:space-x-2 md:space-y-0">
                            <div className="flex w-full flex-col space-y-2" style={{ zIndex: 1 }}>
                                <Label htmlFor="firstname">First name</Label>
                                <Input id="firstname" placeholder="First name" type="text" {...bind('firstname')} />
                            </div>
                            <div className="flex w-full flex-col space-y-2" style={{ zIndex: 1 }}>
                                <Label htmlFor="lastname">Last name</Label>
                                <Input id="lastname" placeholder="Last name" type="text" {...bind('lastname')} />
                            </div>
                        </div>
                        <div className="mb-4 flex w-full flex-col space-y-2" style={{ zIndex: 1 }}>
                            <Label htmlFor="username">Username</Label>
                            <Input id="username" placeholder="Pseudonymous123" type="text" {...bind('username')} />
                        </div>
                        <button
                            className="group/btn relative block h-10 w-full rounded-md font-medium text-white bg-zinc-800 shadow-[0px_1px_0px_0px_#ffffff40_inset,0px_-1px_0px_0px_#ffffff40_inset]"
                            style={{ zIndex: 1 }}
                            disabled={loading}
                            onClick={updateNameUsername}
                        >
                            Next &rarr;
                            {glow}
                        </button>
                    </div>
                </div>
            )}

            {state === 'TEAM_SELECT' && (
                <div className="center">
                    <h2 className="font-sans text-4xl mt-4 mb-2">Team selection</h2>
                    <p className="font-medium mb-4">If you would like to play solo, create a team and don't add anyone to it.</p>
                    <button className="relative btn btn-accent btn-wide z-20" onClick={() => createModal.current?.showModal()}>Create team</button>
                    <button className="relative btn btn-secondary btn-wide z-20" onClick={() => joinModal.current?.showModal()}>Join team</button>
                    <button className="relative z-20 mt-4 btn btn-wide btn-ghost border border-zinc-700 text-neutral-400 hover:text-white" onClick={logout}>Log out</button>
                </div>
            )}

            {state === 'DONE' && (
                <div className="center">
                    <h2 className="font-sans text-4xl mt-4 mb-4">You're all set</h2>
                    <button className="relative z-20 mt-4 btn btn-wide btn-primary" onClick={() => open('https://calendar.google.com/calendar/render?action=TEMPLATE&dates=20250318T235900Z%2F20250318T235900Z&details=&location=&text=Cipher%20Saga%202.0%20Begins')}>Add to calendar</button>
                    <button className="relative z-20 mt-4 btn btn-wide btn-accent" onClick={() => open('https://discord.gg/bTjYmfUw')}>Join Discord</button>
                    <a className="relative z-20 mt-4 btn btn-wide btn-secondary" href="/team">View team</a>
                    <button className="z-20 mt-4 btn btn-wide" onClick={logout}>Log out</button>
                </div>
            )}

            <dialog ref={createModal} className="modal">
                <div className="modal-box">
                    <form method="dialog">
                        <button disabled={loading} className="btn btn-sm btn-circle btn-ghost absolute right-2 top-2">✕</button>
                    </form>
                    <h3 className="font-bold text-3xl text-accent mb-4">New team</h3>
                    <div className="flex w-full flex-col space-y-2" style={{ zIndex: 1 }}>
                        <Label htmlFor="teamname">Team name</Label>
                        <Input id="teamname" placeholder="Cipher Saga Monarchs" type="text" {...bind('teamname')} />
                    </div>
                    <button className="btn btn-accent btn-wide mt-4" onClick={createTeam} disabled={loading}>
                        {loading ? <span className="loading loading-ring loading-lg text-accent" /> : 'Create'}
                    </button>
                </div>
            </dialog>

            <dialog ref={joinModal} className="modal">
                <div className="modal-box">
                    <form method="dialog">
                        <button disabled={loading} className="btn btn-sm btn-circle btn-ghost absolute right-2 top-2">✕</button>
                    </form>
                    <h3 className="font-bold text-3xl text-secondary mb-4">Join team</h3>
                    <div className="flex w-full flex-col space-y-2" style={{ zIndex: 1 }}>
                        <Label htmlFor="teamcode">Team code</Label>
                        <Input id="teamcode" placeholder="abc1234" type="text" {...bind('teamcode')} />
                    </div>
                    <button className="btn btn-secondary btn-wide mt-4" onClick={joinTeam} disabled={loading}>
                        {loading ? <span className="loading loading-ring loading-lg text-secondary" /> : 'join'}
                    </button>
                </div>
            </dialog>
        </>
    );
}
