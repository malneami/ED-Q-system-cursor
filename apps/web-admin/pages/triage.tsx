import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { Layout, Card, Button, Select, Badge, Loading, ErrorMessage, SearchBar, Checkbox, BulkActionsToolbar } from '../components';
import { useQueueStream } from '../hooks/useQueueStream';
import type { SearchBarRef } from '../components/ui/SearchBar';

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

export default function Triage() {
  const [zones, setZones] = useState<Zone[]>([]);
  const [pretriage, setPretriage] = useState<Ticket[]>([]);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
  const [ctasById, setCtasById] = useState<Record<string, number>>({});
  const [zoneById, setZoneById] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState<boolean>(true);
  const [processing, setProcessing] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkCtas, setBulkCtas] = useState<number | null>(null);
  const [bulkZone, setBulkZone] = useState<string | null>(null);
  const searchBarRef = useRef<SearchBarRef>(null);
  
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
        setLoading(false);
        return;
      }
      
      // Fetch the Triage queue
      const queueData = await fetch(`${apiBase}/queues/${triageZone.id}`).then((r) => r.json());
      
      // Extract tickets from the queue array
      const waitingTickets = (queueData?.queue || []).map((item: any) => item.ticket);
      setPretriage(waitingTickets);
      setLoading(false);
    } catch (err) {
      console.error('Failed to fetch pretriage queue:', err);
      setError('Failed to load triage queue. Please refresh the page.');
      setLoading(false);
    }
  }, [apiBase, zones]);

  useEffect(() => {
    fetch(`${apiBase}/zones`).then((r) => r.json()).then(setZones).catch(() => {});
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
    } catch (err: any) {
      setError(err.message || 'Triage failed');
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
    const triageZone = zones.find((z) => z.name.toLowerCase().includes('triage'));
    const targetZone = triageZone || zones[0];
    
    if (!targetZone) {
      setError('No zones available. Please create a zone in Settings.');
      return;
    }

    setProcessing('call-next');
    setError('');
    
    try {
      const res = await fetch(`${apiBase}/queues/${targetZone.id}/call-next`, { 
        method: 'POST' 
      });
      
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || res.statusText);
      }
      
      setStatus(`✅ Patient called to ${targetZone.name}`);
      setTimeout(() => setStatus(''), 3000);
    } catch (err: any) {
      setError(err.message || 'Call failed');
    } finally {
      setProcessing('');
    }
  }

  const isAllSelected = filteredPretriage.length > 0 && selectedIds.size === filteredPretriage.length;
  const isSomeSelected = selectedIds.size > 0 && selectedIds.size < filteredPretriage.length;

  if (loading) {
    return (
      <Layout title="Triage" onSearchFocus={() => searchBarRef.current?.focus()}>
        <Loading message="Loading pretriage queue..." />
      </Layout>
    );
  }

  return (
    <Layout title="Triage" onSearchFocus={() => searchBarRef.current?.focus()}>
      <Card description="Assign CTAS level and destination zone to patients in pretriage">
        <div className="mb-4 space-y-4">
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
            <div className="flex items-center space-x-4">
              <div className="text-sm text-gray-600 dark:text-gray-400">
                {filteredPretriage.length} of {pretriage.length} patients
              </div>
              <Button
                onClick={callNext}
                disabled={processing === 'call-next'}
                size="sm"
              >
                {processing === 'call-next' ? 'Calling...' : '📞 Call Next'}
              </Button>
            </div>
          </div>
          
          <SearchBar
            ref={searchBarRef}
            placeholder="Search by token, MRN, or name..."
            onSearch={setSearchQuery}
            className="max-w-md"
          />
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
                  MRN
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                  Name
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                  CTAS Level
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                  Destination
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
              {filteredPretriage.map((t) => (
                <tr key={t.id} className={`transition-colors ${selectedIds.has(t.id) ? 'bg-blue-50 dark:bg-blue-900/20' : 'hover:bg-gray-50 dark:hover:bg-gray-700/50'}`}>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <Checkbox
                      checked={selectedIds.has(t.id)}
                      onChange={() => handleSelectOne(t.id)}
                      aria-label={`Select patient ${t.token}`}
                    />
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className="font-semibold text-gray-900 dark:text-white">{t.token}</span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600 dark:text-gray-400">
                    {t.mrn || '—'}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600 dark:text-gray-400">
                    {t.name || '—'}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      <select
                        value={ctasById[t.id] ?? ''}
                        onChange={(e) => onSelectCtas(t.id, Number(e.target.value))}
                        className="block w-48 px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-primary-500 dark:bg-gray-700 dark:text-white text-sm"
                      >
                        {CTAS_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      {ctasById[t.id] && (
                        <Badge variant={getCtasVariant(ctasById[t.id])}>
                          CTAS {ctasById[t.id]}
                        </Badge>
                      )}
                    </div>
                    <div className="flex gap-1 mt-2">
                      {[1, 2, 3, 4, 5].map((ctas) => (
                        <button
                          key={ctas}
                          onClick={() => onSelectCtas(t.id, ctas)}
                          className={`px-2 py-1 text-xs font-medium rounded ${
                            ctasById[t.id] === ctas
                              ? 'bg-primary-600 text-white'
                              : 'bg-gray-200 dark:bg-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-300 dark:hover:bg-gray-500'
                          }`}
                        >
                          {ctas}
                        </button>
                      ))}
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <select
                      value={zoneById[t.id] ?? ''}
                      onChange={(e) => setZoneById((m) => ({ ...m, [t.id]: e.target.value }))}
                      className="block w-48 px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-primary-500 dark:bg-gray-700 dark:text-white text-sm"
                    >
                      <option value="">Select zone</option>
                      {zones.map((z) => (
                        <option key={z.id} value={z.id}>
                          {z.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <Button
                      size="sm"
                      onClick={() => triageTicket(t.id)}
                      loading={processing === t.id}
                      disabled={!ctasById[t.id] || !zoneById[t.id]}
                    >
                      Assign
                    </Button>
                  </td>
                </tr>
              ))}
              {filteredPretriage.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center text-gray-500 dark:text-gray-400">
                    <div className="flex flex-col items-center">
                      <span className="text-4xl mb-2">{searchQuery ? '🔍' : '📋'}</span>
                      <p>{searchQuery ? 'No matches found' : 'No patients in pretriage'}</p>
                      <p className="text-sm mt-1">
                        {searchQuery ? 'Try a different search term' : 'Upload patients via Registration'}
                      </p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {selectedIds.size > 0 && (
        <div className="fixed bottom-24 left-1/2 transform -translate-x-1/2 z-40 animate-slide-up">
          <div className="bg-gray-50 dark:bg-gray-700 rounded-lg shadow-lg border border-gray-200 dark:border-gray-600 p-4 flex items-center space-x-4">
            <div className="text-sm font-medium text-gray-700 dark:text-gray-300">
              Bulk Assign:
            </div>
            <select
              value={bulkCtas || ''}
              onChange={(e) => setBulkCtas(Number(e.target.value) || null)}
              className="block px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-primary-500 dark:bg-gray-800 dark:text-white text-sm"
            >
              <option value="">Select CTAS</option>
              {CTAS_OPTIONS.slice(1).map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <select
              value={bulkZone || ''}
              onChange={(e) => setBulkZone(e.target.value || null)}
              className="block px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-primary-500 dark:bg-gray-800 dark:text-white text-sm"
            >
              <option value="">Select zone</option>
              {zones.map((z) => (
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
        totalCount={filteredPretriage.length}
        actions={[
          {
            label: 'Assign CTAS & Zone',
            icon: (
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
            ),
            onClick: handleBulkAssign,
            variant: 'primary',
            disabled: !bulkCtas || !bulkZone || processing === 'bulk',
          },
        ]}
        onClearSelection={() => setSelectedIds(new Set())}
      />
    </Layout>
  );
}
