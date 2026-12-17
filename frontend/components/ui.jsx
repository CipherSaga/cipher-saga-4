'use client';
import { useEffect, useRef, useState } from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export const cn = (...inputs) => twMerge(clsx(inputs));

export function Title({ text }) {
    return <h2 className="cipher-title">{text}</h2>;
}

export function Input({ className, ...props }) {
    return (
        <div className="group/input rounded-lg p-[2px] transition duration-300 hover:bg-[radial-gradient(#3b82f6_40%,transparent)]">
            <input
                className={cn(
                    'flex h-10 w-full rounded-md border-none bg-zinc-800 px-3 py-2 text-sm text-white shadow-[0px_0px_1px_1px_var(--neutral-700)] transition duration-400 placeholder:text-neutral-600 focus-visible:outline-none focus-visible:ring-[2px] focus-visible:ring-neutral-600 group-hover/input:shadow-none disabled:cursor-not-allowed disabled:opacity-50',
                    className,
                )}
                {...props}
            />
        </div>
    );
}

export function Label({ className, ...props }) {
    return <label className={cn('text-sm font-medium text-white', className)} {...props} />;
}

function MovingBorder({ duration, children }) {
    const rect = useRef(null);
    const dot = useRef(null);
    useEffect(() => {
        let id;
        const animate = (time) => {
            const length = rect.current.getTotalLength();
            if (length) {
                const p = rect.current.getPointAtLength((time * (length / duration)) % length);
                dot.current.style.transform = `translateX(${p.x}px) translateY(${p.y}px) translateX(-50%) translateY(-50%)`;
            }
            id = requestAnimationFrame(animate);
        };
        id = requestAnimationFrame(animate);
        return () => cancelAnimationFrame(id);
    }, [duration]);
    return (
        <>
            <svg className="absolute h-full w-full" preserveAspectRatio="none" width="100%" height="100%">
                <rect ref={rect} fill="none" width="100%" height="100%" rx="30%" ry="30%" />
            </svg>
            <div ref={dot} style={{ position: 'absolute', top: 0, left: 0, display: 'inline-block' }}>
                {children}
            </div>
        </>
    );
}

export function MovingButton({ borderRadius = '1.75rem', duration = 2000, className, onClick, children }) {
    const inner = { borderRadius: `calc(${borderRadius} * 0.96)` };
    return (
        <button onClick={onClick} className="relative h-16 w-40 overflow-hidden bg-transparent p-[1px] text-xl" style={{ borderRadius }}>
            <div className="absolute inset-0" style={inner}>
                <MovingBorder duration={duration}>
                    <div className="h-20 w-20 bg-[radial-gradient(#b840e0ff_40%,transparent_60%)] opacity-[0.8]" />
                </MovingBorder>
            </div>
            <div
                className={cn('relative flex h-full w-full items-center justify-center border border-slate-800 bg-slate-900/[0.8] text-sm text-white antialiased backdrop-blur-xl', className)}
                style={inner}
            >
                {children}
            </div>
        </button>
    );
}

const STARS = 108;

export function GlowingStarsCard({ glowClass, children }) {
    const [hover, setHover] = useState(false);
    const [glowing, setGlowing] = useState([]);
    useEffect(() => {
        const t = setInterval(
            () => setGlowing(Array.from({ length: 5 }, () => Math.floor(Math.random() * STARS))),
            3000,
        );
        return () => clearInterval(t);
    }, []);
    return (
        <div
            onMouseEnter={() => setHover(true)}
            onMouseLeave={() => setHover(false)}
            className="h-full max-h-[25rem] m-4 w-[100%] max-w-[80vw] md:max-w-[40vw] lg:max-w-[25vw] rounded-xl border border-[#eaeaea] bg-[linear-gradient(110deg,#333_0.6%,#222)] p-4"
        >
            <div className="flex items-center justify-center">
                <div className="h-48 w-full p-1" style={{ display: 'grid', gridTemplateColumns: 'repeat(18, 1fr)', gap: 1 }}>
                    {Array.from({ length: STARS }, (_, i) => {
                        const on = hover || glowing.includes(i);
                        const delay = hover ? i * 0.01 : (i % 10) * 0.1;
                        return (
                            <div key={i} className="relative flex items-center justify-center">
                                <div
                                    className="relative z-20 h-[1px] w-[1px] rounded-full"
                                    style={{ background: on ? '#fff' : '#666', transform: `scale(${on ? 1.5 : 1})`, transition: `all 2s ease-in-out ${delay}s` }}
                                />
                                <div
                                    className={cn('absolute left-1/2 z-10 h-[4px] w-[4px] -translate-x-1/2 rounded-full shadow-2xl shadow-blue-400 blur-[1px]', glowClass)}
                                    style={{ opacity: on ? 1 : 0, transition: `opacity 2s ease-in-out ${delay}s` }}
                                />
                            </div>
                        );
                    })}
                </div>
            </div>
            <div className="px-2 pb-6">{children}</div>
        </div>
    );
}
