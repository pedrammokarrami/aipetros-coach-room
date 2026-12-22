/**
 * Real YouTube guides discovered through the live coach's own search.
 *
 * A video is only shown when a YouTube URL came back from the coach answer
 * (its sources or its markdown). When no video URL came back, the panel links
 * to the YouTube search page instead of embedding an unrelated clip.
 */
import { askLiveCoach } from './coach-api';
import type { VideoGuide } from './types';

const YOUTUBE_PATTERN =
  /(?:https?:\/\/)?(?:www\.)?(?:youtube\.com\/(?:watch\?[^\s<>"')]*?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/gi;

function videoIdOf(url: string): string {
  const match = [...String(url || '').matchAll(YOUTUBE_PATTERN)];
  return match.length ? match[match.length - 1][1] : '';
}

export function youtubeSearchUrl(query: string, language = 'en'): string {
  const clean = String(query || '').replace(/\s+/g, ' ').trim() || 'game guide';
  const hl = String(language || 'en').toLowerCase().split(/[-_]/)[0] || 'en';
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(clean)}&hl=${encodeURIComponent(hl)}`;
}

export function makeVideoGuide(title: string, url: string): VideoGuide | null {
  const id = videoIdOf(url);
  if (!id || !/^[A-Za-z0-9_-]{11}$/.test(id)) return null;
  const safeTitle = String(title || '').replace(/\s+/g, ' ').trim() || 'YouTube guide';
  return {
    id,
    title: safeTitle.slice(0, 180),
    url: `https://www.youtube.com/watch?v=${id}`,
    embedUrl: `https://www.youtube-nocookie.com/embed/${id}`,
    provider: 'YouTube',
    thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
  };
}

export function extractVideoGuides(
  sources: Array<{ title?: string; url?: string }>,
  markdown = '',
): VideoGuide[] {
  const out: VideoGuide[] = [];
  const seen = new Set<string>();
  const add = (title: string, url: string) => {
    const guide = makeVideoGuide(title, url);
    if (!guide || seen.has(guide.id)) return;
    seen.add(guide.id);
    out.push(guide);
  };
  for (const source of sources || []) {
    add(String(source.title || ''), String(source.url || ''));
  }
  const fromMarkdown = [...String(markdown || '').matchAll(/\[([^\]]{2,160})\]\((https?:\/\/[^)\s]+)\)/g)];
  for (const match of fromMarkdown) {
    add(match[1], match[2]);
  }
  const plain = String(markdown || '').match(YOUTUBE_PATTERN) || [];
  for (const url of plain) add('YouTube guide', url);
  return out.slice(0, 4);
}

export async function discoverVideoGuides(params: {
  gameName: string;
  question: string;
  language: string;
  signal?: AbortSignal;
}): Promise<VideoGuide[]> {
  const query = [params.gameName, params.question, 'tutorial guide'].filter(Boolean).join(' ').trim();
  const payload = await askLiveCoach({
    question: `Find real YouTube video tutorials for: ${query.slice(0, 160)}. Prefer beginner guides, objective walkthroughs and official channels. Return YouTube links with their titles.`,
    game: params.gameName || undefined,
    topic: 'video guides',
    language: params.language,
    timeoutMs: 14_000,
    signal: params.signal,
  });
  if (!payload) return [];
  return extractVideoGuides(
    [...payload.structured.sources, ...(Array.isArray(payload.structured.sources) ? [] : [])],
    payload.markdown,
  );
}
