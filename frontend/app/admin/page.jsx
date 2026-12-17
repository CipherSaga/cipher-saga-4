'use client';
import { useEffect } from 'react';
import BackgroundBeams from '@/components/BackgroundBeams';
import { useData } from '@/lib/api';
import { signOut } from '@/lib/supabase';

const STATS = [
    ['Questions', 'totalQuestions', 'text-primary'],
    ['Teams', 'totalTeams', 'text-cyan-400'],
    ['Banned', 'bannedTeams', 'text-red-500'],
    ['Bonus Qs', 'totalBonus', 'text-amber-400'],
    ['Solved Bonus', 'solvedBonus', 'text-emerald-400'],
];

const CARDS = [
    ['/admin/questions', 'Question Management', 'Add, edit, or delete main game questions. View answers and manage levels.', 'Manage →',
        'hover:shadow-[0_0_15px_rgba(184,64,224,0.3)]', 'group-hover:text-primary', 'group-hover:bg-primary group-hover:text-black group-hover:border-primary'],
    ['/admin/teams', 'Team Management', 'View all teams, ban/unban teams, or delete teams entirely.', 'Manage →',
        'hover:shadow-[0_0_15px_rgba(56,189,248,0.3)]', 'group-hover:text-cyan-400', 'group-hover:bg-cyan-600 group-hover:text-white group-hover:border-cyan-500'],
    ['/admin/bonus', 'Bonus Question Management', 'Add, edit, hide/show bonus questions. See who scanned and solved each one.', 'Manage →',
        'hover:shadow-[0_0_15px_rgba(251,191,36,0.25)]', 'group-hover:text-amber-400', 'group-hover:bg-amber-500 group-hover:text-black group-hover:border-amber-400'],
    ['/admin/settings', 'Site Settings', 'Control game start/end times and enable maintenance mode for players.', 'Configure →',
        'hover:shadow-[0_0_15px_rgba(167,139,250,0.3)]', 'group-hover:text-violet-400', 'group-hover:bg-violet-600 group-hover:text-white group-hover:border-violet-500'],
];

export default function AdminDashboard() {
    const [data] = useData('/admin/stats');
    useEffect(() => { document.title = 'Admin Dashboard — CipherSaga'; }, []);
    return (
        <div className="relative min-h-screen w-full antialiased p-8 z-0 overflow-y-auto">
            <div className="fixed inset-0 z-[-1]"><BackgroundBeams /></div>
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between mb-8 relative z-10 max-w-5xl mx-auto gap-4 md:gap-0">
                <div>
                    <h1 className="text-4xl font-bold bg-gradient-to-b from-neutral-200 to-primary bg-clip-text text-transparent pb-1">Admin Dashboard</h1>
                    <p className="text-neutral-400 mt-1">CipherSaga Control Panel</p>
                </div>
                <div className="flex gap-2 flex-wrap justify-start md:justify-end w-full md:w-auto">
                    <a href="/" className="btn btn-ghost btn-sm text-neutral-300 hover:text-white hover:bg-zinc-800">← Home</a>
                    <button className="btn btn-outline border-red-900/50 text-red-400 hover:bg-red-900/30 hover:border-red-500 btn-sm" onClick={async () => { await signOut(); window.location.href = '/'; }}>Sign Out</button>
                </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 mb-10 relative z-10 max-w-5xl mx-auto">
                {STATS.map(([label, key, color]) => (
                    <div key={key} className="stat bg-zinc-950/80 border border-zinc-800 rounded-2xl shadow-xl backdrop-blur-sm">
                        <div className="stat-title text-neutral-400 text-xs">{label}</div>
                        <div className={`stat-value text-2xl ${color}`}>{data?.stats[key]}</div>
                    </div>
                ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 relative z-10 max-w-5xl mx-auto">
                {CARDS.map(([href, title, text, cta, shadow, titleHover, ctaHover]) => (
                    <a key={href} href={href} className={`card bg-zinc-950/80 border border-zinc-800 shadow-xl ${shadow} hover:-translate-y-1 hover:border-zinc-600 transition-all duration-300 cursor-pointer backdrop-blur-sm group`}>
                        <div className="card-body">
                            <h2 className={`card-title text-2xl text-neutral-200 ${titleHover} transition-colors`}>{title}</h2>
                            <p className="text-neutral-400">{text}</p>
                            <div className="card-actions justify-end mt-2">
                                <span className={`btn btn-sm bg-zinc-900 border-zinc-700 text-neutral-300 ${ctaHover} transition-all`}>{cta}</span>
                            </div>
                        </div>
                    </a>
                ))}
            </div>
        </div>
    );
}
