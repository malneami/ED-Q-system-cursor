import { useState } from 'react';

export default function Registration() {
	const [file, setFile] = useState<File | null>(null);
	const [status, setStatus] = useState<string>('');
	const [created, setCreated] = useState<Array<{ token: string }>>([]);
	const [token, setToken] = useState('');
	const [mrn, setMrn] = useState('');
	const [name, setName] = useState('');
	const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

	async function onUpload(e: React.FormEvent) {
		e.preventDefault();
		if (!file) return;
		setStatus('Uploading...');
		const form = new FormData();
		form.append('file', file);
		const res = await fetch(`${apiBase}/import`, {
			method: 'POST',
			body: form,
		});
		if (!res.ok) {
			const err = await res.json().catch(() => ({}));
			setStatus(`Error: ${err.error || res.statusText}`);
			return;
		}
		const data = await res.json();
		setCreated(data.created || []);
		setStatus(`Imported ${data.created?.length ?? 0} tokens`);
	}

	async function onCreateSingle(e: React.FormEvent) {
		e.preventDefault();
		setStatus('Creating token...');
		const res = await fetch(`${apiBase}/tickets`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ token: token.trim(), mrn: mrn.trim() || undefined, name: name.trim() || undefined }),
		});
		if (!res.ok) {
			const err = await res.json().catch(() => ({}));
			setStatus(`Error: ${err.error || res.statusText}`);
			return;
		}
		const data = await res.json();
		setCreated((prev) => [{ token: data.token }, ...prev]);
		setStatus('Created 1 token');
		setToken('');
		setMrn('');
		setName('');
	}

	return (
		<div style={{ fontFamily: 'ui-sans-serif, system-ui', padding: 24 }}>
			<h1>Registration – Import patients</h1>
			<form onSubmit={onUpload} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
				<input type="file" accept=".csv,.xlsx,.pdf" onChange={(e) => setFile(e.target.files?.[0] || null)} />
				<button type="submit">Upload</button>
				<div>{status}</div>
			</form>
			<div style={{ marginTop: 24 }}>
				<h2>Create single token</h2>
				<form onSubmit={onCreateSingle} style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
					<input placeholder="Token (e.g., Q-101)" value={token} onChange={(e) => setToken(e.target.value)} required />
					<input placeholder="MRN (staff-only)" value={mrn} onChange={(e) => setMrn(e.target.value)} />
					<input placeholder="Name (staff-only)" value={name} onChange={(e) => setName(e.target.value)} />
					<button type="submit">Create</button>
				</form>
			</div>
			{created.length > 0 && (
				<div style={{ marginTop: 16 }}>
					<h3>Created tokens</h3>
					<ul>
						{created.map((t, i) => <li key={i}>{t.token}</li>)}
					</ul>
				</div>
			)}
		</div>
	);
}


