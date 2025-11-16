import { useEffect, useMemo, useRef, useState } from 'react';
import { Layout } from '../components/Layout';
import { Button } from '../components/Button';

type DisplayToken = { token: string; zoneName?: string; zoneNameAr?: string; roomCode?: string; roomCodeAr?: string; ctasLevel?: 1 | 2 | 3 | 4 | 5; callCount?: number };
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
  englishVoiceName?: string | null;
  arabicVoiceName?: string | null;
  speechRate?: number;
  speechPitch?: number;
  speechVolume?: number;
};

function formatToken(token?: string | null): string {
  if (!token) return '';
  return token.startsWith('-') ? token.substring(1) : token;
}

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
  const announcedTokensRef = useRef<Set<string>>(new Set());
  const recentCalledTsRef = useRef<Record<string, number>>({});
  const recentlyCalledHistoryRef = useRef<DisplayToken[]>([]);
  const [, forceTick] = useState(0);
  const lastPayloadRef = useRef<string>('');
  const [clock, setClock] = useState<string>('');
  const [soundMode, setSoundMode] = useState<'chime' | 'arabic' | 'both'>('both');
  const soundModeRef = useRef<'chime' | 'arabic' | 'both'>('both');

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
    let isFirstLoad = true;
    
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
          if (!prev.has(c) && !announcedTokensRef.current.has(c)) {
            newlyCalled.push(c);
          }
        }
        
        prevCalledRef.current = current;
        
        if (newlyCalled.length > 0) {
          const now = Date.now();
          for (const tok of newlyCalled) {
            recentCalledTsRef.current[tok] = now;
            announcedTokensRef.current.add(tok);
          }
          const newCalledTokens = data.nowCalling.filter(c => newlyCalled.includes(c.token));
          newCalledTokens.forEach(token => {
            recentlyCalledHistoryRef.current = [token, ...recentlyCalledHistoryRef.current.filter(t => t.token !== token.token)].slice(0, 3);
          });
          
          if (!isFirstLoad) {
            handleNewCall(newCalledTokens);
          }
          forceTick((v) => v + 1);
        }
        
        if (isFirstLoad) {
          if (data.nowCalling.length > 0) {
            data.nowCalling.forEach(token => {
              recentlyCalledHistoryRef.current = [token, ...recentlyCalledHistoryRef.current.filter(t => t.token !== token.token)].slice(0, 3);
            });
          }
          isFirstLoad = false;
        }
        
        setSnapshot(data);
      } catch {
      }
    };
    return () => {
      es.close();
    };
  }, []);

  useEffect(() => {
    try {
      const persisted = localStorage.getItem('display.soundMode');
      if (persisted && ['chime', 'arabic', 'both'].includes(persisted)) {
        setSoundMode(persisted as 'chime' | 'arabic' | 'both');
      }
    } catch {}
  }, []);

  useEffect(() => {
    soundModeRef.current = soundMode;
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

  const zones = useMemo(() => {
    const set = new Set<string>([
      ...Object.keys(snapshot.waitingByZone || {}),
      ...Object.keys(snapshot.nextUpByZone || {}),
    ]);
    return Array.from(set.values()).sort();
  }, [snapshot]);

  const nextUpOverall = useMemo(() => {
    const tokens: string[] = [];
    zones.forEach((z) => {
      const next = snapshot.nextUpByZone[z] || [];
      tokens.push(...next.slice(0, 1));
    });
    return tokens.slice(0, 3);
  }, [snapshot, zones]);

  function handleNewCall(calledTokens: DisplayToken[]) {
    const mode = soundModeRef.current;
    if (mode === 'chime' || mode === 'both') {
      playChime();
    }
    if (mode === 'arabic' || mode === 'both') {
      calledTokens.forEach(token => speakArabic(token));
    }
  }

  function manualReplay(token: DisplayToken) {
    const mode = soundModeRef.current;
    if (mode === 'chime' || mode === 'both') {
      playChime();
    }
    if (mode === 'arabic' || mode === 'both') {
      speakArabic(token);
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
      
      const formattedToken = formatToken(token.token);
      const zoneName = token.zoneNameAr || token.zoneName || '';
      const roomCode = token.roomCodeAr || token.roomCode || '';
      const callCount = token.callCount || 1;
      const isUrgent = token.ctasLevel === 1 || token.ctasLevel === 2;
      
      // Skip announcement for Triage zone calls (patients are being called FOR triage, not TO a destination)
      if (zoneName === 'Triage' || zoneName === 'فرز' || zoneName.toLowerCase().includes('triage')) {
        return;
      }
      
      let text = '';
      
      if (callCount === 1) {
        text = `المريض رقم ${formattedToken}، توجه إلى ${zoneName}${roomCode ? ` غرفة ${roomCode}` : ''}`;
      } else {
        text = `المريض رقم ${formattedToken}، يرجى التوجه فوراً إلى ${zoneName}${roomCode ? ` غرفة ${roomCode}` : ''}`;
      }
      
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'ar-SA';
      
      let baseRate = systemSettings?.speechRate ?? 0.85;
      let baseVolume = systemSettings?.speechVolume ?? 1.0;
      
      if (isUrgent) {
        baseRate = Math.min(baseRate * 1.1, 1.5);
        baseVolume = Math.min(baseVolume * 1.1, 1.0);
      }
      
      utterance.rate = baseRate;
      utterance.pitch = systemSettings?.speechPitch ?? 1.0;
      utterance.volume = baseVolume;
      
      const voices = speechSynthesis.getVoices();
      
      let selectedVoice = null;
      if (systemSettings?.arabicVoiceName) {
        selectedVoice = voices.find(v => v.name === systemSettings.arabicVoiceName);
      }
      
      if (!selectedVoice) {
        selectedVoice = voices.find(v => v.lang.startsWith('ar'));
      }
      
      if (selectedVoice) {
        utterance.voice = selectedVoice;
      }
      
      speechSynthesis.speak(utterance);
    } catch {
    }
  }

  function isRecentlyCalled(token: string): boolean {
    const ts = recentCalledTsRef.current[token];
    if (!ts) return false;
    return Date.now() - ts < 8000;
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
          text: 'text-red-100',
        };
      case 2:
        return {
          bg: 'bg-orange-600',
          bgMuted: 'bg-orange-900/40',
          border: 'border-orange-600/50',
          ring: 'ring-orange-400',
          badge: 'bg-orange-700',
          text: 'text-orange-100',
        };
      case 3:
        return {
          bg: 'bg-yellow-600',
          bgMuted: 'bg-yellow-900/40',
          border: 'border-yellow-600/50',
          ring: 'ring-yellow-400',
          badge: 'bg-yellow-700',
          text: 'text-yellow-100',
        };
      case 4:
        return {
          bg: 'bg-green-600',
          bgMuted: 'bg-green-900/40',
          border: 'border-green-600/50',
          ring: 'ring-green-400',
          badge: 'bg-green-700',
          text: 'text-green-100',
        };
      case 5:
        return {
          bg: 'bg-blue-600',
          bgMuted: 'bg-blue-900/40',
          border: 'border-blue-600/50',
          ring: 'ring-blue-400',
          badge: 'bg-blue-700',
          text: 'text-blue-100',
        };
      default:
        return {
          bg: 'bg-gray-600',
          bgMuted: 'bg-gray-800/60',
          border: 'border-gray-700',
          ring: 'ring-gray-400',
          badge: 'bg-gray-700',
          text: 'text-gray-100',
        };
    }
  }

  const totalWaiting = snapshot.waitingForTriage.length;
  const totalCalling = snapshot.nowCalling.length;

  const waitingTimeEstimates = useMemo(() => {
    const AVG_TIME_PER_PATIENT = 3;
    const estimates: { zone: string; count: number; minutes: number }[] = [];
    
    const triageCount = snapshot.waitingForTriage.length;
    if (triageCount > 0) {
      estimates.push({
        zone: 'Triage',
        count: triageCount,
        minutes: triageCount * AVG_TIME_PER_PATIENT,
      });
    }
    
    const fastTrackCount = snapshot.waitingByZone['Fast Track']?.length || 0;
    if (fastTrackCount > 0) {
      estimates.push({
        zone: 'Fast Track',
        count: fastTrackCount,
        minutes: fastTrackCount * AVG_TIME_PER_PATIENT,
      });
    }
    
    const clinicCount = snapshot.waitingByZone['Clinic']?.length || 0;
    if (clinicCount > 0) {
      estimates.push({
        zone: 'Clinic',
        count: clinicCount,
        minutes: clinicCount * AVG_TIME_PER_PATIENT,
      });
    }
    
    return estimates;
  }, [snapshot]);

  return (
    <Layout title="📺 Display Board">
      <div className="bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 text-white rounded-lg -m-8 min-h-screen">
        {/* Header */}
        <header className="p-6 border-b-2 border-gray-700 flex justify-between items-center bg-gray-900/50 backdrop-blur">
          <div>
            <h1 className="text-3xl font-bold mb-1">
              {systemSettings?.hospitalName || 'Emergency Department'}
            </h1>
            <p className="text-gray-400 text-sm">Queue Display Board</p>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 px-3 py-1.5 bg-gray-800 rounded-lg">
              <div className={`w-2.5 h-2.5 rounded-full ${connected ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`}></div>
              <span className="text-xs font-medium">{connected ? 'Live' : 'Disconnected'}</span>
            </div>
            <div className="text-gray-300 font-mono text-xl font-bold">{clock}</div>
            <select
              value={soundMode}
              onChange={(e) => setSoundMode(e.target.value as 'chime' | 'arabic' | 'both')}
              className="px-3 py-1.5 bg-gray-800 border border-gray-600 rounded-lg text-white font-medium text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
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

        {/* Waiting Time Estimates Banner */}
        {waitingTimeEstimates.length > 0 && (
          <div className="px-6 pt-6">
            <div className="bg-gradient-to-r from-purple-900/60 via-blue-900/60 to-green-900/60 rounded-xl p-6 border-2 border-purple-600/40 shadow-lg">
              <div className="flex items-center justify-center gap-8 flex-wrap">
                <div className="text-2xl font-bold text-purple-200">⏱️ Estimated Wait Times</div>
                {waitingTimeEstimates.map((est, idx) => (
                  <div key={est.zone} className="flex items-center gap-4 px-6 py-3 bg-gray-900/50 rounded-lg border border-gray-700">
                    <div>
                      <div className="text-sm text-gray-400 font-medium">{est.zone}</div>
                      <div className="text-3xl font-black text-white">{est.count} {est.count === 1 ? 'patient' : 'patients'}</div>
                    </div>
                    <div className="h-12 w-px bg-gray-600"></div>
                    <div>
                      <div className="text-sm text-gray-400">Est. Wait</div>
                      <div className="text-3xl font-black text-green-400">~{est.minutes} min</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
        
        <main className="p-6">
          <div className="grid grid-cols-1 xl:grid-cols-4 gap-6">
            {/* Left: NOW CALLING - Takes 3 columns */}
            <section className="xl:col-span-3">
              <div className="bg-gradient-to-br from-blue-900/50 to-blue-800/40 rounded-2xl p-8 border-2 border-blue-600/50 shadow-2xl">
                <div className="flex justify-between items-center mb-8">
                  <h2 className="text-5xl font-bold tracking-wide">NOW CALLING</h2>
                  <span className="text-2xl font-bold bg-blue-600 px-4 py-2 rounded-full">{totalCalling}</span>
                </div>
{(() => {
                  const lastCalled = snapshot.nowCalling[snapshot.nowCalling.length - 1];
                  if (!lastCalled) {
                    return <div className="text-gray-500 text-3xl text-center py-16">No active calls</div>;
                  }
                  const ctasColors = getCtasColors(lastCalled.ctasLevel);
                  const isRecent = isRecentlyCalled(lastCalled.token);
                  return (
                    <div className="max-w-4xl mx-auto">
                      <div
                        className={`relative flex flex-col gap-6 p-12 rounded-3xl transition-all duration-300 border-4 ${
                          isRecent
                            ? `${ctasColors.bg} ring-4 ${ctasColors.ring} shadow-2xl`
                            : `${ctasColors.bgMuted} ${ctasColors.border}`
                        }`}
                        style={isRecent ? { animation: 'pulse 1.5s cubic-bezier(0.4, 0, 0.6, 1) 3' } : {}}
                      >
                        <div className="flex items-start justify-between">
                          <div className={`text-9xl font-black tracking-wider ${ctasColors.text}`}>
                            {formatToken(lastCalled.token)}
                          </div>
                          {lastCalled.ctasLevel && (
                            <div className={`${ctasColors.badge} text-white text-2xl font-bold px-6 py-3 rounded-xl shadow-lg`}>
                              CTAS {lastCalled.ctasLevel}
                            </div>
                          )}
                        </div>
                        <div className="border-t-2 border-white/20 pt-6">
                          <div className="text-sm text-gray-300 uppercase tracking-wider mb-3 font-semibold">Destination</div>
                          <div className="text-5xl font-bold leading-tight">
                            {lastCalled.zoneName ?? '—'}
                            {lastCalled.zoneNameAr && (
                              <span className="block text-4xl text-gray-200 font-semibold mt-3 leading-relaxed" dir="rtl" style={{ fontFamily: 'Arial, sans-serif' }}>
                                {lastCalled.zoneNameAr}
                              </span>
                            )}
                          </div>
                          {(lastCalled.roomCode || lastCalled.roomCodeAr) && (
                            <div className="text-3xl font-semibold text-blue-200 mt-4">
                              {lastCalled.roomCode && `Room ${lastCalled.roomCode}`}
                              {lastCalled.roomCodeAr && (
                                <span className="block text-2xl mt-2 leading-relaxed" dir="rtl" style={{ fontFamily: 'Arial, sans-serif' }}>
                                  غرفة {lastCalled.roomCodeAr}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                        <button
                          onClick={() => manualReplay(lastCalled)}
                          className="absolute top-4 right-4 p-3 bg-white/10 hover:bg-white/20 rounded-lg transition-colors"
                          title="Replay announcement"
                        >
                          <span className="text-2xl">🔊</span>
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </section>

            {/* Right: Narrow Sidebar - Takes 1 column */}
            <aside className="xl:col-span-1 space-y-4">
              {/* Waiting for Triage */}
              <div className="bg-gradient-to-br from-purple-900/40 to-purple-800/30 rounded-xl p-4 border-2 border-purple-700/40 shadow-lg">
                <div className="flex justify-between items-center mb-3">
                  <h3 className="text-lg font-bold text-purple-300">Waiting Triage</h3>
                  <span className="text-sm font-bold bg-purple-600 px-3 py-1 rounded-full">{totalWaiting}</span>
                </div>
                <div className="space-y-2">
                  {snapshot.waitingForTriage.length > 0 && (
                    <div className="bg-purple-600 rounded-lg p-3 shadow-md">
                      <div className="text-xs text-purple-200 mb-1">Next</div>
                      <div className="text-3xl font-black text-center text-white tracking-wider">
                        {formatToken(snapshot.waitingForTriage[0])}
                      </div>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-1.5">
                    {snapshot.waitingForTriage.slice(1, 13).map((t) => (
                      <div key={t} className="bg-gray-700 rounded px-2 py-1 text-sm font-bold">
                        {formatToken(t)}
                      </div>
                    ))}
                  </div>
                  {snapshot.waitingForTriage.length === 0 && (
                    <div className="text-gray-500 text-sm text-center py-4">No tokens</div>
                  )}
                </div>
              </div>

              {/* Recently Called */}
              <div className="bg-gradient-to-br from-blue-900/40 to-blue-800/30 rounded-xl p-4 border-2 border-blue-700/40 shadow-lg">
                <h3 className="text-lg font-bold text-blue-300 mb-3">Recently Called</h3>
                <div className="space-y-2">
                  {recentlyCalledHistoryRef.current.map((token, idx) => (
                    <div
                      key={token.token + idx}
                      className="bg-blue-800/50 rounded-lg p-3 border border-blue-600/30"
                    >
                      <div className="text-2xl font-black text-white">{formatToken(token.token)}</div>
                      <div className="text-xs text-blue-200 mt-1">
                        {token.zoneName && `→ ${token.zoneName}`}
                        {token.roomCode && ` ${token.roomCode}`}
                      </div>
                    </div>
                  ))}
                  {recentlyCalledHistoryRef.current.length === 0 && (
                    <div className="text-gray-500 text-sm text-center py-4">No history</div>
                  )}
                </div>
              </div>

              {/* Next Up */}
              <div className="bg-gradient-to-br from-green-900/40 to-green-800/30 rounded-xl p-4 border-2 border-green-700/40 shadow-lg">
                <h3 className="text-lg font-bold text-green-300 mb-3">Next Up</h3>
                <div className="space-y-2">
                  {nextUpOverall.map((t, idx) => (
                    <div
                      key={t + idx}
                      className="bg-gradient-to-br from-green-600 to-green-700 rounded-lg p-3 shadow-md border border-green-500/50"
                    >
                      <div className="text-3xl font-black text-center text-white tracking-wider">{formatToken(t)}</div>
                    </div>
                  ))}
                  {nextUpOverall.length === 0 && (
                    <div className="text-gray-500 text-sm text-center py-4">None ready</div>
                  )}
                </div>
              </div>
            </aside>
          </div>
        </main>
      </div>
    </Layout>
  );
}

function TokenCompact({ value }: { value: string }) {
  return (
    <div className="bg-gradient-to-br from-gray-700 to-gray-800 rounded-lg px-3 py-1.5 text-lg font-bold tracking-wide shadow-md">
      {formatToken(value)}
    </div>
  );
}
