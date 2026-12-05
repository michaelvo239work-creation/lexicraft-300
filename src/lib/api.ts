import type { Essay } from '../types';
import { normalizeEssay } from './essay';

async function post<T>(path: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('Could not reach the local API. Is `npm run dev` running?');
  }
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    /* non-JSON response */
  }
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return data as T;
}

export async function getApiStatus(): Promise<{ ai: boolean; model: string; cloud?: boolean } | null> {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

/** Stage 1: fetch clean article text for a URL (via r.jina.ai on the server). */
export async function extractFromUrl(url: string): Promise<string> {
  const { text } = await post<{ text: string }>('/api/extract', { url });
  return text;
}

/** Stage 2: turn source text into a structured 300-word essay. */
export async function generateEssay(text: string): Promise<Essay> {
  const { essay } = await post<{ essay: unknown }>('/api/generate', { text });
  return normalizeEssay(essay);
}
