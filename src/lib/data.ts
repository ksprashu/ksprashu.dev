import { readFileSync, existsSync } from 'node:fs';
import { load as yamlLoad } from 'js-yaml';
import { marked } from 'marked';
import { pathToFileURL } from 'node:url';

const yaml = { load: yamlLoad };
const root = pathToFileURL(process.cwd() + '/');
const read = (p: string) => readFileSync(new URL(p, root), 'utf8');
const y = <T>(p: string): T => yaml.load(read(p)) as T;
const feed = <T>(name: string, fallback: T): T => {
  const f = new URL(`data/feeds/${name}.json`, root);
  return existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')) as T) : fallback;
};

export type Link = { label: string; display?: string; url: string; icon: string; featured?: boolean };
export type Talk = {
  date: string | number;
  event: string;
  title?: string;
  place?: string;
  meta?: string;
  kind?: string;
  gdg?: boolean;
  video?: string;
  slides?: string;
  link?: string;
};
export type Spotlight = {
  id: string;
  url: string;
  badge: string;
  badgeTone: 'amber' | 'sky' | 'emerald';
  fallback: string;
  meta: string;
  title: string;
  summary: string;
  channel: string;
};
export type JourneyStop = {
  id: string;
  years: string;
  chapter: string;
  theme: 'amber' | 'sky' | 'indigo' | 'emerald';
  org: string;
  role: string;
  period: string;
  tags: string[];
  points: string[];
};
export type Post = { title: string; url: string; date: string; tags: string[]; image?: string | null; excerpt?: string };
export type Repo = { name: string; url: string; description: string | null; stars: number; language: string | null; created: string };
export type Video = { title: string; id: string; url: string; thumb: string; date: string };

export type NormalizedTalk = {
  year: string;
  bucket: '2026' | '2024-2025' | '2022-2023' | 'earlier';
  event: string;
  title: string;
  meta: string;
  gdg: boolean;
  keynote: boolean;
  video: boolean;
  podcast: boolean;
  url: string;
};

export type NormalizedPost = {
  title: string;
  url: string;
  formattedDate: string;
  excerpt: string;
  tags: string[];
  categories: string[];
};

export type NormalizedRepo = {
  name: string;
  url: string;
  desc: string;
  lang: string;
  stars: number | null;
  group: 'featured' | 'recent';
  badge: string;
};

export type NowCard = { label: string; html: string };

export const profile = y<{
  name: string;
  handle: string;
  role: string;
  org: string;
  location: string;
  thesis: string;
  intro: string;
  speaker_availability: string;
  speaker_bio: string;
  links: Link[];
  youtube: { channel_id: string; talks_playlist: string };
  medium_feed: string;
  github_user: string;
}>('data/profile.yaml');

export const spotlights = y<Spotlight[]>('data/spotlights.yaml');
export const journey = y<JourneyStop[]>('data/journey.yaml');
export const impact = y<{ title: string; text: string }[]>('data/impact.yaml');
export const talks = y<Talk[]>('data/talks.yaml').map((t) => ({ ...t, date: String(t.date) }));
export const posts = feed<{ items: Post[] }>('medium', { items: [] }).items;
export const github = feed<{ publicRepos?: number; items: Repo[]; recent: Repo[] }>('github', { items: [], recent: [] });
export const talkVideos = feed<{ items: Video[] }>('youtube-talks', { items: [] }).items;

export const hasHeadshot = existsSync(new URL('public/headshot.jpg', root));
export const hasAvatar = existsSync(new URL('public/avatar.png', root));

export const stages = [
  'Bengaluru',
  'Taipei',
  'Surabaya',
  'Singapore',
  'Hong Kong',
  'New Delhi',
  'Hyderabad',
  'Jaipur',
  'Udaipur',
  'Kolkata',
  'Indore',
  'Mumbai',
];

export const fmtDate = (d: string, opts: Intl.DateTimeFormatOptions = { month: 'short', year: 'numeric' }) => {
  const parts = String(d).split('-');
  if (parts.length === 1) return parts[0];
  const date = new Date(parts.length === 2 ? `${d}-01T00:00:00Z` : d);
  return date.toLocaleDateString('en-GB', { ...opts, timeZone: 'UTC' });
};

