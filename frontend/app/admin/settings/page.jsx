'use client';
import { AdminPage, Alert, Field, submit, useAdmin } from '@/components/admin';

// ISO timestamp -> value for <input type="datetime-local"> in the browser's timezone
function toLocalInput(iso) {
    const d = new Date(iso);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

const card = 'card bg-zinc-950/80 border border-zinc-800 shadow-2xl backdrop-blur-sm';

export default function AdminSettings() {
    const { data, result, run } = useAdmin('/settings');

    const save = submit((f) => run('', 'PUT', {
        gameStartTime: new Date(f.gameStartTime).toISOString(),
        gameEndTime: new Date(f.gameEndTime).toISOString(),
        maintenanceMode: f.maintenanceMode === 'on',
        maintenanceMessage: f.maintenanceMessage,
    }));

    return (
        <AdminPage width="max-w-2xl" title="Site Settings" subtitle="Control game timing and maintenance mode">
            <Alert result={result} success="Settings saved successfully!" />
            {data && (
                <form onSubmit={save} className="flex flex-col gap-6">
                    <div className={card}>
                        <div className="card-body">
                            <h2 className="card-title text-neutral-200 text-lg mb-1">Game Time Window</h2>
                            <p className="text-neutral-500 text-sm mb-4">Players can only access questions between these times.</p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <Field label="Game Start Time" name="gameStartTime" type="datetime-local" defaultValue={toLocalInput(data.settings.gameStartTime)} required />
                                <Field label="Game End Time" name="gameEndTime" type="datetime-local" defaultValue={toLocalInput(data.settings.gameEndTime)} required />
                            </div>
                            <p className="text-xs text-neutral-600 mt-2">Note: Times are in your local timezone. Admins always see all questions regardless of this setting.</p>
                        </div>
                    </div>
                    <div className={card}>
                        <div className="card-body">
                            <h2 className="card-title text-neutral-200 text-lg mb-1">Maintenance Mode</h2>
                            <p className="text-neutral-500 text-sm mb-4">When enabled, the play page will show a maintenance message to all non-admin players.</p>
                            <label className="label cursor-pointer justify-start gap-3">
                                <input name="maintenanceMode" type="checkbox" className="toggle toggle-warning" defaultChecked={data.settings.maintenanceMode} />
                                <span className="label-text text-neutral-300">Enable Maintenance Mode</span>
                            </label>
                            <Field textarea label="Maintenance Message" name="maintenanceMessage" defaultValue={data.settings.maintenanceMessage} />
                        </div>
                    </div>
                    <div className="flex justify-end">
                        <button type="submit" className="btn btn-primary bg-primary text-black hover:bg-primary/80 border-none px-8">Save Settings</button>
                    </div>
                </form>
            )}
        </AdminPage>
    );
}
