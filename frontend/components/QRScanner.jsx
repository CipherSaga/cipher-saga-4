'use client';
import { useEffect, useRef, useState } from 'react';

export default function QRScanner({ onScan }) {
    const scanner = useRef(null);
    const [scanning, setScanning] = useState(false);
    const [error, setError] = useState('');

    // Start only after the #reader div is visible; stop on toggle-off or unmount.
    useEffect(() => {
        if (!scanning) return;
        let cancelled = false;
        const stop = () => {
            const s = scanner.current;
            scanner.current = null;
            s?.stop().then(() => s.clear()).catch((e) => console.error('Failed to stop scanner', e));
        };
        (async () => {
            try {
                const { Html5Qrcode } = await import('html5-qrcode');
                if (cancelled) return;
                const s = new Html5Qrcode('reader');
                await s.start(
                    { facingMode: 'environment' },
                    { fps: 10, qrbox: { width: 250, height: 250 } },
                    (text) => {
                        if (scanner.current !== s) return;
                        stop();
                        setScanning(false);
                        onScan(text);
                    },
                    () => {},
                );
                scanner.current = s;
                if (cancelled) stop();
            } catch (e) {
                console.error(e);
                setScanning(false);
                setError('Failed to start camera. Please check permissions.');
            }
        })();
        return () => {
            cancelled = true;
            stop();
        };
    }, [scanning]);

    return (
        <div className="flex flex-col items-center justify-center p-4 w-full">
            {scanning ? (
                <button className="btn btn-error btn-wide mb-2" onClick={() => setScanning(false)}>Stop Scanner</button>
            ) : (
                <button className="btn btn-primary btn-wide" onClick={() => { setError(''); setScanning(true); }}>Scan QR Code</button>
            )}
            {error && <p className="text-error mt-2">{error}</p>}
            <div id="reader" className="w-full max-w-md mt-4 rounded-lg overflow-hidden border-2 border-accent/50" style={{ display: scanning ? 'block' : 'none' }} />
        </div>
    );
}
