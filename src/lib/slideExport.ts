import PptxGenJS from 'pptxgenjs';
import { jsPDF } from 'jspdf';
import type { Deck, ResolvedSlideSettings, Slide } from '../types';
import { hexToRgb } from './docExport';
import {
  bulletBodyPx,
  bulletItems,
  closingTitlePx,
  contentTitlePx,
  coverTitlePx,
  estimateLines,
  getTheme,
  maxItemLength,
  quoteTextPx,
  sectionTitlePx,
  slideFooterParts,
  statNumberPx,
  statTitlePx,
  twoColBodyPx,
  type SlideTheme,
} from './slides';
import { sanitizeFilename } from './utils';

const X = (px: number) => px / 96;
const PT = (fontPx: number) => fontPx * 0.75;
const K = 0.75; // 1280 x 720 canvas px -> 960 x 540 pt

function strip(hex: string): string {
  return hex.replace('#', '');
}

function mixHex(bg: string, fg: string, alpha: number): string {
  const a = hexToRgb(bg);
  const b = hexToRgb(fg);
  const mix = (i: number) => Math.round(a[i] + (b[i] - a[i]) * alpha);
  return `#${[mix(0), mix(1), mix(2)].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

function titleFace(theme: SlideTheme): string {
  return theme.titleFont === 'serif' ? 'Georgia' : 'Arial';
}

/* -------------------------------------------------------------------------- */
/*                                   PPTX                                     */
/* -------------------------------------------------------------------------- */

interface PTextOpts {
  x: number;
  y: number;
  w: number;
  h: number;
  sizePx: number;
  color: string;
  font?: string;
  bold?: boolean;
  italic?: boolean;
  align?: 'left' | 'center' | 'right';
  valign?: 'top' | 'middle' | 'bottom';
  charSpacing?: number;
  leading?: number;
  transparency?: number;
}

function pptxText(slide: PptxGenJS.Slide, raw: string, o: PTextOpts): void {
  const options: PptxGenJS.TextPropsOptions = {
    x: X(o.x),
    y: X(o.y),
    w: X(o.w),
    h: X(o.h),
    fontFace: o.font ?? 'Arial',
    fontSize: PT(o.sizePx),
    color: strip(o.color),
    bold: o.bold ?? false,
    italic: o.italic ?? false,
    align: o.align ?? 'left',
    valign: o.valign ?? 'top',
    margin: 0,
    fit: 'shrink',
    lineSpacingMultiple: o.leading ?? 1.0,
    charSpacing: o.charSpacing ?? 0,
    transparency: o.transparency ?? 0,
  };
  slide.addText(raw, options);
}

function addPptxDecor(pptx: PptxGenJS, slide: PptxGenJS.Slide, theme: SlideTheme): void {
  const st = pptx.ShapeType;
  const ellipse = (x: number, y: number, w: number, h: number, color: string, transparency: number) =>
    slide.addShape(st.ellipse, {
      x: X(x),
      y: X(y),
      w: X(w),
      h: X(h),
      fill: { color: strip(color), transparency },
    });
  const rect = (x: number, y: number, w: number, h: number, color: string) =>
    slide.addShape(st.rect, { x: X(x), y: X(y), w: X(w), h: X(h), fill: { color: strip(color) } });
  const ring = (x: number, y: number, w: number, h: number, color: string, width = 1.8) =>
    slide.addShape(st.ellipse, {
      x: X(x),
      y: X(y),
      w: X(w),
      h: X(h),
      fill: { color: strip(theme.bg), transparency: 100 },
      line: { color: strip(mixHex(theme.bg, color, 0.55)), width },
    });

  switch (theme.id) {
    case 'editorial':
      ellipse(970, -130, 360, 360, theme.accent, 86);
      ring(1010, 530, 190, 190, theme.accent2);
      rect(96, 58, 28, 4, theme.accent);
      break;
    case 'midnight':
      rect(0, 0, 1280, 10, theme.accent);
      ellipse(1010, -140, 420, 420, theme.accent, 92);
      ring(1100, 500, 240, 240, theme.accent2);
      break;
    case 'botanic':
      ellipse(980, -80, 360, 360, theme.accent, 88);
      ellipse(1080, 540, 170, 170, theme.accent2, 80);
      ellipse(1152, 222, 88, 190, theme.accent2, 78);
      break;
    case 'sunbeam':
      ellipse(1020, -100, 380, 380, theme.accent, 82);
      ring(1060, 470, 200, 200, theme.accent2);
      ellipse(54, 600, 72, 72, theme.accent2, 75);
      break;
    case 'swiss':
      rect(0, 0, 1280, 12, theme.accent);
      ring(1020, 120, 280, 280, theme.text, 2.2);
      rect(1180, 560, 64, 64, theme.accent);
      break;
  }
}

function pptxMarker(
  pptx: PptxGenJS,
  slide: PptxGenJS.Slide,
  theme: SlideTheme,
  x: number,
  centerY: number,
  size: number,
): void {
  const st = pptx.ShapeType;
  if (theme.id === 'swiss') {
    slide.addShape(st.rect, {
      x: X(x),
      y: X(centerY - size * 0.34),
      w: X(5),
      h: X(size * 0.68),
      fill: { color: strip(theme.accent) },
    });
  } else if (theme.id === 'midnight') {
    slide.addShape(st.rect, {
      x: X(x + 1),
      y: X(centerY - 5.5),
      w: X(11),
      h: X(11),
      fill: { color: strip(theme.accent) },
    });
  } else {
    slide.addShape(st.ellipse, {
      x: X(x + 1),
      y: X(centerY - 5.5),
      w: X(11),
      h: X(11),
      fill: { color: strip(theme.accent) },
    });
  }
}

function pptxBullets(
  pptx: PptxGenJS,
  slide: PptxGenJS.Slide,
  theme: SlideTheme,
  items: string[],
  box: { x: number; y: number; w: number; h: number; sizePx: number },
): void {
  if (!items.length) return;
  const indent = Math.max(22, box.sizePx * 0.9);
  const gap = Math.max(9, box.sizePx * 0.52);
  const factor = theme.titleFont === 'serif' ? 0.495 : 0.51;
  const measure = (size: number) =>
    items.map((item) => Math.max(1, estimateLines(item, box.w - indent - 10, size, factor)) * size * 1.32);
  let size = box.sizePx;
  let heights = measure(size);
  let total = heights.reduce((a, b) => a + b, 0) + gap * (items.length - 1);
  if (total > box.h) {
    size = Math.max(17, size * Math.max(0.68, box.h / total));
    heights = measure(size);
    total = heights.reduce((a, b) => a + b, 0) + gap * (items.length - 1);
    if (total > box.h) {
      size = Math.max(14, size * (box.h / total));
      heights = measure(size);
    }
  }
  const itemGap = Math.max(8, size * 0.5);
  let cursor = box.y;
  items.forEach((item, index) => {
    const height = heights[index];
    const centerY = cursor + size * 0.5;
    pptxMarker(pptx, slide, theme, box.x, centerY, size);
    pptxText(slide, item, {
      x: box.x + indent,
      y: cursor - size * 0.05,
      w: box.w - indent,
      h: height + size * 0.2,
      sizePx: size,
      color: theme.text,
      leading: 1.0,
    });
    cursor += height + itemGap;
  });
}

function pptxHeader(
  pptx: PptxGenJS,
  slide: PptxGenJS.Slide,
  s: Slide,
  theme: SlideTheme,
  titlePx: number,
  startY = 72,
): number {
  const hasEyebrow = s.eyebrow.trim().length > 0;
  if (hasEyebrow) {
    slide.addShape(pptx.ShapeType.rect, {
      x: X(96),
      y: X(startY + 10),
      w: X(22),
      h: X(3),
      fill: { color: strip(theme.accent) },
    });
    pptxText(slide, s.eyebrow.toUpperCase(), {
      x: 128,
      y: startY,
      w: 980,
      h: 26,
      sizePx: 17,
      color: theme.accent,
      bold: true,
      charSpacing: 1.6,
    });
  }
  const titleTop = hasEyebrow ? startY + 38 : startY + 14;
  const factor = theme.titleFont === 'serif' ? 0.49 : 0.52;
  const titleH = Math.max(1, estimateLines(s.title, 1050, titlePx, factor)) * titlePx * 1.08;
  pptxText(slide, s.title, {
    x: 96,
    y: titleTop,
    w: 1070,
    h: titleH + 12,
    sizePx: titlePx,
    color: theme.text,
    font: titleFace(theme),
    bold: theme.titleWeight >= 600,
    leading: 1.0,
  });
  return titleTop + titleH;
}

function pptxFooter(slide: PptxGenJS.Slide, theme: SlideTheme, parts: { left: string | null; number: string | null }): void {
  if (parts.left) {
    pptxText(slide, parts.left.toUpperCase(), {
      x: 96,
      y: 676,
      w: 860,
      h: 22,
      sizePx: 14,
      color: theme.muted,
      charSpacing: 1.1,
    });
  }
  if (parts.number) {
    pptxText(slide, parts.number, {
      x: 980,
      y: 676,
      w: 204,
      h: 22,
      sizePx: 14,
      color: theme.muted,
      align: 'right',
      charSpacing: 1.1,
    });
  }
}

const PPTX_ROUND_CARD = 0.14;

function addPptxCard(
  pptx: PptxGenJS,
  slide: PptxGenJS.Slide,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
): void {
  slide.addShape(pptx.ShapeType.roundRect, {
    x: X(x),
    y: X(y),
    w: X(w),
    h: X(h),
    fill: { color: strip(fill) },
    rectRadius: PPTX_ROUND_CARD,
  });
}

function pptxBulletBlockHeight(theme: SlideTheme, items: string[], width: number, sizePx: number): number {
  if (!items.length) return 0;
  const indent = Math.max(22, sizePx * 0.9);
  const gap = Math.max(8, sizePx * 0.5);
  const factor = theme.titleFont === 'serif' ? 0.495 : 0.51;
  const lines = items.map((item) => Math.max(1, estimateLines(item, width - indent - 10, sizePx, factor)));
  const textH = lines.reduce((a, b) => a + b, 0) * sizePx * 1.32;
  return textH + gap * (items.length - 1);
}

function buildPptxSlide(
  pptx: PptxGenJS,
  deck: Deck,
  s: Slide,
  index: number,
  total: number,
  settings: ResolvedSlideSettings,
): void {
  const theme = getTheme(deck.themeId);
  const out = pptx.addSlide();
  out.background = { color: strip(theme.bg) };
  addPptxDecor(pptx, out, theme);
  const tFont = titleFace(theme);

  switch (s.layout) {
    case 'cover': {
      const titlePx = coverTitlePx(s.title.length);
      if (s.eyebrow.trim()) {
        pptxText(out, s.eyebrow.toUpperCase(), {
          x: 96,
          y: 126,
          w: 940,
          h: 28,
          sizePx: 17,
          color: theme.accent,
          bold: true,
          charSpacing: 1.8,
        });
      }
      out.addShape(pptx.ShapeType.rect, {
        x: X(96),
        y: X(172),
        w: X(64),
        h: X(6),
        fill: { color: strip(theme.accent) },
      });
      const factor = theme.titleFont === 'serif' ? 0.48 : 0.51;
      const titleH = Math.max(1, estimateLines(s.title, 1060, titlePx, factor)) * titlePx * 1.06;
      pptxText(out, s.title, {
        x: 96,
        y: 200,
        w: 1088,
        h: titleH + 16,
        sizePx: titlePx,
        color: theme.text,
        font: tFont,
        bold: theme.titleWeight >= 600,
        leading: 1.0,
      });
      if (s.subtitle.trim()) {
        pptxText(out, s.subtitle, {
          x: 96,
          y: 200 + titleH + 32,
          w: 900,
          h: 96,
          sizePx: 28,
          color: theme.muted,
          leading: 1.1,
        });
      }
      break;
    }

    case 'section': {
      const titlePx = sectionTitlePx(s.title.length);
      const bottom = pptxHeader(pptx, out, s, theme, titlePx, 168);
      if (s.subtitle.trim()) {
        pptxText(out, s.subtitle, {
          x: 96,
          y: bottom + 26,
          w: 900,
          h: 80,
          sizePx: 28,
          color: theme.muted,
          leading: 1.15,
        });
      }
      break;
    }

    case 'bullets': {
      const titlePx = contentTitlePx(s.title.length);
      const bottom = pptxHeader(pptx, out, s, theme, titlePx, 72);
      const items = bulletItems(s.body);
      const y = bottom + 38;
      const sizePx = bulletBodyPx(maxItemLength(items), items.length, titlePx);
      pptxBullets(pptx, out, theme, items, { x: 96, y, w: 1088, h: 650 - y, sizePx });
      break;
    }

    case 'twoCol': {
      const titlePx = contentTitlePx(s.title.length);
      const bottom = pptxHeader(pptx, out, s, theme, titlePx, 72);
      const cardY = bottom + 36;
      const cardW = 528;
      const gap = 32;
      const leftItems = bulletItems(s.body);
      const rightItems = bulletItems(s.rightBody);
      const maxLen = Math.max(maxItemLength(leftItems), maxItemLength(rightItems));
      const maxCount = Math.max(leftItems.length, rightItems.length);
      const sizePx = twoColBodyPx(maxLen, maxCount);
      const needed = Math.max(
        pptxBulletBlockHeight(theme, leftItems, cardW - 60, sizePx),
        pptxBulletBlockHeight(theme, rightItems, cardW - 60, sizePx),
      );
      const cardH = Math.min(652 - cardY, Math.max(260, Math.ceil(needed + 56)));
      [leftItems, rightItems].forEach((items, col) => {
        const cardX = 96 + col * (cardW + gap);
        addPptxCard(pptx, out, cardX, cardY, cardW, cardH, theme.surface);
        pptxBullets(pptx, out, theme, items, {
          x: cardX + 30,
          y: cardY + 28,
          w: cardW - 60,
          h: cardH - 56,
          sizePx,
        });
      });
      break;
    }

    case 'quote': {
      if (s.eyebrow.trim()) {
        out.addShape(pptx.ShapeType.rect, {
          x: X(96),
          y: X(82),
          w: X(22),
          h: X(3),
          fill: { color: strip(theme.accent) },
        });
        pptxText(out, s.eyebrow.toUpperCase(), {
          x: 128,
          y: 72,
          w: 980,
          h: 26,
          sizePx: 17,
          color: theme.accent,
          bold: true,
          charSpacing: 1.6,
        });
      }
      pptxText(out, '“', {
        x: 78,
        y: 144,
        w: 260,
        h: 160,
        sizePx: 168,
        color: theme.accent,
        font: 'Georgia',
        bold: true,
        leading: 0.9,
      });
      const sizePx = quoteTextPx(s.body.length);
      const factor = theme.titleFont === 'serif' ? 0.49 : 0.51;
      const quoteTop = 282;
      const quoteH = Math.max(1, estimateLines(s.body, 1030, sizePx, factor)) * sizePx * 1.34;
      pptxText(out, s.body, {
        x: 96,
        y: quoteTop,
        w: 1088,
        h: quoteH + 20,
        sizePx,
        color: theme.text,
        font: theme.titleFont === 'serif' ? titleFace(theme) : 'Arial',
        leading: 1.06,
      });
      if (s.subtitle.trim()) {
        const attrY = quoteTop + quoteH + 30;
        out.addShape(pptx.ShapeType.rect, {
          x: X(96),
          y: X(attrY + 13),
          w: X(34),
          h: X(3),
          fill: { color: strip(theme.accent) },
        });
        pptxText(out, s.subtitle, {
          x: 146,
          y: attrY,
          w: 920,
          h: 42,
          sizePx: 24,
          color: theme.muted,
          leading: 1.0,
        });
      }
      break;
    }

    case 'stat': {
      if (s.eyebrow.trim()) {
        out.addShape(pptx.ShapeType.rect, {
          x: X(96),
          y: X(82),
          w: X(22),
          h: X(3),
          fill: { color: strip(theme.accent) },
        });
        pptxText(out, s.eyebrow.toUpperCase(), {
          x: 128,
          y: 72,
          w: 980,
          h: 26,
          sizePx: 17,
          color: theme.accent,
          bold: true,
          charSpacing: 1.6,
        });
      }
      addPptxCard(pptx, out, 96, 182, 462, 404, theme.surface);
      pptxText(out, 'THE NUMBER', {
        x: 130,
        y: 218,
        w: 360,
        h: 24,
        sizePx: 14,
        color: theme.accent,
        bold: true,
        charSpacing: 1.5,
      });
      const stat = s.stat.trim() || '—';
      pptxText(out, stat, {
        x: 122,
        y: 252,
        w: 410,
        h: 296,
        sizePx: statNumberPx(stat.length),
        color: theme.accent,
        font: tFont,
        bold: true,
        valign: 'bottom',
        leading: 0.95,
      });
      const copyX = 610;
      const copyW = 574;
      const titlePx = statTitlePx(s.title.length);
      const titleY = 198;
      const factor = theme.titleFont === 'serif' ? 0.49 : 0.52;
      const titleH = Math.max(1, estimateLines(s.title, copyW - 10, titlePx, factor)) * titlePx * 1.08;
      pptxText(out, s.title, {
        x: copyX,
        y: titleY,
        w: copyW,
        h: titleH + 14,
        sizePx: titlePx,
        color: theme.text,
        font: tFont,
        bold: theme.titleWeight >= 600,
        leading: 1.0,
      });
      pptxText(out, s.body, {
        x: copyX,
        y: titleY + titleH + 28,
        w: copyW - 6,
        h: Math.max(80, 626 - (titleY + titleH + 28)),
        sizePx: 27,
        color: theme.muted,
        leading: 1.12,
      });
      break;
    }

    case 'closing': {
      const hasEyebrow = s.eyebrow.trim().length > 0;
      const titlePx = closingTitlePx(s.title.length);
      const factor = theme.titleFont === 'serif' ? 0.48 : 0.51;
      const titleH = Math.max(1, estimateLines(s.title, 1020, titlePx, factor)) * titlePx * 1.06;
      const eyebrowH = hasEyebrow ? 24 : 0;
      const subH = s.subtitle.trim() ? 40 : 0;
      const totalH = eyebrowH + (hasEyebrow ? 22 : 0) + 6 + 28 + titleH + (subH ? 26 + subH : 0);
      let cursor = 74 + Math.max(0, (580 - totalH) / 2);
      if (hasEyebrow) {
        pptxText(out, s.eyebrow.toUpperCase(), {
          x: 110,
          y: cursor,
          w: 1060,
          h: 26,
          sizePx: 17,
          color: theme.accent,
          bold: true,
          align: 'center',
          charSpacing: 1.8,
        });
        cursor += 46;
      }
      out.addShape(pptx.ShapeType.rect, {
        x: X(608),
        y: X(cursor),
        w: X(64),
        h: X(6),
        fill: { color: strip(theme.accent) },
      });
      cursor += 34;
      pptxText(out, s.title, {
        x: 110,
        y: cursor,
        w: 1060,
        h: titleH + 14,
        sizePx: titlePx,
        color: theme.text,
        font: tFont,
        bold: theme.titleWeight >= 600,
        align: 'center',
        leading: 1.0,
      });
      cursor += titleH + 26;
      if (s.subtitle.trim()) {
        pptxText(out, s.subtitle, {
          x: 160,
          y: cursor,
          w: 960,
          h: 56,
          sizePx: 28,
          color: theme.muted,
          align: 'center',
          leading: 1.05,
        });
      }
      break;
    }
  }

  if (s.notes.trim()) out.addNotes(s.notes);
  pptxFooter(out, theme, slideFooterParts(deck, s, index, total, settings));
}

export async function deckToPptxBlob(deck: Deck, settings: ResolvedSlideSettings): Promise<Blob> {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.author = 'MIAW agent';
  pptx.company = 'MIAW agent';
  pptx.subject = deck.course || 'Student presentation';
  pptx.title = deck.title || 'Untitled presentation';
  pptx.theme = {
    headFontFace: 'Georgia',
    bodyFontFace: 'Arial',
  };
  deck.slides.forEach((slide, index) => {
    buildPptxSlide(pptx, deck, slide, index, deck.slides.length, settings);
  });
  const output = await pptx.write({ outputType: 'blob' });
  return output as Blob;
}

/* -------------------------------------------------------------------------- */
/*                              PDF (vector slides)                          */
/* -------------------------------------------------------------------------- */

function pdfFill(pdf: jsPDF, color: string): void {
  const c = hexToRgb(color);
  pdf.setFillColor(c[0], c[1], c[2]);
}

function pdfRect(pdf: jsPDF, x: number, y: number, w: number, h: number, color: string, radiusPx = 0): void {
  pdfFill(pdf, color);
  if (radiusPx > 0) pdf.roundedRect(x * K, y * K, w * K, h * K, radiusPx * K, radiusPx * K, 'F');
  else pdf.rect(x * K, y * K, w * K, h * K, 'F');
}

function pdfCircle(pdf: jsPDF, cx: number, cy: number, r: number, color: string): void {
  pdfFill(pdf, color);
  pdf.ellipse(cx * K, cy * K, r * K, r * K, 'F');
}

function pdfEllipse(pdf: jsPDF, x: number, y: number, w: number, h: number, color: string): void {
  pdfFill(pdf, color);
  pdf.ellipse((x + w / 2) * K, (y + h / 2) * K, (w / 2) * K, (h / 2) * K, 'F');
}

function pdfRing(pdf: jsPDF, x: number, y: number, w: number, h: number, color: string, lineWidthPx = 2): void {
  const c = hexToRgb(color);
  pdf.setDrawColor(c[0], c[1], c[2]);
  pdf.setLineWidth(lineWidthPx * K);
  pdf.ellipse((x + w / 2) * K, (y + h / 2) * K, (w / 2) * K, (h / 2) * K, 'S');
}

function addPdfDecor(pdf: jsPDF, theme: SlideTheme): void {
  const bg = theme.bg;
  switch (theme.id) {
    case 'editorial':
      pdfCircle(pdf, 1150, 50, 180, mixHex(bg, theme.accent, 0.14));
      pdfRing(pdf, 1010, 530, 190, 190, mixHex(bg, theme.accent2, 0.5));
      pdfRect(pdf, 96, 58, 28, 4, theme.accent);
      break;
    case 'midnight':
      pdfRect(pdf, 0, 0, 1280, 10, theme.accent);
      pdfCircle(pdf, 1220, 70, 210, mixHex(bg, theme.accent, 0.1));
      pdfRing(pdf, 1100, 500, 240, 240, mixHex(bg, theme.accent2, 0.45));
      break;
    case 'botanic':
      pdfCircle(pdf, 1160, 100, 180, mixHex(bg, theme.accent, 0.12));
      pdfCircle(pdf, 1165, 625, 85, mixHex(bg, theme.accent2, 0.25));
      pdfEllipse(pdf, 1152, 222, 88, 190, mixHex(bg, theme.accent2, 0.22));
      break;
    case 'sunbeam':
      pdfCircle(pdf, 1210, 90, 190, mixHex(bg, theme.accent, 0.18));
      pdfRing(pdf, 1060, 470, 200, 200, mixHex(bg, theme.accent2, 0.42));
      pdfCircle(pdf, 90, 636, 36, mixHex(bg, theme.accent2, 0.25));
      break;
    case 'swiss':
      pdfRect(pdf, 0, 0, 1280, 12, theme.accent);
      pdfRing(pdf, 1020, 120, 280, 280, mixHex(bg, theme.text, 0.4), 2.2);
      pdfRect(pdf, 1180, 560, 64, 64, theme.accent);
      break;
  }
}

type PdfFace = 'title' | 'body';

function pdfFont(theme: SlideTheme, face: PdfFace): 'times' | 'helvetica' {
  if (face === 'title' && theme.titleFont === 'serif') return 'times';
  return 'helvetica';
}

function pdfStyle(bold?: boolean, italic?: boolean): 'normal' | 'bold' | 'italic' | 'bolditalic' {
  if (bold && italic) return 'bolditalic';
  if (bold) return 'bold';
  if (italic) return 'italic';
  return 'normal';
}

interface PdfTextOpts {
  x: number;
  y: number;
  w: number;
  h?: number;
  sizePx: number;
  color: string;
  theme: SlideTheme;
  face?: PdfFace;
  bold?: boolean;
  italic?: boolean;
  align?: 'left' | 'center' | 'right';
  leading?: number;
  charSpacing?: number;
  valign?: 'top' | 'bottom';
}

function pdfDrawText(pdf: jsPDF, raw: string, o: PdfTextOpts): number {
  if (!raw) return 0;
  const family = pdfFont(o.theme, o.face ?? 'body');
  const style = pdfStyle(o.bold, o.italic);
  const sizePt = o.sizePx * K;
  pdf.setFont(family, style);
  pdf.setFontSize(sizePt);
  const c = hexToRgb(o.color);
  pdf.setTextColor(c[0], c[1], c[2]);
  const xPt = o.x * K;
  const wPt = o.w * K;
  const lines = pdf.splitTextToSize(raw, wPt) as string[];
  const leading = o.leading ?? 1.1;
  const lh = sizePt * leading;
  const totalH = lines.length * lh;
  let topPt = o.y * K;
  if (o.valign === 'bottom' && o.h) topPt = (o.y + o.h) * K - totalH;
  const align = o.align ?? 'left';
  const anchorX = align === 'center' ? xPt + wPt / 2 : align === 'right' ? xPt + wPt : xPt;
  lines.forEach((line, index) => {
    pdf.text(line, anchorX, topPt + sizePt * 0.82 + index * lh, {
      align,
      charSpace: o.charSpacing ?? 0,
    });
  });
  return totalH / K;
}

function addPdfCard(pdf: jsPDF, x: number, y: number, w: number, h: number, color: string): void {
  pdfRect(pdf, x, y, w, h, color, 26);
}

function addPdfFooter(pdf: jsPDF, theme: SlideTheme, parts: { left: string | null; number: string | null }): void {
  if (parts.left) {
    pdfDrawText(pdf, parts.left.toUpperCase(), {
      x: 96,
      y: 678,
      w: 860,
      sizePx: 14,
      color: theme.muted,
      theme,
      charSpacing: 1.0,
    });
  }
  if (parts.number) {
    pdfDrawText(pdf, parts.number, {
      x: 980,
      y: 678,
      w: 204,
      sizePx: 14,
      color: theme.muted,
      theme,
      align: 'right',
    });
  }
}

function pdfHeader(pdf: jsPDF, s: Slide, theme: SlideTheme, titlePx: number, startY = 72): number {
  const hasEyebrow = s.eyebrow.trim().length > 0;
  if (hasEyebrow) {
    pdfRect(pdf, 96, startY + 10, 22, 3, theme.accent);
    pdfDrawText(pdf, s.eyebrow.toUpperCase(), {
      x: 128,
      y: startY - 1,
      w: 980,
      sizePx: 17,
      color: theme.accent,
      theme,
      bold: true,
      charSpacing: 1.5,
      leading: 1.0,
    });
  }
  const titleTop = hasEyebrow ? startY + 38 : startY + 14;
  const height = pdfDrawText(pdf, s.title, {
    x: 96,
    y: titleTop,
    w: 1070,
    sizePx: titlePx,
    color: theme.text,
    theme,
    face: 'title',
    bold: theme.titleWeight >= 600,
    leading: 1.04,
  });
  return titleTop + height;
}

function pdfMarker(pdf: jsPDF, theme: SlideTheme, x: number, centerY: number, size: number): void {
  if (theme.id === 'swiss') {
    pdfRect(pdf, x, centerY - size * 0.34, 5, size * 0.68, theme.accent);
  } else if (theme.id === 'midnight') {
    pdfRect(pdf, x + 1, centerY - 5.5, 11, 11, theme.accent);
  } else {
    pdfCircle(pdf, x + 6, centerY, 5.5, theme.accent);
  }
}

function pdfBullets(
  pdf: jsPDF,
  theme: SlideTheme,
  items: string[],
  box: { x: number; y: number; w: number; h: number; sizePx: number },
): void {
  if (!items.length) return;
  const indent = Math.max(22, box.sizePx * 0.9);
  const family = pdfFont(theme, 'body');
  const measure = (size: number) => {
    pdf.setFont(family, 'normal');
    pdf.setFontSize(size * K);
    return items.map((item) => {
      const lines = pdf.splitTextToSize(item, (box.w - indent) * K) as string[];
      return Math.max(1, lines.length) * size * 1.1;
    });
  };
  let size = box.sizePx;
  const gap = Math.max(9, size * 0.52);
  let heights = measure(size);
  let total = heights.reduce((a, b) => a + b, 0) + gap * (items.length - 1);
  if (total > box.h) {
    size = Math.max(17, size * Math.max(0.68, box.h / total));
    heights = measure(size);
    total = heights.reduce((a, b) => a + b, 0) + gap * (items.length - 1);
    if (total > box.h) {
      size = Math.max(13.5, size * (box.h / total));
      heights = measure(size);
    }
  }
  const itemGap = Math.max(8, size * 0.5);
  let cursor = box.y;
  items.forEach((item, index) => {
    const h = heights[index];
    pdfMarker(pdf, theme, box.x, cursor + size * 0.5, size);
    const drawn = pdfDrawText(pdf, item, {
      x: box.x + indent,
      y: cursor - size * 0.04,
      w: box.w - indent,
      sizePx: size,
      color: theme.text,
      theme,
      leading: 1.08,
    });
    cursor += Math.max(h, drawn) + itemGap;
  });
}

function pdfBulletBlockHeight(pdf: jsPDF, theme: SlideTheme, items: string[], width: number, sizePx: number): number {
  if (!items.length) return 0;
  const indent = Math.max(22, sizePx * 0.9);
  const gap = Math.max(8, sizePx * 0.5);
  const family = pdfFont(theme, 'body');
  pdf.setFont(family, 'normal');
  pdf.setFontSize(sizePx * K);
  const textH = items.reduce((sum, item) => {
    const lines = pdf.splitTextToSize(item, (width - indent) * K) as string[];
    return sum + Math.max(1, lines.length) * sizePx * 1.1;
  }, 0);
  return textH + gap * (items.length - 1);
}

function renderPdfSlide(
  pdf: jsPDF,
  deck: Deck,
  s: Slide,
  index: number,
  total: number,
  settings: ResolvedSlideSettings,
): void {
  const theme = getTheme(deck.themeId);
  pdfRect(pdf, 0, 0, 1280, 720, theme.bg);
  addPdfDecor(pdf, theme);

  switch (s.layout) {
    case 'cover': {
      if (s.eyebrow.trim()) {
        pdfDrawText(pdf, s.eyebrow.toUpperCase(), {
          x: 96,
          y: 125,
          w: 940,
          sizePx: 17,
          color: theme.accent,
          theme,
          bold: true,
          charSpacing: 1.7,
        });
      }
      pdfRect(pdf, 96, 172, 64, 6, theme.accent);
      const titlePx = coverTitlePx(s.title.length);
      const titleH = pdfDrawText(pdf, s.title, {
        x: 96,
        y: 200,
        w: 1070,
        sizePx: titlePx,
        color: theme.text,
        theme,
        face: 'title',
        bold: theme.titleWeight >= 600,
        leading: 1.06,
      });
      if (s.subtitle.trim()) {
        pdfDrawText(pdf, s.subtitle, {
          x: 96,
          y: 200 + titleH + 32,
          w: 900,
          sizePx: 28,
          color: theme.muted,
          theme,
          leading: 1.12,
        });
      }
      break;
    }

    case 'section': {
      const bottom = pdfHeader(pdf, s, theme, sectionTitlePx(s.title.length), 168);
      if (s.subtitle.trim()) {
        pdfDrawText(pdf, s.subtitle, {
          x: 96,
          y: bottom + 26,
          w: 900,
          sizePx: 28,
          color: theme.muted,
          theme,
          leading: 1.15,
        });
      }
      break;
    }

    case 'bullets': {
      const titlePx = contentTitlePx(s.title.length);
      const bottom = pdfHeader(pdf, s, theme, titlePx, 72);
      const items = bulletItems(s.body);
      const y = bottom + 38;
      pdfBullets(pdf, theme, items, {
        x: 96,
        y,
        w: 1088,
        h: 650 - y,
        sizePx: bulletBodyPx(maxItemLength(items), items.length, titlePx),
      });
      break;
    }

    case 'twoCol': {
      const titlePx = contentTitlePx(s.title.length);
      const bottom = pdfHeader(pdf, s, theme, titlePx, 72);
      const cardY = bottom + 36;
      const cardW = 528;
      const gap = 32;
      const leftItems = bulletItems(s.body);
      const rightItems = bulletItems(s.rightBody);
      const maxLen = Math.max(maxItemLength(leftItems), maxItemLength(rightItems));
      const maxCount = Math.max(leftItems.length, rightItems.length);
      const sizePx = twoColBodyPx(maxLen, maxCount);
      const needed = Math.max(
        pdfBulletBlockHeight(pdf, theme, leftItems, cardW - 60, sizePx),
        pdfBulletBlockHeight(pdf, theme, rightItems, cardW - 60, sizePx),
      );
      const cardH = Math.min(652 - cardY, Math.max(260, Math.ceil(needed + 56)));
      [leftItems, rightItems].forEach((items, col) => {
        const cardX = 96 + col * (cardW + gap);
        addPdfCard(pdf, cardX, cardY, cardW, cardH, theme.surface);
        pdfBullets(pdf, theme, items, {
          x: cardX + 30,
          y: cardY + 28,
          w: cardW - 60,
          h: cardH - 56,
          sizePx,
        });
      });
      break;
    }

    case 'quote': {
      if (s.eyebrow.trim()) {
        pdfRect(pdf, 96, 82, 22, 3, theme.accent);
        pdfDrawText(pdf, s.eyebrow.toUpperCase(), {
          x: 128,
          y: 71,
          w: 980,
          sizePx: 17,
          color: theme.accent,
          theme,
          bold: true,
          charSpacing: 1.5,
        });
      }
      pdfDrawText(pdf, '“', {
        x: 78,
        y: 142,
        w: 240,
        sizePx: 170,
        color: theme.accent,
        theme,
        face: 'title',
        bold: true,
        leading: 0.9,
      });
      const sizePx = quoteTextPx(s.body.length);
      const quoteTop = 282;
      const quoteH = pdfDrawText(pdf, s.body, {
        x: 96,
        y: quoteTop,
        w: 1070,
        sizePx,
        color: theme.text,
        theme,
        face: theme.titleFont === 'serif' ? 'title' : 'body',
        leading: 1.1,
      });
      if (s.subtitle.trim()) {
        const attrY = quoteTop + quoteH + 30;
        pdfRect(pdf, 96, attrY + 13, 34, 3, theme.accent);
        pdfDrawText(pdf, s.subtitle, {
          x: 146,
          y: attrY,
          w: 920,
          sizePx: 24,
          color: theme.muted,
          theme,
        });
      }
      break;
    }

    case 'stat': {
      if (s.eyebrow.trim()) {
        pdfRect(pdf, 96, 82, 22, 3, theme.accent);
        pdfDrawText(pdf, s.eyebrow.toUpperCase(), {
          x: 128,
          y: 71,
          w: 980,
          sizePx: 17,
          color: theme.accent,
          theme,
          bold: true,
          charSpacing: 1.5,
        });
      }
      addPdfCard(pdf, 96, 182, 462, 404, theme.surface);
      pdfDrawText(pdf, 'THE NUMBER', {
        x: 130,
        y: 216,
        w: 360,
        sizePx: 14,
        color: theme.accent,
        theme,
        bold: true,
        charSpacing: 1.4,
      });
      const stat = s.stat.trim() || '—';
      pdfDrawText(pdf, stat, {
        x: 122,
        y: 252,
        w: 410,
        h: 296,
        sizePx: statNumberPx(stat.length),
        color: theme.accent,
        theme,
        face: 'title',
        bold: true,
        leading: 0.95,
        valign: 'bottom',
      });
      const copyX = 610;
      const copyW = 574;
      const titleH = pdfDrawText(pdf, s.title, {
        x: copyX,
        y: 198,
        w: copyW,
        sizePx: statTitlePx(s.title.length),
        color: theme.text,
        theme,
        face: 'title',
        bold: theme.titleWeight >= 600,
        leading: 1.08,
      });
      pdfDrawText(pdf, s.body, {
        x: copyX,
        y: 198 + titleH + 28,
        w: copyW - 6,
        sizePx: 27,
        color: theme.muted,
        theme,
        leading: 1.14,
      });
      break;
    }

    case 'closing': {
      const hasEyebrow = s.eyebrow.trim().length > 0;
      const titlePx = closingTitlePx(s.title.length);
      const titleFamily = pdfFont(theme, 'title');
      pdf.setFont(titleFamily, pdfStyle(theme.titleWeight >= 600));
      pdf.setFontSize(titlePx * K);
      const titleLines = pdf.splitTextToSize(s.title, 1020 * K) as string[];
      const titleH = titleLines.length * titlePx * 1.06;
      const subH = s.subtitle.trim() ? 40 : 0;
      const totalH = (hasEyebrow ? 24 + 22 : 0) + 6 + 28 + titleH + (subH ? 24 + subH : 0);
      let cursor = 74 + Math.max(0, (580 - totalH) / 2);
      if (hasEyebrow) {
        pdfDrawText(pdf, s.eyebrow.toUpperCase(), {
          x: 110,
          y: cursor,
          w: 1060,
          sizePx: 17,
          color: theme.accent,
          theme,
          bold: true,
          align: 'center',
          charSpacing: 1.7,
        });
        cursor += 46;
      }
      pdfRect(pdf, 608, cursor, 64, 6, theme.accent);
      cursor += 34;
      pdfDrawText(pdf, s.title, {
        x: 110,
        y: cursor,
        w: 1060,
        sizePx: titlePx,
        color: theme.text,
        theme,
        face: 'title',
        bold: theme.titleWeight >= 600,
        align: 'center',
        leading: 1.06,
      });
      cursor += titleH + 24;
      if (s.subtitle.trim()) {
        pdfDrawText(pdf, s.subtitle, {
          x: 160,
          y: cursor,
          w: 960,
          sizePx: 28,
          color: theme.muted,
          theme,
          align: 'center',
        });
      }
      break;
    }
  }

  addPdfFooter(pdf, theme, slideFooterParts(deck, s, index, total, settings));
}

export function deckToPdfBlob(deck: Deck, settings: ResolvedSlideSettings): Blob {
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'pt', format: [960, 540], compress: true });
  pdf.setProperties({ title: deck.title || 'Untitled presentation', author: 'MIAW agent', creator: 'MIAW agent' });
  deck.slides.forEach((slide, index) => {
    if (index > 0) pdf.addPage([960, 540], 'landscape');
    renderPdfSlide(pdf, deck, slide, index, deck.slides.length, settings);
  });
  return pdf.output('blob');
}

export function slideDeckFilename(deck: Deck, extension: string): string {
  return `${sanitizeFilename(deck.title || 'presentation', 'presentation')}.${extension}`;
}
