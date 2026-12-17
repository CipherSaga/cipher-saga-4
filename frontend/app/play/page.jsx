'use client';
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, CircleCheck, CircleX, List, Lock } from 'lucide-react';
import { IconCoins, IconUsers } from '@tabler/icons-react';
import { Input } from '@/components/ui';
import { api, sendErrorToast, sendSuccessToast, useData } from '@/lib/api';

export default function Play() {
    const [data] = useData('/pages/play');
    useEffect(() => { document.title = 'Cipher Saga 3.0 - Play'; }, []);
    if (!data) return null;
    if (data.maintenance !== undefined) {
        return (
            <div className="center justify-center min-h-screen gap-6 px-6">
                <p className="text-2xl whitespace-pre-line">{data.maintenance || 'The game is currently under maintenance.'}</p>
                <a className="btn btn-ghost" href="/">Home</a>
            </div>
        );
    }
    return <Game data={data} />;
}

function Game({ data }) {
    const { questions } = data;
    const [teamData, setTeamData] = useState(data.teamData);
    const [logs, setLogs] = useState(data.logs);
    const [curr, setCurr] = useState(0);
    const [answer, setAnswer] = useState('');
    const [loading, setLoading] = useState(false);
    const logsModal = useRef(null);

    const q = questions[curr];
    const solved = (teamData.completed_levels || []).includes(q?.uid);
    const coins = (teamData.level || 1) * 100 - 100;

    useEffect(() => {
        const e = document.getElementById(';)');
        if (q && e) e.replaceChildren(document.createComment(q.comment));
    }, [q]);

    async function submitAnswer() {
        if (!q?.uid) return;
        const cleaned = answer.trim().toLowerCase();
        if (!cleaned) return sendErrorToast('Invalid answer', 'Please enter an answer');

        setLoading(true);
        const r = await api('/submit', 'POST', { answer: cleaned, questionId: q.uid });
        if (!r.ok) {
            sendErrorToast('Error submitting', r.status === 503 || r.status === 403 ? r.data.message : 'Something went wrong');
        } else if (r.data.correct) {
            sendSuccessToast('Level cleared', 'Your answer was correct');
            setAnswer('');
            setTeamData((t) => ({
                ...t,
                level: (t.level || 0) + 1,
                completed_levels: [...(t.completed_levels || []), q.uid],
            }));
            setLogs((l) => [{ type: 'correct_answer', entered: cleaned }, ...l]);
            if (curr < questions.length - 1) setCurr(curr + 1);
        } else {
            sendErrorToast('Wrong answer', 'Give it another shot');
            setLogs((l) => [{ type: 'wrong_answer', entered: cleaned }, ...l]);
        }
        setLoading(false);
    }

    const showLogs = () => logsModal.current?.showModal();

    if (!questions.length) return <>You cannot view this right now.</>;

    return (
        <>
            <div className="navbar bg-base-100/50 backdrop-blur-md sticky top-0 z-50">
                <div className="navbar-start w-auto flex-1">
                    <a className="btn btn-ghost text-md shrink-0 px-2 md:px-4" href="/">
                        <ArrowUpRight className="w-4 h-4 md:w-6 md:h-6" />
                        <span className="hidden md:inline">Home</span>
                    </a>
                </div>
                <div className="navbar-center flex items-center justify-center space-x-1 md:space-x-2">
                    <button className="btn btn-square btn-sm md:btn-md shrink-0" disabled={curr === 0} onClick={() => setCurr(curr - 1)} aria-label="Previous level">
                        <ArrowLeft className="w-4 h-4 md:w-6 md:h-6" />
                    </button>
                    <span className={`btn btn-ghost text-sm md:text-xl shrink-0 px-2 ${solved ? 'text-primary' : ''}`}>
                        Level {q.level}/{questions.length}
                    </span>
                    <button className="btn btn-square btn-sm md:btn-md shrink-0" disabled={curr === questions.length - 1 || !solved} onClick={() => setCurr(curr + 1)} aria-label="Next level">
                        {solved ? <ArrowRight className="w-4 h-4 md:w-6 md:h-6" /> : <Lock className="w-4 h-4 md:w-6 md:h-6" />}
                    </button>
                </div>
                <div className="navbar-end w-auto flex-1 justify-end">
                    <div className="dropdown dropdown-end lg:hidden">
                        <div tabIndex={0} role="button" className="btn btn-ghost" aria-label="Menu">
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h8m-8 6h16" />
                            </svg>
                        </div>
                        <ul tabIndex={0} className="menu menu-sm dropdown-content mt-3 z-[1] p-2 shadow bg-base-100 rounded-box w-48 border border-zinc-800">
                            <li><a className="py-3"><IconUsers className="w-5 h-5" /> {teamData.teamName}</a></li>
                            <li><a className="py-3"><IconCoins className="w-5 h-5" /> {coins} Coins</a></li>
                            <li><button className="py-3 font-medium" onClick={showLogs}><List className="w-5 h-5" /> Prev Answers</button></li>
                        </ul>
                    </div>
                    <div className="hidden lg:flex">
                        <button className="btn btn-ghost mr-2 shrink-0"><IconUsers /> {teamData.teamName}</button>
                        <button className="btn btn-ghost mr-2 shrink-0"><IconCoins /> {coins}</button>
                        <button className="btn btn-ghost shrink-0" onClick={showLogs}><List /> Prev Answers</button>
                    </div>
                </div>
            </div>

            <div className="center">
                <p className="text-4xl mb-4">{q.prompt}</p>
                {q.files?.length > 0 && (
                    <div>
                        <p className="text-lg font-medium">Files</p>
                        {q.files.map((f, i) => (
                            <span key={i} className="link link-primary" onClick={() => open(f.url)}>{f.name}</span>
                        ))}
                    </div>
                )}
                {q.images?.length > 0 && (
                    <>
                        <p className="text-lg font-medium mt-4 mb-2">Images</p>
                        <div className="mb-4 flex justify-center flex-row max-w-full overflow-x-auto h-60">
                            {q.images.map((src, i) => (
                                <img key={i} className="mr-2 ml-2 rounded-lg shrink-0 object-contain" src={src} alt="Question Image" />
                            ))}
                        </div>
                    </>
                )}
                {!solved ? (
                    <>
                        <div className="w-[90%] md:w-[50%] mb-4">
                            <Input id="answer" placeholder="..." type="text" value={answer} onChange={(e) => setAnswer(e.target.value)} />
                        </div>
                        <button className="btn btn-wide btn-primary" disabled={loading} onClick={submitAnswer}>
                            {loading ? <span className="loading loading-ring text-primary loading-lg" /> : 'Submit'}
                        </button>
                    </>
                ) : (
                    <button className="btn btn-wide btn-success"><CircleCheck color="#000000" /></button>
                )}
            </div>

            <dialog ref={logsModal} className="modal">
                <div className="modal-box">
                    <form method="dialog">
                        <button className="btn btn-sm btn-circle btn-ghost absolute right-2 top-2">✕</button>
                    </form>
                    {logs.map((log, i) => (
                        <div key={i}>
                            <button className="btn btn-ghost">
                                {log.type === 'correct_answer' ? <CircleCheck className="text-success" /> : <CircleX className="text-secondary" />}
                                {log.entered}
                            </button>
                        </div>
                    ))}
                </div>
            </dialog>
        </>
    );
}
