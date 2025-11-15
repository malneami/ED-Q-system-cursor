import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Layout, Card } from '../components';
import { useQueueStream } from '../hooks/useQueueStream';

export default function Home() {
  const { data: queueData, isConnected, lastUpdated } = useQueueStream();
  const [totalToday, setTotalToday] = useState<number>(0);

  useEffect(() => {
    async function fetchTotalToday() {
      try {
        const apiUrl = process.env.NEXT_PUBLIC_API_URL;
        if (!apiUrl) return;
        
        const res = await fetch(`${apiUrl}/tickets`);
        if (res.ok) {
          const tickets = await res.json();
          const today = new Date().toDateString();
          const todayTickets = tickets.filter((t: any) => {
            const ticketDate = new Date(t.createdAt).toDateString();
            return ticketDate === today;
          });
          setTotalToday(todayTickets.length);
        }
      } catch (err) {
        console.error('Failed to fetch total today:', err);
      }
    }
    fetchTotalToday();
    const interval = setInterval(fetchTotalToday, 30000);
    return () => clearInterval(interval);
  }, []);

  const waitingForTriage = queueData?.waitingForTriage.length || 0;
  const inQueue = Object.values(queueData?.waitingByZone || {}).reduce((sum, arr) => sum + arr.length, 0);
  const beingCalled = queueData?.nowCalling.length || 0;
  const features = [
    {
      title: 'Registration',
      description: 'Import patients via CSV/XLSX/PDF or create individual tokens',
      icon: '📝',
      href: '/registration',
      color: 'bg-blue-500',
    },
    {
      title: 'Triage',
      description: 'Assign CTAS levels and destination zones to patients',
      icon: '⚕️',
      href: '/triage',
      color: 'bg-green-500',
    },
    {
      title: 'Flow Board',
      description: 'Manage patient queues, call patients, and track flow',
      icon: '📊',
      href: '/flow',
      color: 'bg-purple-500',
    },
  ];

  return (
    <Layout title="Dashboard">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {features.map((feature) => (
          <Link key={feature.href} href={feature.href}>
            <Card className="hover:shadow-lg transition-all cursor-pointer group h-full">
              <div className="flex items-start space-x-4">
                <div className={`${feature.color} p-3 rounded-lg text-white text-2xl group-hover:scale-110 transition-transform`}>
                  {feature.icon}
                </div>
                <div className="flex-1">
                  <h3 className="text-lg font-semibold text-gray-900 dark:text-white group-hover:text-primary-600 dark:group-hover:text-primary-400 transition-colors">
                    {feature.title}
                  </h3>
                  <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                    {feature.description}
                  </p>
                </div>
              </div>
            </Card>
          </Link>
        ))}
      </div>

      <Card className="mt-8" title="Quick Stats" description="Real-time overview of your ED queue system">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`} />
            <span className="text-xs text-gray-600 dark:text-gray-400">
              {isConnected ? 'Live' : 'Disconnected'}
            </span>
            {lastUpdated && (
              <span className="text-xs text-gray-500 dark:text-gray-500">
                • Updated {lastUpdated.toLocaleTimeString()}
              </span>
            )}
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="text-center p-4 bg-gray-50 dark:bg-gray-700/50 rounded-lg">
            <p className="text-sm text-gray-600 dark:text-gray-400">Waiting for Triage</p>
            <p className="text-3xl font-bold text-gray-900 dark:text-white mt-2">{waitingForTriage}</p>
          </div>
          <div className="text-center p-4 bg-gray-50 dark:bg-gray-700/50 rounded-lg">
            <p className="text-sm text-gray-600 dark:text-gray-400">In Queue</p>
            <p className="text-3xl font-bold text-gray-900 dark:text-white mt-2">{inQueue}</p>
          </div>
          <div className="text-center p-4 bg-gray-50 dark:bg-gray-700/50 rounded-lg">
            <p className="text-sm text-gray-600 dark:text-gray-400">Being Called</p>
            <p className="text-3xl font-bold text-gray-900 dark:text-white mt-2">{beingCalled}</p>
          </div>
          <div className="text-center p-4 bg-gray-50 dark:bg-gray-700/50 rounded-lg">
            <p className="text-sm text-gray-600 dark:text-gray-400">Total Today</p>
            <p className="text-3xl font-bold text-gray-900 dark:text-white mt-2">{totalToday}</p>
          </div>
        </div>
      </Card>
    </Layout>
  );
}
