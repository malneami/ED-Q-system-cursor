import { useEffect, useState } from 'react';
import { Layout, Card, Loading, ErrorMessage } from '../components';

interface TriageWaitTimeMetric {
  zoneName: string;
  averageMinutes: number;
  patientCount: number;
  goalMet: boolean;
}

interface VisitDurationMetric {
  averageMinutes: number;
  patientCount: number;
  byCtasLevel: Array<{
    ctasLevel: number;
    averageMinutes: number;
    patientCount: number;
  }>;
}

interface ThroughputMetric {
  patientsPerHour: number;
  patientsPerDay: number;
  totalPatients: number;
  registeredCount: number;
  completedCount: number;
}

interface CtasDistribution {
  ctasLevel: number;
  count: number;
  percentage: number;
}

interface DoorToDoctorMetric {
  averageMinutes: number;
  patientCount: number;
  ctas4_5_Count: number;
  ctas4_5_AverageMinutes: number;
  ctas4_5_GoalMet: boolean;
}

interface AncillaryUtilization {
  lab: { none: number; ordered: number; pending: number; completed: number; total: number };
  radiology: { none: number; ordered: number; pending: number; completed: number; total: number };
  nebulization: { none: number; ordered: number; pending: number; completed: number; total: number };
}

interface MetricsData {
  triageWaitTime: TriageWaitTimeMetric[];
  visitDuration: VisitDurationMetric;
  throughput: ThroughputMetric;
  ctasDistribution: CtasDistribution[];
  doorToDoctorTime: DoorToDoctorMetric;
  ancillaryUtilization: AncillaryUtilization;
  period: {
    startDate: string;
    endDate: string;
  };
}

type TimeRange = 'today' | 'last24h' | 'week' | 'month' | 'custom';

