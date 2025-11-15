import { useState } from 'react';
import { Layout, Card, Button, Input, ErrorMessage } from '../components';

export default function Registration() {
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [created, setCreated] = useState<Array<{ token: string }>>([]);
  const [loading, setLoading] = useState(false);
  const [token, setToken] = useState('');
  const [mrn, setMrn] = useState('');
  const [name, setName] = useState('');
  const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

  async function onUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    
    setLoading(true);
    setStatus('');
    setError('');
    
    const form = new FormData();
    form.append('file', file);
    
    try {
      const res = await fetch(`${apiBase}/import`, {
        method: 'POST',
        body: form,
      });
      
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || res.statusText);
      }
      
      const data = await res.json();
      setCreated(data.created || []);
      setStatus(`✅ Successfully imported ${data.created?.length ?? 0} tokens`);
      setFile(null);
    } catch (err: any) {
      setError(err.message || 'Upload failed');
    } finally {
      setLoading(false);
    }
  }

  async function onCreateSingle(e: React.FormEvent) {
    e.preventDefault();
    if (!token.trim()) return;
    
    setLoading(true);
    setStatus('');
    setError('');
    
    try {
      const res = await fetch(`${apiBase}/tickets`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          token: token.trim(), 
          mrn: mrn.trim() || undefined, 
          name: name.trim() || undefined 
        }),
      });
      
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || res.statusText);
      }
      
      const data = await res.json();
      setCreated((prev) => [{ token: data.token }, ...prev]);
      setStatus(`✅ Created token: ${data.token}`);
      setToken('');
      setMrn('');
      setName('');
    } catch (err: any) {
      setError(err.message || 'Creation failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <Layout title="Patient Registration">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card title="Bulk Import" description="Upload CSV, XLSX, or PDF files to import multiple patients">
          <form onSubmit={onUpload} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Select file
              </label>
              <input
                type="file"
                accept=".csv,.xlsx,.pdf"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="block w-full text-sm text-gray-900 dark:text-gray-300 
                  file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 
                  file:text-sm file:font-semibold file:bg-primary-50 file:text-primary-700 
                  hover:file:bg-primary-100 dark:file:bg-primary-900 dark:file:text-primary-200"
              />
            </div>
            <Button type="submit" disabled={!file} loading={loading} className="w-full">
              Upload & Import
            </Button>
          </form>
        </Card>

        <Card title="Single Patient" description="Create individual patient token manually">
          <form onSubmit={onCreateSingle} className="space-y-4">
            <Input
              label="Token"
              placeholder="e.g., Q-101"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              required
            />
            <Input
              label="MRN (Optional)"
              placeholder="Medical Record Number"
              value={mrn}
              onChange={(e) => setMrn(e.target.value)}
            />
            <Input
              label="Name (Optional)"
              placeholder="Patient name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Button type="submit" disabled={!token.trim()} loading={loading} className="w-full">
              Create Token
            </Button>
          </form>
        </Card>
      </div>

      {status && (
        <div className="mt-6 p-4 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-lg">
          <p className="text-green-800 dark:text-green-200">{status}</p>
        </div>
      )}

      {error && (
        <div className="mt-6">
          <ErrorMessage message={error} onRetry={() => setError('')} />
        </div>
      )}

      {created.length > 0 && (
        <Card className="mt-6" title="Recently Created Tokens">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {created.map((t, i) => (
              <div
                key={i}
                className="bg-primary-50 dark:bg-primary-900/30 border border-primary-200 dark:border-primary-800 rounded-lg px-4 py-3 text-center font-semibold text-primary-700 dark:text-primary-300 animate-fade-in"
              >
                {t.token}
              </div>
            ))}
          </div>
        </Card>
      )}
    </Layout>
  );
}
