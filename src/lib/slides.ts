import type { Deck, Density, Slide, SlideLayout, ThemeId } from '../types';
import { inlineToPlain } from './markdown';
import { uid } from './utils';

export interface SlideTheme {
  id: ThemeId;
  name: string;
  vibe: string;
  bg: string;
  surface: string;
  text: string;
  muted: string;
  accent: string;
  accent2: string;
  titleFont: 'serif' | 'sans';
  titleWeight: number;
}

export const THEMES: Record<ThemeId, SlideTheme> = {
  editorial: {
    id: 'editorial',
    name: 'Editorial',
    vibe: 'Warm paper, serif headlines, terracotta accents',
    bg: '#F7F1E7',
    surface: '#EFE4D4',
    text: '#1F2A2A',
    muted: '#6E6B63',
    accent: '#E15C3B',
    accent2: '#2A7565',
    titleFont: 'serif',
    titleWeight: 600,
  },
  midnight: {
    id: 'midnight',
    name: 'Midnight',
    vibe: 'Deep navy, crisp type, electric lime',
    bg: '#111827',
    surface: '#1D293D',
    text: '#F4F7FB',
    muted: '#9BA9BF',
    accent: '#C8F065',
    accent2: '#6ED3F2',
    titleFont: 'sans',
    titleWeight: 700,
  },
  botanic: {
    id: 'botanic',
    name: 'Botanic',
    vibe: 'Soft sage, garden green, warm ochre',
    bg: '#F2F4EC',
    surface: '#E3EAD8',
    text: '#1F3428',
    muted: '#5F7263',
    accent: '#2E6B4F',
    accent2: '#D9A441',
    titleFont: 'serif',
    titleWeight: 600,
  },
  sunbeam: {
    id: 'sunbeam',
    name: 'Sunbeam',
    vibe: 'Butter yellow, bold coral, clear blue',
    bg: '#FFF2D2',
    surface: '#FFE6AB',
    text: '#2E1D12',
    muted: '#79614D',
    accent: '#EC5A2B',
    accent2: '#2F5C89',
    titleFont: 'serif',
    titleWeight: 600,
  },
  swiss: {
    id: 'swiss',
    name: 'Swiss',
    vibe: 'Gallery white, black type, signal red',
    bg: '#F7F6F2',
    surface: '#ECEBE5',
    text: '#121212',
    muted: '#626262',
    accent: '#E33B2E',
    accent2: '#121212',
    titleFont: 'sans',
    titleWeight: 700,
  },
};

export const THEME_LIST: SlideTheme[] = [THEMES.editorial, THEMES.midnight, THEMES.botanic, THEMES.sunbeam, THEMES.swiss];

export function getTheme(id: string | undefined): SlideTheme {
  return (THEMES as Record<string, SlideTheme>)[id ?? ''] ?? THEMES.editorial;
}

export const BODY_FONT_CSS = "'DM Sans Variable', 'DM Sans', 'Segoe UI', sans-serif";
export const TITLE_FONT_CSS = "'Fraunces Variable', 'Fraunces', Georgia, serif";

export function themeTitleFontCss(theme: SlideTheme): string {
  return theme.titleFont === 'serif' ? TITLE_FONT_CSS : BODY_FONT_CSS;
}

export const LAYOUT_LABELS: Record<SlideLayout, string> = {
  cover: 'Cover',
  section: 'Section break',
  bullets: 'Bullet points',
  twoCol: 'Two columns',
  quote: 'Quote',
  stat: 'Big number',
  closing: 'Closing',
};

export const LAYOUT_HINTS: Record<SlideLayout, string> = {
  cover: 'Open with a strong title and a short subtitle.',
  section: 'Mark the start of a new part of your talk.',
  bullets: 'One clear point per line. Keep lines easy to scan.',
  twoCol: 'Use two lists side by side to compare or group ideas.',
  quote: 'Give one idea room to breathe.',
  stat: 'Lead with a number, then explain what it means.',
  closing: 'End with a clear takeaway or a warm thank-you.',
};

export const LAYOUTS: SlideLayout[] = ['cover', 'section', 'bullets', 'twoCol', 'quote', 'stat', 'closing'];

export const DENSITY_LABELS: Record<Density, string> = {
  concise: 'Concise',
  balanced: 'Balanced',
  detailed: 'Detailed',
};

