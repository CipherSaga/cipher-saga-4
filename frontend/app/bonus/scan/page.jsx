'use client';
import { useEffect, useRef, useState } from 'react';
import QRScanner from '@/components/QRScanner';
import { api, sendErrorToast, sendInfoToast, sendSuccessToast } from '@/lib/api';

export default function Scan() {
    const [processing, setProcessing] = useState(false);
    const busy = useRef(false);

    async function handleScan(code) {
        if (busy.current) return;
        busy.current = true;
        setProcessing(true);
        if (new URLSearchParams(location.search).get('code')) sendInfoToast('Processing...', 'Validating QR Code');
        try {
            const r = await api('/bonus/scan', 'POST', { qrString: code });
            if (r.ok) {
                sendSuccessToast('Bonus Found!', r.data.message || 'Points and hint unlocked.');
                location.assign('/bonus');
            } else {
                sendErrorToast('Scan Failed', r.data.message || 'Invalid or expired QR code.');
            }
        } catch (e) {
            console.error(e);
            sendErrorToast('Error', 'Network error while processing scan.');
        } finally {
            busy.current = false;
            setProcessing(false);
        }
    }

    useEffect(() => {
        const code = new URLSearchParams(location.search).get('code');
        if (code) handleScan(code);
    }, []);

    return (
        <div className="min-h-screen pt-24 px-4 pb-12 bg-zinc-950 text-white font-mono flex flex-col items-center">
            <div className="max-w-md w-full bg-zinc-900/50 border border-zinc-800 backdrop-blur-md rounded-xl p-6 shadow-2xl">
                <h1 className="text-3xl font-bold text-center mb-6 text-transparent bg-clip-text bg-gradient-to-r from-purple-400 to-pink-600">QR Scanner</h1>
                <p className="text-center text-zinc-400 mb-8">Scan a hidden QR code to unlock a bonus question and its hint.</p>
                {processing ? (
                    <div className="flex flex-col items-center py-12">
                        <span className="loading loading-spinner loading-lg text-accent" />
                        <p className="mt-4 text-accent animate-pulse">Decrypting Signal...</p>
                    </div>
                ) : (
                    <>
                        <QRScanner onScan={handleScan} />
                        <div className="divider my-8 text-zinc-600">OR</div>
                        <a className="btn btn-outline btn-block text-zinc-400 hover:text-white" href="/bonus">Return to Dashboard</a>
                    </>
                )}
            </div>
        </div>
    );
}
