import { useState, useEffect } from 'react';
import { Layout } from '../components/Layout';
import { Card } from '../components/Card';
import { Button } from '../components/Button';
import { Badge } from '../components/Badge';
import { Input } from '../components/Input';
import { VoiceSettings } from '../components/VoiceSettings';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

type Zone = {
  id: string;
  name: string;
  nameAr?: string;
  _count?: { rooms: number; queues: number };
};

type Room = {
  id: string;
  code: string;
  codeAr?: string;
  zoneId: string;
};

type User = {
  id: string;
  name: string;
  email?: string;
  role: 'ADMIN' | 'DOCTOR' | 'NURSE' | 'RECEPTIONIST';
  active: boolean;
  createdAt: string;
};

type SystemSettings = {
  id: string;
  hospitalName: string;
  tokenPrefix: string;
  autoIncrementStart: number;
  displayRefreshRate: number;
  tokenResetTime: string;
  autoDeleteTicketsAfterHours: number;
  currentDailyToken: number;
  lastResetDate: string;
  englishVoiceName?: string | null;
  arabicVoiceName?: string | null;
  speechRate?: number;
  speechPitch?: number;
  speechVolume?: number;
  enableAnnouncements?: boolean;
  announcementLanguage?: 'ARABIC' | 'ENGLISH' | 'BOTH';
  announcementDelay?: number;
  enableStaffAnnouncements?: boolean;
};

type Tab = 'zones' | 'system' | 'users';

