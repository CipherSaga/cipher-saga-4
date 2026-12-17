'use client';
import { useEffect } from 'react';
import { GlowingStarsCard, Title } from '@/components/ui';
import { useData } from '@/lib/api';

const BG = ['bg-[#FEE101]', 'bg-[#D7D7D7]', 'bg-[#A77044]'];
const TEXT = ['text-[#FEE101]', 'text-[#D7D7D7]', 'text-[#A77044]'];

function Badges({ team }) {
    return (
        <>
            {!team.gsv && <div className="badge badge-error badge-outline">Non-GSV</div>}
            {/* team names are stored lowercase */}
            {team.teamName.toLowerCase() === 'organizers' && <div className="badge badge-success badge-outline">Event Heads</div>}
        </>
    );
}

export default function Leaderboard() {
    const [data] = useData('/pages/leaderboard');
    useEffect(() => { document.title = 'Cipher Saga 3.0 - Leaderboard'; }, []);
    const all = data?.leaderboard ?? [];

    return (
        <>
            <Title text="Leaderboard" />
            {data?.error && (
                <div role="alert" className="alert alert-error"><span>Error: {data.error}</span></div>
            )}
            <div className="flex flex-wrap justify-center text-center">
                {all.slice(0, 3).map((team, i) => (
                    <GlowingStarsCard key={team.teamName} glowClass={BG[i]}>
                        <h2 className={`text-xl md:text-2xl font-bold ${TEXT[i]}`}>{team.teamName}</h2>
                        <p className={`mx-auto max-w-[16rem] font-bold text-sm md:text-base ${TEXT[i]}`}>
                            {team.members} member{team.members !== 1 && 's'} • {team.score} points
                        </p>
                        <div className="mt-2 flex flex-wrap justify-center gap-1"><Badges team={team} /></div>
                    </GlowingStarsCard>
                ))}
            </div>
            <div className="center">
                <div className="w-full max-w-[90%] md:w-[75%] overflow-x-auto">
                    <table className="table table-auto w-full">
                        <thead>
                            <tr><th>Position</th><th>Name</th><th>Members</th><th>Score</th></tr>
                        </thead>
                        <tbody>
                            {all.slice(3).map((team, i) => (
                                <tr key={team.teamName} className="text-xs md:text-xl">
                                    <th className="font-mono">#{i + 4}</th>
                                    <td className="font-bold break-words max-w-[150px] whitespace-normal">
                                        {team.teamName}{' '}
                                        <Badges team={team} />
                                    </td>
                                    <td>{team.members}</td>
                                    <td>{team.score}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </>
    );
}
