'use client';
import { useEffect, useState } from 'react';
import { Hammer } from 'lucide-react';
import { MovingButton } from '@/components/ui';
import { api, sendErrorToast, sendSuccessToast, useData } from '@/lib/api';

export default function Team() {
    const [data, reload] = useData('/pages/team');
    const [clicked, setClicked] = useState(false);
    const [loading, setLoading] = useState(false);
    useEffect(() => { document.title = 'Cipher Saga 3.0 - Your Team'; }, []);

    async function leaveTeam() {
        setLoading(true);
        const r = await api('/team/leave', 'POST');
        if (r.ok) sendSuccessToast('Successfully Left');
        else sendErrorToast('Failed to Leave');
        await reload();
        setLoading(false);
    }

    const team = data?.teamInfo;
    return (
        <>
            <h2 className="mt-8 bg-gradient-to-br from-slate-300 to-slate-500 bg-clip-text py-4 text-center text-3xl font-medium tracking-tight text-transparent">
                Your team
            </h2>
            {team && (
                <div className="center">
                    <p className="relative z-10 bg-gradient-to-b from-neutral-200 to-primary bg-clip-text text-center font-sans text-4xl md:text-6xl font-bold text-transparent pb-[1vh]">
                        {team.teamName}
                    </p>
                    <MovingButton
                        borderRadius="0.75rem"
                        className="bg-white-300 text-white border-slate-800 text-lg font-medium font-mono"
                        onClick={() => {
                            navigator.clipboard.writeText(team.code);
                            setClicked(true);
                            setTimeout(() => setClicked(false), 2000);
                        }}
                    >
                        {clicked ? 'Copied!' : team.code}
                    </MovingButton>
                    <p className="text-lg mt-4 font-medium text-primary font-sans">
                        Level {team.level} • Members {team.members.length}/3
                    </p>
                    <div className="w-[50%] overflow-x-auto">
                        {team.members.map((m) => (
                            <p key={m.id} className="mt-2 font-medium text-xl">
                                {m.username} {team.owner === m.id && '👑'}
                            </p>
                        ))}
                    </div>
                    {!team.banned ? (
                        <button className="btn btn-wide mt-10 btn-outline btn-primary" disabled={loading} onClick={leaveTeam}>Leave team</button>
                    ) : (
                        <button className="text-xl mt-4 font-bold btn btn-ghost text-primary"><Hammer /> Your team was banned by an admin</button>
                    )}
                </div>
            )}
        </>
    );
}