export default function Settings() {
  const [activeTab, setActiveTab] = useState<Tab>('zones');
  const [zones, setZones] = useState<Zone[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [systemSettings, setSystemSettings] = useState<SystemSettings | null>(null);
  const [selectedZone, setSelectedZone] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');

  const [showZoneModal, setShowZoneModal] = useState(false);
  const [showRoomModal, setShowRoomModal] = useState(false);
  const [showUserModal, setShowUserModal] = useState(false);
  const [editingZone, setEditingZone] = useState<Zone | null>(null);
  const [editingRoom, setEditingRoom] = useState<Room | null>(null);
  const [editingUser, setEditingUser] = useState<User | null>(null);

  const [zoneName, setZoneName] = useState('');
  const [zoneNameAr, setZoneNameAr] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [roomCodeAr, setRoomCodeAr] = useState('');
  const [roomZoneId, setRoomZoneId] = useState('');
  const [userName, setUserName] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [userRole, setUserRole] = useState<User['role']>('NURSE');

  useEffect(() => {
    if (activeTab === 'zones') {
      fetchZones();
    } else if (activeTab === 'system') {
      fetchSystemSettings();
    } else if (activeTab === 'users') {
      fetchUsers();
    }
  }, [activeTab]);

  useEffect(() => {
    if (selectedZone) {
      fetchRooms(selectedZone);
    }
  }, [selectedZone]);

  async function fetchZones() {
    try {
      const res = await fetch(`${API_BASE}/zones`);
      if (!res.ok) throw new Error('Failed to fetch zones');
      const data = await res.json();
      setZones(data);
      if (data.length > 0 && !selectedZone) {
        setSelectedZone(data[0].id);
      }
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function fetchRooms(zoneId: string) {
    try {
      const res = await fetch(`${API_BASE}/zones/${zoneId}/rooms`);
      if (!res.ok) throw new Error('Failed to fetch rooms');
      const data = await res.json();
      setRooms(data);
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function fetchUsers() {
    try {
      const res = await fetch(`${API_BASE}/users`);
      if (!res.ok) throw new Error('Failed to fetch users');
      const data = await res.json();
      setUsers(data);
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function fetchSystemSettings() {
    try {
      const res = await fetch(`${API_BASE}/settings/system`);
      if (!res.ok) throw new Error('Failed to fetch system settings');
      const data = await res.json();
      setSystemSettings(data);
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleSaveZone() {
    if (!zoneName.trim()) {
      setError('Zone name is required');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const url = editingZone ? `${API_BASE}/zones/${editingZone.id}` : `${API_BASE}/zones`;
      const method = editingZone ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: zoneName, nameAr: zoneNameAr || undefined }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || res.statusText);
      }
      setStatus(`✅ Zone ${editingZone ? 'updated' : 'created'} successfully`);
      setTimeout(() => setStatus(''), 3000);
      setShowZoneModal(false);
      setZoneName('');
      setZoneNameAr('');
      setEditingZone(null);
      fetchZones();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleDeleteZone(id: string) {
    if (!confirm('Are you sure you want to delete this zone? This cannot be undone.')) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`${API_BASE}/zones/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || res.statusText);
      }
      setStatus('✅ Zone deleted successfully');
      setTimeout(() => setStatus(''), 3000);
      fetchZones();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveRoom() {
    if (!roomCode.trim()) {
      setError('Room code is required');
      return;
    }
    const zoneId = editingRoom ? editingRoom.zoneId : (roomZoneId || selectedZone);
    if (!zoneId) {
      setError('Zone selection is required');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const url = editingRoom ? `${API_BASE}/rooms/${editingRoom.id}` : `${API_BASE}/rooms`;
      const method = editingRoom ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: roomCode, codeAr: roomCodeAr || undefined, zoneId }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || res.statusText);
      }
      setStatus(`✅ Room ${editingRoom ? 'updated' : 'created'} successfully`);
      setTimeout(() => setStatus(''), 3000);
      setShowRoomModal(false);
      setRoomCode('');
      setRoomCodeAr('');
      setRoomZoneId('');
      setEditingRoom(null);
      fetchRooms(zoneId);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleDeleteRoom(id: string) {
    if (!confirm('Are you sure you want to delete this room? This cannot be undone.')) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`${API_BASE}/rooms/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || res.statusText);
      }
      setStatus('✅ Room deleted successfully');
      setTimeout(() => setStatus(''), 3000);
      if (selectedZone) fetchRooms(selectedZone);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveUser() {
    if (!userName.trim()) {
      setError('User name is required');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const url = editingUser ? `${API_BASE}/users/${editingUser.id}` : `${API_BASE}/users`;
      const method = editingUser ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: userName, email: userEmail, role: userRole }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || res.statusText);
      }
      setStatus(`✅ User ${editingUser ? 'updated' : 'created'} successfully`);
      setTimeout(() => setStatus(''), 3000);
      setShowUserModal(false);
      setUserName('');
      setUserEmail('');
      setUserRole('NURSE');
      setEditingUser(null);
      fetchUsers();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleToggleUserActive(id: string, active: boolean) {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`${API_BASE}/users/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: !active }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || res.statusText);
      }
      setStatus(`✅ User ${!active ? 'activated' : 'deactivated'} successfully`);
      setTimeout(() => setStatus(''), 3000);
      fetchUsers();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveSystemSettings() {
    if (!systemSettings) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`${API_BASE}/settings/system`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(systemSettings),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || res.statusText);
      }
      setStatus('✅ System settings saved successfully');
      setTimeout(() => setStatus(''), 3000);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleTestAnnouncement() {
    if (!systemSettings) return;
    try {
      const { voiceAnnouncementManager } = await import('../utils/voiceAnnouncement');
      const { generateAnnouncement } = await import('../utils/smartAnnouncement');
      
      // Test with sample data
      const testContext = {
        token: 'ED-15',
        zoneName: 'Triage',
        zoneNameAr: 'الفرز',
        roomCode: 'T1',
        roomCodeAr: 'ت1',
        ctasLevel: 3 as const,
        callCount: 1,
        hospitalName: systemSettings.hospitalName
      };

      const language = (systemSettings.announcementLanguage || 'BOTH') as 'ARABIC' | 'ENGLISH' | 'BOTH';
      
      voiceAnnouncementManager.announce(testContext, {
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

      setStatus('🔊 Playing test announcement...');
      setTimeout(() => setStatus(''), 5000);
    } catch (err: any) {
      setError('Failed to play test announcement: ' + err.message);
    }
  }

  function openZoneModal(zone?: Zone) {
    setEditingZone(zone || null);
    setZoneName(zone?.name || '');
    setZoneNameAr(zone?.nameAr || '');
    setShowZoneModal(true);
  }

  function openRoomModal(room?: Room) {
    setEditingRoom(room || null);
    setRoomCode(room?.code || '');
    setRoomCodeAr(room?.codeAr || '');
    setRoomZoneId(room?.zoneId || selectedZone);
    setShowRoomModal(true);
  }

  function openUserModal(user?: User) {
    setEditingUser(user || null);
    setUserName(user?.name || '');
    setUserEmail(user?.email || '');
    setUserRole(user?.role || 'NURSE');
    setShowUserModal(true);
  }

  return (
    <Layout title="⚙️ Settings">

          {status && (
            <div className="mb-4 p-4 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-lg text-green-800 dark:text-green-200">
              {status}
            </div>
          )}

          {error && (
            <div className="mb-4 p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-red-800 dark:text-red-200">
              {error}
              <button onClick={() => setError('')} className="float-right font-bold">×</button>
            </div>
          )}

          <div className="mb-6 border-b border-gray-200 dark:border-gray-700">
            <nav className="flex space-x-8">
              <button
                onClick={() => setActiveTab('zones')}
                className={`py-4 px-1 border-b-2 font-medium text-sm ${
                  activeTab === 'zones'
                    ? 'border-primary-500 text-primary-600 dark:text-primary-400'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300 dark:text-gray-400 dark:hover:text-gray-300'
                }`}
              >
                Zones & Rooms
              </button>
              <button
                onClick={() => setActiveTab('system')}
                className={`py-4 px-1 border-b-2 font-medium text-sm ${
                  activeTab === 'system'
                    ? 'border-primary-500 text-primary-600 dark:text-primary-400'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300 dark:text-gray-400 dark:hover:text-gray-300'
                }`}
              >
                System Settings
              </button>
              <button
                onClick={() => setActiveTab('users')}
                className={`py-4 px-1 border-b-2 font-medium text-sm ${
                  activeTab === 'users'
                    ? 'border-primary-500 text-primary-600 dark:text-primary-400'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300 dark:text-gray-400 dark:hover:text-gray-300'
                }`}
              >
                User Management
              </button>
            </nav>
          </div>

          {activeTab === 'zones' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card title="Zones">
                <div className="mb-4">
                  <Button onClick={() => openZoneModal()}>+ Add Zone</Button>
                </div>
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                    <thead className="bg-gray-50 dark:bg-gray-700/50">
                      <tr>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                          Name
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                          Rooms
                        </th>
                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                      {zones.map((zone) => (
                        <tr key={zone.id}>
                          <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-white">
                            {zone.name}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                            {zone._count?.rooms || 0}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium space-x-2">
                            <Button size="sm" variant="secondary" onClick={() => openZoneModal(zone)}>
                              Edit
                            </Button>
                            <Button size="sm" variant="danger" onClick={() => handleDeleteZone(zone.id)}>
                              Delete
                            </Button>
                          </td>
                        </tr>
                      ))}
                      {zones.length === 0 && (
                        <tr>
                          <td colSpan={3} className="px-6 py-12 text-center text-gray-500 dark:text-gray-400">
                            No zones configured yet
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </Card>

              <Card title="Rooms">
                <div className="mb-4 flex items-center justify-between">
                  <select
                    value={selectedZone}
                    onChange={(e) => setSelectedZone(e.target.value)}
                    disabled={zones.length === 0}
                    className="block px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-primary-500 dark:bg-gray-700 dark:text-white"
                  >
                    <option value="">Select Zone</option>
                    {zones.map((zone) => (
                      <option key={zone.id} value={zone.id}>
                        {zone.name}
                      </option>
                    ))}
                  </select>
                  <Button onClick={() => openRoomModal()} disabled={!selectedZone}>
                    + Add Room
                  </Button>
                </div>
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                    <thead className="bg-gray-50 dark:bg-gray-700/50">
                      <tr>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                          Room Code
                        </th>
                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                      {rooms.map((room) => (
                        <tr key={room.id}>
                          <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-white">
                            {room.code}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium space-x-2">
                            <Button size="sm" variant="secondary" onClick={() => openRoomModal(room)}>
                              Edit
                            </Button>
                            <Button size="sm" variant="danger" onClick={() => handleDeleteRoom(room.id)}>
                              Delete
                            </Button>
                          </td>
                        </tr>
                      ))}
                      {rooms.length === 0 && (
                        <tr>
                          <td colSpan={2} className="px-6 py-12 text-center text-gray-500 dark:text-gray-400">
                            {selectedZone ? 'No rooms in this zone' : 'Select a zone to view rooms'}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>
          )}

          {activeTab === 'system' && (
            <>
              {!systemSettings ? (
                <Card title="System Settings">
                  <div className="text-center py-12 text-gray-500 dark:text-gray-400">
                    Loading settings...
                  </div>
                </Card>
              ) : (
                <>
                  <Card title="System Settings">
                    <div className="space-y-4 max-w-2xl">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                          Hospital Name
                        </label>
                        <Input
                          value={systemSettings.hospitalName}
                          onChange={(e) => setSystemSettings({ ...systemSettings, hospitalName: e.target.value })}
                          placeholder="Emergency Department"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                          Token Prefix
                        </label>
                        <Input
                          value={systemSettings.tokenPrefix}
                          onChange={(e) => setSystemSettings({ ...systemSettings, tokenPrefix: e.target.value })}
                          placeholder="ED"
                        />
                        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                          Example: {systemSettings.tokenPrefix ? `${systemSettings.tokenPrefix}-001` : '001'}
                        </p>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                          Auto-increment Start Number
                        </label>
                        <Input
                          type="number"
                          value={systemSettings.autoIncrementStart}
                          onChange={(e) => setSystemSettings({ ...systemSettings, autoIncrementStart: Number(e.target.value) })}
                          min="1"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                          Display Board Refresh Rate (ms)
                        </label>
                        <Input
                          type="number"
                          value={systemSettings.displayRefreshRate}
                          onChange={(e) => setSystemSettings({ ...systemSettings, displayRefreshRate: Number(e.target.value) })}
                          min="1000"
                          step="1000"
                        />
                        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                          Current: {systemSettings.displayRefreshRate / 1000} seconds
                        </p>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                          Daily Token Reset Time
                        </label>
                        <Input
                          type="time"
                          value={systemSettings.tokenResetTime}
                          onChange={(e) => setSystemSettings({ ...systemSettings, tokenResetTime: e.target.value })}
                        />
                        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                          Token counter resets to 1 at this time daily (24-hour format)
                        </p>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                          Auto-Delete Old Tickets After (hours)
                        </label>
                        <Input
                          type="number"
                          value={systemSettings.autoDeleteTicketsAfterHours}
                          onChange={(e) => setSystemSettings({ ...systemSettings, autoDeleteTicketsAfterHours: Number(e.target.value) })}
                          min="1"
                          step="1"
                        />
                        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                          All tickets older than this will be automatically deleted (default: 24 hours)
                        </p>
                      </div>
                    </div>
                  </Card>

                  <Card title="Voice & Audio Settings">
                    <VoiceSettings
                      englishVoiceName={systemSettings.englishVoiceName}
                      arabicVoiceName={systemSettings.arabicVoiceName}
                      speechRate={systemSettings.speechRate || 1.0}
                      speechPitch={systemSettings.speechPitch || 1.0}
                      speechVolume={systemSettings.speechVolume || 1.0}
                      enableAnnouncements={systemSettings.enableAnnouncements ?? true}
                      announcementLanguage={systemSettings.announcementLanguage || 'BOTH'}
                      announcementDelay={systemSettings.announcementDelay ?? 500}
                      enableStaffAnnouncements={systemSettings.enableStaffAnnouncements ?? true}
                      onChange={(voiceSettings) => {
                        setSystemSettings({
                          ...systemSettings,
                          ...voiceSettings
                        });
                      }}
                    />
                    <div className="mt-6 flex gap-3">
                      <Button onClick={handleSaveSystemSettings} disabled={loading}>
                        {loading ? 'Saving...' : 'Save Voice Settings'}
                      </Button>
                      <Button 
                        variant="secondary" 
                        onClick={handleTestAnnouncement}
                        disabled={loading}
                      >
                        🔊 Test Announcement
                      </Button>
                    </div>
                  </Card>
                </>
              )}
            </>
          )}

          {activeTab === 'users' && (
            <Card title="User Management">
              <div className="mb-4">
                <Button onClick={() => openUserModal()}>+ Add User</Button>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                  <thead className="bg-gray-50 dark:bg-gray-700/50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                        Name
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                        Email
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                        Role
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                        Status
                      </th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                    {users.map((user) => (
                      <tr key={user.id}>
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-white">
                          {user.name}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                          {user.email || '—'}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm">
                          <Badge
                            variant={
                              user.role === 'ADMIN' ? 'danger' :
                              user.role === 'DOCTOR' ? 'success' :
                              user.role === 'NURSE' ? 'primary' :
                              'default'
                            }
                          >
                            {user.role}
                          </Badge>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm">
                          <Badge variant={user.active ? 'success' : 'default'}>
                            {user.active ? 'Active' : 'Inactive'}
                          </Badge>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium space-x-2">
                          <Button size="sm" variant="secondary" onClick={() => openUserModal(user)}>
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant={user.active ? 'danger' : 'primary'}
                            onClick={() => handleToggleUserActive(user.id, user.active)}
                          >
                            {user.active ? 'Deactivate' : 'Activate'}
                          </Button>
                        </td>
                      </tr>
                    ))}
                    {users.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-6 py-12 text-center text-gray-500 dark:text-gray-400">
                          No users found
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
      {showZoneModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white dark:bg-gray-800 rounded-lg p-6 max-w-md w-full mx-4">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
              {editingZone ? 'Edit Zone' : 'Add Zone'}
            </h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Zone Name (English)
                </label>
                <Input
                  value={zoneName}
                  onChange={(e) => setZoneName(e.target.value)}
                  placeholder="e.g., Triage, Acute, Resuscitation"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Zone Name (Arabic) - Optional
                </label>
                <Input
                  value={zoneNameAr}
                  onChange={(e) => setZoneNameAr(e.target.value)}
                  placeholder="مثال: الفرز، الحالات الحادة، الإنعاش"
                  dir="rtl"
                  style={{ textAlign: 'right' }}
                />
              </div>
              <div className="flex justify-end space-x-2">
                <Button
                  variant="secondary"
                  onClick={() => {
                    setShowZoneModal(false);
                    setZoneName('');
                    setZoneNameAr('');
                    setEditingZone(null);
                  }}
                >
                  Cancel
                </Button>
                <Button onClick={handleSaveZone} disabled={loading}>
                  {loading ? 'Saving...' : 'Save'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showRoomModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white dark:bg-gray-800 rounded-lg p-6 max-w-md w-full mx-4">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
              {editingRoom ? 'Edit Room' : 'Add Room'}
            </h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Room Code (English)
                </label>
                <Input
                  value={roomCode}
                  onChange={(e) => setRoomCode(e.target.value)}
                  placeholder="e.g., Room 1, Bed A"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Room Code (Arabic) - Optional
                </label>
                <Input
                  value={roomCodeAr}
                  onChange={(e) => setRoomCodeAr(e.target.value)}
                  placeholder="مثال: غرفة ١، سرير أ"
                  dir="rtl"
                  style={{ textAlign: 'right' }}
                />
              </div>
              {!editingRoom && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Zone
                  </label>
                  <select
                    value={roomZoneId}
                    onChange={(e) => setRoomZoneId(e.target.value)}
                    className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-primary-500 dark:bg-gray-700 dark:text-white"
                  >
                    <option value="">Select Zone</option>
                    {zones.map((zone) => (
                      <option key={zone.id} value={zone.id}>
                        {zone.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="flex justify-end space-x-2">
                <Button
                  variant="secondary"
                  onClick={() => {
                    setShowRoomModal(false);
                    setRoomCode('');
                    setRoomCodeAr('');
                    setRoomZoneId('');
                    setEditingRoom(null);
                  }}
                >
                  Cancel
                </Button>
                <Button onClick={handleSaveRoom} disabled={loading}>
                  {loading ? 'Saving...' : 'Save'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showUserModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white dark:bg-gray-800 rounded-lg p-6 max-w-md w-full mx-4">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
              {editingUser ? 'Edit User' : 'Add User'}
            </h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Name
                </label>
                <Input
                  value={userName}
                  onChange={(e) => setUserName(e.target.value)}
                  placeholder="Full name"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Email (Optional)
                </label>
                <Input
                  type="email"
                  value={userEmail}
                  onChange={(e) => setUserEmail(e.target.value)}
                  placeholder="email@example.com"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Role
                </label>
                <select
                  value={userRole}
                  onChange={(e) => setUserRole(e.target.value as User['role'])}
                  className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-primary-500 dark:bg-gray-700 dark:text-white"
                >
                  <option value="ADMIN">Admin</option>
                  <option value="DOCTOR">Doctor</option>
                  <option value="NURSE">Nurse</option>
                  <option value="RECEPTIONIST">Receptionist</option>
                </select>
              </div>
              <div className="flex justify-end space-x-2">
                <Button
                  variant="secondary"
                  onClick={() => {
                    setShowUserModal(false);
                    setUserName('');
                    setUserEmail('');
                    setUserRole('NURSE');
                    setEditingUser(null);
                  }}
                >
                  Cancel
                </Button>
                <Button onClick={handleSaveUser} disabled={loading}>
                  {loading ? 'Saving...' : 'Save'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}
