'use client';
import { useState } from 'react';
import { api, sendErrorToast, sendSuccessToast, useData } from '@/lib/api';

const svg = (d, cls = 'h-6 w-6') => (
    <svg xmlns="http://www.w3.org/2000/svg" className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d={d} />
    </svg>
);
const QR = 'M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zm12 0h2a1 1 0 001-1V5a1 1 0 00-1-1h-2a1 1 0 00-1 1v2a1 1 0 001 1zM5 20h2a1 1 0 001-1v-2a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z';
const STATUS = {
    solved: {
        card: 'bg-gradient-to-br from-green-900/20 to-zinc-900/50 border-green-500/30 shadow-[0_0_30px_-10px_rgba(34,197,94,0.3)]',
        badge: ['badge-success font-bold shadow-lg', 'SOLVED'],
        icon: ['bg-green-500/20 text-green-400 border-green-500/50', 'M5 13l4 4L19 7'],
    },
    unlocked: {
        card: 'bg-zinc-900/60 hover:bg-zinc-800/60 border-purple-500/40 hover:border-purple-400 shadow-[0_0_30px_-10px_rgba(168,85,247,0.3)]',
        badge: ['badge-accent font-bold shadow-lg animate-pulse', 'UNLOCKED'],
        icon: ['bg-purple-500/20 text-purple-400 border-purple-500/50', 'M13 10V3L4 14h7v7l9-11h-7z'],
    },
    locked: {
        card: 'bg-zinc-900/30 border-zinc-800 hover:border-zinc-700 opacity-80 hover:opacity-100',
        badge: ['badge-ghost text-zinc-500 border-zinc-700', 'LOCKED'],
        icon: ['bg-zinc-800 text-zinc-500 border-zinc-700', 'M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z'],
    },
};