function parseNowCards(raw: string): NowCard[] {
  const sections = raw.trim().split(/^###\s+/m).filter(Boolean);
  if (sections.length === 0 || !raw.includes('### ')) {
    return [{ label: 'FOCUS', html: marked.parse(raw) as string }];
  }
  return sections.map((block) => {
    const idx = block.indexOf('\n');
    const heading = (idx === -1 ? block : block.slice(0, idx)).trim();
    const body = (idx === -1 ? '' : block.slice(idx + 1)).trim();
    return {
      label: heading.toUpperCase(),
      html: marked.parseInline(body) as string,
    };
  });
}

export const nowCards: NowCard[] = parseNowCards(read('data/now.md'));

function extractYoutubeId(url?: string): string | null {
  if (!url) return null;
  const match = url.match(/(?:youtube\.com\/watch\?[^#]*v=|youtu\.be\/)([A-Za-z0-9_-]{6,})/);
  return match?.[1] ?? null;
}

function toBucket(year: string): NormalizedTalk['bucket'] {
  const y = Number(year);
  if (y >= 2026) return '2026';
  if (y >= 2024) return '2024-2025';
  if (y >= 2022) return '2022-2023';
  return 'earlier';
}

const playlistUrl = `https://www.youtube.com/playlist?list=${profile.youtube.talks_playlist}`;
const knownVideoIds = new Set<string>();

const curatedTalks: NormalizedTalk[] = talks.map((t) => {
  const year = String(t.date).slice(0, 4);
  const vId = extractYoutubeId(t.video) ?? extractYoutubeId(t.link);
  if (vId) knownVideoIds.add(vId);
  const meta =
    t.meta ||
    [String(t.date).length > 4 ? fmtDate(String(t.date)) : String(t.date), t.place].filter(Boolean).join(' · ');
  return {
    year,
    bucket: toBucket(year),
    event: t.event,
    title: t.title ?? '',
    meta,
    gdg: Boolean(t.gdg) || /\b(gdg|devfest|community day)\b/i.test(t.event),
    keynote: t.kind === 'keynote',
    video: Boolean(t.video),
    podcast: t.kind === 'podcast' || t.kind === 'panel',
    url: t.video || t.link || t.slides || playlistUrl,
  };
});

const extraFeedTalks: NormalizedTalk[] = talkVideos
  .filter((v) => v.id && !knownVideoIds.has(v.id))
  .map((v) => {
    const year = v.date.slice(0, 4);
    return {
      year,
      bucket: toBucket(year),
      event: v.title,
      title: 'Public Talks Playlist',
      meta: fmtDate(v.date),
      gdg: /\b(gdg|devfest|community day)\b/i.test(v.title),
      keynote: /\bkeynote\b/i.test(v.title),
      video: true,
      podcast: /\b(podcast|panel|interview)\b/i.test(v.title),
      url: v.url,
    };
  });

export const normalizedTalks: NormalizedTalk[] = [...curatedTalks, ...extraFeedTalks].sort((a, b) =>
  b.year.localeCompare(a.year),
);

export const normalizedPosts: NormalizedPost[] = posts.map((p) => {
  const tags = (p.tags ?? []).slice(0, 3);
  const haystack = `${p.title} ${tags.join(' ')}`;
  const categories: string[] = [];
  if (/antigravity/i.test(haystack)) categories.push('antigravity');
  if (/gemini[- ]cli/i.test(haystack)) categories.push('gemini-cli');
  if (/stitch|ui-design|production|cloud-run|remote-work|agent-harness/i.test(haystack)) {
    categories.push('production');
  }
  return {
    title: p.title,
    url: p.url,
    formattedDate: fmtDate(p.date, { day: 'numeric', month: 'short', year: 'numeric' }),
    excerpt: p.excerpt ?? '',
    tags,
    categories,
  };
});

function repoBadge(name: string, stars: number, group: 'featured' | 'recent'): string {
  if (group === 'recent') return 'NEW';
  if (/mcp/i.test(name)) return 'MCP';
  if (/adk/i.test(name)) return 'ADK';
  if (/cloudrun/i.test(name)) return 'CLOUD RUN';
  if (stars >= 15) return 'POPULAR';
  return 'PINNED';
}

export const normalizedRepos: NormalizedRepo[] = [
  ...github.items.map((r) => ({
    name: r.name,
    url: r.url,
    desc: r.description ?? '',
    lang: r.language || 'GitHub',
    stars: r.stars,
    group: 'featured' as const,
    badge: repoBadge(r.name, r.stars, 'featured'),
  })),
  ...github.recent.map((r) => ({
    name: r.name,
    url: r.url,
    desc: r.description ?? '',
    lang: r.language || 'GitHub',
    stars: r.stars > 0 ? r.stars : null,
    group: 'recent' as const,
    badge: 'NEW',
  })),
];
