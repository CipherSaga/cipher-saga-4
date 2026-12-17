'use client';
import { useState } from 'react';
import { AdminPage, Alert, useAdmin } from '@/components/admin';

const head = 'text-sm font-semibold text-neutral-500 uppercase tracking-wider mb-2';
const row = 'flex justify-between items-center bg-zinc-900/50 p-3 rounded-lg border border-zinc-800/50';

export default function AdminTeams() {
    const { data, result, run } = useAdmin('/teams');
    const [search, setSearch] = useState('');
    const [expanded, setExpanded] = useState({});
    const filtered = (data?.teams ?? []).filter((t) => t.teamName.toLowerCase().includes(search.toLowerCase()));

    return (
        <AdminPage
            width="max-w-6xl"
            title="Team Management"
            subtitle={data && `${data.teams.length} teams total`}
            action={
                <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search teams..." className="input input-bordered w-full sm:w-64 bg-zinc-950/80 border-zinc-700 text-neutral-200 focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 backdrop-blur-md" />
            }
        >
            <Alert result={result} success="Team updated successfully." />
            <div className="grid gap-4">
                {filtered.map((team) => (
                    <div key={team.id} className={`card bg-zinc-950/80 border border-zinc-800 shadow-xl backdrop-blur-sm overflow-hidden transition-all ${team.banned ? 'opacity-75 grayscale' : ''}`}>
                        <button type="button" className="w-full px-6 py-4 flex items-center justify-between hover:bg-zinc-900/50 transition-colors cursor-pointer text-left" onClick={() => setExpanded({ ...expanded, [team.id]: !expanded[team.id] })}>
                            <h2 className="text-xl font-bold text-neutral-200">{team.teamName}</h2>
                            <div className="flex items-center gap-3">
                                {team.banned && <span className="badge badge-sm bg-red-900/30 text-red-400 border-red-800">Banned</span>}
                                <svg xmlns="http://www.w3.org/2000/svg" className={`h-5 w-5 text-neutral-500 transition-transform duration-300 ${expanded[team.id] ? 'rotate-180' : ''}`} viewBox="0 0 20 20" fill="currentColor">
                                    <path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" />
                                </svg>
                            </div>
                        </button>
                        {expanded[team.id] && (
                            <div className="px-6 pb-6 pt-2 border-t border-zinc-800/50 bg-zinc-900/20">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-4">
                                    <div>
                                        <h3 className={head}>Team Details</h3>
                                        <div className="space-y-3">
                                            <div className={row}>
                                                <span className="text-neutral-400">Level</span>
                                                <span className="badge bg-cyan-900/30 text-cyan-400 border-cyan-800 font-medium">{team.level}</span>
                                            </div>
                                            <div className={row}>
                                                <span className="text-neutral-400">Status</span>
                                                {team.banned
                                                    ? <span className="badge bg-red-900/30 text-red-400 border-red-800">Banned</span>
                                                    : <span className="badge bg-emerald-900/30 text-emerald-400 border-emerald-800">Active</span>}
                                            </div>
                                            <div className={row}>
                                                <span className="text-neutral-400">GSV Verified</span>
                                                {team.gsv_verified
                                                    ? <span className="badge bg-emerald-900/30 text-emerald-400 border-emerald-800">Verified</span>
                                                    : <span className="text-neutral-500">—</span>}
                                            </div>
                                        </div>
                                    </div>
                                    <div>
                                        <h3 className={head}>Members ({team.members.length})</h3>
                                        <div className="bg-zinc-900/50 p-3 rounded-lg border border-zinc-800/50 space-y-2">
                                            {team.members.length === 0
                                                ? <p className="text-neutral-500 italic">No members found.</p>
                                                : team.members.map((m, i) => (
                                                    <div key={i} className="flex items-center gap-2">
                                                        <div className="w-1.5 h-1.5 rounded-full bg-primary/50" />
                                                        <span className="text-neutral-300">{m}</span>
                                                    </div>
                                                ))}
                                        </div>
                                        <h3 className={`${head} mt-6`}>Actions</h3>
                                        <div className="flex gap-2 flex-wrap">
                                            {team.banned ? (
                                                <button className="btn btn-sm bg-emerald-950/40 hover:bg-emerald-900/60 text-emerald-400 border-emerald-900/50 hover:border-emerald-500/50 transition-colors" onClick={() => run(`/${team.id}/unban`, 'POST')}>Unban</button>
                                            ) : (
                                                <button className="btn btn-sm bg-orange-950/40 hover:bg-orange-900/60 text-orange-400 border-orange-900/50 hover:border-orange-500/50 transition-colors" onClick={() => run(`/${team.id}/ban`, 'POST')}>Ban</button>
                                            )}
                                            <button className="btn btn-sm bg-red-950/40 hover:bg-red-900/60 text-red-400 border-red-900/50 hover:border-red-500/50 transition-colors" onClick={() => confirm(`Permanently delete team "${team.teamName}" and remove all members?`) && run(`/${team.id}`, 'DELETE')}>Delete</button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                ))}
                {data && filtered.length === 0 && (
                    <div className="card bg-zinc-950/80 border border-zinc-800 shadow-2xl p-12 text-center text-neutral-500">
                        {search ? 'No teams match your search.' : 'No teams yet.'}
                    </div>
                )}
            </div>
        </AdminPage>
    );
}
