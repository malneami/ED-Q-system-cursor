import { useEffect, useMemo, useRef, useState } from 'react';

type DisplayToken = { token: string; zoneName?: string; roomCode?: string; callCount?: number };
type DisplaySnapshot = {
        waitingForTriage: string[];
        waitingByZone: Record<string, string[]>;
        nextUpByZone: Record<string, string[]>;
        nowCalling: DisplayToken[];
};

type SystemSettings = {
        hospitalName: string;
        tokenPrefix: string;
        autoIncrementStart: number;
        displayRefreshRate: number;
};

export default function Display() {
        const [snapshot, setSnapshot] = useState<DisplaySnapshot>({
                waitingForTriage: [],
                waitingByZone: {},
                nextUpByZone: {},
                nowCalling: [],
        });
        const [systemSettings, setSystemSettings] = useState<SystemSettings | null>(null);
        const prevCalledRef = useRef<Set<string>>(new Set());
        const recentCalledTsRef = useRef<Record<string, number>>({});
        const [, forceTick] = useState(0);
        const lastPayloadRef = useRef<string>('');
        const [clock, setClock] = useState<string>('');
        const [soundOn, setSoundOn] = useState<boolean>(true);

        // Fetch system settings on mount
        useEffect(() => {
                const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
                fetch(`${apiUrl}/settings/system`)
                        .then((res) => res.json())
                        .then((data) => setSystemSettings(data))
                        .catch(() => {
                                // Use defaults if fetch fails
                                setSystemSettings({
                                        hospitalName: 'Emergency Department',
                                        tokenPrefix: 'ED',
                                        autoIncrementStart: 1,
                                        displayRefreshRate: 5000,
                                });
                        });
        }, []);

        useEffect(() => {
                const es = new EventSource(process.env.NEXT_PUBLIC_API_STREAM_URL || 'http://localhost:4000/display/stream');
                es.onmessage = (e) => {
                        try {
                                // Avoid unnecessary rerenders if payload is identical
                                if (lastPayloadRef.current === e.data) return;
                                lastPayloadRef.current = e.data;
                                const data: DisplaySnapshot = JSON.parse(e.data);
                                // Detect newly called tokens
                                const prev = prevCalledRef.current;
                                const current = new Set<string>(data.nowCalling.map((c) => c.token));
                                const newlyCalled: string[] = [];
                                for (const c of current) {
                                        if (!prev.has(c)) newlyCalled.push(c);
                                }
                                // Update prev snapshot set
                                prevCalledRef.current = current;
                                // Record timestamps and play chime if any new
                                if (newlyCalled.length > 0) {
                                        const now = Date.now();
                                        for (const tok of newlyCalled) {
                                                recentCalledTsRef.current[tok] = now;
                                        }
                                        if (soundOn) playChime();
                                        // trigger repaint for highlight
                                        forceTick((v) => v + 1);
                                }
                                setSnapshot(data);
                        } catch {
                                // ignore
                        }
                };
                return () => {
                        es.close();
                };
        }, [soundOn]);

        useEffect(() => {
                try {
                        const persisted = localStorage.getItem('display.soundOn');
                        if (persisted != null) setSoundOn(persisted === 'true');
                } catch {}
        }, []);
        useEffect(() => {
                try {
                        localStorage.setItem('display.soundOn', String(soundOn));
                } catch {}
        }, [soundOn]);

        useEffect(() => {
                const i = setInterval(() => {
                        const d = new Date();
                        setClock(
                                d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' })
                        );
                }, 1000);
                return () => clearInterval(i);
        }, []);

        // Periodic page reload based on system settings to refresh configuration and prevent memory leaks
        useEffect(() => {
                if (!systemSettings) return;
                // Only enable auto-refresh if displayRefreshRate is configured (greater than 0)
                if (systemSettings.displayRefreshRate <= 0) return;
                
                const refreshInterval = setInterval(() => {
                        window.location.reload();
                }, systemSettings.displayRefreshRate);
                
                return () => clearInterval(refreshInterval);
        }, [systemSettings]);

        const zones = useMemo(() => {
                const set = new Set<string>([
                        ...Object.keys(snapshot.waitingByZone || {}),
                        ...Object.keys(snapshot.nextUpByZone || {}),
                ]);
                return Array.from(set.values()).sort();
        }, [snapshot]);

        function playChime() {
                try {
                        const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
                        if (!AC) return;
                        const ctx = new AC();
                        const o = ctx.createOscillator();
                        const g = ctx.createGain();
                        o.type = 'sine';
                        o.frequency.value = 880;
                        o.connect(g);
                        g.connect(ctx.destination);
                        const t0 = ctx.currentTime;
                        g.gain.setValueAtTime(0.0001, t0);
                        g.gain.exponentialRampToValueAtTime(0.2, t0 + 0.02);
                        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.6);
                        o.start();
                        o.stop(t0 + 0.65);
                        setTimeout(() => {
                                try { ctx.close(); } catch { /* noop */ }
                        }, 800);
                } catch {
                        // ignore
                }
        }

        function isRecentlyCalled(token: string): boolean {
                const ts = recentCalledTsRef.current[token];
                if (!ts) return false;
                return Date.now() - ts < 6000;
        }

        function toggleFullscreen() {
                try {
                        if (!document.fullscreenElement) {
                                document.documentElement.requestFullscreen?.();
                        } else {
                                document.exitFullscreen?.();
                        }
                } catch {}
        }

        return (
                <div style={{ fontFamily: 'ui-sans-serif, system-ui', background: '#0b1220', color: 'white', minHeight: '100vh' }}>
                        <header style={{ padding: '16px 24px', borderBottom: '1px solid #223', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <h1 style={{ margin: 0, fontSize: 28 }}>
                                        {systemSettings?.hospitalName || 'Emergency Department'} – Queue Board
                                </h1>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                                        <div style={{ opacity: 0.8 }}>Tokens only – No PHI</div>
                                        <div style={{ opacity: 0.9 }}>{clock}</div>
                                        <button onClick={() => setSoundOn((v) => !v)} style={{ background: '#0f172a', color: 'white', border: '1px solid #334', borderRadius: 6, padding: '6px 10px' }}>
                                                Sound {soundOn ? 'On' : 'Off'}
                                        </button>
                                        <button onClick={toggleFullscreen} style={{ background: '#0f172a', color: 'white', border: '1px solid #334', borderRadius: 6, padding: '6px 10px' }}>
                                                Fullscreen
                                        </button>
                                </div>
                        </header>
                        <main style={{ padding: 24, display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 24 }}>
                                <section style={{ background: '#111827', borderRadius: 12, padding: 16 }}>
                                        <h2 style={{ marginTop: 0, fontSize: 22 }}>Waiting for triage</h2>
                                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                                                {snapshot.waitingForTriage.slice(0, 60).map((t) => (
                                                        <Token key={t} value={t} />
                                                ))}
                                                {snapshot.waitingForTriage.length === 0 && <div style={{ opacity: 0.5 }}>No tokens waiting</div>}
                                        </div>
                                </section>
                                <section style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
                                        <div style={{ background: '#111827', borderRadius: 12, padding: 16 }}>
                                                <h2 style={{ marginTop: 0, fontSize: 22 }}>Now calling</h2>
                                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
                                                        {snapshot.nowCalling.map((c, idx) => (
                                                                <div
                                                                        key={c.token + idx}
                                                                        style={{
                                                                                display: 'flex',
                                                                                alignItems: 'center',
                                                                                gap: 12,
                                                                                padding: 12,
                                                                                background: isRecentlyCalled(c.token) ? '#0a3a5a' : '#0f172a',
                                                                                borderRadius: 8,
                                                                                boxShadow: isRecentlyCalled(c.token) ? '0 0 0 2px #0369a1 inset' : undefined,
                                                                                transition: 'background 200ms ease',
                                                                        }}
                                                                >
                                                                        <div style={{ fontSize: 36, fontWeight: 700 }}>{c.token}</div>
                                                                        <div style={{ opacity: 0.9 }}>
                                                                                <div style={{ fontSize: 14 }}>Destination</div>
                                                                                <div style={{ fontSize: 18, fontWeight: 600 }}>{c.zoneName} {c.roomCode ? `– ${c.roomCode}` : ''}</div>
                                                                        </div>
                                                                </div>
                                                        ))}
                                                        {snapshot.nowCalling.length === 0 && <div style={{ opacity: 0.5 }}>No active calls</div>}
                                                </div>
                                        </div>
                                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 16 }}>
                                                {zones.map((z) => (
                                                        <div key={z} style={{ background: '#111827', borderRadius: 12, padding: 16 }}>
                                                                <h3 style={{ marginTop: 0 }}>{z}</h3>
                                                                <div style={{ display: 'flex', gap: 12 }}>
                                                                        <div>
                                                                                <div style={{ opacity: 0.8, marginBottom: 8 }}>Waiting</div>
                                                                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                                                                                        {(snapshot.waitingByZone[z] || []).slice(0, 30).map((t) => <Token key={z + t} value={t} small />)}
                                                                                        {(snapshot.waitingByZone[z] || []).length === 0 && <div style={{ opacity: 0.5 }}>—</div>}
                                                                                </div>
                                                                        </div>
                                                                        <div>
                                                                                <div style={{ opacity: 0.8, marginBottom: 8 }}>Next up</div>
                                                                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                                                                                        {(snapshot.nextUpByZone[z] || []).map((t) => <Token key={z + 'next' + t} value={t} highlight small />)}
                                                                                        {(snapshot.nextUpByZone[z] || []).length === 0 && <div style={{ opacity: 0.5 }}>—</div>}
                                                                                </div>
                                                                        </div>
                                                                </div>
                                                        </div>
                                                ))}
                                        </div>
                                </section>
                        </main>
                </div>
        );
}

function Token({ value, small, highlight }: { value: string; small?: boolean; highlight?: boolean }) {
        return (
                <div
                        style={{
                                padding: small ? '6px 10px' : '10px 16px',
                                borderRadius: 8,
                                background: highlight ? '#0369a1' : '#0f172a',
                                fontWeight: 700,
                                fontSize: small ? 16 : 22,
                                letterSpacing: 0.5,
                        }}
                >
                        {value}
                </div>
        );
}


