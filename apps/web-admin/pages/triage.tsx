import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { Layout, Card, Button, Select, Badge, Loading, ErrorMessage, SearchBar, Checkbox, BulkActionsToolbar } from '../components';
import { useQueueStream } from '../hooks/useQueueStream';
import type { SearchBarRef } from '../components/ui/SearchBar';
import { voiceAnnouncementManager, type AnnouncementLanguage } from '../utils/voiceAnnouncement';
import type { AnnouncementContext } from '../utils/smartAnnouncement';

type Zone = { id: string; name: string };
type Ticket = { id: string; token: string; status: string; mrn?: string; name?: string; ctasLevel?: number };

const CTAS_OPTIONS = [
  { value: '', label: 'Select CTAS' },
  { value: '1', label: 'CTAS 1 - Resuscitation' },
  { value: '2', label: 'CTAS 2 - Emergent' },
  { value: '3', label: 'CTAS 3 - Urgent' },
  { value: '4', label: 'CTAS 4 - Less Urgent' },
  { value: '5', label: 'CTAS 5 - Non-Urgent' },
];

function formatToken(token?: string | null): string {
  if (!token) return '';
  return token.startsWith('-') ? token.substring(1) : token;
}

export default function Triage() {
  const [zones, setZones] = useState<Zone[]>([]);
  const [pretriage, setPretriage] = useState<Ticket[]>([]);
  const [calledPatients, setCalledPatients] = useState<Ticket[]>([]);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
  const [ctasById, setCtasById] = useState<Record<string, number>>({});
  const [zoneById, setZoneById] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState<boolean>(true);
  const [processing, setProcessing] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkCtas, setBulkCtas] = useState<number | null>(null);
  const [bulkZone, setBulkZone] = useState<string | null>(null);
  const searchBarRef = useRef<SearchBarRef>(null);
  const [rooms, setRooms] = useState<Array<{id: string; code: string; zoneId: string}>>([]);
  const [selectedCallNextZone, setSelectedCallNextZone] = useState<string>('');
  const [selectedCallNextRoom, setSelectedCallNextRoom] = useState<string>('');
  const [systemSettings, setSystemSettings] = useState<any>(null);
  
  const { data: queueData, isConnected, lastUpdated } = useQueueStream();

  const filteredPretriage = useMemo(() => {
    if (!searchQuery.trim()) return pretriage;
    
    const query = searchQuery.toLowerCase();
    return pretriage.filter((t) => {
      return (
        t.token.toLowerCase().includes(query) ||
        t.mrn?.toLowerCase().includes(query) ||
        t.name?.toLowerCase().includes(query)
      );
    });
  }, [pretriage, searchQuery]);

  const fetchPretriageQueue = useCallback(async () => {
    try {
      // Use cached zones state if available, otherwise fetch
      let allZones = zones;
      if (allZones.length === 0) {
        allZones = await fetch(`${apiBase}/zones`).then((r) => r.json());
      }
      
      const triageZone = allZones.find((z: Zone) => z.name === 'Triage');
      
      if (!triageZone) {
        console.error('Triage zone not found');
        setError('Triage zone not configured. Please create a Triage zone in Settings.');
        setPretriage([]);
        setCalledPatients([]);
        setLoading(false);
        return;
      }
      
      // Fetch the Triage queue
      const queueData = await fetch(`${apiBase}/queues/${triageZone.id}`).then((r) => r.json());
      
      // Extract waiting and called tickets
      const waitingTickets = (queueData?.queue || []).map((item: any) => item.ticket);
      const calledTickets = (queueData?.calledPatients || []).map((item: any) => item.ticket);
      
      setPretriage(waitingTickets);
      setCalledPatients(calledTickets);
      setLoading(false);
    } catch (err) {
      console.error('Failed to fetch pretriage queue:', err);
      setError('Failed to load triage queue. Please refresh the page.');
      setLoading(false);
    }
  }, [apiBase, zones]);

  useEffect(() => {
    fetch(`${apiBase}/zones`).then((r) => r.json()).then((zonesData) => {
      setZones(zonesData);
      const triageZone = zonesData.find((z: Zone) => z.name === 'Triage');
      if (triageZone) {
        setSelectedCallNextZone(triageZone.id);
      }
    }).catch(() => {});
    fetch(`${apiBase}/rooms`).then((r) => r.json()).then(setRooms).catch(() => {});
    fetch(`${apiBase}/settings/system`).then((r) => r.json()).then(setSystemSettings).catch(() => {});
    fetchPretriageQueue();
  }, [apiBase, fetchPretriageQueue]);

  useEffect(() => {
    if (queueData) {
      fetchPretriageQueue();
    }
  }, [queueData, fetchPretriageQueue]);

  useEffect(() => {
    const validIds = new Set(pretriage.map(t => t.id));
    const currentSelection = Array.from(selectedIds);
    const staleIds = currentSelection.filter(id => !validIds.has(id));
    if (staleIds.length > 0) {
      setSelectedIds(new Set(currentSelection.filter(id => validIds.has(id))));
    }
  }, [pretriage]);

  function suggestZoneIdForCtas(ctas?: number): string | undefined {
    if (!ctas) return undefined;
    const byName = (n: string) => zones.find((z) => z.name.toLowerCase().includes(n))?.id;
    if (ctas === 1) return byName('resuscitation') || byName('resus') || byName('acute');
    if (ctas === 2) return byName('acute') || byName('resuscitation') || byName('resus');
    if (ctas === 3) return byName('acute');
    if (ctas === 4 || ctas === 5) return byName('fast track') || byName('rapid');
    return undefined;
  }

  function onSelectCtas(ticketId: string, ctas: number) {
    setCtasById((m) => ({ ...m, [ticketId]: ctas }));
    if (!zoneById[ticketId]) {
      const suggested = suggestZoneIdForCtas(ctas);
      if (suggested) setZoneById((m) => ({ ...m, [ticketId]: suggested }));
    }
  }

  async function triageTicket(id: string) {
    const ctasLevel = ctasById[id];
    const destZoneId = zoneById[id] || zones[0]?.id;
    
    if (!ctasLevel || ctasLevel < 1 || ctasLevel > 5) {
      setError('Please select a CTAS level (1-5)');
      return;
    }
    if (!destZoneId) {
      setError('Please select a destination zone');
      return;
    }
    
    setProcessing(id);
    setError('');
    
    try {
      const zone = zones.find((z) => z.id === destZoneId) || zones[0];
      const res = await fetch(`${apiBase}/tickets/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ctasLevel, destinationZoneId: zone.id }),
      });
      
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || res.statusText);
      }
      
      setStatus('✅ Patient triaged successfully');
      setTimeout(() => setStatus(''), 3000);
      fetchPretriageQueue();
    } catch (err: any) {
      setError(err.message || 'Triage failed');
    } finally {
      setProcessing('');
    }
  }

  async function handleRecall(ticketId: string) {
    setProcessing(`recall-${ticketId}`);
    setError('');
    
    try {
      const res = await fetch(`${apiBase}/calls/${ticketId}/recall`, {
        method: 'POST',
      });
      
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || res.statusText);
      }

      const result = await res.json();
      const recalledTicket = result.recalled;
      
      // Make voice announcement if enabled
      if (systemSettings?.enableStaffAnnouncements && systemSettings?.enableAnnouncements && recalledTicket) {
        const triageZone = zones.find((z) => z.name === 'Triage');
        
        const context: AnnouncementContext = {
          token: recalledTicket.token,
          zoneName: triageZone?.name || 'Triage',
          ctasLevel: recalledTicket.ctasLevel,
          callCount: 2, // This is a recall
          hospitalName: systemSettings.hospitalName
        };

        const language = (systemSettings.announcementLanguage || 'BOTH') as AnnouncementLanguage;
        
        voiceAnnouncementManager.announce(context, {
          language,
          delay: systemSettings.announcementDelay ?? 500,
          enableAnnouncements: true,
          voiceSettings: {
            arabicVoiceName: systemSettings.arabicVoiceName,
            englishVoiceName: systemSettings.englishVoiceName,
            speechRate: systemSettings.speechRate ?? 0.85,
            speechPitch: systemSettings.speechPitch ?? 1.0,
            speechVolume: systemSettings.speechVolume ?? 1.0
          }
        });
      }
      
      setStatus('📞 Patient recalled');
      setTimeout(() => setStatus(''), 3000);
      fetchPretriageQueue();
    } catch (err: any) {
      setError(err.message || 'Recall failed');
    } finally {
      setProcessing('');
    }
  }

  async function handleNoShow(ticketId: string) {
    if (!confirm('Mark this patient as No Show? This will remove them from the called list.')) {
      return;
    }

    setProcessing(`noshow-${ticketId}`);
    setError('');
    
    try {
      const res = await fetch(`${apiBase}/tickets/${ticketId}/noshow`, {
        method: 'POST',
      });
      
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || res.statusText);
      }
      
      setStatus('❌ Patient marked as No Show');
      setTimeout(() => setStatus(''), 3000);
      fetchPretriageQueue();
    } catch (err: any) {
      setError(err.message || 'No Show failed');
    } finally {
      setProcessing('');
    }
  }

  const getCtasVariant = (ctas: number): 'ctas1' | 'ctas2' | 'ctas3' | 'ctas4' | 'ctas5' => {
    return `ctas${ctas}` as any;
  };

  const handleSelectAll = () => {
    if (selectedIds.size === filteredPretriage.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredPretriage.map(t => t.id)));
    }
  };

  const handleSelectOne = (id: string) => {
    const newSelection = new Set(selectedIds);
    if (newSelection.has(id)) {
      newSelection.delete(id);
    } else {
      newSelection.add(id);
    }
    setSelectedIds(newSelection);
  };

  const handleBulkAssign = async () => {
    if (!bulkCtas || !bulkZone) {
      setError('Please select CTAS level and destination zone for bulk assignment');
      return;
    }

    setProcessing('bulk');
    setError('');

    try {
      const selectedTickets = Array.from(selectedIds);
      const zone = zones.find((z) => z.id === bulkZone);
      
      const results = await Promise.all(
        selectedTickets.map(async (id) => {
          const res = await fetch(`${apiBase}/tickets/${id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ctasLevel: bulkCtas, destinationZoneId: zone?.id }),
          });
          
          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || `Failed to triage ticket ${id}`);
          }
          
          return id;
        })
      );

      setStatus(`✅ ${results.length} patients triaged successfully`);
      setTimeout(() => setStatus(''), 3000);
      setSelectedIds(new Set());
      setBulkCtas(null);
      setBulkZone(null);
      await fetchPretriageQueue();
    } catch (err: any) {
      setError(err.message || 'Bulk triage failed');
    } finally {
      setProcessing('');
    }
  };

  async function callNext() {
    const targetZone = zones.find((z) => z.id === selectedCallNextZone);
    
    if (!targetZone) {
      setError('Please select a zone');
      return;
    }

    setProcessing('call-next');
    setError('');
    
    try {
      const body: any = {};
      if (selectedCallNextRoom) {
        body.roomId = selectedCallNextRoom;
      }
      
      const res = await fetch(`${apiBase}/queues/${targetZone.id}/call-next`, { 
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || res.statusText);
      }
      
      const result = await res.json();
      const calledTicket = result.called;
      
      // Make voice announcement if enabled
      if (systemSettings?.enableStaffAnnouncements && systemSettings?.enableAnnouncements && calledTicket) {
        const selectedRoomData = selectedCallNextRoom ? rooms.find(r => r.id === selectedCallNextRoom) : null;
        
        const context: AnnouncementContext = {
          token: calledTicket.token,
          zoneName: targetZone.name,
          roomCode: selectedRoomData?.code,
          ctasLevel: calledTicket.ctasLevel,
          callCount: 1,
          hospitalName: systemSettings.hospitalName
        };

        const language = (systemSettings.announcementLanguage || 'BOTH') as AnnouncementLanguage;
        
        voiceAnnouncementManager.announce(context, {
          language,
          delay: systemSettings.announcementDelay ?? 500,
          enableAnnouncements: true,
          voiceSettings: {
            arabicVoiceName: systemSettings.arabicVoiceName,
            englishVoiceName: systemSettings.englishVoiceName,
            speechRate: systemSettings.speechRate ?? 0.85,
            speechPitch: systemSettings.speechPitch ?? 1.0,
            speechVolume: systemSettings.speechVolume ?? 1.0
          }
        });
      }
      
      const roomText = selectedCallNextRoom ? ` to room ${rooms.find(r => r.id === selectedCallNextRoom)?.code || ''}` : '';
      setStatus(`✅ Patient called to ${targetZone.name}${roomText}`);
      setTimeout(() => setStatus(''), 3000);
      fetchPretriageQueue();
    } catch (err: any) {
      setError(err.message || 'Call failed');
    } finally {
      setProcessing('');
    }
  }

  const isAllSelected = filteredPretriage.length > 0 && selectedIds.size === filteredPretriage.length;
  const isSomeSelected = selectedIds.size > 0 && selectedIds.size < filteredPretriage.length;

  const triageRooms = useMemo(() => {
    return rooms.filter(r => r.zoneId === selectedCallNextZone);
  }, [rooms, selectedCallNextZone]);

  if (loading) {
    return (
      <Layout title="Triage" onSearchFocus={() => searchBarRef.current?.focus()}>
        <Loading message="Loading pretriage queue..." />
      </Layout>
    );
  }

  return (
    <Layout title="Triage" onSearchFocus={() => searchBarRef.current?.focus()}>
      <div className="mb-4 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`} />
            <span className="text-xs text-gray-600 dark:text-gray-400">
              {isConnected ? 'Live Updates' : 'Disconnected'}
            </span>
            {lastUpdated && (
              <span className="text-xs text-gray-500 dark:text-gray-500">
                • Updated {lastUpdated.toLocaleTimeString()}
              </span>
            )}
          </div>
        </div>
        
        <div className="flex items-end gap-3">
          <div className="flex-1">
            <Select
              label="Zone"
              value={selectedCallNextZone}
              onChange={(e) => {
                setSelectedCallNextZone(e.target.value);
                setSelectedCallNextRoom('');
              }}
              disabled={zones.length === 0}
              options={[
                { value: '', label: 'Select zone' },
                ...zones.filter(z => z.name === 'Triage').map(z => ({ value: z.id, label: z.name }))
              ]}
            />
          </div>
          
          <div className="flex-1">
            <Select
              label="Room (Optional)"
              value={selectedCallNextRoom}
              onChange={(e) => setSelectedCallNextRoom(e.target.value)}
              disabled={!selectedCallNextZone || triageRooms.length === 0}
              options={[
                { value: '', label: 'No specific room' },
                ...triageRooms.map(r => ({ value: r.id, label: r.code }))
              ]}
            />
          </div>
          
          <Button
            onClick={callNext}
            disabled={processing === 'call-next' || pretriage.length === 0 || !selectedCallNextZone}
            size="sm"
          >
            {processing === 'call-next' ? 'Calling...' : '📞 Call Next'}
          </Button>
        </div>
      </div>

      {status && (
        <div className="mb-4 p-4 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-lg">
          <p className="text-green-800 dark:text-green-200">{status}</p>
        </div>
      )}
      
      {error && (
        <div className="mb-4">
          <ErrorMessage message={error} onRetry={() => setError('')} />
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Waiting Queue - Left */}
        <Card>
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
              Waiting Queue ({pretriage.length})
            </h3>
          </div>
          <div className="space-y-2 max-h-[600px] overflow-y-auto">
            {pretriage.map((t) => (
              <div
                key={t.id}
                className="p-4 bg-gray-50 dark:bg-gray-700/50 rounded-lg border border-gray-200 dark:border-gray-600"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-bold text-xl text-gray-900 dark:text-white">{formatToken(t.token)}</span>
                    <div className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                      {t.mrn && <div>MRN: {t.mrn}</div>}
                      {t.name && <div>Name: {t.name}</div>}
                    </div>
                  </div>
                </div>
              </div>
            ))}
            {pretriage.length === 0 && (
              <div className="text-center py-12 text-gray-500 dark:text-gray-400">
                <span className="text-4xl mb-2 block">📋</span>
                <p>No patients waiting</p>
                <p className="text-sm mt-1">Upload patients via Registration</p>
              </div>
            )}
          </div>
        </Card>

        {/* Called Patients - Right */}
        <Card>
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
              Called for Triage ({calledPatients.length})
            </h3>
          </div>
          <div className="space-y-4 max-h-[600px] overflow-y-auto">
            {calledPatients.map((t) => (
              <div
                key={t.id}
                className="p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg border-2 border-blue-300 dark:border-blue-700"
              >
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <span className="font-bold text-xl text-gray-900 dark:text-white">{formatToken(t.token)}</span>
                    <div className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                      {t.mrn && <div>MRN: {t.mrn}</div>}
                      {t.name && <div>Name: {t.name}</div>}
                    </div>
                  </div>
                  <Badge variant="primary">Called</Badge>
                </div>
                
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                      CTAS Level
                    </label>
                    <div className="flex gap-1">
                      {[1, 2, 3, 4, 5].map((ctas) => (
                        <button
                          key={ctas}
                          onClick={() => onSelectCtas(t.id, ctas)}
                          className={`px-3 py-2 text-sm font-medium rounded ${
                            ctasById[t.id] === ctas
                              ? 'bg-primary-600 text-white'
                              : 'bg-gray-200 dark:bg-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-300 dark:hover:bg-gray-500'
                          }`}
                        >
                          {ctas}
                        </button>
                      ))}
                    </div>
                    {ctasById[t.id] && (
                      <div className="mt-2">
                        <Badge variant={getCtasVariant(ctasById[t.id])}>
                          CTAS {ctasById[t.id]}
                        </Badge>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                      Destination Zone
                    </label>
                    <select
                      value={zoneById[t.id] ?? ''}
                      onChange={(e) => setZoneById((m) => ({ ...m, [t.id]: e.target.value }))}
                      className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-primary-500 dark:bg-gray-700 dark:text-white text-sm"
                    >
                      <option value="">Select zone</option>
                      {zones.filter(z => z.name !== 'Triage').map((z) => (
                        <option key={z.id} value={z.id}>
                          {z.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex gap-2">
                    <Button
                      className="flex-1"
                      size="sm"
                      onClick={() => triageTicket(t.id)}
                      loading={processing === t.id}
                      disabled={!ctasById[t.id] || !zoneById[t.id] || processing === `recall-${t.id}` || processing === `noshow-${t.id}`}
                    >
                      Assign & Send to {zoneById[t.id] ? zones.find(z => z.id === zoneById[t.id])?.name : 'Zone'}
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => handleRecall(t.id)}
                      loading={processing === `recall-${t.id}`}
                      disabled={processing === t.id || processing === `noshow-${t.id}`}
                    >
                      📞 Recall
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => handleNoShow(t.id)}
                      loading={processing === `noshow-${t.id}`}
                      disabled={processing === t.id || processing === `recall-${t.id}`}
                    >
                      ❌ No Show
                    </Button>
                  </div>
                </div>
              </div>
            ))}
            {calledPatients.length === 0 && (
              <div className="text-center py-12 text-gray-500 dark:text-gray-400">
                <span className="text-4xl mb-2 block">📞</span>
                <p>No patients called yet</p>
                <p className="text-sm mt-1">Click &quot;Call Next&quot; to start triage</p>
              </div>
            )}
          </div>
        </Card>
      </div>
    </Layout>
  );
}
