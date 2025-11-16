import { useState } from 'react';
import { useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import Papa from 'papaparse';
import { Layout, Card, Button, Input, ErrorMessage } from '../components';

interface ParsedPatient {
  mrn: string;
  name: string;
}

function formatToken(token?: string | null): string {
  if (!token) return '';
  return token.startsWith('-') ? token.substring(1) : token;
}

export default function Registration() {
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [created, setCreated] = useState<Array<{ token: string }>>([]);
  const [loading, setLoading] = useState(false);
  const [token, setToken] = useState('');
  const [mrn, setMrn] = useState('');
  const [name, setName] = useState('');
  const [parsedData, setParsedData] = useState<ParsedPatient[]>([]);
  const [showPreview, setShowPreview] = useState(false);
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

  const onDrop = useCallback(async (acceptedFiles: File[]) => {
    const uploadedFile = acceptedFiles[0];
    if (!uploadedFile) return;
    
    const fileName = uploadedFile.name.toLowerCase();
    
    if (!fileName.endsWith('.csv') && !fileName.endsWith('.pdf')) {
      setError('Please upload a CSV or PDF file');
      setParsedData([]);
      setShowPreview(false);
      setFile(null);
      return;
    }
    
    setError('');
    setFile(uploadedFile);
    setLoading(true);
    setStatus('Processing file...');
    
    try {
      if (fileName.endsWith('.csv')) {
        Papa.parse(uploadedFile, {
          header: true,
          skipEmptyLines: true,
          complete: (results) => {
            const data = results.data as any[];
            const patients: ParsedPatient[] = data
              .filter(row => row.mrn && row.name)
              .map(row => ({
                mrn: String(row.mrn).trim(),
                name: String(row.name).trim(),
              }))
              .filter(p => p.mrn && p.name);
            
            if (patients.length === 0) {
              setError('No valid patient data found. CSV must have "mrn" and "name" columns with valid values.');
              setParsedData([]);
              setShowPreview(false);
              setFile(null);
              setLoading(false);
              return;
            }
            
            setParsedData(patients);
            setShowPreview(true);
            setStatus(`📋 Parsed ${patients.length} patient(s) from CSV`);
            setLoading(false);
          },
          error: (error) => {
            setError(`CSV parsing failed: ${error.message}`);
            setParsedData([]);
            setShowPreview(false);
            setFile(null);
            setLoading(false);
          },
        });
      } else if (fileName.endsWith('.pdf')) {
        const formData = new FormData();
        formData.append('file', uploadedFile);
        
        const res = await fetch(`${apiBase}/tickets/parse-pdf`, {
          method: 'POST',
          body: formData,
        });
        
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || 'PDF parsing failed');
        }
        
        const data = await res.json();
        setParsedData(data.patients || []);
        setShowPreview(true);
        setStatus(`📋 Parsed ${data.count} patient(s) from PDF`);
        setLoading(false);
      }
    } catch (err: any) {
      setError(err.message || 'File parsing failed');
      setParsedData([]);
      setShowPreview(false);
      setFile(null);
      setLoading(false);
    }
  }, [apiBase]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'text/csv': ['.csv'],
      'application/pdf': ['.pdf'],
    },
    maxFiles: 1,
  });

  async function onBatchCreate() {
    if (parsedData.length === 0) return;
    
    setLoading(true);
    setError('');
    setStatus('');
    
    try {
      const res = await fetch(`${apiBase}/tickets/bulk`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ patients: parsedData }),
      });
      
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || res.statusText);
      }
      
      const data = await res.json();
      setCreated(data.created || []);
      
      if (data.failureCount > 0) {
        const failureDetails = data.failed.map((f: any) => 
          `Row ${f.row}: ${f.mrn} - ${f.error}`
        ).join(', ');
        setStatus(`⚠️ Created ${data.success} tokens. ${data.failureCount} failed: ${failureDetails}`);
      } else {
        setStatus(`✅ Successfully created ${data.success} token${data.success !== 1 ? 's' : ''}!`);
      }
      
      setParsedData([]);
      setShowPreview(false);
      setFile(null);
    } catch (err: any) {
      setError(err.message || 'Batch creation failed');
    } finally {
      setLoading(false);
    }
  }

  async function onCreateSingle(e: React.FormEvent) {
    e.preventDefault();
    if (!mrn.trim() || !name.trim()) return;
    
    setLoading(true);
    setStatus('');
    setError('');
    
    try {
      const res = await fetch(`${apiBase}/tickets`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          mrn: mrn.trim(), 
          name: name.trim() 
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
        <Card title="Bulk Import - CSV / PDF" description="Drag & drop CSV or PDF file or click to browse">
          <div
            {...getRootProps()}
            className={`border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors ${
              isDragActive
                ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/20'
                : 'border-gray-300 dark:border-gray-600 hover:border-primary-400 dark:hover:border-primary-500'
            }`}
          >
            <input {...getInputProps()} />
            <div className="space-y-2">
              <div className="text-4xl">📄</div>
              {isDragActive ? (
                <p className="text-primary-600 dark:text-primary-400 font-medium">
                  Drop file here...
                </p>
              ) : (
                <>
                  <p className="text-gray-700 dark:text-gray-300 font-medium">
                    Drag & drop CSV or PDF file here
                  </p>
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    or click to browse
                  </p>
                </>
              )}
              {file && (
                <p className="text-xs text-gray-600 dark:text-gray-400 mt-2">
                  📎 {file.name}
                </p>
              )}
            </div>
          </div>

          {showPreview && parsedData.length > 0 && (
            <div className="mt-4 space-y-4">
              <div className="border dark:border-gray-700 rounded-lg overflow-hidden">
                <div className="max-h-64 overflow-y-auto">
                  <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                    <thead className="bg-gray-50 dark:bg-gray-800 sticky top-0">
                      <tr>
                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                          MRN
                        </th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                          Name
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white dark:bg-gray-900 divide-y divide-gray-200 dark:divide-gray-700">
                      {parsedData.map((patient, idx) => (
                        <tr key={idx}>
                          <td className="px-4 py-2 text-sm text-gray-900 dark:text-gray-100">
                            {patient.mrn}
                          </td>
                          <td className="px-4 py-2 text-sm text-gray-900 dark:text-gray-100">
                            {patient.name}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              <Button
                onClick={onBatchCreate}
                loading={loading}
                className="w-full"
              >
                Create {parsedData.length} Token{parsedData.length !== 1 ? 's' : ''}
              </Button>
            </div>
          )}
        </Card>

        <Card title="Single Patient" description="Create individual patient token manually">
          <form onSubmit={onCreateSingle} className="space-y-4">
            <Input
              label="MRN"
              placeholder="Medical Record Number"
              value={mrn}
              onChange={(e) => setMrn(e.target.value)}
              required
            />
            <Input
              label="Name"
              placeholder="Patient name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
            <Button type="submit" disabled={!mrn.trim() || !name.trim()} loading={loading} className="w-full">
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
                {formatToken(t.token)}
              </div>
            ))}
          </div>
        </Card>
      )}
    </Layout>
  );
}
