'use client';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';

/** fetch() against the Express API. Never throws on HTTP status; check `ok`. */
export async function api(path, method = 'GET', body) {
    const res = await fetch('/api' + path, {
        method,
        headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
        cache: 'no-store',
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
}

/** Load page data (the old +page.server.ts). Follows `{ redirect }` responses. */
export function useData(path) {
    const [data, setData] = useState(null);
    const reload = useCallback(async () => {
        const r = await api(path);
        if (r.data.redirect) return window.location.replace(r.data.redirect);
        if (r.ok) setData(r.data);
        else toast.error(r.data.message || 'Failed to load');
    }, [path]);
    useEffect(() => { reload(); }, [reload]);
    return [data, reload];
}

const show = (kind) => (title, message) => kind(message ? `${title}\n${message}` : title);
export const sendErrorToast = show(toast.error);
export const sendSuccessToast = show(toast.success);
export const sendInfoToast = show(toast);
