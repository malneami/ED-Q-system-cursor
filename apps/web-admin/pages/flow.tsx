import { useEffect, useMemo, useState, useCallback } from 'react';
import { Layout, Card, Button, Select, Badge, Loading, ErrorMessage, Checkbox, BulkActionsToolbar, PriorityBoostModal } from '../components';
import { useQueueStream } from '../hooks/useQueueStream';
import { AncillaryOrder, AncillaryOrderType, AncillaryOrderStatus, Label } from '../../../packages/shared/src/types';
import { voiceAnnouncementManager, type AnnouncementLanguage } from '../utils/voiceAnnouncement';
import type { AnnouncementContext } from '../utils/smartAnnouncement';

type Zone = { id: string; name: string };
type Room = { id: string; code: string; zoneId: string };
type QueueEntry = any;
type Ticket = any;

const BOOST_AMOUNT = 100;

function formatToken(token?: string | null): string {
  if (!token) return '';
  return token.startsWith('-') ? token.substring(1) : token;
}

export default function FlowBoard() {
  const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
  const [zones, setZones] = useState<Zone[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [selectedZone, setSelectedZone] = useState<string>('');
  const [queue, setQueue] = useState<Array<{ queueEntry: QueueEntry; ticket: Ticket }>>([]);
  const [calledPatients, setCalledPatients] = useState<Array<{ queueEntry: QueueEntry; ticket: Ticket }>>([]);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [selectedRoom, setSelectedRoom] = useState<string>('');
  const [transferTo, setTransferTo] = useState<Record<string, string>>({});
  const [processing, setProcessing] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkTransferZone, setBulkTransferZone] = useState<string | null>(null);
  const [boostModalOpen, setBoostModalOpen] = useState(false);
  const [boostTargetTicket, setBoostTargetTicket] = useState<{ id: string; token: string } | null>(null);
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
  const [ancillaryOrders, setAncillaryOrders] = useState<Record<string, AncillaryOrder[]>>({});
  const [ticketLabels, setTicketLabels] = useState<Record<string, Label[]>>({});
  const [availableLabels, setAvailableLabels] = useState<Label[]>([]);
  const [systemSettings, setSystemSettings] = useState<any>(null);
  
  const { data: queueData, isConnected, lastUpdated } = useQueueStream();

  const fetchQueue = useCallback(async () => {
    if (!selectedZone) return;
    try {
      const data = await fetch(`${apiBase}/queues/${selectedZone}`).then((r) => r.json());
      setQueue(data?.queue || []);
      setCalledPatients(data?.calledPatients || []);
    } catch (err) {
      console.error('Failed to fetch queue:', err);
    }
  }, [apiBase, selectedZone]);

  useEffect(() => {
    Promise.all([
      fetch(`${apiBase}/zones`).then((r) => r.json()),
      fetch(`${apiBase}/rooms`).then((r) => r.json()),
      fetch(`${apiBase}/labels`).then((r) => r.json()).catch(() => []),
      fetch(`${apiBase}/settings/system`).then((r) => r.json()).catch(() => null),
    ]).then(([z, r, labels, settings]) => {
      setZones(z);
      setRooms(r);
      setAvailableLabels(labels);
      setSystemSettings(settings);
      if (z.length > 0) setSelectedZone(z[0].id);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [apiBase]);

  useEffect(() => {
    fetchQueue();
    setSelectedIds(new Set());
    setBulkTransferZone(null);
  }, [selectedZone, fetchQueue]);

  useEffect(() => {
    if (queueData) {
      fetchQueue();
    }
  }, [queueData, fetchQueue]);

  useEffect(() => {
    const validIds = new Set(queue.map(({ ticket }) => ticket?.id).filter(Boolean));
    const currentSelection = Array.from(selectedIds);
    const staleIds = currentSelection.filter(id => !validIds.has(id));
    if (staleIds.length > 0) {
      setSelectedIds(new Set(currentSelection.filter(id => validIds.has(id))));
    }
  }, [queue]);

  useEffect(() => {
    calledPatients.forEach((row) => {
      if (row.ticket?.id && !ticketLabels[row.ticket.id]) {
        fetchTicketLabels(row.ticket.id);
      }
    });
  }, [calledPatients]);

  const zoneRooms = useMemo(() => rooms.filter((r) => r.zoneId === selectedZone), [rooms, selectedZone]);

  async function callNext(roomCode?: string) {
    setProcessing('call-next');
    setError('');
    try {
      let path = `${apiBase}/queues/${selectedZone}/call-next`;
      if (roomCode) path += `?roomCode=${encodeURIComponent(roomCode)}`;
      const res = await fetch(path, { method: 'POST' });
      
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || res.statusText);
      }
      
      const result = await res.json();
      const calledTicket = result.called;
      
      // Make voice announcement if enabled
      if (systemSettings?.enableStaffAnnouncements && systemSettings?.enableAnnouncements && calledTicket) {
        const selectedZoneData = zones.find(z => z.id === selectedZone);
        const selectedRoomData = roomCode ? rooms.find(r => r.code === roomCode || r.id === roomCode) : null;
        
        const context: AnnouncementContext = {
          token: calledTicket.token,
          zoneName: selectedZoneData?.name,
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
      
      setStatus('✅ Patient called');
      setTimeout(() => setStatus(''), 3000);
      fetchQueue();
    } catch (err: any) {
      setError(err.message || 'Call failed');
    } finally {
      setProcessing('');
    }
  }

  const openBoostModal = (ticketId: string, ticketToken: string) => {
    setBoostTargetTicket({ id: ticketId, token: ticketToken });
    setBoostModalOpen(true);
  };

  const closeBoostModal = () => {
    setBoostModalOpen(false);
    setBoostTargetTicket(null);
  };

  const handleBoostConfirm = async (reason: string) => {
    if (!boostTargetTicket) return;

    try {
      const res = await fetch(`${apiBase}/tickets/${boostTargetTicket.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          manualPriorityBoost: BOOST_AMOUNT,
          manualPriorityBoostReason: reason
        }),
      });
      
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || res.statusText);
      }

      setStatus(`🔥 Priority boosted for ${boostTargetTicket.token}`);
      setTimeout(() => setStatus(''), 3000);
      closeBoostModal();
      fetchQueue();
    } catch (err: any) {
      setError(err.message || 'Boost failed');
      throw err;
    }
  };

  async function boostAndCall(ticketId: string) {
    setProcessing(ticketId);
    setError('');
    try {
      const res1 = await fetch(`${apiBase}/tickets/${ticketId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          manualPriorityBoost: BOOST_AMOUNT,
          manualPriorityBoostReason: 'Priority call requested'
        }),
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

  async function handleCtasChange(ticketId: string, newCtas: number) {
    setProcessing(`ctas-${ticketId}`);
    setError('');
    try {
      const res = await fetch(`${apiBase}/tickets/${ticketId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ctasLevel: newCtas }),
      });
      
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || res.statusText);
      }

      setStatus(`✅ CTAS updated to ${newCtas}`);
      setTimeout(() => setStatus(''), 3000);
      await fetchQueue();
    } catch (err: any) {
      setError(err.message || 'Failed to update CTAS');
    } finally {
      setProcessing('');
    }
  }

  const toggleRowExpansion = async (ticketId: string) => {
    const newExpanded = new Set(expandedRows);
    if (newExpanded.has(ticketId)) {
      newExpanded.delete(ticketId);
      setExpandedRows(newExpanded);
    } else {
      newExpanded.add(ticketId);
      setExpandedRows(newExpanded);
      
      if (!ancillaryOrders[ticketId]) {
        await fetchAncillaryOrders(ticketId);
      }
      if (!ticketLabels[ticketId]) {
        await fetchTicketLabels(ticketId);
      }
    }
  };

  const fetchAncillaryOrders = async (ticketId: string) => {
    try {
      const res = await fetch(`${apiBase}/tickets/${ticketId}/ancillary`);
      if (!res.ok) throw new Error('Failed to fetch ancillary orders');
      const orders = await res.json();
      setAncillaryOrders(prev => ({ ...prev, [ticketId]: orders }));
    } catch (err) {
      console.error('Error fetching ancillary orders:', err);
      setAncillaryOrders(prev => ({ ...prev, [ticketId]: [] }));
    }
  };

  const fetchTicketLabels = async (ticketId: string) => {
    try {
      const res = await fetch(`${apiBase}/tickets/${ticketId}/labels`);
      if (!res.ok) throw new Error('Failed to fetch labels');
      const labels = await res.json();
      setTicketLabels(prev => ({ ...prev, [ticketId]: labels }));
    } catch (err) {
      console.error('Error fetching labels:', err);
      setTicketLabels(prev => ({ ...prev, [ticketId]: [] }));
    }
  };

  const updateAncillaryOrder = async (ticketId: string, orderType: AncillaryOrderType, newStatus: AncillaryOrderStatus) => {
    const currentOrders = ancillaryOrders[ticketId] || [];
    const existingOrder = currentOrders.find(o => o.orderType === orderType);
    
    const optimisticOrders = existingOrder
      ? currentOrders.map(o => o.orderType === orderType ? { ...o, status: newStatus } : o)
      : [...currentOrders, { 
          id: `temp-${Date.now()}`, 
          ticketId, 
          orderType, 
          status: newStatus,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        }];
    
    setAncillaryOrders(prev => ({ ...prev, [ticketId]: optimisticOrders }));

    try {
      const res = await fetch(`${apiBase}/tickets/${ticketId}/ancillary`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orders: [{ orderType, status: newStatus }] }),
      });
      
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || res.statusText);
      }

      await fetchAncillaryOrders(ticketId);
      setStatus(`✅ ${orderType} status updated`);
      setTimeout(() => setStatus(''), 3000);
    } catch (err: any) {
      setError(err.message || 'Failed to update ancillary order');
      setAncillaryOrders(prev => ({ ...prev, [ticketId]: currentOrders }));
    }
  };

  const addLabel = async (ticketId: string, labelId: string) => {
    const label = availableLabels.find(l => l.id === labelId);
    if (!label) return;

    const currentLabels = ticketLabels[ticketId] || [];
    setTicketLabels(prev => ({ ...prev, [ticketId]: [...currentLabels, label] }));

    try {
      const res = await fetch(`${apiBase}/tickets/${ticketId}/labels`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ labelId }),
      });
      
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || res.statusText);
      }

      await fetchTicketLabels(ticketId);
      setStatus(`✅ Label added`);
      setTimeout(() => setStatus(''), 3000);
    } catch (err: any) {
      setError(err.message || 'Failed to add label');
      setTicketLabels(prev => ({ ...prev, [ticketId]: currentLabels }));
    }
  };

  const removeLabel = async (ticketId: string, labelId: string) => {
    const currentLabels = ticketLabels[ticketId] || [];
    setTicketLabels(prev => ({ ...prev, [ticketId]: currentLabels.filter(l => l.id !== labelId) }));

    try {
      const res = await fetch(`${apiBase}/tickets/${ticketId}/labels/${labelId}`, {
        method: 'DELETE',
      });
      
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || res.statusText);
      }

      setStatus(`✅ Label removed`);
      setTimeout(() => setStatus(''), 3000);
    } catch (err: any) {
      setError(err.message || 'Failed to remove label');
      setTicketLabels(prev => ({ ...prev, [ticketId]: currentLabels }));
    }
  };

  const handleSelectAll = () => {
    if (selectedIds.size === queue.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(queue.map(({ ticket }) => ticket.id)));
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

  const handleBulkTransfer = async () => {
    if (!bulkTransferZone) {
      setError('Please select a destination zone for bulk transfer');
      return;
    }

    setProcessing('bulk-transfer');
    setError('');

    try {
      const selectedTickets = Array.from(selectedIds);
      
      const results = await Promise.all(
        selectedTickets.map(async (ticketId) => {
          const res = await fetch(`${apiBase}/tickets/${ticketId}/transfer`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ toZoneId: bulkTransferZone }),
          });
          
          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || `Failed to transfer ticket ${ticketId}`);
          }
          
          return ticketId;
        })
      );

      setStatus(`✅ ${results.length} patients transferred successfully`);
      setTimeout(() => setStatus(''), 3000);
      setSelectedIds(new Set());
      setBulkTransferZone(null);
      await fetchQueue();
    } catch (err: any) {
      setError(err.message || 'Bulk transfer failed');
    } finally {
      setProcessing('');
    }
  };

  const handleBulkComplete = async () => {
    setProcessing('bulk-complete');
    setError('');

    try {
      const selectedTickets = Array.from(selectedIds);
      
      const results = await Promise.all(
        selectedTickets.map(async (ticketId) => {
          const res = await fetch(`${apiBase}/tickets/${ticketId}/complete`, { method: 'POST' });
          
          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || `Failed to complete ticket ${ticketId}`);
          }
          
          return ticketId;
        })
      );

      setStatus(`✅ ${results.length} patients marked complete`);
      setTimeout(() => setStatus(''), 3000);
      setSelectedIds(new Set());
      await fetchQueue();
    } catch (err: any) {
      setError(err.message || 'Bulk complete failed');
    } finally {
      setProcessing('');
    }
  };

  const isAllSelected = queue.length > 0 && selectedIds.size === queue.length;
  const isSomeSelected = selectedIds.size > 0 && selectedIds.size < queue.length;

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

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card title={`Waiting Queue (${queue.length})`} className="lg:col-span-2">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
              <thead className="bg-gray-50 dark:bg-gray-700/50">
                <tr>
                  <th className="px-6 py-3 text-left">
                    <Checkbox
                      checked={isAllSelected}
                      indeterminate={isSomeSelected}
                      onChange={handleSelectAll}
                      aria-label="Select all patients"
                    />
                  </th>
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
                  <tr key={idx} className={`transition-colors ${selectedIds.has(row.ticket?.id) ? 'bg-blue-50 dark:bg-blue-900/20' : 'hover:bg-gray-50 dark:hover:bg-gray-700/50'}`}>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <Checkbox
                        checked={selectedIds.has(row.ticket?.id)}
                        onChange={() => handleSelectOne(row.ticket?.id)}
                        aria-label={`Select patient ${row.ticket?.token}`}
                      />
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-gray-900 dark:text-white">
                          {formatToken(row.ticket?.token)}
                        </span>
                        {row.ticket?.manualPriorityBoost > 0 && (
                          <Badge variant="warning" className="text-xs">
                            🔥 Boosted
                          </Badge>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      {row.ticket?.ctasLevel ? (
                        <div className="flex items-center gap-2">
                          <select
                            value={row.ticket.ctasLevel}
                            onChange={(e) => handleCtasChange(row.ticket.id, Number(e.target.value))}
                            disabled={processing === `ctas-${row.ticket.id}`}
                            className="text-sm px-2 py-1 border border-gray-300 dark:border-gray-600 rounded-md dark:bg-gray-700 dark:text-white font-medium"
                            style={{ 
                              backgroundColor: row.ticket.ctasLevel === 1 ? '#fee2e2' :
                                              row.ticket.ctasLevel === 2 ? '#fef3c7' :
                                              row.ticket.ctasLevel === 3 ? '#dbeafe' :
                                              row.ticket.ctasLevel === 4 ? '#d1fae5' :
                                              row.ticket.ctasLevel === 5 ? '#e5e7eb' : 'transparent'
                            }}
                          >
                            <option value="1">CTAS 1</option>
                            <option value="2">CTAS 2</option>
                            <option value="3">CTAS 3</option>
                            <option value="4">CTAS 4</option>
                            <option value="5">CTAS 5</option>
                          </select>
                        </div>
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
                        {row.ticket?.manualPriorityBoost === 0 && (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => openBoostModal(row.ticket?.id, row.ticket?.token)}
                          >
                            🔥 Boost
                          </Button>
                        )}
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
                    <td colSpan={7} className="px-6 py-12 text-center text-gray-500 dark:text-gray-400">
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

        <Card title={`Called Patients (${calledPatients.length})`} className="lg:col-span-1">
          <div className="space-y-3">
            {calledPatients.map((row, idx) => (
              <div key={idx} className="p-4 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => toggleRowExpansion(row.ticket?.id)}
                      className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 transition-transform"
                      aria-label={`${expandedRows.has(row.ticket?.id) ? 'Collapse' : 'Expand'} details`}
                    >
                      {expandedRows.has(row.ticket?.id) ? '▼' : '▶'}
                    </button>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-lg font-bold text-gray-900 dark:text-white">{formatToken(row.ticket?.token)}</span>
                        {row.ticket?.manualPriorityBoost > 0 && (
                          <Badge variant="warning" className="text-xs">🔥</Badge>
                        )}
                      </div>
                      <div className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                        {row.ticket?.ctasLevel ? `CTAS ${row.ticket.ctasLevel}` : 'No CTAS'}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {(ticketLabels[row.ticket?.id] || []).map((label) => (
                      <span
                        key={label.id}
                        className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium"
                        style={label.color ? { backgroundColor: label.color + '33', color: label.color } : { backgroundColor: '#dbeafe', color: '#1e40af' }}
                      >
                        {label.name}
                      </span>
                    ))}
                    <Badge variant="primary">Called</Badge>
                  </div>
                </div>
                <div className="space-y-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => markComplete(row.ticket?.id)}
                    className="w-full"
                  >
                    ✓ Complete
                  </Button>
                  <div className="flex gap-2">
                    <select
                      value={transferTo[row.ticket?.id] ?? ''}
                      onChange={(e) => setTransferTo((m) => ({ ...m, [row.ticket?.id]: e.target.value }))}
                      className="flex-1 text-sm px-2 py-1 border border-gray-300 dark:border-gray-600 rounded-md dark:bg-gray-700 dark:text-white"
                    >
                      <option value="">Transfer...</option>
                      {zones.filter(z => z.id !== selectedZone).map((z) => (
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
                    variant="danger"
                    onClick={() => markNoShow(row.ticket?.id)}
                    className="w-full"
                  >
                    No-show
                  </Button>
                </div>

                {expandedRows.has(row.ticket?.id) && (
                  <div className="mt-4 pt-4 border-t border-blue-200 dark:border-blue-800 space-y-4">
                    <div className="grid grid-cols-1 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                          Lab Status
                        </label>
                        <select
                          value={ancillaryOrders[row.ticket?.id]?.find(o => o.orderType === 'LAB')?.status || 'NONE'}
                          onChange={(e) => updateAncillaryOrder(row.ticket?.id, 'LAB', e.target.value as AncillaryOrderStatus)}
                          className="w-full text-sm px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md dark:bg-gray-800 dark:text-white"
                        >
                          <option value="NONE">None</option>
                          <option value="ORDERED">Ordered</option>
                          <option value="PENDING">Pending</option>
                          <option value="COMPLETED">Completed</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                          Radiology Status
                        </label>
                        <select
                          value={ancillaryOrders[row.ticket?.id]?.find(o => o.orderType === 'RADIOLOGY')?.status || 'NONE'}
                          onChange={(e) => updateAncillaryOrder(row.ticket?.id, 'RADIOLOGY', e.target.value as AncillaryOrderStatus)}
                          className="w-full text-sm px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md dark:bg-gray-800 dark:text-white"
                        >
                          <option value="NONE">None</option>
                          <option value="ORDERED">Ordered</option>
                          <option value="PENDING">Pending</option>
                          <option value="COMPLETED">Completed</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                          Nebulization Status
                        </label>
                        <select
                          value={ancillaryOrders[row.ticket?.id]?.find(o => o.orderType === 'NEBULIZATION')?.status || 'NONE'}
                          onChange={(e) => updateAncillaryOrder(row.ticket?.id, 'NEBULIZATION', e.target.value as AncillaryOrderStatus)}
                          className="w-full text-sm px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md dark:bg-gray-800 dark:text-white"
                        >
                          <option value="NONE">None</option>
                          <option value="ORDERED">Ordered</option>
                          <option value="PENDING">Pending</option>
                          <option value="COMPLETED">Completed</option>
                        </select>
                      </div>
                    </div>
                    
                    <div>
                      <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-2">
                        Manage Labels
                      </label>
                      <div className="flex flex-wrap gap-2 mb-2">
                        {(ticketLabels[row.ticket?.id] || []).map((label) => (
                          <span
                            key={label.id}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200"
                            style={label.color ? { backgroundColor: label.color + '33', color: label.color } : {}}
                          >
                            {label.name}
                            <button
                              onClick={() => removeLabel(row.ticket?.id, label.id)}
                              className="ml-1 hover:bg-black/10 rounded-full p-0.5"
                              aria-label={`Remove ${label.name} label`}
                            >
                              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                              </svg>
                            </button>
                          </span>
                        ))}
                        {(ticketLabels[row.ticket?.id] || []).length === 0 && (
                          <span className="text-xs text-gray-400 dark:text-gray-500 italic">No labels applied</span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <select
                          onChange={(e) => {
                            if (e.target.value) {
                              addLabel(row.ticket?.id, e.target.value);
                              e.target.value = '';
                            }
                          }}
                          className="text-sm px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md dark:bg-gray-800 dark:text-white w-full"
                          defaultValue=""
                        >
                          <option value="" disabled>Add label...</option>
                          {availableLabels
                            .filter(label => !(ticketLabels[row.ticket?.id] || []).some(tl => tl.id === label.id))
                            .map((label) => (
                              <option key={label.id} value={label.id}>
                                {label.name}
                              </option>
                            ))}
                        </select>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))}
            {calledPatients.length === 0 && (
              <div className="text-center py-8 text-gray-500 dark:text-gray-400">
                <span className="text-4xl mb-2 block">📞</span>
                <p>No called patients</p>
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>

      {selectedIds.size > 0 && (
        <div className="fixed bottom-24 left-1/2 transform -translate-x-1/2 z-40 animate-slide-up">
          <div className="bg-gray-50 dark:bg-gray-700 rounded-lg shadow-lg border border-gray-200 dark:border-gray-600 p-4 flex items-center space-x-4">
            <div className="text-sm font-medium text-gray-700 dark:text-gray-300">
              Bulk Transfer:
            </div>
            <select
              value={bulkTransferZone || ''}
              onChange={(e) => setBulkTransferZone(e.target.value || null)}
              className="block px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-primary-500 dark:bg-gray-800 dark:text-white text-sm"
            >
              <option value="">Select zone</option>
              {zones.filter(z => z.id !== selectedZone).map((z) => (
                <option key={z.id} value={z.id}>
                  {z.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      <BulkActionsToolbar
        selectedCount={selectedIds.size}
        totalCount={queue.length}
        actions={[
          {
            label: 'Transfer',
            icon: (
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
              </svg>
            ),
            onClick: handleBulkTransfer,
            variant: 'primary',
            disabled: !bulkTransferZone || processing === 'bulk-transfer',
          },
          {
            label: 'Complete',
            icon: (
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            ),
            onClick: handleBulkComplete,
            variant: 'secondary',
            disabled: processing === 'bulk-complete',
          },
        ]}
        onClearSelection={() => setSelectedIds(new Set())}
      />

      <PriorityBoostModal
        isOpen={boostModalOpen}
        patientToken={boostTargetTicket?.token || ''}
        onConfirm={handleBoostConfirm}
        onCancel={closeBoostModal}
      />
    </Layout>
  );
}
