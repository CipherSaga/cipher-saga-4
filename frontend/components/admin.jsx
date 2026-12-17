'use client';
import { useState } from 'react';
import BackgroundBeams from '@/components/BackgroundBeams';
import { api, useData } from '@/lib/api';

export function AdminPage({ width = 'max-w-5xl', title, subtitle, action, children }) {
    return (
        <div className="relative min-h-screen w-full antialiased p-8 z-0 overflow-y-auto">
            <div className="fixed inset-0 z-[-1]"><BackgroundBeams /></div>
            <div className={`${width} mx-auto relative z-10`}>
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-6 gap-4">
                    <div>
                        <a href="/admin" className="text-sm text-neutral-400 hover:text-white hover:underline transition-colors">← Dashboard</a>
                        <h1 className="text-3xl font-bold mt-1 bg-gradient-to-b from-neutral-200 to-primary bg-clip-text text-transparent pb-1">{title}</h1>
                        {subtitle && <p className="text-neutral-500 text-sm mt-1">{subtitle}</p>}
                    </div>
                    {action}
                </div>
                {children}
            </div>
        </div>
    );
}

export function Alert({ result, success = 'Operation successful!' }) {
    if (!result) return null;
    return (
        <div className={`alert border mb-4 shadow-lg backdrop-blur-md ${result.ok ? 'bg-emerald-950/50 border-emerald-900 text-emerald-200' : 'bg-red-950/50 border-red-900 text-red-200'}`}>
            <span>{result.ok ? success : result.data.message || 'Something went wrong.'}</span>
        </div>
    );
}

/** Data for an admin page plus a `run` helper (the old SvelteKit form actions). */
export function useAdmin(path) {
    const [data, reload] = useData('/admin' + path);
    const [result, setResult] = useState(null);
    async function run(sub, method, body) {
        const r = await api('/admin' + path + sub, method, body);
        setResult(r);
        if (r.ok) await reload();
        return r.ok;
    }
    return { data, result, run };
}

/** <form onSubmit={submit(fn)}> — fn receives the named fields as an object. */
export const submit = (fn) => (e) => {
    e.preventDefault();
    fn(Object.fromEntries(new FormData(e.currentTarget)), e.currentTarget);
};

export function Field({ label, wide, textarea, small, ...props }) {
    const skin = `bordered ${small ? 'bg-zinc-950' : 'bg-zinc-900'} border-zinc-700 text-neutral-200 focus:border-primary`;
    return (
        <label className={`form-control ${wide ? 'sm:col-span-2' : ''}`}>
            <span className="label"><span className={`label-text text-neutral-400 ${small ? 'text-xs' : ''}`}>{label}</span></span>
            {textarea
                ? <textarea className={`textarea textarea-${skin} ${small ? 'textarea-sm h-16' : 'h-20'}`} {...props} />
                : <input type="text" className={`input input-${skin} ${small ? 'input-sm' : ''}`} {...props} />}
        </label>
    );
}
