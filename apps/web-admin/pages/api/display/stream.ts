import type { NextApiRequest, NextApiResponse } from 'next';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const abortController = new AbortController();
  
  req.on('close', () => {
    abortController.abort();
  });

  try {
    const backendUrl = 'http://localhost:3000/display/stream';
    
    const response = await fetch(backendUrl, {
      headers: {
        'Accept': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      },
      signal: abortController.signal,
    });

    if (!response.ok) {
      throw new Error(`Backend returned ${response.status}`);
    }

    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
    });

    if (!response.body) {
      throw new Error('No response body from backend');
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();

    try {
      while (true) {
        const { done, value } = await reader.read();
        
        if (done) {
          res.end();
          break;
        }

        const chunk = decoder.decode(value, { stream: true });
        res.write(chunk);
      }
    } catch (error) {
      console.error('SSE stream error:', error);
      res.end();
      throw error;
    } finally {
      reader.cancel();
    }
  } catch (error) {
    console.error('SSE proxy error:', error);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Failed to connect to backend SSE stream' });
    } else {
      res.end();
    }
  }
}