export const DENSITY_HELP: Record<Density, string> = {
  concise: 'Up to 3 bullets per slide',
  balanced: 'Up to 4 bullets per slide',
  detailed: 'Up to 6 bullets per slide',
};

/* -------------------------------------------------------------------------- */
/*                               Sizing helpers                               */
/* -------------------------------------------------------------------------- */

export function estimateLines(text: string, widthPx: number, fontPx: number, factor = 0.52): number {
  if (!text) return 0;
  return text.split('\n').reduce((total, paragraph) => {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (!words.length) return total + 1;
    let lines = 1;
    let width = 0;
    const space = fontPx * factor * 0.32;
    for (const word of words) {
      const wordWidth = Math.max(1, word.length) * fontPx * factor;
      if (width > 0 && width + space + wordWidth > widthPx) {
        lines++;
        width = wordWidth;
      } else {
        width += (width > 0 ? space : 0) + wordWidth;
      }
    }
    return total + lines;
  }, 0);
}

export function coverTitlePx(len: number): number {
  if (len <= 24) return 92;
  if (len <= 44) return 78;
  if (len <= 68) return 64;
  if (len <= 96) return 54;
  return 46;
}

export function sectionTitlePx(len: number): number {
  if (len <= 18) return 88;
  if (len <= 38) return 74;
  if (len <= 60) return 62;
  return 52;
}

export function contentTitlePx(len: number): number {
  if (len <= 28) return 62;
  if (len <= 50) return 54;
  if (len <= 78) return 46;
  return 40;
}

export function closingTitlePx(len: number): number {
  if (len <= 18) return 92;
  if (len <= 36) return 78;
  return 64;
}

export function quoteTextPx(len: number): number {
  if (len <= 70) return 52;
  if (len <= 130) return 46;
  if (len <= 210) return 38;
  return 32;
}

export function statNumberPx(len: number): number {
  if (len <= 3) return 172;
  if (len <= 5) return 146;
  if (len <= 8) return 116;
  return 90;
}

export function statTitlePx(len: number): number {
  if (len <= 34) return 52;
  if (len <= 58) return 44;
  return 38;
}

export function bulletBodyPx(maxLen: number, count: number, titlePx: number): number {
  let px: number;
  if (count <= 3 && maxLen <= 82) px = 31;
  else if (count <= 4 && maxLen <= 108) px = 28;
  else if (count <= 5 && maxLen <= 120) px = 26;
  else if (count <= 6 && maxLen <= 128) px = 24;
  else px = 22;
  if (count >= 5 && px > 24) px = 24;
  if (count >= 6) px = Math.min(px, 22);
  if (titlePx >= 58 && count >= 4) px = Math.min(px, 25);
  return px;
}

export function twoColBodyPx(maxLen: number, maxCount: number): number {
  if (maxCount <= 3 && maxLen <= 58) return 27;
  if (maxCount <= 4 && maxLen <= 72) return 24;
  if (maxCount <= 5) return 21;
  return 18;
}

export function bulletItems(text: string): string[] {
  return (text ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => line.replace(/^(?:[-*+•]|\d+[.)])\s+/, '').trim())
    .filter(Boolean);
}

export function maxItemLength(items: string[]): number {
  return items.reduce((max, item) => Math.max(max, item.length), 0);
}

