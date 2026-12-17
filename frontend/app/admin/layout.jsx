'use client';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

// UI gate only; every /api/admin/* route is enforced by the backend.
export default function AdminLayout({ children }) {
    const path = usePathname();
    const [ok, setOk] = useState(false);
    useEffect(() => {
        if (path === '/admin/login') return setOk(true);
        api('/me').then((r) => (r.data.isAdmin ? setOk(true) : window.location.replace('/admin/login')));
    }, [path]);
    return ok ? children : null;
}