export default function MetricsPage() {
  const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
  const [metrics, setMetrics] = useState<MetricsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [timeRange, setTimeRange] = useState<TimeRange>('today');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [isConnected, setIsConnected] = useState(false);

  const fetchMetrics = async () => {
    setLoading(true);
    setError('');
    try {
      let url = `${apiBase}/metrics?range=${timeRange}`;
      if (timeRange === 'custom' && customStartDate && customEndDate) {
        url = `${apiBase}/metrics?range=custom&startDate=${customStartDate}&endDate=${customEndDate}`;
      }
      
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Failed to fetch metrics: ${response.statusText}`);
      }
      
      const data = await response.json();
      setMetrics(data);
    } catch (err: any) {
      setError(err.message || 'Failed to load metrics');
    } finally {
      setLoading(false);
    }
  };

  // SSE connection for real-time updates (only for "today" time range)
  useEffect(() => {
    // Only use SSE for "today" range to ensure live updates match user's selected view
    if (timeRange !== 'today') {
      setIsConnected(false);
      return;
    }

    const eventSource = new EventSource(`${apiBase}/metrics/stream`);
    
    eventSource.onopen = () => {
      setIsConnected(true);
    };

    eventSource.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === 'metrics' && data.data) {
          setMetrics(data.data);
          setLoading(false);
        }
      } catch (err) {
        console.error('Error parsing SSE data:', err);
      }
    };

    eventSource.onerror = () => {
      setIsConnected(false);
      eventSource.close();
    };

    return () => {
      eventSource.close();
    };
  }, [apiBase, timeRange]);

  useEffect(() => {
    fetchMetrics();
  }, [timeRange]);

  const handleCustomDateApply = () => {
    if (customStartDate && customEndDate) {
      fetchMetrics();
    }
  };

  const formatTime = (minutes: number) => {
    if (minutes < 60) {
      return `${minutes.toFixed(1)} min`;
    }
    const hours = Math.floor(minutes / 60);
    const mins = Math.round(minutes % 60);
    return `${hours}h ${mins}m`;
  };

  const getStatusColor = (goalMet: boolean, value: number, threshold: number, inverse = false) => {
    if (inverse) {
      // For metrics where lower is better
      if (value < threshold * 0.8) return 'text-green-600 dark:text-green-400';
      if (value < threshold) return 'text-yellow-600 dark:text-yellow-400';
      return 'text-red-600 dark:text-red-400';
    } else {
      // For metrics where higher is better
      if (goalMet) return 'text-green-600 dark:text-green-400';
      return 'text-red-600 dark:text-red-400';
    }
  };

  const getCtasColor = (ctasLevel: number) => {
    switch (ctasLevel) {
      case 1: return 'bg-red-500';
      case 2: return 'bg-orange-500';
      case 3: return 'bg-yellow-500';
      case 4: return 'bg-green-500';
      case 5: return 'bg-blue-500';
      default: return 'bg-gray-500';
    }
  };

  return (
    <Layout title="Metrics & KPIs">
      <div className="space-y-6">
        {/* Time Range Selector */}
        <Card>
          <div className="flex flex-wrap items-end gap-4">
            <div className="flex-1 min-w-[200px]">
              <label className="block text-sm font-medium mb-2">Time Period</label>
              <select
                value={timeRange}
                onChange={(e) => setTimeRange(e.target.value as TimeRange)}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-700"
              >
                <option value="today">Today</option>
                <option value="last24h">Last 24 Hours</option>
                <option value="week">This Week</option>
                <option value="month">This Month</option>
                <option value="custom">Custom Range</option>
              </select>
            </div>
            
            {/* Connection Status */}
            <div className="flex items-center gap-2 text-sm">
              <span className={`inline-block w-2 h-2 rounded-full ${isConnected ? 'bg-green-500' : 'bg-red-500'}`}></span>
              <span className="text-gray-600 dark:text-gray-400">
                {isConnected ? 'Live Updates' : 'Disconnected'}
              </span>
            </div>

            {timeRange === 'custom' && (
              <>
                <div className="flex-1 min-w-[200px]">
                  <label className="block text-sm font-medium mb-2">Start Date</label>
                  <input
                    type="datetime-local"
                    value={customStartDate}
                    onChange={(e) => setCustomStartDate(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-700"
                  />
                </div>
                <div className="flex-1 min-w-[200px]">
                  <label className="block text-sm font-medium mb-2">End Date</label>
                  <input
                    type="datetime-local"
                    value={customEndDate}
                    onChange={(e) => setCustomEndDate(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-700"
                  />
                </div>
                <button
                  onClick={handleCustomDateApply}
                  className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
                >
                  Apply
                </button>
              </>
            )}

            <button
              onClick={fetchMetrics}
              className="px-4 py-2 bg-gray-600 text-white rounded hover:bg-gray-700"
            >
              Refresh
            </button>
          </div>
        </Card>

        {error && <ErrorMessage message={error} />}
        {loading && <Loading />}

        {!loading && metrics && (
          <>
            {/* Triage Wait Time - Show all triage zones */}
            {metrics.triageWaitTime.length > 0 && (
              <Card>
                <h3 className="text-lg font-semibold mb-4">Average Triage Wait Time per Zone</h3>
                <div className="space-y-4">
                  {metrics.triageWaitTime.map((zone, idx) => (
                    <div key={idx} className="border-b last:border-b-0 pb-4 last:pb-0">
                      <div className="font-semibold text-gray-700 dark:text-gray-300 mb-2">{zone.zoneName}</div>
                      <div className={`text-2xl font-bold ${getStatusColor(zone.goalMet, zone.averageMinutes, 10, true)}`}>
                        {formatTime(zone.averageMinutes)}
                      </div>
                      <div className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                        {zone.patientCount} patients
                      </div>
                      {zone.goalMet ? (
                        <div className="mt-1 text-sm text-green-600 dark:text-green-400">✓ Goal Met (&lt; 10 min)</div>
                      ) : (
                        <div className="mt-1 text-sm text-red-600 dark:text-red-400">✗ Goal Not Met (&lt; 10 min)</div>
                      )}
                    </div>
                  ))}
                </div>
              </Card>
            )}

            {/* KPI Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">

              {/* Door-to-Doctor Time */}
              <Card>
                <h3 className="text-lg font-semibold mb-4">Door-to-Doctor Time (CTAS 4-5)</h3>
                <div className={`text-3xl font-bold ${getStatusColor(metrics.doorToDoctorTime.ctas4_5_GoalMet, metrics.doorToDoctorTime.ctas4_5_AverageMinutes, 60, true)}`}>
                  {formatTime(metrics.doorToDoctorTime.ctas4_5_AverageMinutes)}
                </div>
                <div className="text-sm text-gray-600 dark:text-gray-400 mt-2">
                  Goal: &lt; 60 minutes
                </div>
                <div className="text-sm text-gray-600 dark:text-gray-400">
                  {metrics.doorToDoctorTime.ctas4_5_Count} CTAS 4-5 patients
                </div>
                {metrics.doorToDoctorTime.ctas4_5_GoalMet ? (
                  <div className="mt-2 text-sm text-green-600 dark:text-green-400">✓ Goal Met</div>
                ) : (
                  <div className="mt-2 text-sm text-red-600 dark:text-red-400">✗ Goal Not Met</div>
                )}
              </Card>

              {/* Average Visit Duration */}
              <Card>
                <h3 className="text-lg font-semibold mb-4">Average Visit Duration (Completed)</h3>
                <div className="text-3xl font-bold text-blue-600 dark:text-blue-400">
                  {formatTime(metrics.visitDuration.averageMinutes)}
                </div>
                <div className="text-sm text-gray-600 dark:text-gray-400 mt-2">
                  {metrics.visitDuration.patientCount} completed patients
                </div>
              </Card>

              {/* Patient Throughput */}
              <Card>
                <h3 className="text-lg font-semibold mb-4">Patient Throughput</h3>
                <div className="space-y-2">
                  <div>
                    <div className="text-2xl font-bold text-blue-600 dark:text-blue-400">
                      {metrics.throughput.patientsPerDay.toFixed(1)}
                    </div>
                    <div className="text-sm text-gray-600 dark:text-gray-400">Patients per day</div>
                  </div>
                  <div>
                    <div className="text-xl font-semibold">
                      {metrics.throughput.patientsPerHour.toFixed(1)}
                    </div>
                    <div className="text-sm text-gray-600 dark:text-gray-400">Patients per hour</div>
                  </div>
                  <div className="text-sm text-gray-600 dark:text-gray-400 pt-2 border-t">
                    {metrics.throughput.completedCount} completed / {metrics.throughput.registeredCount} registered
                  </div>
                </div>
              </Card>

              {/* All Patients Door-to-Doctor */}
              <Card>
                <h3 className="text-lg font-semibold mb-4">Door-to-Doctor Time (All)</h3>
                <div className="text-3xl font-bold text-blue-600 dark:text-blue-400">
                  {formatTime(metrics.doorToDoctorTime.averageMinutes)}
                </div>
                <div className="text-sm text-gray-600 dark:text-gray-400 mt-2">
                  {metrics.doorToDoctorTime.patientCount} patients
                </div>
              </Card>
            </div>

            {/* CTAS Distribution */}
            <Card>
              <h3 className="text-lg font-semibold mb-4">CTAS Distribution</h3>
              <div className="grid grid-cols-5 gap-4">
                {metrics.ctasDistribution.map((ctas) => (
                  <div key={ctas.ctasLevel} className="text-center">
                    <div className={`${getCtasColor(ctas.ctasLevel)} text-white rounded-t-lg py-2 font-bold`}>
                      CTAS {ctas.ctasLevel}
                    </div>
                    <div className="bg-gray-100 dark:bg-gray-700 rounded-b-lg py-3">
                      <div className="text-2xl font-bold">{ctas.count}</div>
                      <div className="text-sm text-gray-600 dark:text-gray-400">{ctas.percentage}%</div>
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            {/* Visit Duration by CTAS */}
            {metrics.visitDuration.byCtasLevel.length > 0 && (
              <Card>
                <h3 className="text-lg font-semibold mb-4">Visit Duration by CTAS Level</h3>
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="bg-gray-50 dark:bg-gray-700">
                      <tr>
                        <th className="px-4 py-2 text-left">CTAS Level</th>
                        <th className="px-4 py-2 text-left">Average Duration</th>
                        <th className="px-4 py-2 text-left">Patient Count</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                      {metrics.visitDuration.byCtasLevel.map((item) => (
                        <tr key={item.ctasLevel}>
                          <td className="px-4 py-2">
                            <span className={`inline-block w-20 text-center text-white ${getCtasColor(item.ctasLevel)} rounded px-2 py-1`}>
                              CTAS {item.ctasLevel}
                            </span>
                          </td>
                          <td className="px-4 py-2 font-semibold">{formatTime(item.averageMinutes)}</td>
                          <td className="px-4 py-2">{item.patientCount}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            )}

            {/* Ancillary Service Utilization */}
            <Card>
              <h3 className="text-lg font-semibold mb-4">Ancillary Service Utilization</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {/* Lab */}
                <div>
                  <h4 className="font-semibold mb-3 text-purple-600 dark:text-purple-400">Laboratory</h4>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span>Total Orders:</span>
                      <span className="font-semibold">{metrics.ancillaryUtilization.lab.total}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Ordered:</span>
                      <span className="font-semibold">{metrics.ancillaryUtilization.lab.ordered}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Pending:</span>
                      <span className="font-semibold">{metrics.ancillaryUtilization.lab.pending}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Completed:</span>
                      <span className="font-semibold text-green-600 dark:text-green-400">{metrics.ancillaryUtilization.lab.completed}</span>
                    </div>
                  </div>
                </div>

                {/* Radiology */}
                <div>
                  <h4 className="font-semibold mb-3 text-blue-600 dark:text-blue-400">Radiology</h4>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span>Total Orders:</span>
                      <span className="font-semibold">{metrics.ancillaryUtilization.radiology.total}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Ordered:</span>
                      <span className="font-semibold">{metrics.ancillaryUtilization.radiology.ordered}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Pending:</span>
                      <span className="font-semibold">{metrics.ancillaryUtilization.radiology.pending}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Completed:</span>
                      <span className="font-semibold text-green-600 dark:text-green-400">{metrics.ancillaryUtilization.radiology.completed}</span>
                    </div>
                  </div>
                </div>

                {/* Nebulization */}
                <div>
                  <h4 className="font-semibold mb-3 text-teal-600 dark:text-teal-400">Nebulization</h4>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span>Total Orders:</span>
                      <span className="font-semibold">{metrics.ancillaryUtilization.nebulization.total}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Ordered:</span>
                      <span className="font-semibold">{metrics.ancillaryUtilization.nebulization.ordered}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Pending:</span>
                      <span className="font-semibold">{metrics.ancillaryUtilization.nebulization.pending}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Completed:</span>
                      <span className="font-semibold text-green-600 dark:text-green-400">{metrics.ancillaryUtilization.nebulization.completed}</span>
                    </div>
                  </div>
                </div>
              </div>
            </Card>
          </>
        )}
      </div>
    </Layout>
  );
}
