import './globals.css';
import Shell from '@/components/Shell';

export const metadata = {
    title: 'Cipher Saga 3.0',
    icons: { icon: '/Logo.png' },
};

export default function RootLayout({ children }) {
    return (
        <html lang="en" data-theme="sunset">
            <body className="overflow-x-hidden w-full max-w-[100vw]">
                <Shell>{children}</Shell>
                {/* level comments get injected here by /play */}
                <div id=";)" />
            </body>
        </html>
    );
}
