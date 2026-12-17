'use client';
import { usePathname } from 'next/navigation';
import { Toaster } from 'react-hot-toast';
import { ArrowUpRight, Disc } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

export default function Shell({ children }) {
    const path = usePathname();
    const [me, setMe] = useState({});
    useEffect(() => {
        api('/me').then((r) => r.ok && setMe(r.data));
    }, [path]);

    const inTeam = me.userTeam != null;
    const links = [
        { href: '/', label: 'Home', Icon: ArrowUpRight },
        { href: '/leaderboard', label: 'Leaderboard', Icon: ArrowUpRight },
        inTeam && { href: '/team', label: 'Team', Icon: ArrowUpRight },
        inTeam && me.banned === false && { href: '/bonus', label: 'Bonus', Icon: Disc },
        inTeam && me.banned === false && { href: '/play', label: 'Play', Icon: Disc },
    ].filter(Boolean);
    const active = (href) => (path === href ? 'text-primary' : '');

    return (
        <>
            <Toaster position="top-right" toastOptions={{ duration: 5000, style: { background: '#18181b', color: '#fff', whiteSpace: 'pre-line' } }} />
            {['/', '/leaderboard', '/team', '/bonus'].includes(path) && (
                <div className="navbar bg-base-100/50 backdrop-blur-md sticky top-0 z-50">
                    <div className="navbar-start">
                        <div className="dropdown">
                            <div tabIndex={0} role="button" className="btn btn-ghost lg:hidden" aria-label="Menu">
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h8m-8 6h16" />
                                </svg>
                            </div>
                            <ul tabIndex={0} className="menu menu-sm dropdown-content mt-3 z-[1] p-2 shadow bg-base-100 rounded-box w-52 text-lg">
                                {links.map((l) => (
                                    <li key={l.href}><a className={active(l.href)} href={l.href}>{l.label}</a></li>
                                ))}
                                {me.isAdminEmail && <li><a className="text-cyan-400 font-semibold" href="/admin">👑 Admin</a></li>}
                            </ul>
                        </div>
                    </div>
                    <div className="navbar-center hidden lg:flex">
                        <ul className="menu menu-horizontal px-1 text-md gap-2">
                            {links.map(({ href, label, Icon }) => (
                                <li key={href}>
                                    <a className={`btn btn-ghost text-md font-normal ${active(href)}`} href={href}><Icon /> {label}</a>
                                </li>
                            ))}
                            {me.isAdminEmail && (
                                <li><a className="btn btn-ghost text-md font-normal text-cyan-400" href="/admin"><Disc /> Admin</a></li>
                            )}
                        </ul>
                    </div>
                    <div className="navbar-end" />
                </div>
            )}
            {path === '/ready' && (
                <div className="navbar bg-base-100/50 backdrop-blur-md sticky top-0 z-50">
                    <a className="btn btn-ghost text-md" href="/"><ArrowUpRight /> Home</a>
                </div>
            )}
            {children}
        </>
    );
}
