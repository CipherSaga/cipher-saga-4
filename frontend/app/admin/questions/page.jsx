'use client';
import { useState } from 'react';
import { AdminPage, Alert, Field, submit, useAdmin } from '@/components/admin';

const input = 'input input-bordered input-sm bg-zinc-900 border-zinc-700 text-neutral-200 focus:border-primary min-w-0';
const small = 'btn btn-xs bg-zinc-800 hover:bg-zinc-700 text-neutral-300 border-zinc-700';

// Editable files and images, submitted with the form as one hidden JSON field.
function Attachments({ q }) {
    const [files, setFiles] = useState(q?.files ?? []);
    const [images, setImages] = useState(q?.images ?? []);
    const without = (list, i) => list.filter((_, j) => j !== i);
    return (
        <div className="sm:col-span-2 flex flex-col gap-2">
            <input type="hidden" name="attachments" value={JSON.stringify({ files, images })} />
            <span className="text-xs text-neutral-400">Files</span>
            {files.map((f, i) => (
                <div key={i} className="flex gap-2">
                    <input className={`${input} w-1/3`} placeholder="Name" aria-label="File name" value={f.name} required onChange={(e) => setFiles(files.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                    <input className={`${input} flex-1`} type="url" placeholder="https://..." aria-label="File URL" value={f.url} required onChange={(e) => setFiles(files.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} />
                    <button type="button" className={small} onClick={() => setFiles(without(files, i))}>Remove</button>
                </div>
            ))}
            <div><button type="button" className={small} onClick={() => setFiles([...files, { name: '', url: '' }])}>+ Add file</button></div>
            <span className="text-xs text-neutral-400">Images</span>
            {images.map((url, i) => (
                <div key={i} className="flex gap-2">
                    <input className={`${input} flex-1`} type="url" placeholder="https://..." aria-label="Image URL" value={url} required onChange={(e) => setImages(images.map((x, j) => (j === i ? e.target.value : x)))} />
                    <button type="button" className={small} onClick={() => setImages(without(images, i))}>Remove</button>
                </div>
            ))}
            <div><button type="button" className={small} onClick={() => setImages([...images, ''])}>+ Add image</button></div>
        </div>
    );
}

const withAttachments = ({ attachments, ...fields }) => ({ ...fields, ...JSON.parse(attachments) });

export default function AdminQuestions() {
    const { data, result, run } = useAdmin('/questions');
    const [editing, setEditing] = useState(null);
    const [creating, setCreating] = useState(false);
    const [formKey, setFormKey] = useState(0);

    const create = submit(async (fields, form) => {
        if (await run('', 'POST', withAttachments(fields))) {
            form.reset();
            setFormKey((k) => k + 1);
        }
    });
    const update = submit(async (fields) => {
        if (await run(`/${editing}`, 'PUT', withAttachments(fields))) setEditing(null);
    });

    return (
        <AdminPage
            title="Question Management"
            action={
                <button className="btn btn-sm bg-primary text-black hover:bg-primary/80 border-none transition-colors" onClick={() => setCreating(!creating)}>
                    {creating ? 'Cancel' : '+ Add Question'}
                </button>
            }
        >
            <Alert result={result} />
            {creating && (
                <div className="card bg-zinc-950/80 border border-zinc-800 shadow-2xl mb-6 backdrop-blur-md">
                    <div className="card-body">
                        <h2 className="card-title text-xl text-neutral-200">New Question</h2>
                        <form onSubmit={create} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <Field wide textarea label="Prompt / Question" name="prompt" required />
                            <Field label="Answer (lowercase)" name="answer" required />
                            <Field label="Level Number" name="level" type="number" min="1" required />
                            <Field wide label="Comment / Hint (optional)" name="comment" />
                            <Attachments key={formKey} />
                            <div className="sm:col-span-2 flex justify-end mt-2">
                                <button type="submit" className="btn btn-primary btn-sm bg-primary text-black hover:bg-primary/80 border-none">Create Question</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
            <div className="card bg-zinc-950/80 border border-zinc-800 shadow-2xl overflow-x-auto backdrop-blur-sm">
                <table className="table w-full text-neutral-300">
                    <thead>
                        <tr className="border-b border-zinc-800 text-neutral-400">
                            <th>Level</th><th>Prompt</th><th>Answer</th><th>Comment</th><th>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {data?.questions.map((q) => editing === q.id ? (
                            <tr key={q.id} className="bg-zinc-900/50 border-b border-zinc-800">
                                <td colSpan={5} className="p-0">
                                    <div className="p-4 border-l-2 border-primary">
                                        <form onSubmit={update} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                            <Field small wide textarea label="Prompt" name="prompt" defaultValue={q.prompt} required />
                                            <Field small label="Answer" name="answer" defaultValue={q.answer} required />
                                            <Field small label="Level" name="level" type="number" defaultValue={q.level} required />
                                            <Field small wide label="Comment" name="comment" defaultValue={q.comment} />
                                            <Attachments q={q} />
                                            <div className="sm:col-span-2 flex gap-2 justify-end mt-2">
                                                <button type="button" className="btn btn-ghost btn-sm text-neutral-400 hover:text-white hover:bg-zinc-800" onClick={() => setEditing(null)}>Cancel</button>
                                                <button type="submit" className="btn btn-primary btn-sm bg-primary text-black hover:bg-primary/80 border-none">Save Changes</button>
                                            </div>
                                        </form>
                                    </div>
                                </td>
                            </tr>
                        ) : (
                            <tr key={q.id} className="border-b border-zinc-800/50 hover:bg-zinc-900/30 transition-colors">
                                <td><span className="badge badge-sm bg-primary/20 text-primary border-primary/30 font-medium">{q.level}</span></td>
                                <td className="max-w-xs truncate text-neutral-200 font-medium" title={q.prompt}>{q.prompt}</td>
                                <td><code className="bg-zinc-900 border border-zinc-800 px-2 py-0.5 rounded text-emerald-400 text-sm font-mono">{q.answer}</code></td>
                                <td className="max-w-xs truncate text-neutral-500 text-sm" title={q.comment}>{q.comment || '—'}</td>
                                <td>
                                    <div className="flex gap-2">
                                        <button className="btn btn-xs bg-zinc-800 hover:bg-zinc-700 text-neutral-300 border-zinc-700 hover:border-zinc-600 transition-colors" onClick={() => setEditing(q.id)}>Edit</button>
                                        <button className="btn btn-xs bg-red-950/40 hover:bg-red-900/60 text-red-400 border-red-900/50 hover:border-red-500/50 transition-colors" onClick={() => confirm(`Delete level ${q.level}: "${q.prompt}"?`) && run(`/${q.id}`, 'DELETE')}>Delete</button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                        {data?.questions.length === 0 && (
                            <tr><td colSpan={5} className="text-center text-neutral-500 py-12">No questions yet. Add one above!</td></tr>
                        )}
                    </tbody>
                </table>
            </div>
        </AdminPage>
    );
}
