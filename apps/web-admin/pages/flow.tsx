import { useEffect, useMemo, useState } from 'react';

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
	const [selectedRoom, setSelectedRoom] = useState<string>('');
	const [transferTo, setTransferTo] = useState<Record<string, string>>({});
	const [boosting, setBoosting] = useState<string>('');

	useEffect(() => {
		fetch(`${apiBase}/zones`).then((r) => r.json()).then((z) => {
			setZones(z);
			if (z.length > 0) setSelectedZone(z[0].id);
		});
		fetch(`${apiBase}/rooms`).then((r) => r.json()).then(setRooms);
	}, []);

	useEffect(() => {
		if (!selectedZone) return;
		const interval = setInterval(async () => {
			const data = await fetch(`${apiBase}/queues/${selectedZone}`).then((r) => r.json()).catch(() => null);
			setQueue(data?.queue || []);
		}, 1500);
		return () => clearInterval(interval);
	}, [selectedZone]);

	const zoneRooms = useMemo(() => rooms.filter((r) => r.zoneId === selectedZone), [rooms, selectedZone]);

	async function callNext(roomCode?: string) {
		const url = new URL(`${apiBase}/queues/${selectedZone}/call-next`);
		if (roomCode) url.searchParams.set('roomCode', roomCode);
		const res = await fetch(url, { method: 'POST' });
		if (!res.ok) {
			const err = await res.json().catch(() => ({}));
			setStatus(`Error: ${err.error || res.statusText}`);
			return;
		}
		setStatus('Called');
	}

	async function boostAndCall(ticketId: string) {
		setBoosting(ticketId);
		// Boost priority to emulate manual override
		const res1 = await fetch(`${apiBase}/tickets/${ticketId}`, {
			method: 'PATCH',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ manualPriorityBoost: 50 }),
		});
		if (!res1.ok) {
			const err = await res1.json().catch(() => ({}));
			setStatus(`Error boosting: ${err.error || res1.statusText}`);
			setBoosting('');
			return;
		}
		await callNext(selectedRoom || undefined);
		setBoosting('');
	}

	async function doTransfer(ticketId: string, toZoneId?: string) {
		const target = toZoneId || transferTo[ticketId];
		if (!target) {
			setStatus('Select transfer zone');
			return;
		}
		const res = await fetch(`${apiBase}/tickets/${ticketId}/transfer`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ toZoneId: target }),
		});
		if (!res.ok) {
			const err = await res.json().catch(() => ({}));
			setStatus(`Error: ${err.error || res.statusText}`);
			return;
		}
		setStatus('Transferred');
	}

	async function markComplete(ticketId: string) {
		const res = await fetch(`${apiBase}/tickets/${ticketId}/complete`, { method: 'POST' });
		if (!res.ok) {
			const err = await res.json().catch(() => ({}));
			setStatus(`Error: ${err.error || res.statusText}`);
			return;
		}
		setStatus('Completed');
	}

	async function markNoShow(ticketId: string) {
	 const res = await fetch(`${apiBase}/tickets/${ticketId}/noshow`, { method: 'POST' });
		if (!res.ok) {
			const err = await res.json().catch(() => ({}));
			setStatus(`Error: ${err.error || res.statusText}`);
			return;
		}
		setStatus('No-show recorded');
	}

	return (
		<div style={{ fontFamily: 'ui-sans-serif, system-ui', padding: 24 }}>
			<h1 style={{ position: 'sticky', top: 0, background: 'white', paddingBottom: 8, marginTop: 0 }}>Flow Board</h1>
			<div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
				<label>Zone</label>
				<select value={selectedZone} onChange={(e) => setSelectedZone(e.target.value)}>
					{zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}
				</select>
				<div>{status}</div>
			</div>
			<div style={{ marginTop: 16 }}>
				<label>Room</label>
				<select value={selectedRoom} onChange={(e) => setSelectedRoom(e.target.value)}>
					<option value="">(none)</option>
					{zoneRooms.map((r) => <option key={r.id} value={r.code}>{r.code}</option>)}
				</select>
				<button onClick={() => callNext(selectedRoom || undefined)} style={{ marginLeft: 8 }}>Call next</button>
			</div>
			<table style={{ marginTop: 16, borderCollapse: 'collapse', width: '100%' }}>
				<thead>
					<tr>
						<th style={{ textAlign: 'left', borderBottom: '1px solid #ccc', padding: 8 }}>Token</th>
						<th style={{ textAlign: 'left', borderBottom: '1px solid #ccc', padding: 8 }}>CTAS</th>
						<th style={{ textAlign: 'left', borderBottom: '1px solid #ccc', padding: 8 }}>Waiting since</th>
						<th style={{ textAlign: 'left', borderBottom: '1px solid #ccc', padding: 8 }}>Score</th>
						<th style={{ textAlign: 'left', borderBottom: '1px solid #ccc', padding: 8 }}>Actions</th>
					</tr>
				</thead>
				<tbody>
					{queue.map((row, idx) => (
						<tr key={idx} style={{ background: idx % 2 === 0 ? '#fafafa' : 'transparent' }}>
							<td style={{ padding: 8 }}>{row.ticket?.token}</td>
							<td style={{ padding: 8 }}>{row.ticket?.ctasLevel ?? '-'}</td>
							<td style={{ padding: 8 }}>{new Date(row.queueEntry?.createdAt).toLocaleTimeString()}</td>
							<td style={{ padding: 8 }}>{row.queueEntry?.priorityScore ?? '-'}</td>
							<td style={{ padding: 8 }}>
								<button disabled={boosting === row.ticket?.id} onClick={() => boostAndCall(row.ticket?.id)}>Call this</button>
								<span style={{ marginLeft: 8 }} />
								<select value={transferTo[row.ticket?.id] ?? ''} onChange={(e) => setTransferTo((m) => ({ ...m, [row.ticket?.id]: e.target.value }))}>
									<option value="">Transfer to…</option>
									{zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}
								</select>
								<button onClick={() => doTransfer(row.ticket?.id)}>Go</button>
								<span style={{ marginLeft: 8 }} />
								<button onClick={() => markComplete(row.ticket?.id)}>Complete</button>
								<button style={{ marginLeft: 6 }} onClick={() => markNoShow(row.ticket?.id)}>No-show</button>
							</td>
						</tr>
					))}
					{queue.length === 0 && (
						<tr><td colSpan={4} style={{ padding: 8, opacity: 0.7 }}>No tickets waiting</td></tr>
					)}
				</tbody>
			</table>
		</div>
	);
}


