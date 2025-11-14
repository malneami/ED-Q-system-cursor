import { useEffect, useState } from 'react';

type Zone = { id: string; name: string };
type Ticket = { id: string; token: string; status: string; mrn?: string; name?: string };

export default function Triage() {
	const [zones, setZones] = useState<Zone[]>([]);
	const [pretriage, setPretriage] = useState<Ticket[]>([]);
	const [status, setStatus] = useState('');
	const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
	const [ctasById, setCtasById] = useState<Record<string, number>>({});
	const [zoneById, setZoneById] = useState<Record<string, string>>({});
	const [loading, setLoading] = useState<boolean>(false);

	useEffect(() => {
		fetch(`${apiBase}/zones`).then((r) => r.json()).then(setZones);
		const interval = setInterval(async () => {
			const tickets = await fetch(`${apiBase}/tickets`).then((r) => r.json()).catch(() => []);
			setPretriage((tickets || []).filter((t: Ticket) => t.status === 'pretriage'));
		}, 2000);
		return () => clearInterval(interval);
	}, []);

	function suggestZoneIdForCtas(ctas?: number): string | undefined {
		if (!ctas) return undefined;
		// Simple mapping by name
		const byName = (n: string) => zones.find((z) => z.name.toLowerCase().includes(n))?.id;
		if (ctas === 1) return byName('resuscitation') || byName('resus') || byName('acute');
		if (ctas === 2) return byName('acute') || byName('resuscitation') || byName('resus');
		if (ctas === 3) return byName('acute');
		if (ctas === 4 || ctas === 5) return byName('fast track') || byName('rapid');
		return undefined;
	}

	function onSelectCtas(ticketId: string, ctas: number) {
		setCtasById((m) => ({ ...m, [ticketId]: ctas }));
		// If no destination chosen yet, auto-suggest based on CTAS
		if (!zoneById[ticketId]) {
			const suggested = suggestZoneIdForCtas(ctas);
			if (suggested) setZoneById((m) => ({ ...m, [ticketId]: suggested }));
		}
	}

	async function triageTicket(id: string) {
		const ctasLevel = ctasById[id];
		const destZoneId = zoneById[id] || zones[0]?.id;
		if (!ctasLevel || ctasLevel < 1 || ctasLevel > 5) {
			setStatus('Select CTAS 1–5');
			return;
		}
		if (!destZoneId) {
			setStatus('Select destination zone');
			return;
		}
		setLoading(true);
		const zone = zones.find((z) => z.id === destZoneId) || zones[0];
		const res = await fetch(`${apiBase}/tickets/${id}`, {
			method: 'PATCH',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ ctasLevel, destinationZoneId: zone.id }),
		});
		setLoading(false);
		if (!res.ok) {
			const err = await res.json().catch(() => ({}));
			setStatus(`Error: ${err.error || res.statusText}`);
			return;
		}
		setStatus('Updated');
	}

	return (
		<div style={{ fontFamily: 'ui-sans-serif, system-ui', padding: 24 }}>
			<h1>Triage</h1>
			<div style={{ opacity: 0.7, marginBottom: 12 }}>Assign CTAS and destination zone. This pilot screen polls pretriage list.</div>
			<div>{loading ? 'Saving…' : status}</div>
			<table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 8 }}>
				<thead>
					<tr>
						<th style={{ textAlign: 'left', borderBottom: '1px solid #ccc', padding: 8 }}>Token</th>
						<th style={{ textAlign: 'left', borderBottom: '1px solid #ccc', padding: 8 }}>MRN</th>
						<th style={{ textAlign: 'left', borderBottom: '1px solid #ccc', padding: 8 }}>Name</th>
						<th style={{ textAlign: 'left', borderBottom: '1px solid #ccc', padding: 8 }}>CTAS</th>
						<th style={{ textAlign: 'left', borderBottom: '1px solid #ccc', padding: 8 }}>Destination</th>
						<th style={{ textAlign: 'left', borderBottom: '1px solid #ccc', padding: 8 }} />
					</tr>
				</thead>
				<tbody>
					{pretriage.map((t) => (
						<tr key={t.id}>
							<td style={{ padding: 8, fontWeight: 700 }}>{t.token}</td>
							<td style={{ padding: 8 }}>{t.mrn || '-'}</td>
							<td style={{ padding: 8 }}>{t.name || '-'}</td>
							<td style={{ padding: 8 }}>
								<div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
									<select value={ctasById[t.id] ?? ''} onChange={(e) => onSelectCtas(t.id, Number(e.target.value))}>
									<option value="">Select</option>
									<option value={1}>CTAS 1</option>
									<option value={2}>CTAS 2</option>
									<option value={3}>CTAS 3</option>
									<option value={4}>CTAS 4</option>
									<option value={5}>CTAS 5</option>
								</select>
									<div>
										<button onClick={() => onSelectCtas(t.id, 1)}>1</button>
										<button onClick={() => onSelectCtas(t.id, 2)} style={{ marginLeft: 4 }}>2</button>
										<button onClick={() => onSelectCtas(t.id, 3)} style={{ marginLeft: 4 }}>3</button>
										<button onClick={() => onSelectCtas(t.id, 4)} style={{ marginLeft: 4 }}>4</button>
										<button onClick={() => onSelectCtas(t.id, 5)} style={{ marginLeft: 4 }}>5</button>
									</div>
								</div>
							</td>
							<td style={{ padding: 8 }}>
								<select value={zoneById[t.id] ?? ''} onChange={(e) => setZoneById((m) => ({ ...m, [t.id]: e.target.value }))}>
									<option value="">Select zone</option>
									{zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}
								</select>
							</td>
							<td style={{ padding: 8 }}>
								<button onClick={() => triageTicket(t.id)}>Assign</button>
							</td>
						</tr>
					))}
					{pretriage.length === 0 && (
						<tr><td colSpan={6} style={{ padding: 8, opacity: 0.7 }}>No tokens in pretriage (upload via Registration)</td></tr>
					)}
				</tbody>
			</table>
		</div>
	);
}