export default function Bonus() {
    const [data, reload] = useData('/pages/bonus');
    const [active, setActive] = useState(null);
    const [answer, setAnswer] = useState('');
    const [submitting, setSubmitting] = useState(null);

    async function handleSubmit(questionId) {
        if (!answer.trim() || submitting) return;
        setSubmitting(questionId);
        try {
            const r = await api('/bonus/solve', 'POST', { questionId, answer });
            if (r.ok) {
                sendSuccessToast('Correct!', 'Points have been added to your team.');
                setAnswer('');
                setActive(null);
                await reload();
            } else {
                sendErrorToast('Incorrect', r.data.message || 'That answer is wrong.');
            }
        } catch (e) {
            console.error(e);
            sendErrorToast('Error', 'Failed to submit answer.');
        } finally {
            setSubmitting(null);
        }
    }

    function toggle(id) {
        if (active === id) return setActive(null);
        setActive(id);
        setAnswer('');
    }

    return (
        <div className="min-h-screen pt-20 px-4 pb-20 bg-zinc-950 text-white font-mono selection:bg-purple-500/30">
            <div className="fixed inset-0 pointer-events-none">
                <div className="absolute top-0 left-1/4 w-96 h-96 bg-purple-600/20 rounded-full blur-[100px]" />
                <div className="absolute bottom-0 right-1/4 w-64 h-64 bg-pink-600/20 rounded-full blur-[80px]" />
            </div>
            <div className="max-w-4xl mx-auto relative z-10">
                <div className="text-center mb-12">
                    <h1 className="text-5xl md:text-6xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-purple-400 via-pink-400 to-purple-400 tracking-tight mb-4">Bonus Hunt</h1>
                    <p className="text-zinc-400 text-lg max-w-2xl mx-auto">Scan hidden QR codes around campus to unlock clues. Be the first to solve them for massive points.</p>
                </div>
                <div className="flex justify-center mb-12">
                    <a href="/bonus/scan" className="group relative px-8 py-4 bg-zinc-900/50 hover:bg-zinc-800/50 backdrop-blur-md rounded-full border border-zinc-700/50 hover:border-purple-500/50 transition-all duration-300 shadow-lg hover:shadow-purple-500/20">
                        <div className="flex items-center gap-3">
                            {svg(QR, 'h-6 w-6 text-purple-400 group-hover:scale-110 transition-transform')}
                            <span className="font-bold text-zinc-200 group-hover:text-white">Open Scanner</span>
                        </div>
                    </a>
                </div>

                {data && data.questions.length === 0 && (
                    <div className="text-center py-20 bg-zinc-900/30 rounded-3xl border border-zinc-800/50 backdrop-blur-sm">
                        <p className="text-2xl text-zinc-500 font-light">No active bonus questions detected.</p>
                        <p className="text-zinc-600 mt-2">Stay alert for new drops.</p>
                    </div>
                )}
                <div className="grid gap-6">
                    {data?.questions.map((q) => {
                        const s = STATUS[q.isSolvedByMe ? 'solved' : q.isUnlocked ? 'unlocked' : 'locked'];
                        return (
                            <div key={q.id} className={`relative group rounded-2xl overflow-hidden transition-all duration-300 border ${s.card}`}>
                                <div className="absolute top-4 right-4 z-20">
                                    <span className={`badge gap-1 ${s.badge[0]}`}>{s.badge[1]}</span>
                                </div>
                                <div className="p-6 md:p-8">
                                    <div className="flex items-start gap-4">
                                        <div className={`mt-1 w-10 h-10 rounded-full flex items-center justify-center border ${s.icon[0]}`}>{svg(s.icon[1])}</div>
                                        <div className="flex-1">
                                            <h3 className="text-xl md:text-2xl font-bold text-zinc-100 mb-2">{q.title || 'Mystery Bonus'}</h3>
                                            <p className="text-zinc-400 text-sm md:text-base leading-relaxed mb-4">{q.description || 'A challenge awaits those who find the code.'}</p>
                                            <div className="flex flex-wrap items-center gap-2 sm:gap-4 text-xs font-bold tracking-wider uppercase">
                                                <span className={q.isSolvedByMe ? 'text-green-400' : 'text-purple-400'}>
                                                    {q.isSolvedByMe ? 'Value' : 'Reward'}: {q.points} PTS
                                                </span>
                                                {!q.isUnlocked && !q.isSolvedByMe && (
                                                    <span className="text-zinc-600 flex items-center gap-1">
                                                        <svg xmlns="http://www.w3.org/2000/svg" className="h-3 w-3" viewBox="0 0 20 20" fill="currentColor">
                                                            <path fillRule="evenodd" d="M5.05 4.05a7 7 0 119.9 9.9L10 18.9l-4.95-4.95a7 7 0 010-9.9zM10 11a2 2 0 100-4 2 2 0 000 4z" clipRule="evenodd" />
                                                        </svg>
                                                        Find QR to Unclock
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                                {q.isUnlocked && !q.isSolvedByMe && (
                                    <div className="border-t border-zinc-700/50 bg-black/20">
                                        <button className="w-full px-4 sm:px-8 py-3 flex items-center justify-between text-xs sm:text-sm font-bold text-zinc-400 hover:text-white hover:bg-white/5 transition-colors" onClick={() => toggle(q.id)}>
                                            <span>{active === q.id ? 'CLOSE INTERFACE' : 'OPEN INTERFACE'}</span>
                                            {svg('M19 9l-7 7-7-7', `h-5 w-5 transition-transform duration-300 ${active === q.id ? 'rotate-180' : ''}`)}
                                        </button>
                                        {active === q.id && (
                                            <div className="p-8 pt-2">
                                                {q.imageUrl && (
                                                    <div className="mb-6 flex justify-center">
                                                        <img src={q.imageUrl} alt="Bonus Challenge" className="max-w-full max-h-[400px] rounded-xl border border-zinc-700 shadow-2xl object-contain bg-black/40" />
                                                    </div>
                                                )}
                                                <div className="bg-purple-900/20 border border-purple-500/20 rounded-lg p-4 mb-6 shadow-inner">
                                                    <h4 className="text-purple-400 text-xs font-bold uppercase mb-2">Decrypted Clue</h4>
                                                    <p className="text-zinc-200 italic font-medium">{q.hint}</p>
                                                </div>
                                                <div className="flex flex-col md:flex-row gap-4">
                                                    <input
                                                        type="text"
                                                        className="input input-bordered flex-1 bg-black/40 border-zinc-700 focus:border-purple-500 focus:outline-none text-white placeholder-zinc-600"
                                                        placeholder="Enter the answer..."
                                                        value={answer}
                                                        onChange={(e) => setAnswer(e.target.value)}
                                                        onKeyDown={(e) => e.key === 'Enter' && handleSubmit(q.id)}
                                                    />
                                                    <button className="btn btn-primary bg-purple-600 hover:bg-purple-500 border-none text-white px-8" disabled={submitting === q.id || !answer} onClick={() => handleSubmit(q.id)}>
                                                        {submitting === q.id ? <span className="loading loading-spinner loading-xs" /> : 'Submit'}
                                                    </button>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}
