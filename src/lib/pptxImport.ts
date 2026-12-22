import JSZip from 'jszip';
import type { Slide, SlideLayout, ThemeId } from '../types';
import { autoPickTheme } from './slides';
import { uid } from './utils';

/**
 * Read a .pptx archive in the browser and turn its text into editable MIAW agent
 * slides. Pictures, charts, and exact fonts are not copied; MIAW agent remaps the
 * content to one of its own themes so every slide stays easy to edit.
 */

export interface PptxImportOptions {
  /** 'auto' picks a theme from the text; a ThemeId forces that theme. */
  themeChoice?: ThemeId | 'auto';
}

export interface PptxImportResult {
  title: string;
  themeId: ThemeId;
  slides: Slide[];
  notesCount: number;
}

const NS = {
  p: 'http://schemas.openxmlformats.org/presentationml/2006/main',
  a: 'http://schemas.openxmlformats.org/drawingml/2006/main',
  r: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  rel: 'http://schemas.openxmlformats.org/package/2006/relationships',
  dc: 'http://purl.org/dc/elements/1.1/',
};

const MAX_PPTX_BYTES = 20 * 1024 * 1024;
const DEFAULT_SLIDE_W = 12192000;
const DEFAULT_SLIDE_H = 6858000;

const BAD_FILE_MESSAGE =
  'MIAW agent could not open this PowerPoint file. It may be damaged or password-protected. Remove the password or save it again as .pptx.';

const QUOTE_GLYPH_RE = /^[“”"‘’'«»]+$/;
const DECOR_WORD_RE = /^(the number|big number)$/i;
const PAGE_NUMBER_RE = /^(?:\d{1,3}(?:\s*\/\s*\d{1,3})?|slide\s*\d+)$/i;
const STAT_RE = /^[~<>≈+-]?\s*[$€£¥]?\s*\d[\d.,]*\s*(?:%|x|×|k|m|b|bn|mm|pts?|percent)?\+?$/i;

interface RawParagraph {
  text: string;
  bullet: boolean;
  size: number;
}

interface RawBlock {
  phType: string | null;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  paragraphs: RawParagraph[];
  maxFont: number;
  bulletCount: number;
  center: boolean;
}

interface SlideFields {
  eyebrow?: string;
  title?: string;
  subtitle?: string;
  body?: string;
  rightBody?: string;
  stat?: string;
  notes?: string;
}

/* -------------------------------------------------------------------------- */
/*                               XML utilities                                */
/* -------------------------------------------------------------------------- */

function parseXml(text: string): Document {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length > 0) {
    throw new Error(BAD_FILE_MESSAGE);
  }
  return doc;
}

function directChild(parent: Element | Document | null | undefined, ns: string, local: string): Element | null {
  if (!parent) return null;
  const kids = (parent as Element).children;
  if (!kids) return null;
  for (let i = 0; i < kids.length; i++) {
    const el = kids[i];
    if ((el.namespaceURI === ns || !ns) && el.localName === local) return el;
  }
  return null;
}

function firstByNs(root: Document | Element, ns: string, local: string): Element | null {
  return root.getElementsByTagNameNS(ns, local)[0] ?? null;
}

function firstByLocalName(root: Document | Element, local: string): Element | null {
  const all = root.getElementsByTagName('*');
  for (let i = 0; i < all.length; i++) {
    if (all[i].localName === local) return all[i];
  }
  return null;
}