export function formatSlideNumber(index: number, total: number): string {
  return `${String(index + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;
}

export interface SlideFooterParts {
  left: string | null;
  number: string | null;
}

export function slideFooterParts(
  deck: Pick<Deck, 'title'>,
  slide: Pick<Slide, 'layout'>,
  index: number,
  total: number,
  settings: { showSlideNumbers: boolean; showFooter: boolean; footerText: string },
): SlideFooterParts {
  if (slide.layout === 'cover') return { left: null, number: null };
  const left = settings.showFooter ? settings.footerText.trim() || deck.title || null : null;
  const number = settings.showSlideNumbers ? formatSlideNumber(index, total) : null;
  return { left, number };
}

/* -------------------------------------------------------------------------- */
/*                             Blank slides & decks                           */
/* -------------------------------------------------------------------------- */

const SLIDE_DEFAULTS: Record<SlideLayout, Omit<Slide, 'id' | 'layout'>> = {
  cover: {
    eyebrow: 'A STUDENT PRESENTATION',
    title: 'Your presentation title',
    subtitle: 'Add a short, clear subtitle',
    body: '',
    rightBody: '',
    stat: '',
    notes: '',
  },
  section: {
    eyebrow: 'SECTION 02',
    title: 'A new chapter',
    subtitle: 'One sentence that sets up this part of your talk.',
    body: '',
    rightBody: '',
    stat: '',
    notes: '',
  },
  bullets: {
    eyebrow: 'KEY IDEAS',
    title: 'Add your headline',
    subtitle: '',
    body: 'Make one clear point per line\nKeep each line short enough to scan\nAdd a detail or example',
    rightBody: '',
    stat: '',
    notes: '',
  },
  twoCol: {
    eyebrow: 'COMPARE & CONNECT',
    title: 'Two ideas, side by side',
    subtitle: '',
    body: 'First point on the left\nSecond point on the left\nThird point on the left',
    rightBody: 'First point on the right\nSecond point on the right\nThird point on the right',
    stat: '',
    notes: '',
  },
  quote: {
    eyebrow: 'IN THEIR WORDS',
    title: '',
    subtitle: 'Attribution or source',
    body: 'Add a memorable quote here — something worth pausing for.',
    rightBody: '',
    stat: '',
    notes: '',
  },
  stat: {
    eyebrow: 'BY THE NUMBERS',
    title: 'Add the headline behind the number',
    subtitle: '',
    body: 'One or two sentences that explain why this number matters.',
    rightBody: '',
    stat: '72%',
    notes: '',
  },
  closing: {
    eyebrow: '',
    title: 'Thank you',
    subtitle: 'Questions & discussion',
    body: '',
    rightBody: '',
    stat: '',
    notes: '',
  },
};

export function blankSlide(layout: SlideLayout, overrides: Partial<Slide> = {}): Slide {
  return {
    id: uid('slide'),
    layout,
    ...SLIDE_DEFAULTS[layout],
    ...overrides,
    notes: overrides.notes ?? '',
  };
}

/** Keep shared fields and fill only missing fields needed by the new layout. */
export function changeSlideLayout(slide: Slide, layout: SlideLayout): Slide {
  if (slide.layout === layout) return slide;
  const defaults = SLIDE_DEFAULTS[layout];
  const next: Slide = { ...slide, layout };
  if (layout === 'twoCol' && !slide.rightBody.trim()) next.rightBody = defaults.rightBody;
  if (layout === 'stat') {
    if (!slide.stat.trim()) next.stat = defaults.stat;
    if (!slide.body.trim()) next.body = defaults.body;
  }
  if (layout === 'quote') {
    if (!slide.body.trim()) next.body = defaults.body;
    if (!slide.subtitle.trim()) next.subtitle = defaults.subtitle;
  }
  if (layout === 'bullets' && !slide.body.trim()) next.body = defaults.body;
  if (layout === 'cover' && !slide.eyebrow.trim()) next.eyebrow = defaults.eyebrow;
  if (layout === 'closing' && !slide.title.trim()) next.title = defaults.title;
  if (layout === 'section' && !slide.eyebrow.trim()) next.eyebrow = defaults.eyebrow;
  return next;
}

export function createBlankDeck(title: string, themeChoice: ThemeId | 'auto', now = new Date()): Deck {
  const cleanTitle = title.trim() || 'Untitled presentation';
  const themeId: ThemeId = themeChoice === 'auto' ? autoPickTheme(cleanTitle) : themeChoice;
  const stamp = now.toISOString();
  return {
    id: uid('deck'),
    title: cleanTitle,
    course: '',
    themeId,
    slides: [
      blankSlide('cover', {
        title: cleanTitle,
        subtitle: 'Add a short subtitle for your presentation',
      }),
      blankSlide('bullets', {
        eyebrow: 'THE BIG IDEA',
        title: 'Start with the big idea',
        body: 'Make one clear point per line\nKeep each line short enough to scan\nAdd a detail or example',
      }),
      blankSlide('closing'),
    ],
    createdAt: stamp,
    updatedAt: stamp,
  };
}

/* -------------------------------------------------------------------------- */
/*                         Build slides from your notes                       */
/* -------------------------------------------------------------------------- */

const THEME_KEYWORDS: { id: ThemeId; words: string[] }[] = [
  {
    id: 'botanic',
    words: [
      'biology', 'bio', 'plant', 'garden', 'nature', 'climate', 'eco', 'environment', 'sustain', 'health',
      'medicine', 'nursing', 'food', 'agriculture', 'forest', 'water', 'cell', 'enzyme', 'species', 'urban farm',
    ],
  },
  {
    id: 'midnight',
    words: [
      'technology', 'tech', 'ai', 'artificial intelligence', 'data', 'computer', 'code', 'software', 'digital',
      'future', 'innovation', 'robot', 'algorithm', 'cyber', 'space', 'physics', 'engineering', 'statistics',
      'math', 'machine learning', 'internet', 'app',
    ],
  },
  {
    id: 'swiss',
    words: [
      'business', 'marketing', 'finance', 'economics', 'startup', 'strategy', 'management', 'brand', 'market',
      'policy', 'law', 'politics', 'media', 'advertising', 'entrepreneur', 'leadership', 'budget',
    ],
  },
  {
    id: 'sunbeam',
    words: [
      'art', 'design', 'music', 'film', 'creative', 'wellness', 'psychology', 'education', 'community', 'culture',
      'food', 'travel', 'fashion', 'storytelling', 'painting',
    ],
  },
  {
    id: 'editorial',
    words: [
      'history', 'literature', 'philosophy', 'essay', 'writing', 'research', 'sociology', 'anthropology',
      'humanities', 'book', 'poetry', 'language', 'ethics', 'seminar',
    ],
  },
];

export function autoPickTheme(text: string): ThemeId {
  const haystack = ` ${text.toLowerCase()} `;
  let best: { id: ThemeId; score: number } = { id: 'editorial', score: 0 };
  THEME_KEYWORDS.forEach(({ id, words }) => {
    let score = 0;
    words.forEach((word) => {
      const safe = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const matches = haystack.match(new RegExp(`(?:^|[^a-z])${safe}(?:[^a-z]|$)`, 'g'));
      if (matches) score += matches.length;
    });
    // Prefer earlier, more specific themes when scores tie.
    if (score > best.score) best = { id, score };
  });
  return best.id;
}

function splitSentences(text: string): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const out: string[] = [];
  let start = 0;
  for (let i = 0; i < clean.length - 1; i++) {
    const ch = clean[i];
    if (ch !== '.' && ch !== '!' && ch !== '?') continue;
    let j = i + 1;
    while (j < clean.length && /["'”’)\]]/.test(clean[j])) j++;
    if (j >= clean.length || !/\s/.test(clean[j])) continue;
    const rest = clean.slice(j);
    if (!/^\s+[A-Z0-9"“'(\[]/.test(rest)) continue;
    const prevWord = clean.slice(0, i).match(/([A-Za-z]+)$/)?.[1] ?? '';
    if (/^(Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|vs|etc|Fig|No)$/i.test(prevWord)) continue;
    const decimal = ch === '.' && /\d/.test(clean[i - 1] ?? '') && /\d/.test(clean[i + 1] ?? '');
    if (decimal) continue;
    out.push(clean.slice(start, j).trim());
    start = j;
    i = j - 1;
  }
  out.push(clean.slice(start).trim());
  return out.filter(Boolean);
}

function chunkLongItem(item: string, maxLength = 185): string[] {
  const clean = inlineToPlain(item);
  if (clean.length <= maxLength) return clean ? [clean] : [];
  const words = clean.split(/\s+/);
  const chunks: string[] = [];
  let current = '';
  words.forEach((word) => {
    if (current && current.length + 1 + word.length > maxLength) {
      chunks.push(current.trim());
      current = word;
    } else {
      current = current ? `${current} ${word}` : word;
    }
  });
  if (current.trim()) chunks.push(current.trim());
  return chunks;
}

function parsePipeRow(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
  return trimmed.split('|').map((cell) => cell.trim());
}

function extractItems(lines: string[]): string[] {
  const items: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) {
      i++;
      continue;
    }
    if (/^#{1,6}\s+/.test(line)) {
      i++;
      continue;
    }
    if (line.startsWith('|')) {
      const tableLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        tableLines.push(lines[i].trim());
        i++;
      }
      const rows = tableLines
        .map(parsePipeRow)
        .filter((row) => !(row.length > 0 && row.every((cell) => /^:?-{2,}:?$/.test(cell))));
      if (rows.length >= 2) {
        const headers = rows[0];
        rows.slice(1).forEach((row) => {
          const parts = row
            .map((cell, index) => (cell ? (headers[index] ? `${headers[index]}: ${cell}` : cell) : ''))
            .filter(Boolean);
          if (parts.length) items.push(...chunkLongItem(parts.join(' · ')));
        });
      } else if (rows[0]) {
        items.push(...chunkLongItem(rows[0].filter(Boolean).join(' · ')));
      }
      continue;
    }
    const listMatch = line.match(/^(?:[-*+•]|\d+[.)])\s+(.+)$/);
    if (listMatch) {
      items.push(...chunkLongItem(listMatch[1]));
      i++;
      continue;
    }
    if (line.startsWith('>')) {
      items.push(...chunkLongItem(line.replace(/^>\s?/, '')));
      i++;
      continue;
    }

    const paragraph: string[] = [];
    while (i < lines.length) {
      const current = lines[i].trim();
      if (
        !current ||
        /^#{1,6}\s+/.test(current) ||
        /^(?:[-*+•]|\d+[.)])\s+/.test(current) ||
        current.startsWith('|') ||
        current.startsWith('>')
      ) {
        break;
      }
      paragraph.push(current);
      i++;
    }
    splitSentences(paragraph.join(' ')).forEach((sentence) => {
      items.push(...chunkLongItem(sentence));
    });
  }
  return items.map((item) => inlineToPlain(item)).filter(Boolean);
}

function truncateTitle(text: string, maxLength: number): string {
  const clean = inlineToPlain(text).replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLength) return clean;
  const cut = clean.slice(0, maxLength - 1);
  const atWord = cut.replace(/\s+\S*$/, '');
  return `${atWord || cut}…`;
}

function deriveHeading(firstItem: string): string {
  const clean = inlineToPlain(firstItem)
    .replace(/^[\s"“”'‘’]+|[\s"“”'‘’]+$/g, '')
    .replace(/[.,;:!?]+$/g, '');
  const words = clean.split(/\s+/).filter(Boolean);
  if (!words.length) return 'Key idea';
  let title = words.slice(0, 7).join(' ');
  if (title.length > 58) title = `${title.slice(0, 55).replace(/\s+\S*$/, '')}…`;
  else if (words.length > 7) title = `${title}…`;
  return title || 'Key idea';
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size));
  return chunks;
}

export interface OutlineOptions {
  text: string;
  title?: string;
  themeChoice?: ThemeId | 'auto';
  density?: Density | 'auto';
  maxSlides: number;
  defaultDensity: Density;
}

export interface OutlineResult {
  title: string;
  themeId: ThemeId;
  slides: Slide[];
  densityUsed: Density;
  autoPickedTheme: boolean;
}

export function generateOutline(opts: OutlineOptions): OutlineResult {
  const densityUsed: Density = opts.density && opts.density !== 'auto' ? opts.density : opts.defaultDensity;
  const maxBullets = densityUsed === 'concise' ? 3 : densityUsed === 'detailed' ? 6 : 4;
  const budget = Math.max(1, opts.maxSlides - 2);

  let lines = (opts.text ?? '').replace(/\r\n?/g, '\n').replace(/\t/g, '  ').split('\n');
  let title = (opts.title ?? '').trim();
  const firstIndex = lines.findIndex((line) => line.trim().length > 0);

  if (firstIndex >= 0) {
    const firstLine = lines[firstIndex].trim();
    const heading = firstLine.match(/^#\s+(.+?)\s*#*$/);
    if (heading) {
      if (!title) title = heading[1].trim();
      lines = lines.filter((_line, index) => index !== firstIndex);
    } else if (!title) {
      const hasRest = lines.slice(firstIndex + 1).some((line) => line.trim().length > 0);
      if (hasRest && firstLine.length <= 72 && !/[.!?]$/.test(firstLine) && !/^[-*+|>]/.test(firstLine)) {
        title = inlineToPlain(firstLine);
        lines = lines.filter((_line, index) => index !== firstIndex);
      }
    } else if (firstLine.toLowerCase() === title.toLowerCase()) {
      lines = lines.filter((_line, index) => index !== firstIndex);
    }
  }

  // Drop a trailing closing line if it just repeats the title.
  if (title.length > 96) title = truncateTitle(title, 96);

  const rawSections: { hasHeading: boolean; level: number; title: string; lines: string[] }[] = [
    { hasHeading: false, level: 0, title: '', lines: [] },
  ];
  lines.forEach((line) => {
    const match = line.trim().match(/^(#{1,4})\s+(.+?)\s*#*$/);
    if (match) {
      rawSections.push({ hasHeading: true, level: match[1].length, title: match[2].trim(), lines: [] });
    } else {
      rawSections[rawSections.length - 1].lines.push(line);
    }
  });

  const root = rawSections[0];
  const headingSections = rawSections.slice(1);
  const structured = headingSections.length > 0;

  let coverSubtitle = '';
  const contentSlides: Slide[] = [];

  const rootHasContent = root.lines.some((line) => line.trim().length > 0);
  if (structured && rootHasContent) {
    const rootItems = extractItems(root.lines);
    const nonEmptyRootLines = root.lines.filter((line) => line.trim().length > 0);
    const looksLikeIntro =
      nonEmptyRootLines.length === 1 &&
      !/^(?:[-*+•]|\d+[.)]|>|\|)/.test(nonEmptyRootLines[0].trim()) &&
      rootItems.join(' ').length <= 160;

    if (looksLikeIntro) {
      coverSubtitle = truncateTitle(rootItems.join(' '), 112);
    } else if (rootItems.length) {
      const chunks = chunkArray(rootItems, maxBullets);
      chunks.forEach((chunk, index) => {
        if (contentSlides.length >= budget) return;
        contentSlides.push(
          blankSlide('bullets', {
            eyebrow: index === 0 ? 'OVERVIEW' : 'OVERVIEW · CONTINUED',
            title: index === 0 ? 'Overview' : 'Overview (cont.)',
            body: chunk.join('\n'),
          }),
        );
      });
    }
  }

  if (structured) {
    headingSections.forEach((section, sectionIndex) => {
      const number = String(sectionIndex + 1).padStart(2, '0');
      const cleanTitleRaw = inlineToPlain(section.title) || 'Untitled section';
      const cleanTitle = truncateTitle(cleanTitleRaw, 82);
      const items = extractItems(section.lines);
      if (items.length === 0) {
        if (contentSlides.length < budget) {
          contentSlides.push(
            blankSlide('section', {
              eyebrow: `SECTION ${number}`,
              title: cleanTitle,
              subtitle: '',
            }),
          );
        }
        return;
      }
      const chunks = chunkArray(items, maxBullets);
      chunks.forEach((chunk, chunkIndex) => {
        if (contentSlides.length >= budget) return;
        contentSlides.push(
          blankSlide('bullets', {
            eyebrow: `SECTION ${number}`,
            title: chunkIndex === 0 ? cleanTitle : `${truncateTitle(cleanTitleRaw, 72)} (cont.)`,
            body: chunk.join('\n'),
          }),
        );
      });
    });
  } else {
    const allItems = extractItems(lines);
    const chunks = chunkArray(allItems, maxBullets);
    chunks.forEach((chunk, index) => {
      if (contentSlides.length >= budget) return;
      contentSlides.push(
        blankSlide('bullets', {
          eyebrow: index === 0 ? 'OVERVIEW' : 'KEY POINTS',
          title: deriveHeading(chunk[0]),
          body: chunk.join('\n'),
        }),
      );
    });
  }

  if (!contentSlides.length) {
    contentSlides.push(
      blankSlide('bullets', {
        eyebrow: 'KEY IDEAS',
        title: 'Start with the big idea',
        body: 'Paste notes or upload a file to build slides automatically.\nYou can also edit every word on this slide.',
      }),
    );
  }

  const finalTitle = title || 'From your notes';
  const useAutoTheme = !opts.themeChoice || opts.themeChoice === 'auto';
  const themeId: ThemeId = useAutoTheme
    ? autoPickTheme(`${finalTitle} ${finalTitle} ${lines.join(' ')}`)
    : (opts.themeChoice as ThemeId);

  const slides: Slide[] = [
    blankSlide('cover', {
      eyebrow: 'A STUDENT PRESENTATION',
      title: finalTitle,
      subtitle: coverSubtitle || 'A visual summary of your notes',
    }),
    ...contentSlides.slice(0, budget),
    blankSlide('closing', {
      title: 'Thank you',
      subtitle: 'Questions & discussion',
    }),
  ];

  return {
    title: finalTitle,
    themeId,
    slides,
    densityUsed,
    autoPickedTheme: useAutoTheme,
  };
}

export function slideCountLabel(count: number): string {
  return `${count} ${count === 1 ? 'slide' : 'slides'}`;
}
