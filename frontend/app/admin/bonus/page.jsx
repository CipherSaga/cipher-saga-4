'use client';
import { useState } from 'react';
import { AdminPage, Alert, Field, submit, useAdmin } from '@/components/admin';

const btn = 'btn btn-xs bg-zinc-800 hover:bg-zinc-700 text-neutral-300 border-zinc-700 transition-colors';

function Fields({ q, small }) {
    return (
        <>
            <Field small={small} wide label="Title" name="title" defaultValue={q?.title} required />
            <Field small={small} wide textarea label="Description / Question" name="description" defaultValue={q?.description} required />
            <Field small={small} wide label="Hint (optional)" name="hint" defaultValue={q?.hint} />
            <Field small={small} label="Answer (lowercase)" name="answer" defaultValue={q?.answer} required />
            <Field small={small} label="QR String (unique key)" name="qrString" defaultValue={q?.qrString} required />
            <Field small={small} label="Points (on solve)" name="points" type="number" defaultValue={q?.points} required />
            <Field small={small} label="Negative Points (on wrong)" name="negative_points" type="number" defaultValue={q?.negative_points ?? 0} />
            <Field small={small} wide label="Image URL (optional)" name="imageUrl" defaultValue={q?.imageUrl} />
        </>
    );
}

const Badge = ({ className, children }) => <span className={`badge badge-sm ${className}`}>{children}</span>;

