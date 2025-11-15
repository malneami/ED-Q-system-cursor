import { useEffect, useMemo, useRef, useState } from 'react';
import { Layout } from '../components/Layout';
import { Button } from '../components/Button';

type DisplayToken = { token: string; zoneName?: string; zoneNameAr?: string; roomCode?: string; roomCodeAr?: string; ctasLevel?: 1 | 2 | 3 | 4 | 5 };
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
  const [connected, setConnected] = useState<boolean>(false);
  const prevCalledRef = useRef<Set<string>>(new Set());
  const recentCalledTsRef = useRef<Record<string, number>>({});
  const [, forceTick] = useState(0);
  const lastPayloadRef = useRef<string>('');
  const [clock, setClock] = useState<string>('');
  const [soundMode, setSoundMode] = useState<'chime' | 'arabic' | 'both'>('both');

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
    
    es.onopen = () => setConnected(true);
    es.onerror = () => setConnected(false);
    
    es.onmessage = (e) => {
      try {
        setConnected(true);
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
          handleNewCall(data.nowCalling.filter(c => newlyCalled.includes(c.token)));
          forceTick((v) => v + 1);
        }
        setSnapshot(data);
      } catch {
      }
    };
    return () => {
      es.close();
    };
  }, [soundMode]);

  useEffect(() => {
    try {
      const persisted = localStorage.getItem('display.soundMode');
      if (persisted && ['chime', 'arabic', 'both'].includes(persisted)) {
        setSoundMode(persisted as 'chime' | 'arabic' | 'both');
      }
    } catch {}
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('display.soundMode', soundMode);
    } catch {}
  }, [soundMode]);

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

  function handleNewCall(calledTokens: DisplayToken[]) {
    if (soundMode === 'chime' || soundMode === 'both') {
      playChime();
    }
    if (soundMode === 'arabic' || soundMode === 'both') {
      calledTokens.forEach(token => speakArabic(token));
    }
  }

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

  function speakArabic(token: DisplayToken) {
    try {
      if (!('speechSynthesis' in window)) return;
      
      const zoneName = token.zoneNameAr || token.zoneName || '';
      const roomCode = token.roomCodeAr || token.roomCode || '';
      const text = `المريض رقم ${token.token} إلى ${zoneName}${roomCode ? ` غرفة ${roomCode}` : ''}`;
      
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'ar-SA';
      utterance.rate = 0.9;
      utterance.pitch = 1.0;
      utterance.volume = 1.0;
      
      const voices = speechSynthesis.getVoices();
      const arabicVoice = voices.find(v => v.lang.startsWith('ar'));
      if (arabicVoice) utterance.voice = arabicVoice;
      
      speechSynthesis.speak(utterance);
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

  function getCtasColors(ctas?: 1 | 2 | 3 | 4 | 5) {
    switch (ctas) {
      case 1:
        return {
          bg: 'bg-red-600',
          bgMuted: 'bg-red-900/40',
          border: 'border-red-600/50',
          ring: 'ring-red-400',
          badge: 'bg-red-700',
        };
      case 2:
        return {
          bg: 'bg-orange-600',
          bgMuted: 'bg-orange-900/40',
          border: 'border-orange-600/50',
          ring: 'ring-orange-400',
          badge: 'bg-orange-700',
        };
      case 3:
        return {
          bg: 'bg-yellow-600',
          bgMuted: 'bg-yellow-900/40',
          border: 'border-yellow-600/50',
          ring: 'ring-yellow-400',
          badge: 'bg-yellow-700',
        };
      case 4:
        return {
          bg: 'bg-green-600',
          bgMuted: 'bg-green-900/40',
          border: 'border-green-600/50',
          ring: 'ring-green-400',
          badge: 'bg-green-700',
        };
      case 5:
        return {
          bg: 'bg-blue-600',
          bgMuted: 'bg-blue-900/40',
          border: 'border-blue-600/50',
          ring: 'ring-blue-400',
          badge: 'bg-blue-700',
        };
      default:
        return {
          bg: 'bg-gray-600',
          bgMuted: 'bg-gray-800/60',
          border: 'border-gray-700',
          ring: 'ring-gray-400',
          badge: 'bg-gray-700',
        };
    }
  }

  const totalWaiting = snapshot.waitingForTriage.length;
  const totalCalling = snapshot.nowCalling.length;

  return (
    <Layout title="📺 Display Board">
      <div className="bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 text-white rounded-lg -m-8 min-h-screen">
        <header className="p-8 border-b-2 border-gray-700 flex justify-between items-center bg-gray-900/50 backdrop-blur">
          <div>
            <h1 className="text-4xl font-bold mb-1">
              {systemSettings?.hospitalName || 'Emergency Department'}
            </h1>
            <p className="text-gray-400 text-lg">Queue Display Board</p>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 px-4 py-2 bg-gray-800 rounded-lg">
              <div className={`w-3 h-3 rounded-full ${connected ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`}></div>
              <span className="text-sm font-medium">{connected ? 'Live' : 'Disconnected'}</span>
            </div>
            <div className="text-gray-300 font-mono text-2xl font-bold">{clock}</div>
            <div className="text-gray-400 text-sm">No PHI</div>
            <select
              value={soundMode}
              onChange={(e) => setSoundMode(e.target.value as 'chime' | 'arabic' | 'both')}
              className="px-4 py-2 bg-gray-800 border border-gray-600 rounded-lg text-white font-medium text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="chime">🔔 Chime</option>
              <option value="arabic">🗣️ Arabic</option>
              <option value="both">🔔🗣️ Both</option>
            </select>
            <Button size="sm" variant="secondary" onClick={toggleFullscreen}>
              ⛶ Fullscreen
            </Button>
          </div>
        </header>
        
        <main className="p-8 grid grid-cols-1 xl:grid-cols-4 gap-8">
          <section className="xl:col-span-1 bg-gradient-to-br from-purple-900/30 to-purple-800/20 rounded-2xl p-6 border-2 border-purple-700/30 shadow-xl">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-3xl font-bold">Waiting</h2>
              <span className="text-2xl font-bold bg-purple-600 px-4 py-2 rounded-full">{totalWaiting}</span>
            </div>
            <p className="text-gray-400 text-sm mb-4">For Triage</p>
            <div className="flex flex-wrap gap-3">
              {snapshot.waitingForTriage.slice(0, 60).map((t) => (
                <Token key={t} value={t} size="medium" />
              ))}
              {snapshot.waitingForTriage.length === 0 && (
                <div className="text-gray-500 text-xl">No tokens waiting</div>
              )}
            </div>
          </section>

          <section className="xl:col-span-3 flex flex-col gap-8">
            <div className="bg-gradient-to-br from-blue-900/40 to-blue-800/30 rounded-2xl p-8 border-2 border-blue-600/40 shadow-2xl">
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-4xl font-bold">NOW CALLING</h2>
                <span className="text-3xl font-bold bg-blue-600 px-5 py-3 rounded-full">{totalCalling}</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {snapshot.nowCalling.map((c, idx) => {
                  const ctasColors = getCtasColors(c.ctasLevel);
                  const isRecent = isRecentlyCalled(c.token);
                  return (
                    <div
                      key={c.token + idx}
                      className={`flex flex-col gap-3 p-6 rounded-xl transition-all duration-300 border-4 ${
                        isRecent
                          ? `${ctasColors.bg} ring-4 ${ctasColors.ring} shadow-2xl`
                          : `${ctasColors.bgMuted} ${ctasColors.border}`
                      } ${isRecent ? 'scale-105' : ''}`}
                      style={isRecent ? { animation: 'pulse 2s cubic-bezier(0.4, 0, 0.6, 1) 3' } : {}}
                    >
                      <div className="flex items-center justify-between">
                        <div className="text-6xl font-black tracking-wider">{c.token}</div>
                        {c.ctasLevel && (
                          <div className={`${ctasColors.badge} text-white text-2xl font-bold px-4 py-2 rounded-full`}>
                            CTAS {c.ctasLevel}
                          </div>
                        )}
                      </div>
                      <div className="border-t-2 border-gray-600 pt-3">
                        <div className="text-sm text-gray-400 uppercase tracking-wide mb-1">Destination</div>
                        <div className="text-3xl font-bold">
                          {c.zoneName ?? '—'}
                          {c.zoneNameAr && (
                            <span className="block text-2xl text-gray-300 font-semibold mt-1" dir="rtl">
                              {c.zoneNameAr}
                            </span>
                          )}
                        </div>
                        {(c.roomCode || c.roomCodeAr) && (
                          <div className="text-2xl font-semibold text-blue-300 mt-2">
                            {c.roomCode && `Room ${c.roomCode}`}
                            {c.roomCodeAr && (
                              <span className="block text-xl mt-1" dir="rtl">
                                {c.roomCodeAr}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
                {snapshot.nowCalling.length === 0 && (
                  <div className="col-span-2 text-gray-500 text-2xl text-center py-12">No active calls</div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {zones.map((z) => {
                const waitingCount = (snapshot.waitingByZone[z] || []).length;
                const nextUpCount = (snapshot.nextUpByZone[z] || []).length;
                return (
                  <div key={z} className="bg-gray-800/60 rounded-xl p-5 border-2 border-gray-700/50 hover:border-gray-600/70 transition-all shadow-lg">
                    <h3 className="text-2xl font-bold mb-4 text-blue-300">{z}</h3>
                    <div className="space-y-4">
                      <div>
                        <div className="flex justify-between items-center mb-2">
                          <span className="text-sm text-gray-400 uppercase tracking-wide">Waiting</span>
                          <span className="text-lg font-bold bg-gray-700 px-3 py-1 rounded-full">{waitingCount}</span>
                        </div>
                        <div className="flex flex-wrap gap-2 min-h-[3rem]">
                          {(snapshot.waitingByZone[z] || []).slice(0, 30).map((t) => (
                            <Token key={z + t} value={t} size="small" />
                          ))}
                          {waitingCount === 0 && (
                            <div className="text-gray-600 text-lg">—</div>
                          )}
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between items-center mb-2">
                          <span className="text-sm text-gray-400 uppercase tracking-wide">Next Up</span>
                          <span className="text-lg font-bold bg-blue-600 px-3 py-1 rounded-full">{nextUpCount}</span>
                        </div>
                        <div className="flex flex-wrap gap-2 min-h-[3rem]">
                          {(snapshot.nextUpByZone[z] || []).map((t) => (
                            <Token key={z + 'next' + t} value={t} highlight size="small" />
                          ))}
                          {nextUpCount === 0 && (
                            <div className="text-gray-600 text-lg">—</div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </main>
      </div>
    </Layout>
  );
}

function Token({ 
  value, 
  size = 'medium', 
  highlight = false 
}: { 
  value: string; 
  size?: 'small' | 'medium' | 'large';
  highlight?: boolean;
}) {
  const sizeClasses = {
    small: 'px-3 py-1.5 text-lg',
    medium: 'px-4 py-2 text-2xl',
    large: 'px-6 py-3 text-4xl',
  };

  return (
    <div
      className={`rounded-xl font-black tracking-wider shadow-lg transition-all hover:scale-105 ${
        sizeClasses[size]
      } ${
        highlight 
          ? 'bg-gradient-to-br from-blue-600 to-blue-700 ring-2 ring-blue-400' 
          : 'bg-gradient-to-br from-gray-700 to-gray-800'
      }`}
    >
      {value}
    </div>
  );
}