function num(value: string | null | undefined, fallback: number): number {
  const parsed = parseFloat(value ?? '');
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function tidy(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeZipPath(path: string): string {
  const parts: string[] = [];
  for (const segment of path.replace(/\\/g, '/').split('/')) {
    if (!segment || segment === '.') continue;
    if (segment === '..') parts.pop();
    else parts.push(segment);
  }
  return parts.join('/');
}

function resolveTarget(baseDir: string, target: string): string {
  const clean = target.replace(/\\/g, '/');
  if (clean.startsWith('/')) return normalizeZipPath(clean);
  return normalizeZipPath(`${baseDir}/${clean}`);
}

async function readEntryText(zip: JSZip, path: string): Promise<string | null> {
  const entry = zip.file(path);
  if (!entry) return null;
  return entry.async('text');
}

async function readRels(zip: JSZip, path: string): Promise<Map<string, { target: string; type: string }>> {
  const map = new Map<string, { target: string; type: string }>();
  const raw = await readEntryText(zip, path);
  if (!raw) return map;
  let doc: Document;
  try {
    doc = parseXml(raw);
  } catch {
    return map;
  }
  let rels = Array.from(doc.getElementsByTagNameNS(NS.rel, 'Relationship'));
  if (!rels.length) rels = Array.from(doc.getElementsByTagName('Relationship'));
  for (const rel of rels) {
    const id = rel.getAttribute('Id');
    const target = rel.getAttribute('Target');
    const type = rel.getAttribute('Type') ?? '';
    if (id && target) map.set(id, { target, type });
  }
  return map;
}

function relIdOf(element: Element): string {
  return element.getAttributeNS(NS.r, 'id') || element.getAttribute('r:id') || element.getAttribute('id') || '';
}

/* -------------------------------------------------------------------------- */
/*                             Shape text extraction                          */
/* -------------------------------------------------------------------------- */

function paragraphRawText(paragraph: Element): string {
  let out = '';
  const visit = (node: Node) => {
    if (node.nodeType !== 1) return;
    const el = node as Element;
    const name = el.localName;
    if (name === 't') {
      out += el.textContent ?? '';
      return;
    }
    if (name === 'br') {
      out += ' ';
      return;
    }
    if (name === 'tab') {
      out += ' ';
      return;
    }
    if (name === 'pPr' || name === 'endParaRPr' || name === 'rPr') return;
    const kids = el.childNodes;
    for (let i = 0; i < kids.length; i++) visit(kids[i]);
  };
  const kids = paragraph.childNodes;
  for (let i = 0; i < kids.length; i++) visit(kids[i]);
  return tidy(out.replace(/\u000B/g, ' '));
}

function parseParagraph(paragraph: Element): RawParagraph | null {
  const text = paragraphRawText(paragraph);
  if (!text) return null;

  const pPr = directChild(paragraph, NS.a, 'pPr');
  const hasNone = Boolean(pPr && directChild(pPr, NS.a, 'buNone'));
  const hasCharBullet = Boolean(pPr && (directChild(pPr, NS.a, 'buChar') || directChild(pPr, NS.a, 'buAutoNum')));
  const level = parseInt(pPr?.getAttribute('lvl') ?? '0', 10) || 0;
  const marginLeft = parseFloat(pPr?.getAttribute('marL') ?? '0') || 0;
  const bullet = !hasNone && (hasCharBullet || level > 0 || marginLeft > 0);

  let largest = 0;
  const tags = ['rPr', 'defRPr', 'endParaRPr'];
  for (const tag of tags) {
    const nodes = paragraph.getElementsByTagNameNS(NS.a, tag);
    for (let i = 0; i < nodes.length; i++) {
      const size = parseFloat(nodes[i].getAttribute('sz') ?? '0') || 0;
      if (size > largest) largest = size;
    }
  }

  return { text, bullet, size: largest > 0 ? largest / 100 : 0 };
}

function readXfrm(xfrm: Element | null): { x?: number; y?: number; w?: number; h?: number } {
  if (!xfrm) return {};
  const off = directChild(xfrm, NS.a, 'off');
  const ext = directChild(xfrm, NS.a, 'ext');
  const out: { x?: number; y?: number; w?: number; h?: number } = {};
  if (off) {
    const x = parseFloat(off.getAttribute('x') ?? '');
    const y = parseFloat(off.getAttribute('y') ?? '');
    if (Number.isFinite(x)) out.x = x;
    if (Number.isFinite(y)) out.y = y;
  }
  if (ext) {
    const w = parseFloat(ext.getAttribute('cx') ?? '');
    const h = parseFloat(ext.getAttribute('cy') ?? '');
    if (Number.isFinite(w)) out.w = w;
    if (Number.isFinite(h)) out.h = h;
  }
  return out;
}

function shapeBlock(shape: Element): RawBlock | null {
  const txBody = directChild(shape, NS.p, 'txBody');
  if (!txBody) return null;

  const paragraphNodes = Array.from(txBody.getElementsByTagNameNS(NS.a, 'p'));
  const paragraphs: RawParagraph[] = [];
  let center = false;
  for (const node of paragraphNodes) {
    const parsed = parseParagraph(node);
    if (!parsed) continue;
    paragraphs.push(parsed);
    const pPr = directChild(node, NS.a, 'pPr');
    if (pPr?.getAttribute('algn') === 'ctr') center = true;
  }
  if (!paragraphs.length) return null;

  const nv = directChild(shape, NS.p, 'nvSpPr');
  const nvPr = directChild(nv, NS.p, 'nvPr');
  const ph = directChild(nvPr, NS.p, 'ph');
  const phType = ph ? ph.getAttribute('type') || 'body' : null;

  const spPr = directChild(shape, NS.p, 'spPr');
  const geometry = readXfrm(directChild(spPr, NS.a, 'xfrm'));
  const maxFont = paragraphs.reduce((max, p) => Math.max(max, p.size), 0);
  const bulletCount = paragraphs.filter((p) => p.bullet).length;

  return {
    phType,
    ...geometry,
    paragraphs,
    maxFont,
    bulletCount,
    center,
  };
}

function tableBlock(frame: Element): RawBlock | null {
  const table = firstByNs(frame, NS.a, 'tbl');
  if (!table) return null;

  const paragraphs: RawParagraph[] = [];
  const rows = Array.from(table.getElementsByTagNameNS(NS.a, 'tr'));
  for (const row of rows) {
    const cells = Array.from(row.children).filter((el) => el.namespaceURI === NS.a && el.localName === 'tc');
    const parts: string[] = [];
    for (const cell of cells) {
      const cellParas = Array.from(cell.getElementsByTagNameNS(NS.a, 'p'));
      const text = cellParas
        .map((p) => paragraphRawText(p))
        .filter(Boolean)
        .join(' ');
      if (text) parts.push(text);
    }
    if (parts.length) paragraphs.push({ text: tidy(parts.join(' | ')), bullet: false, size: 0 });
  }
  if (!paragraphs.length) return null;

  const geometry = readXfrm(directChild(frame, NS.p, 'xfrm'));
  return {
    phType: null,
    ...geometry,
    paragraphs,
    maxFont: 0,
    bulletCount: 0,
    center: false,
  };
}

function parseBlocks(doc: Document): RawBlock[] {
  const tree = firstByNs(doc, NS.p, 'spTree') ?? doc.documentElement;
  const blocks: RawBlock[] = [];

  const walk = (parent: Element) => {
    const kids = parent.children;
    for (let i = 0; i < kids.length; i++) {
      const child = kids[i];
      const name = child.localName;
      if (name === 'sp') {
        const block = shapeBlock(child);
        if (block) blocks.push(block);
      } else if (name === 'graphicFrame') {
        const block = tableBlock(child);
        if (block) blocks.push(block);
      } else if (name !== 'nvGrpSpPr' && name !== 'grpSpPr') {
        walk(child);
      }
    }
  };
  walk(tree);
  return blocks;
}

function extractNotes(doc: Document): string {
  const tree = firstByNs(doc, NS.p, 'spTree') ?? doc.documentElement;
  const lines: string[] = [];

  const walk = (parent: Element) => {
    const kids = parent.children;
    for (let i = 0; i < kids.length; i++) {
      const child = kids[i];
      const name = child.localName;
      if (name === 'sp') {
        const nv = directChild(child, NS.p, 'nvSpPr');
        const nvPr = directChild(nv, NS.p, 'nvPr');
        const ph = directChild(nvPr, NS.p, 'ph');
        const phType = ph ? ph.getAttribute('type') || 'body' : null;
        if (phType && phType !== 'body' && phType !== 'obj') continue;
        const txBody = directChild(child, NS.p, 'txBody');
        if (!txBody) continue;
        const paras = Array.from(txBody.getElementsByTagNameNS(NS.a, 'p'));
        for (const para of paras) {
          const text = paragraphRawText(para);
          if (text) lines.push(text);
        }
      } else if (name !== 'nvGrpSpPr' && name !== 'grpSpPr') {
        walk(child);
      }
    }
  };
  walk(tree);
  return lines.join('\n').trim();
}

/* -------------------------------------------------------------------------- */
/*                              Slide mapping                                 */
/* -------------------------------------------------------------------------- */

function blockText(block: RawBlock): string {
  return tidy(block.paragraphs.map((p) => p.text).join(' '));
}

function cleanLine(text: string): string {
  return tidy(text.replace(/^[•●▪◦·]\s*/, ''));
}

function blockLines(block: RawBlock): string[] {
  return block.paragraphs.map((p) => cleanLine(p.text)).filter(Boolean);
}

function makeSlide(layout: SlideLayout, fields: SlideFields): Slide {
  return {
    id: uid('slide'),
    layout,
    eyebrow: fields.eyebrow ?? '',
    title: fields.title ?? '',
    subtitle: fields.subtitle ?? '',
    body: fields.body ?? '',
    rightBody: fields.rightBody ?? '',
    stat: fields.stat ?? '',
    notes: fields.notes ?? '',
  };
}

function isFooterLike(block: RawBlock, text: string, slideH: number): boolean {
  if (block.y === undefined || !slideH) return false;
  const yFraction = block.y / slideH;
  const pageNumber = PAGE_NUMBER_RE.test(text);
  if (pageNumber && yFraction > 0.78) return true;
  if (yFraction > 0.89 && block.maxFont > 0 && block.maxFont <= 16) return true;
  if (yFraction > 0.9 && text.length <= 90 && text === text.toUpperCase() && block.maxFont > 0 && block.maxFont <= 18) {
    return true;
  }
  return false;
}

function isEyebrowLike(block: RawBlock, slideH: number): boolean {
  if (block.phType) return false;
  if (block.y === undefined || block.maxFont <= 0) return false;
  if (block.y / slideH > 0.46) return false;
  if (block.maxFont > 14.5) return false;
  const text = blockText(block);
  if (!text || text.length > 70) return false;
  if (PAGE_NUMBER_RE.test(text)) return false;
  return /[A-Z]/.test(text) && text === text.toUpperCase();
}

function byTopThenLeft(a: RawBlock, b: RawBlock): number {
  const ay = a.y ?? Number.POSITIVE_INFINITY;
  const by = b.y ?? Number.POSITIVE_INFINITY;
  if (ay !== by) return ay - by;
  return (a.x ?? 0) - (b.x ?? 0);
}

function readingOrder(blocks: RawBlock[]): RawBlock[] {
  if (blocks.length < 2) return blocks;
  if (blocks.some((b) => b.x === undefined || b.y === undefined)) return blocks;
  return [...blocks].sort(byTopThenLeft);
}

function pickTitleBlock(blocks: RawBlock[]): RawBlock | null {
  const pool = blocks.filter((b) => b.paragraphs.length > 0);
  if (!pool.length) return null;
  const sized = pool.filter((b) => b.maxFont > 0);
  if (!sized.length) return [...pool].sort(byTopThenLeft)[0];
  return [...pool].sort((a, b) => b.maxFont - a.maxFont || byTopThenLeft(a, b))[0];
}

function findStatBlock(blocks: RawBlock[]): RawBlock | null {
  if (blocks.length < 2) return null;
  const numeric = blocks.filter((b) => {
    const text = blockText(b);
    return text.length > 0 && text.length <= 12 && STAT_RE.test(text);
  });
  if (!numeric.length) return null;
  const best = [...numeric].sort((a, b) => b.maxFont - a.maxFont)[0];
  const maxOther = blocks.reduce((max, b) => (b === best ? max : Math.max(max, b.maxFont)), 0);
  if (best.maxFont >= 36) return best;
  if (best.maxFont >= 20 && best.maxFont >= maxOther * 1.35) return best;
  return null;
}

function isClosingTitle(title: string): boolean {
  const t = title
    .toLowerCase()
    .replace(/[!?.]+$/g, '')
    .replace(/[’]/g, "'")
    .trim();
  if (!t) return false;
  return /^(thank\s*you(?:\s+(?:all|so\s+much))?|thanks(?:\s+(?:a\s+lot|you|all))?|many\s+thanks|any\s+questions|questions|q\s*&\s*a|let'?s\s+(?:discuss|talk)|discussion(?:\s+time)?|discussion\s*(?:&|and)\s*questions?|questions?\s*(?:&|and)\s*(?:answers?|discussion)|the\s+end|closing(?:\s+remarks)?|wrap[-\s]?up)$/.test(
    t,
  );
}

function isClosingSubtitle(title: string, subtitle: string): boolean {
  if (!/questions?|discussion/i.test(subtitle)) return false;
  return /^(thank|question|discussion|wrap|closing|let|any)/i.test(title);
}

function toMiawSlide(
  rawBlocks: RawBlock[],
  rawNotes: string,
  index: number,
  total: number,
  slideW: number,
  slideH: number,
): Slide {
  const notes = rawNotes.trim();

  // 1. Remove footers, slide numbers, and decorative glyphs. Pick up an eyebrow.
  let eyebrow = '';
  let hasQuoteGlyph = false;
  const remaining: RawBlock[] = [];
  for (const block of rawBlocks) {
    const text = blockText(block);
    if (!text) continue;
    if (block.phType === 'ftr' || block.phType === 'dt' || block.phType === 'sldNum' || block.phType === 'hdr') continue;
    if (QUOTE_GLYPH_RE.test(text)) {
      hasQuoteGlyph = true;
      continue;
    }
    if (DECOR_WORD_RE.test(text) && (block.maxFont === 0 || block.maxFont <= 16)) continue;
    if (isFooterLike(block, text, slideH)) continue;
    remaining.push(block);
  }

  if (!remaining.length) {
    return makeSlide('section', {
      title: eyebrow || `Slide ${index + 1}`,
      notes,
    });
  }

  const eyebrowIndex = remaining.findIndex((block) => isEyebrowLike(block, slideH));
  if (eyebrowIndex >= 0) {
    eyebrow = cleanLine(blockText(remaining[eyebrowIndex]));
    remaining.splice(eyebrowIndex, 1);
  }

  if (!remaining.length) {
    return makeSlide('section', {
      title: eyebrow || `Slide ${index + 1}`,
      notes,
    });
  }

  // 2. Pull out title and subtitle placeholders when the file uses them.
  const titlePlaceholders = remaining.filter((b) => b.phType === 'title' || b.phType === 'ctrTitle');
  const subtitlePlaceholders = remaining.filter((b) => b.phType === 'subTitle');
  const unplaced = remaining.filter((b) => !titlePlaceholders.includes(b) && !subtitlePlaceholders.includes(b));

  let title = '';
  let subtitle = '';
  let titleBlock: RawBlock | null = null;
  const hasTitlePlaceholder = titlePlaceholders.length > 0;

  if (hasTitlePlaceholder) {
    titleBlock = titlePlaceholders[0];
    title = cleanLine(blockText(titleBlock));
  }
  if (subtitlePlaceholders.length) {
    subtitle = cleanLine(subtitlePlaceholders.map((b) => blockText(b)).join(' '));
  }

  // 3. Decorative quote slides usually have no title placeholder.
  if (hasQuoteGlyph && !hasTitlePlaceholder) {
    const main = pickTitleBlock(remaining);
    if (main) {
      const attrBlocks = remaining.filter((b) => b !== main);
      const attr = cleanLine(attrBlocks.map((b) => blockText(b)).join(' '));
      return makeSlide('quote', {
        eyebrow,
        subtitle: attr,
        body: cleanLine(blockText(main)),
        notes,
      });
    }
  }

  let bodyBlocks: RawBlock[] = hasTitlePlaceholder ? [...unplaced, ...titlePlaceholders.slice(1)] : [...unplaced];

  // 4. Slides without a title placeholder: look for a big-number layout, then
  //    choose the most title-like block by font size and position.
  if (!hasTitlePlaceholder) {
    const pool = [...remaining];
    const statBlock = findStatBlock(pool);
    if (statBlock) {
      const nonNumeric = pool.filter((b) => b !== statBlock);
      const statTitleBlock = pickTitleBlock(nonNumeric);
      if (statTitleBlock) {
        const rest = readingOrder(nonNumeric.filter((b) => b !== statTitleBlock));
        const body = rest
          .flatMap((b) => blockLines(b))
          .filter(Boolean)
          .join(' ');
        return makeSlide('stat', {
          eyebrow,
          stat: cleanLine(blockText(statBlock)),
          title: cleanLine(blockText(statTitleBlock)),
          body,
          notes,
        });
      }
    }

    // A single text block with several paragraphs is body text with no headline.
    if (remaining.length === 1 && remaining[0].paragraphs.length >= 2) {
      const only = remaining[0];
      const lines = blockLines(only);
      if (only.bulletCount === 0 && lines.length <= 2 && blockText(only).length <= 280) {
        return makeSlide('quote', {
          eyebrow,
          body: lines.join(' '),
          notes,
        });
      }
      return makeSlide('bullets', {
        eyebrow,
        title: lines[0] ?? `Slide ${index + 1}`,
        body: lines.slice(1).join('\n'),
        notes,
      });
    }

    const picked = pickTitleBlock(remaining);
    if (picked) {
      titleBlock = picked;
      title = cleanLine(blockText(picked));
      bodyBlocks = remaining.filter((b) => b !== picked);
    } else {
      bodyBlocks = [...remaining];
    }
  }

  // 5. Non-placeholder decks often use a plain text box for the subtitle.
  //    Treat a small single line under a large headline as a subtitle.
  if (!subtitle && titleBlock && bodyBlocks.length) {
    const otherLines = bodyBlocks.flatMap((b) => blockLines(b));
    if (index === 0 && bodyBlocks.length === 1 && otherLines.length <= 2 && bodyBlocks[0].bulletCount === 0) {
      subtitle = cleanLine(otherLines.join(' '));
      bodyBlocks = [];
    } else if (index > 0 && bodyBlocks.length === 1 && otherLines.length === 1 && bodyBlocks[0].bulletCount === 0) {
      const other = bodyBlocks[0];
      const titleFont = titleBlock.maxFont;
      const smallEnough = other.maxFont === 0 || other.maxFont <= 24;
      const clearlySmaller =
        titleFont === 0 || other.maxFont === 0 || other.maxFont <= titleFont * 0.65;
      if (smallEnough && clearlySmaller) {
        subtitle = cleanLine(otherLines[0]);
        bodyBlocks = [];
      }
    }
  }

  const orderedBlocks = readingOrder(bodyBlocks);
  const bodyLines = orderedBlocks.flatMap((b) => blockLines(b));
  const finalTitle = title || eyebrow || `Slide ${index + 1}`;

  // 6. Pick the layout that fits the content best.
  if (!bodyLines.length) {
    const isLastSlide = index === total - 1 && index > 0;
    if (isClosingTitle(finalTitle) || isClosingSubtitle(finalTitle, subtitle) || isLastSlide) {
      return makeSlide('closing', {
        eyebrow,
        title: finalTitle,
        subtitle,
        notes,
      });
    }
    if (index === 0) {
      return makeSlide('cover', {
        eyebrow,
        title: finalTitle,
        subtitle,
        notes,
      });
    }
    return makeSlide('section', {
      eyebrow,
      title: finalTitle,
      subtitle,
      notes,
    });
  }

  // Two columns: text blocks clearly sit on the left and right halves.
  if (!subtitle && bodyBlocks.length >= 2 && slideW > 0) {
    const hasGeometry = bodyBlocks.every((b) => b.x !== undefined && b.w !== undefined);
    if (hasGeometry) {
      const left: RawBlock[] = [];
      const right: RawBlock[] = [];
      let wideBlock = false;
      for (const block of bodyBlocks) {
        const center = ((block.x ?? 0) + (block.w ?? 0) / 2) / slideW;
        if (center < 0.45) left.push(block);
        else if (center > 0.55) right.push(block);
        else wideBlock = true;
      }
      if (!wideBlock && left.length && right.length) {
        const leftLines = readingOrder(left).flatMap((b) => blockLines(b));
        const rightLines = readingOrder(right).flatMap((b) => blockLines(b));
        if (leftLines.length && rightLines.length) {
          return makeSlide('twoCol', {
            eyebrow,
            title: finalTitle,
            body: leftLines.join('\n'),
            rightBody: rightLines.join('\n'),
            notes,
          });
        }
      }
    }
  }

  // Default: bullets. Keep a subtitle as the first line so no text is lost.
  const lines = subtitle ? [subtitle, ...bodyLines] : bodyLines;
  const headline = title || (lines.length > 1 ? cleanLine(lines.shift() ?? '') : '');
  return makeSlide('bullets', {
    eyebrow,
    title: headline || finalTitle,
    body: lines.join('\n'),
    notes,
  });
}

/* -------------------------------------------------------------------------- */
/*                                 Entry point                                */
/* -------------------------------------------------------------------------- */

function slideNumberFromPath(path: string): number {
  const match = /slide(\d+)\.xml$/i.exec(path);
  return match ? parseInt(match[1], 10) : Number.MAX_SAFE_INTEGER;
}

function pickDeckTitle(coreTitle: string, slides: Slide[], fileName: string): string {
  const fromCore = tidy(coreTitle).slice(0, 120);
  if (
    fromCore &&
    !/^(powerpoint presentation|pptxgenjs presentation|presentation\d*|untitled( presentation)?|slide\d*)$/i.test(fromCore)
  ) {
    return fromCore;
  }
  const firstTitle = slides.find((slide) => slide.title.trim() && !/^slide \d+$/i.test(slide.title.trim()))?.title.trim();
  if (firstTitle) return tidy(firstTitle).slice(0, 120);
  const fromFile = fileName
    .replace(/^.*[\\/]/, '')
    .replace(/\.[^.]+$/, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return fromFile.slice(0, 120) || 'Imported presentation';
}

export async function importPptxFile(file: File, options: PptxImportOptions = {}): Promise<PptxImportResult> {
  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith('.ppt')) {
    throw new Error('Old .ppt files are not supported. Open the file in PowerPoint, save it as .pptx, and upload it again.');
  }
  if (!lowerName.endsWith('.pptx')) {
    throw new Error('Choose a PowerPoint .pptx file to import.');
  }
  if (file.size === 0) throw new Error('This PowerPoint file is empty.');
  if (file.size > MAX_PPTX_BYTES) throw new Error('This PowerPoint file is larger than 20 MB. Choose a smaller file.');

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(await file.arrayBuffer());
  } catch {
    throw new Error(BAD_FILE_MESSAGE);
  }

  const presentationText = await readEntryText(zip, 'ppt/presentation.xml');
  if (!presentationText) {
    throw new Error('This file is not a valid PowerPoint .pptx file. Save it from PowerPoint, Keynote, or Google Slides and try again.');
  }

  let presentation: Document;
  try {
    presentation = parseXml(presentationText);
  } catch {
    throw new Error(BAD_FILE_MESSAGE);
  }

  const sizeEl = firstByNs(presentation, NS.p, 'sldSz');
  const slideW = num(sizeEl?.getAttribute('cx'), DEFAULT_SLIDE_W);
  const slideH = num(sizeEl?.getAttribute('cy'), DEFAULT_SLIDE_H);

  const presRels = await readRels(zip, 'ppt/_rels/presentation.xml.rels');
  const slidePaths: string[] = [];
  const sldIdNodes = Array.from(presentation.getElementsByTagNameNS(NS.p, 'sldId'));
  for (const sldId of sldIdNodes) {
    const rid = relIdOf(sldId);
    const rel = presRels.get(rid);
    if (!rel) continue;
    const path = resolveTarget('ppt', rel.target);
    if (zip.file(path) && !slidePaths.includes(path)) slidePaths.push(path);
  }
  if (!slidePaths.length) {
    const fallback = Object.keys(zip.files)
      .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
      .sort((a, b) => slideNumberFromPath(a) - slideNumberFromPath(b));
    slidePaths.push(...fallback);
  }
  if (!slidePaths.length) {
    throw new Error('This PowerPoint file has no slides to import.');
  }

  const slides: Slide[] = [];
  for (let index = 0; index < slidePaths.length; index++) {
    const slidePath = slidePaths[index];
    const slideText = await readEntryText(zip, slidePath);
    if (!slideText) continue;

    let slideDoc: Document;
    try {
      slideDoc = parseXml(slideText);
    } catch {
      throw new Error(BAD_FILE_MESSAGE);
    }
    const blocks = parseBlocks(slideDoc);

    // Find the speaker notes part through the slide's relationship file.
    const baseName = slidePath.split('/').pop() ?? 'slide.xml';
    const dir = slidePath.slice(0, slidePath.length - baseName.length - 1);
    const rels = await readRels(zip, `${dir}/_rels/${baseName}.rels`);
    let notesPath: string | null = null;
    for (const rel of rels.values()) {
      if (/\/notesSlide$/i.test(rel.type) || /notesSlide\d+\.xml$/i.test(rel.target)) {
        notesPath = resolveTarget(dir, rel.target);
        break;
      }
    }
    let notes = '';
    if (notesPath) {
      const notesText = await readEntryText(zip, notesPath);
      if (notesText) {
        try {
          notes = extractNotes(parseXml(notesText));
        } catch {
          notes = '';
        }
      }
    }

    slides.push(toMiawSlide(blocks, notes, index, slidePaths.length, slideW, slideH));
  }

  if (!slides.length) {
    throw new Error('This PowerPoint file has no readable slides to import.');
  }

  // Core properties hold the title saved by PowerPoint.
  let coreTitle = '';
  const coreText = await readEntryText(zip, 'docProps/core.xml');
  if (coreText) {
    try {
      const coreDoc = parseXml(coreText);
      const titleEl =
        coreDoc.getElementsByTagNameNS(NS.dc, 'title')[0] ??
        coreDoc.getElementsByTagName('dc:title')[0] ??
        firstByLocalName(coreDoc, 'title');
      coreTitle = titleEl?.textContent ?? '';
    } catch {
      coreTitle = '';
    }
  }

  const title = pickDeckTitle(coreTitle, slides, file.name);
  const allText = `${title} ${slides
    .map((slide) => [slide.title, slide.subtitle, slide.body, slide.rightBody, slide.stat, slide.notes].join(' '))
    .join(' ')}`.slice(0, 6000);
  const themeId: ThemeId = options.themeChoice && options.themeChoice !== 'auto' ? options.themeChoice : autoPickTheme(allText);
  const notesCount = slides.filter((slide) => slide.notes.trim().length > 0).length;

  return { title, themeId, slides, notesCount };
}