export default function AdminBonus() {
    const { data, result, run } = useAdmin('/bonus');
    const [editing, setEditing] = useState(null);
    const [creating, setCreating] = useState(false);

    const create = submit(async (fields, form) => {
        if (await run('', 'POST', fields)) form.reset();
    });
    const update = submit(async (fields) => {
        if (await run(`/${editing}`, 'PUT', fields)) setEditing(null);
    });

    return (
        <AdminPage
            width="max-w-6xl"
            title="Bonus Question Management"
            subtitle={data && `${data.questions.length} bonus questions`}
            action={
                <button className="btn btn-sm bg-primary text-black hover:bg-primary/80 border-none transition-colors w-full sm:w-auto" onClick={() => setCreating(!creating)}>
                    {creating ? 'Cancel' : '+ Add Bonus Question'}
                </button>
            }
        >
            <Alert result={result} />
            {creating && (
                <div className="card bg-zinc-950/80 border border-zinc-800 shadow-2xl mb-6 backdrop-blur-md">
                    <div className="card-body">
                        <h2 className="card-title text-xl text-neutral-200">New Bonus Question</h2>
                        <form onSubmit={create} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <Fields />
                            <div className="sm:col-span-2 flex justify-end mt-2">
                                <button type="submit" className="btn btn-primary btn-sm bg-primary text-black hover:bg-primary/80 border-none">Create</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
            <div className="flex flex-col gap-4">
                {data?.questions.map((q) => editing === q.id ? (
                    <div key={q.id} className="card bg-zinc-950/80 border border-primary/40 shadow-2xl backdrop-blur-sm">
                        <div className="card-body">
                            <h3 className="text-lg font-semibold text-neutral-200 mb-2">Editing: {q.title}</h3>
                            <form onSubmit={update} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <Fields q={q} small />
                                <div className="sm:col-span-2 flex gap-2 justify-end mt-2">
                                    <button type="button" className="btn btn-ghost btn-sm text-neutral-400 hover:bg-zinc-800" onClick={() => setEditing(null)}>Cancel</button>
                                    <button type="submit" className="btn btn-primary btn-sm bg-primary text-black hover:bg-primary/80 border-none">Save</button>
                                </div>
                            </form>
                        </div>
                    </div>
                ) : (
                    <div key={q.id} className="card bg-zinc-950/80 border border-zinc-800 shadow-xl backdrop-blur-sm hover:border-zinc-700 transition-colors">
                        <div className="card-body py-4">
                            <div className="flex items-start justify-between flex-wrap gap-3">
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-3 flex-wrap">
                                        <h3 className="text-lg font-semibold text-neutral-200">{q.title}</h3>
                                        <Badge className="bg-primary/20 text-primary border-primary/30">{q.points} pts</Badge>
                                        {!!q.negative_points && <Badge className="bg-red-900/30 text-red-400 border-red-800">-{q.negative_points} pts on wrong</Badge>}
                                        {q.isVisible
                                            ? <Badge className="bg-emerald-900/30 text-emerald-400 border-emerald-800">Visible</Badge>
                                            : <Badge className="bg-zinc-800 text-neutral-500 border-zinc-700">Hidden</Badge>}
                                        {q.isSolved && <Badge className="bg-amber-900/30 text-amber-400 border-amber-800">Solved</Badge>}
                                    </div>
                                    <p className="text-neutral-400 text-sm mt-1 line-clamp-2">{q.description}</p>
                                    <div className="flex gap-6 mt-2 flex-wrap text-xs text-neutral-500">
                                        <span>Answer: <code className="text-emerald-400 font-mono break-all">{q.answer}</code></span>
                                        <span>QR: <code className="text-cyan-400 font-mono break-all">{q.qrString}</code></span>
                                        <span>
                                            Scanned by:{' '}
                                            {q.scannedByCount === 0 ? <span className="text-neutral-600">—</span> : (
                                                <details className="inline-block align-middle">
                                                    <summary className="cursor-pointer text-cyan-400 font-medium hover:text-cyan-300 transition-colors list-none inline">
                                                        {q.scannedByCount} team{q.scannedByCount !== 1 ? 's' : ''} ▾
                                                    </summary>
                                                    <div className="flex flex-wrap gap-1 mt-1.5">
                                                        {q.scannedByTeams.map((name) => (
                                                            <span key={name} className="badge badge-xs bg-cyan-900/30 text-cyan-400 border-cyan-800 font-mono">{name}</span>
                                                        ))}
                                                    </div>
                                                </details>
                                            )}
                                        </span>
                                        {q.isSolved && q.solvedByTeamName && <span>Solved by: <span className="text-amber-400 font-medium">{q.solvedByTeamName}</span></span>}
                                        {q.solvedAt && <span>At: <span className="text-neutral-300">{new Date(q.solvedAt).toLocaleString()}</span></span>}
                                    </div>
                                    {q.hint && <p className="text-xs text-neutral-500 mt-1">Hint: {q.hint}</p>}
                                    {q.imageUrl && (
                                        <div className="mt-2">
                                            <p className="text-xs text-neutral-500 mb-1">Image:</p>
                                            <img src={q.imageUrl} alt="preview" className="h-20 w-auto rounded border border-zinc-800 object-contain" />
                                        </div>
                                    )}
                                </div>
                                <div className="flex gap-2 flex-wrap items-start">
                                    <button className={btn} onClick={() => setEditing(q.id)}>Edit</button>
                                    <button className={btn} onClick={() => run(`/${q.id}/toggle`, 'POST', { isVisible: q.isVisible })}>{q.isVisible ? 'Hide' : 'Show'}</button>
                                    {q.isSolved && (
                                        <button className="btn btn-xs bg-orange-950/40 hover:bg-orange-900/60 text-orange-400 border-orange-900/50 transition-colors" onClick={() => run(`/${q.id}/reset`, 'POST')}>Reset</button>
                                    )}
                                    <button className="btn btn-xs bg-red-950/40 hover:bg-red-900/60 text-red-400 border-red-900/50 transition-colors" onClick={() => confirm(`Delete bonus question "${q.title}"?`) && run(`/${q.id}`, 'DELETE')}>Delete</button>
                                </div>
                            </div>
                        </div>
                    </div>
                ))}
                {data?.questions.length === 0 && (
                    <div className="card bg-zinc-950/80 border border-zinc-800 backdrop-blur-sm">
                        <div className="card-body text-center text-neutral-500 py-12">No bonus questions yet. Add one above!</div>
                    </div>
                )}
            </div>
        </AdminPage>
    );
}
