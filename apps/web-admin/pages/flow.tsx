import { useEffect, useMemo, useState, useCallback } from 'react';
import { Layout, Card, Button, Select, Badge, Loading, ErrorMessage } from '../components';
import { useQueueStream } from '../hooks/useQueueStream';

type Zone = { id: string; name: string };
type Room = { id: string; code: string; zoneId: string };
type QueueEntry = any;
type Ticket = any;

export default function FlowBoard() {
  const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
  const [zones, setZones] = useState<Zone[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [selectedZone, setSelectedZone] = useState<string>('');
  const [queue, setQueue] = useState<Array<{ queueEntry: QueueEntry; ticket: Ticket }>>([]);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [selectedRoom, setSelectedRoom] = useState<string>('');
  const [transferTo, setTransferTo] = useState<Record<string, string>>({});
  const [processing, setProcessing] = useState<string>('');
  const [loading, setLoading] = useState(true);
  
  const { data: queueData, isConnected, lastUpdated } = useQueueStream();

  const fetchQueue = useCallback(async () => {
    if (!selectedZone) return;
    try {
      const data = await fetch(`${apiBase}/queues/${selectedZone}`).then((r) => r.json());
      setQueue(data?.queue || []);
    } catch (err) {
      console.error('Failed to fetch queue:', err);
    }
  }, [apiBase, selectedZone]);

  useEffect(() => {
    Promise.all([
      fetch(`${apiBase}/zones`).then((r) => r.json()),
      fetch(`${apiBase}/rooms`).then((r) => r.json()),
    ]).then(([z, r]) => {
      setZones(z);
      setRooms(r);
      if (z.length > 0) setSelectedZone(z[0].id);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [apiBase]);

  useEffect(() => {
    fetchQueue();
  }, [selectedZone, fetchQueue]);

  useEffect(() => {
    if (queueData) {
      fetchQueue();
    }
  }, [queueData, fetchQueue]);

  const zoneRooms = useMemo(() => rooms.filter((r) => r.zoneId === selectedZone), [rooms, selectedZone]);

  async function callNext(roomCode?: string) {
    setProcessing('call-next');
    setError('');
    try {
      const url = new URL(`${apiBase}/queues/${selectedZone}/call-next`);
      if (roomCode) url.searchParams.set('roomCode', roomCode);
      const res = await fetch(url, { method: 'POST' });
      
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || res.statusText);
      }
      
      setStatus('✅ Patient called');
      setTimeout(() => setStatus(''), 3000);
    } catch (err: any) {
      setError(err.message || 'Call failed');
    } finally {
      setProcessing('');
    }
  }

  async function boostAndCall(ticketId: string) {
    setProcessing(ticketId);
    setError('');
    try {
      const res1 = await fetch(`${apiBase}/tickets/${ticketId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ manualPriorityBoost: 50 }),
      });
      
      if (!res1.ok) {
        const err = await res1.json().catch(() => ({}));
        throw new Error(err.error || res1.statusText);
      }
      
      await callNext(selectedRoom || undefined);
    } catch (err: any) {
      setError(err.message || 'Operation failed');
    } finally {
      setProcessing('');
    }
  }

  async function doTransfer(ticketId: string, toZoneId?: string) {
    const target = toZoneId || transferTo[ticketId];
    if (!target) {
      setError('Please select a transfer zone');
      return;
    }
    
    setProcessing(ticketId);
    setError('');
    try {
      const res = await fetch(`${apiBase}/tickets/${ticketId}/transfer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ toZoneId: target }),
      });
      
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || res.statusText);
      }
      
      setStatus('✅ Patient transferred');
      setTimeout(() => setStatus(''), 3000);
    } catch (err: any) {
      setError(err.message || 'Transfer failed');
    } finally {
      setProcessing('');
    }
  }

  async function markComplete(ticketId: string) {
    setProcessing(ticketId);
    setError('');
    try {
      const res = await fetch(`${apiBase}/tickets/${ticketId}/complete`, { method: 'POST' });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || res.statusText);
      }
      setStatus('✅ Patient marked complete');
      setTimeout(() => setStatus(''), 3000);
    } catch (err: any) {
      setError(err.message || 'Operation failed');
    } finally {
      setProcessing('');
    }
  }

  async function markNoShow(ticketId: string) {
    setProcessing(ticketId);
    setError('');
    try {
      const res = await fetch(`${apiBase}/tickets/${ticketId}/noshow`, { method: 'POST' });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || res.statusText);
      }
      setStatus('⚠️ No-show recorded');
      setTimeout(() => setStatus(''), 3000);
    } catch (err: any) {
      setError(err.message || 'Operation failed');
    } finally {
      setProcessing('');
    }
  }

  const getCtasVariant = (ctas?: number): 'ctas1' | 'ctas2' | 'ctas3' | 'ctas4' | 'ctas5' | 'default' => {
    if (!ctas || ctas < 1 || ctas > 5) return 'default';
    return `ctas${ctas}` as any;
  };

  if (loading) {
    return (
      <Layout title="Flow Board">
        <Loading message="Loading flow board..." />
      </Layout>
    );
  }

  return (
    <Layout title="Flow Board">
      <div className="space-y-6">
        <Card>
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1">
              <Select
                label="Select Zone"
                value={selectedZone}
                onChange={(e) => setSelectedZone(e.target.value)}
                options={zones.map((z) => ({ value: z.id, label: z.name }))}
              />
            </div>
            <div className="flex-1">
              <Select
                label="Select Room (Optional)"
                value={selectedRoom}
                onChange={(e) => setSelectedRoom(e.target.value)}
                options={[
                  { value: '', label: 'No specific room' },
                  ...zoneRooms.map((r) => ({ value: r.code, label: r.code })),
                ]}
              />
            </div>
            <div className="flex items-end">
              <Button
                onClick={() => callNext(selectedRoom || undefined)}
                loading={processing === 'call-next'}
                disabled={queue.length === 0}
              >
                📞 Call Next
              </Button>
            </div>
          </div>
        </Card>

        {status && (
          <div className="p-4 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-lg">
            <p className="text-green-800 dark:text-green-200">{status}</p>
          </div>
        )}

        {error && <ErrorMessage message={error} onRetry={() => setError('')} />}

        <Card title={`Queue for ${zones.find(z => z.id === selectedZone)?.name || 'Selected Zone'}`}>
          <div className="mb-4 flex items-center justify-between">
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
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
              <thead className="bg-gray-50 dark:bg-gray-700/50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                    Token
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                    CTAS
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                    Waiting Since
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                    Priority Score
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                {queue.map((row, idx) => (
                  <tr key={idx} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className="font-semibold text-gray-900 dark:text-white">
                        {row.ticket?.token}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      {row.ticket?.ctasLevel ? (
                        <Badge variant={getCtasVariant(row.ticket.ctasLevel)}>
                          CTAS {row.ticket.ctasLevel}
                        </Badge>
                      ) : (
                        <span className="text-gray-400">—</span>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600 dark:text-gray-400">
                      {new Date(row.queueEntry?.createdAt).toLocaleTimeString()}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-primary-100 text-primary-800 dark:bg-primary-900 dark:text-primary-200">
                        {row.queueEntry?.priorityScore ?? '—'}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          onClick={() => boostAndCall(row.ticket?.id)}
                          loading={processing === row.ticket?.id}
                        >
                          Call This
                        </Button>
                        <div className="flex items-center gap-1">
                          <select
                            value={transferTo[row.ticket?.id] ?? ''}
                            onChange={(e) => setTransferTo((m) => ({ ...m, [row.ticket?.id]: e.target.value }))}
                            className="text-sm px-2 py-1 border border-gray-300 dark:border-gray-600 rounded-md dark:bg-gray-700 dark:text-white"
                          >
                            <option value="">Transfer to...</option>
                            {zones.map((z) => (
                              <option key={z.id} value={z.id}>{z.name}</option>
                            ))}
                          </select>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => doTransfer(row.ticket?.id)}
                            disabled={!transferTo[row.ticket?.id]}
                          >
                            Go
                          </Button>
                        </div>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => markComplete(row.ticket?.id)}
                        >
                          Complete
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => markNoShow(row.ticket?.id)}
                        >
                          No-show
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
                {queue.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-6 py-12 text-center text-gray-500 dark:text-gray-400">
                      <div className="flex flex-col items-center">
                        <span className="text-4xl mb-2">📋</span>
                        <p>No patients waiting in this zone</p>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </Layout>
  );
}
