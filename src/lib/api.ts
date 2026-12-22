import type { Essay, ToolkitKind, WritingFeedback } from '../types';
import { drillId, type DrillItem, type DrillMode } from './drills';
import { normalizeEssay } from './essay';

export interface ApiStatus {
  ai: boolean;
  model: string;
  cloud?: boolean;
  defaultKey?: string;
}

export interface FeedItem {
  title: string;
  link: string;
  date: string;
}

export async function fetchFeed(url: string): Promise<FeedItem[]> {
  let res: Response;
  try {
    res = await fetch(`/api/feed?url=${encodeURIComponent(url)}`);
  } catch {
    throw new Error('Could not reach the API.');
  }
  const data = (await res.json().catch(() => null)) as { items?: FeedItem[]; error?: string } | null;
  if (!res.ok || !data?.items) throw new Error(data?.error || `Request failed (${res.status})`);
  return data.items;
}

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

export async function getApiStatus(): Promise<ApiStatus | null> {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

/** Stage 1: fetch clean article text for a URL (r.jina.ai, then a direct fetch, on the server). */
export async function extractFromUrl(url: string): Promise<string> {
  const { text } = await post<{ text: string }>('/api/extract', { url });
  return text;
}

/** Stage 2: turn a topic, data or article text into a clear essay with a vocabulary bank. */
export async function generateEssay(text: string, sourceUrl = ''): Promise<Essay> {
  const { essay } = await post<{ essay: unknown }>('/api/generate', { text, sourceUrl });
  return normalizeEssay(essay);
}

/** Editor feedback on a learner's draft, in the context of the lesson it belongs to. */
export async function reviewWriting(draft: string, essay: Essay): Promise<WritingFeedback> {
  const studio = essay.writing_studio;
  const chunks = studio?.vocabulary_chunks_to_use ?? [];
  const lemmas = chunks.length ? [] : studio?.target_c1_lemmas.length ? studio.target_c1_lemmas : targetLemmas(essay);
  const { feedback } = await post<{ feedback: WritingFeedback }>('/api/review', {
    draft,
    context: {
      title: essay.title,
      summary: essay.source_summary,
      prompt: studio?.writing_prompt_vi ?? '',
      essay: essay.paragraphs.map((p) => p.text).join('\n\n'),
      lemmas,
      facts: studio?.source_facts ?? [],
      chunks,
    },
  });
  return feedback;
}

/** Custom Prompt Studio: an essay and lesson that teach what the learner asked for, as deep as it needs. */
export async function generateOriginalEssay(req: { prompt: string; angle: string; preset: string }): Promise<Essay> {
  const { essay } = await post<{ essay: unknown }>('/api/generate', { mode: 'creative', user_prompt: req.prompt, steering_angle: req.angle, preset_category: req.preset });
  return normalizeEssay(essay);
}

export interface DrillRequest {
  tab: ToolkitKind;
  mode: DrillMode;
  focus: string;
  topic: string;
  seed: string;
  verbs: string[];
  avoid: string[];
}

/** A fresh batch of AI exercises for one Writing Toolkit drill. */
export async function generateDrills(req: DrillRequest): Promise<DrillItem[]> {
  const { items } = await post<{ items: { prompt: string; options: string[]; answer: string; tag: string; hint_vi: string; why_vi: string }[] }>('/api/drill', req);
  return items.map((it) => ({ ...it, id: drillId(req.tab, req.mode, it.prompt), tab: req.tab, drill: req.mode, options: it.options.join(' | ') }));
}

/** Vietnamese meaning and usage guidance for up to 40 saved phrases or patterns. */
export async function translateNotes(items: { phrase: string; meaning: string; tip: string }[]): Promise<{ phrase: string; meaning_vi: string; usage_tip_vi: string }[]> {
  return (await post<{ items: { phrase: string; meaning_vi: string; usage_tip_vi: string }[] }>('/api/translate', { items })).items;
}

/** Lemmas to aim for when the essay came without a writing brief. */
export function targetLemmas(essay: Essay): string[] {
  const all = essay.paragraphs.flatMap((p) => p.highlights.map((h) => (h.lemma || h.phrase).toLowerCase()));
  return [...new Set(all)].slice(0, 6);
}
