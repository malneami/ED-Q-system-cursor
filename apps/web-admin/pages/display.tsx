import { useEffect, useMemo, useRef, useState } from 'react';
import { Layout } from '../components/Layout';
import { Button } from '../components/Button';

type DisplayToken = { token: string; zoneName?: string; roomCode?: string };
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

export default function DisplayBoard() {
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

  useEffect(() => {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
    fetch(`${apiUrl}/settings/system`)
      .then((res) => res.json())
      .then((data) => setSystemSettings(data))
      .catch(() => {
        setSystemSettings({
          hospitalName: 'Emergency Department',
          tokenPrefix: 'ED',
          autoIncrementStart: 1,
          displayRefreshRate: 5000,
        });
      });
  }, []);

  useEffect(() => {
    const es = new EventSource(process.env.NEXT_PUBLIC_API_STREAM_URL || 'http://localhost:3000/display/stream');
    es.onmessage = (e) => {
      try {
        if (lastPayloadRef.current === e.data) return;
        lastPayloadRef.current = e.data;
        const data: DisplaySnapshot = JSON.parse(e.data);
        const prev = prevCalledRef.current;
        const current = new Set<string>(data.nowCalling.map((c) => c.token));
        const newlyCalled: string[] = [];
        for (const c of current) {
          if (!prev.has(c)) newlyCalled.push(c);
        }
        prevCalledRef.current = current;
        if (newlyCalled.length > 0) {
          const now = Date.now();
          for (const tok of newlyCalled) {
            recentCalledTsRef.current[tok] = now;
          }
          if (soundOn) playChime();
          forceTick((v) => v + 1);
        }
        setSnapshot(data);
      } catch {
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

  useEffect(() => {
    if (!systemSettings) return;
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
        try { ctx.close(); } catch { }
      }, 800);
    } catch {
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
    <Layout title="📺 Display Board">
      <div className="bg-gray-900 text-white rounded-lg -m-8 min-h-screen">
        <header className="p-6 border-b border-gray-700 flex justify-between items-center">
          <h1 className="text-2xl font-bold">
            {systemSettings?.hospitalName || 'Emergency Department'} – Queue Board
          </h1>
          <div className="flex items-center gap-3">
            <div className="text-gray-400 text-sm">Tokens only – No PHI</div>
            <div className="text-gray-300 font-mono">{clock}</div>
            <Button
              size="sm"
              variant={soundOn ? 'primary' : 'secondary'}
              onClick={() => setSoundOn((v) => !v)}
            >
              Sound {soundOn ? 'On' : 'Off'}
            </Button>
            <Button size="sm" variant="secondary" onClick={toggleFullscreen}>
              Fullscreen
            </Button>
          </div>
        </header>
        <main className="p-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
          <section className="bg-gray-800 rounded-lg p-4">
            <h2 className="text-xl font-semibold mb-4">Waiting for triage</h2>
            <div className="flex flex-wrap gap-2">
              {snapshot.waitingForTriage.slice(0, 60).map((t) => (
                <Token key={t} value={t} />
              ))}
              {snapshot.waitingForTriage.length === 0 && (
                <div className="text-gray-500">No tokens waiting</div>
              )}
            </div>
          </section>
          <section className="lg:col-span-2 flex flex-col gap-6">
            <div className="bg-gray-800 rounded-lg p-4">
              <h2 className="text-xl font-semibold mb-4">Now calling</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {snapshot.nowCalling.map((c, idx) => (
                  <div
                    key={c.token + idx}
                    className={`flex items-center gap-3 p-3 rounded-lg transition-all ${
                      isRecentlyCalled(c.token)
                        ? 'bg-blue-900 ring-2 ring-blue-500'
                        : 'bg-gray-700'
                    }`}
                  >
                    <div className="text-3xl font-bold">{c.token}</div>
                    <div>
                      <div className="text-xs text-gray-400">Destination</div>
                      <div className="text-lg font-semibold">
                        {c.zoneName} {c.roomCode ? `– ${c.roomCode}` : ''}
                      </div>
                    </div>
                  </div>
                ))}
                {snapshot.nowCalling.length === 0 && (
                  <div className="text-gray-500">No active calls</div>
                )}
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {zones.map((z) => (
                <div key={z} className="bg-gray-800 rounded-lg p-4">
                  <h3 className="text-lg font-semibold mb-3">{z}</h3>
                  <div className="flex gap-4">
                    <div className="flex-1">
                      <div className="text-sm text-gray-400 mb-2">Waiting</div>
                      <div className="flex flex-wrap gap-2">
                        {(snapshot.waitingByZone[z] || []).slice(0, 30).map((t) => (
                          <Token key={z + t} value={t} small />
                        ))}
                        {(snapshot.waitingByZone[z] || []).length === 0 && (
                          <div className="text-gray-500">—</div>
                        )}
                      </div>
                    </div>
                    <div className="flex-1">
                      <div className="text-sm text-gray-400 mb-2">Next up</div>
                      <div className="flex flex-wrap gap-2">
                        {(snapshot.nextUpByZone[z] || []).map((t) => (
                          <Token key={z + 'next' + t} value={t} highlight small />
                        ))}
                        {(snapshot.nextUpByZone[z] || []).length === 0 && (
                          <div className="text-gray-500">—</div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </main>
      </div>
    </Layout>
  );
}

function Token({ value, small, highlight }: { value: string; small?: boolean; highlight?: boolean }) {
  return (
    <div
      className={`rounded-lg font-bold tracking-wide ${
        small ? 'px-2 py-1 text-sm' : 'px-4 py-2 text-lg'
      } ${highlight ? 'bg-blue-600' : 'bg-gray-700'}`}
    >
      {value}
    </div>
  );
}
