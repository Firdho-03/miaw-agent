import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  HeadingLevel,
  Packer,
  Paragraph,
  SimpleField,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
  convertInchesToTwip,
} from 'docx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { ResolvedDocFormat } from '../types';
import { fontExportName, fontPdfName, lineSpacingLabel } from './config';
import { inlineToPlain, parseMarkdown, type MdBlock } from './markdown';

export interface DocExportMeta {
  title: string;
  author: string;
  course: string;
  instructor: string;
  date: string;
  content: string;
}

export interface DocExportOptions {
  pageNumbers?: boolean;
  includeCover?: boolean;
}

const INK: [number, number, number] = [30, 42, 43];
const MUTED: [number, number, number] = [105, 116, 112];
const ACCENT: [number, number, number] = [229, 101, 69];

const PAGE_TWIPS = {
  Letter: { width: 12240, height: 15840 },
  A4: { width: 11906, height: 16838 },
};

const PAGE_POINTS = {
  Letter: { width: 612, height: 792 },
  A4: { width: 595.28, height: 841.89 },
};

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  return [parseInt(clean.slice(0, 2), 16), parseInt(clean.slice(2, 4), 16), parseInt(clean.slice(4, 6), 16)];
}

/* -------------------------------------------------------------------------- */
/*                                   DOCX                                     */
/* -------------------------------------------------------------------------- */

interface InlinePiece {
  text: string;
  bold?: boolean;
  italic?: boolean;
  code?: boolean;
}

function inlinePieces(text: string): InlinePiece[] {
  const withLinks = text.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1 ($2)');
  const regex = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  const pieces: InlinePiece[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(withLinks)) !== null) {
    if (match.index > lastIndex) pieces.push({ text: withLinks.slice(lastIndex, match.index) });
    const token = match[0];
    if (token.startsWith('**')) pieces.push({ text: token.slice(2, -2), bold: true });
    else if (token.startsWith('`')) pieces.push({ text: token.slice(1, -1), code: true });
    else pieces.push({ text: token.slice(1, -1), italic: true });
    lastIndex = match.index + token.length;
  }
  if (lastIndex < withLinks.length) pieces.push({ text: withLinks.slice(lastIndex) });
  return pieces.length ? pieces : [{ text: '' }];
}

function docxRuns(text: string, opts: { font: string; size: number; color?: string; bold?: boolean; italic?: boolean }): TextRun[] {
  return inlinePieces(text).map((piece) => {
    if (piece.code) {
      return new TextRun({
        text: piece.text,
        font: 'Courier New',
        size: opts.size,
        color: opts.color ?? '243132',
        bold: opts.bold,
        italics: opts.italic,
      });
    }
    return new TextRun({
      text: piece.text,
      font: opts.font,
      size: opts.size,
      color: opts.color ?? '243132',
      bold: piece.bold || opts.bold,
      italics: piece.italic || opts.italic,
    });
  });
}

function buildDocxBlocks(meta: DocExportMeta, format: ResolvedDocFormat): Array<Paragraph | Table> {
  const blocks = parseMarkdown(meta.content);
  const font = fontExportName(format.font);
  const baseHalf = format.fontSize * 2;
  const line = Math.round(format.lineSpacing * 240);
  const alignment = format.align === 'justify' ? AlignmentType.BOTH : AlignmentType.LEFT;
  const headingColor = '1E2A2B';
  const bodyColor = '243132';
  const children: Array<Paragraph | Table> = [];

  for (const block of blocks) {
    if (block.type === 'heading') {
      const scale = block.level === 1 ? 1.7 : block.level === 2 ? 1.34 : 1.12;
      const level =
        block.level === 1 ? HeadingLevel.HEADING_1 : block.level === 2 ? HeadingLevel.HEADING_2 : HeadingLevel.HEADING_3;
      children.push(
        new Paragraph({
          heading: level,
          keepNext: true,
          keepLines: true,
          spacing: { before: block.level === 1 ? 320 : 260, after: 140, line },
          children: docxRuns(block.text, {
            font,
            size: Math.round(baseHalf * scale),
            color: headingColor,
            bold: true,
          }),
        }),
      );
      continue;
    }

    if (block.type === 'paragraph') {
      children.push(
        new Paragraph({
          alignment,
          widowControl: true,
          spacing: { after: 160, line },
          children: docxRuns(block.text, { font, size: baseHalf, color: bodyColor }),
        }),
      );
      continue;
    }

    if (block.type === 'bullets') {
      block.items.forEach((item) => {
        children.push(
          new Paragraph({
            bullet: { level: 0 },
            widowControl: true,
            spacing: { after: 80, line },
            children: docxRuns(item, { font, size: baseHalf, color: bodyColor }),
          }),
        );
      });
      children.push(new Paragraph({ spacing: { after: 80 }, children: [] }));
      continue;
    }

    if (block.type === 'numbered') {
      block.items.forEach((item, index) => {
        children.push(
          new Paragraph({
            indent: { left: convertInchesToTwip(0.3), hanging: convertInchesToTwip(0.25) },
            widowControl: true,
            spacing: { after: 80, line },
            children: docxRuns(`${index + 1}.  ${item}`, { font, size: baseHalf, color: bodyColor }),
          }),
        );
      });
      children.push(new Paragraph({ spacing: { after: 80 }, children: [] }));
      continue;
    }

    if (block.type === 'quote') {
      children.push(
        new Paragraph({
          indent: { left: convertInchesToTwip(0.35), right: convertInchesToTwip(0.15) },
          widowControl: true,
          border: {
            left: { style: BorderStyle.SINGLE, size: 18, color: 'E56545', space: 12 },
          },
          spacing: { before: 100, after: 200, line },
          children: docxRuns(block.text, { font, size: baseHalf, color: '4A5A58', italic: true }),
        }),
      );
      continue;
    }

    if (block.type === 'divider') {
      children.push(
        new Paragraph({
          border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: 'D8D0C3', space: 1 } },
          spacing: { before: 120, after: 200 },
          children: [],
        }),
      );
      continue;
    }

    if (block.type === 'table') {
      const border = { style: BorderStyle.SINGLE, size: 4, color: 'D5CCBE' } as const;
      const headerRow = new TableRow({
        tableHeader: true,
        children: block.headers.map(
          (cell) =>
            new TableCell({
              shading: { fill: 'F3ECE1' },
              margins: { top: 90, bottom: 90, left: 120, right: 120 },
              children: [
                new Paragraph({
                  spacing: { after: 0, line: 240 },
                  children: docxRuns(cell, { font, size: baseHalf, color: headingColor, bold: true }),
                }),
              ],
            }),
        ),
      });
      const bodyRows = block.rows.map(
        (row) =>
          new TableRow({
            children: block.headers.map(
              (_header, index) =>
                new TableCell({
                  margins: { top: 80, bottom: 80, left: 120, right: 120 },
                  children: [
                    new Paragraph({
                      spacing: { after: 0, line: 240 },
                      children: docxRuns(row[index] ?? '', { font, size: baseHalf, color: bodyColor }),
                    }),
                  ],
                }),
            ),
          }),
      );
      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: {
            top: border,
            bottom: border,
            left: border,
            right: border,
            insideHorizontal: border,
            insideVertical: border,
          },
          rows: [headerRow, ...bodyRows],
        }),
      );
      children.push(new Paragraph({ spacing: { after: 140 }, children: [] }));
    }
  }

  if (children.length === 0) {
    children.push(new Paragraph({ children: [] }));
  }
  return children;
}

function buildCoverParagraphs(meta: DocExportMeta, format: ResolvedDocFormat): Paragraph[] {
  const font = fontExportName(format.font);
  const titleSize = Math.round(format.fontSize * 2 * 2.05);
  const titleLine = 280;
  const cover: Paragraph[] = [];

  cover.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 2300, after: 220, line: titleLine },
      children: docxRuns(meta.title || 'Untitled document', {
        font,
        size: titleSize,
        color: '1E2A2B',
        bold: true,
      }),
    }),
  );

  cover.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 60, after: 520 },
      border: { bottom: { style: BorderStyle.SINGLE, size: 14, color: 'E56545', space: 1 } },
      indent: { left: convertInchesToTwip(2.8), right: convertInchesToTwip(2.8) },
      children: [],
    }),
  );

  const details = [meta.author, meta.course, meta.instructor, meta.date].filter((part) => part && part.trim());
  details.forEach((detail, index) => {
    cover.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: index === details.length - 1 ? 0 : 110, before: index === 0 ? 120 : 0, line: 300 },
        children: docxRuns(detail, {
          font,
          size: Math.round(format.fontSize * 2 * (index === 0 ? 1.12 : 1)),
          color: index === 0 ? '1E2A2B' : '5C6866',
          bold: index === 0,
        }),
      }),
    );
  });

  return cover;
}

export async function buildDocxBlob(
  meta: DocExportMeta,
  format: ResolvedDocFormat,
  options: DocExportOptions = {},
): Promise<Blob> {
  const font = fontExportName(format.font);
  const pageNumbers = options.pageNumbers !== false;
  const includeCover = options.includeCover ?? format.coverPage;
  const line = Math.round(format.lineSpacing * 240);
  const page = {
    size: PAGE_TWIPS[format.pageSize],
    margin: {
      top: convertInchesToTwip(format.margin),
      bottom: convertInchesToTwip(format.margin),
      left: convertInchesToTwip(format.margin),
      right: convertInchesToTwip(format.margin),
      header: 500,
      footer: 500,
    },
  };

  const contentChildren = buildDocxBlocks(meta, format);
  let contentPageCount = 1;
  if (pageNumbers) {
    // Use the PDF layout as a cached total so viewers that do not calculate section totals stay correct.
    const pdfPageCount = buildDocPdf(meta, format, { ...options, pageNumbers: false }).getNumberOfPages();
    contentPageCount = Math.max(1, includeCover ? pdfPageCount - 1 : pdfPageCount);
  }
  const footer = new Footer({
    children: [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        style: 'FooterText',
        children: [
          new TextRun({ text: 'Page ', font, size: 17, color: '7C8581' }),
          new SimpleField('PAGE', '1'),
          new TextRun({ text: ' of ', font, size: 17, color: '7C8581' }),
          // Cached section total keeps older viewers (LibreOffice) correct; Word refreshes fields on open.
          new SimpleField(includeCover ? 'SECTIONPAGES' : 'NUMPAGES', String(contentPageCount)),
        ],
      }),
    ],
  });

  const sections = [];
  if (includeCover) {
    sections.push({
      properties: { page },
      children: buildCoverParagraphs(meta, format),
    });
  }
  sections.push({
    properties: {
      page: includeCover ? { ...page, pageNumbers: { start: 1 } } : page,
    },
    ...(pageNumbers ? { footers: { default: footer } } : {}),
    children: contentChildren,
  });

  const document = new Document({
    creator: meta.author || 'MIAW agent',
    title: meta.title || 'Untitled document',
    description: `${meta.title || 'Document'} — ${lineSpacingLabel(format.lineSpacing)}, ${format.pageSize}`,
    features: { updateFields: true },
    styles: {
      default: {
        document: {
          run: { font, size: format.fontSize * 2, color: '243132' },
          paragraph: { spacing: { line, after: 160 } },
        },
      },
      paragraphStyles: [
        {
          id: 'FooterText',
          name: 'Footer Text',
          basedOn: 'Normal',
          run: { font, size: 17, color: '7C8581' },
          paragraph: { alignment: AlignmentType.CENTER },
        },
      ],
    },
    sections,
  });

  return Packer.toBlob(document);
}

/* -------------------------------------------------------------------------- */
/*                                    PDF                                     */
/* -------------------------------------------------------------------------- */

interface PdfContext {
  pdf: jsPDF;
  format: ResolvedDocFormat;
  fontFamily: 'times' | 'helvetica' | 'courier';
  margin: number;
  contentWidth: number;
  pageWidth: number;
  pageHeight: number;
  bottom: number;
  y: number;
  pageNumbers: boolean;
  contentStartPage: number;
}

function addPdfPage(ctx: PdfContext): void {
  ctx.pdf.addPage([ctx.pageWidth, ctx.pageHeight], 'portrait');
  ctx.y = ctx.margin;
}

function ensurePdfSpace(ctx: PdfContext, needed: number): void {
  if (ctx.y + needed > ctx.bottom) addPdfPage(ctx);
}

function pdfFontStyle(bold?: boolean, italic?: boolean): 'normal' | 'bold' | 'italic' | 'bolditalic' {
  if (bold && italic) return 'bolditalic';
  if (bold) return 'bold';
  if (italic) return 'italic';
  return 'normal';
}

function drawJustifiedLine(
  pdf: jsPDF,
  line: string,
  x: number,
  baseline: number,
  width: number,
  fontSize: number,
): void {
  const words = line.split(/\s+/).filter(Boolean);
  if (words.length < 2) {
    pdf.text(line, x, baseline);
    return;
  }
  const natural = words.reduce((total, word) => total + pdf.getTextWidth(word), 0);
  const gap = (width - natural) / (words.length - 1);
  if (gap <= 0 || gap > fontSize * 1.6) {
    pdf.text(line, x, baseline);
    return;
  }
  let cursor = x;
  words.forEach((word) => {
    pdf.text(word, cursor, baseline);
    cursor += pdf.getTextWidth(word) + gap;
  });
}

interface ParagraphOptions {
  size: number;
  leading?: number;
  bold?: boolean;
  italic?: boolean;
  color?: [number, number, number];
  align?: 'left' | 'center' | 'justify';
  spacingAfter?: number;
  indent?: number;
}

function drawPdfParagraph(ctx: PdfContext, rawText: string, opts: ParagraphOptions): void {
  const { pdf } = ctx;
  const size = opts.size;
  const leading = Math.max(opts.leading ?? 1.2, 0.9);
  const lineHeight = size * leading;
  const indent = opts.indent ?? 0;
  const width = ctx.contentWidth - indent;
  const color = opts.color ?? INK;
  pdf.setFont(ctx.fontFamily, pdfFontStyle(opts.bold, opts.italic));
  pdf.setFontSize(size);
  pdf.setTextColor(color[0], color[1], color[2]);
  const lines = pdf.splitTextToSize(rawText, width) as string[];
  if (!lines.length) return;

  const style = pdfFontStyle(opts.bold, opts.italic);
  const applyStyle = () => {
    pdf.setFont(ctx.fontFamily, style);
    pdf.setFontSize(size);
    pdf.setTextColor(color[0], color[1], color[2]);
  };
  applyStyle();

  const x = opts.align === 'center' ? ctx.pageWidth / 2 : ctx.margin + indent;
  let index = 0;
  while (index < lines.length) {
    const remaining = lines.length - index;
    const fit = Math.floor(Math.max(0, ctx.bottom - ctx.y) / lineHeight);
    if (fit === 0) {
      addPdfPage(ctx);
      applyStyle();
      continue;
    }
    let take = Math.min(remaining, fit);
    if (remaining > fit) {
      if (fit === 1 && ctx.y > ctx.margin + 0.5) {
        // Do not leave a single first line at the bottom of a page.
        addPdfPage(ctx);
        applyStyle();
        continue;
      }
      if (take >= 2 && remaining - take === 1) {
        // Keep the last two lines together.
        take -= 1;
      }
    }
    for (let i = 0; i < take; i++) {
      const line = lines[index + i];
      const baseline = ctx.y + size * 0.82;
      const isLast = index + i === lines.length - 1;
      if (opts.align === 'center') {
        pdf.text(line, x, baseline, { align: 'center' });
      } else if (opts.align === 'justify' && !isLast) {
        drawJustifiedLine(pdf, line, x, baseline, width, size);
      } else {
        pdf.text(line, x, baseline);
      }
      ctx.y += lineHeight;
    }
    index += take;
    if (index < lines.length) {
      addPdfPage(ctx);
      applyStyle();
    }
  }
  ctx.y += opts.spacingAfter ?? 0;
}

function drawPdfList(
  ctx: PdfContext,
  items: string[],
  numbered: boolean,
  format: ResolvedDocFormat,
): void {
  const { pdf } = ctx;
  const size = format.fontSize;
  const leading = Math.max(format.lineSpacing, 1.15);
  const lineHeight = size * leading;
  const markerIndent = 4;
  const textIndent = numbered ? size * 1.45 : size * 1.15;
  const width = ctx.contentWidth - textIndent;

  items.forEach((item, index) => {
    pdf.setFont(ctx.fontFamily, 'normal');
    pdf.setFontSize(size);
    const lines = pdf.splitTextToSize(inlineToPlain(item), width) as string[];
    const blockHeight = Math.max(1, lines.length) * lineHeight;
    ensurePdfSpace(ctx, Math.min(blockHeight, lineHeight * 2) + 6);
    if (ctx.y + lineHeight > ctx.bottom) addPdfPage(ctx);

    const firstBaseline = ctx.y + size * 0.82;
    pdf.setFont(ctx.fontFamily, numbered ? 'bold' : 'normal');
    pdf.setFontSize(size);
    pdf.setTextColor(ACCENT[0], ACCENT[1], ACCENT[2]);
    if (numbered) {
      pdf.text(`${index + 1}.`, ctx.margin + markerIndent, firstBaseline);
    } else {
      pdf.circle(ctx.margin + markerIndent + 2.2, firstBaseline - size * 0.28, 2.1, 'F');
    }

    pdf.setFont(ctx.fontFamily, 'normal');
    pdf.setFontSize(size);
    pdf.setTextColor(INK[0], INK[1], INK[2]);
    lines.forEach((line, lineIndex) => {
      if (lineIndex > 0 && ctx.y + lineHeight > ctx.bottom) {
        addPdfPage(ctx);
        pdf.setFont(ctx.fontFamily, 'normal');
        pdf.setFontSize(size);
        pdf.setTextColor(INK[0], INK[1], INK[2]);
      }
      pdf.text(line, ctx.margin + textIndent, ctx.y + size * 0.82);
      ctx.y += lineHeight;
    });
    ctx.y += size * 0.28;
  });
  ctx.y += size * 0.35;
}

function flushQuoteBar(ctx: PdfContext, top: number, bottom: number): void {
  ctx.pdf.setFillColor(ACCENT[0], ACCENT[1], ACCENT[2]);
  ctx.pdf.rect(ctx.margin + 10, top, 2.6, Math.max(8, bottom - top), 'F');
}

function drawPdfQuote(ctx: PdfContext, text: string, format: ResolvedDocFormat): void {
  const { pdf } = ctx;
  const size = format.fontSize;
  const leading = Math.max(format.lineSpacing, 1.2);
  const lineHeight = size * leading;
  const indent = 30;
  const width = ctx.contentWidth - indent - 12;
  pdf.setFont(ctx.fontFamily, 'italic');
  pdf.setFontSize(size);
  const lines = pdf.splitTextToSize(inlineToPlain(text), width) as string[];
  ensurePdfSpace(ctx, lineHeight * 2);
  let barStartY = ctx.y - 4;

  lines.forEach((line) => {
    if (ctx.y + lineHeight > ctx.bottom) {
      flushQuoteBar(ctx, barStartY, ctx.y - 4);
      addPdfPage(ctx);
      barStartY = ctx.y - 4;
    }
    pdf.setFont(ctx.fontFamily, 'italic');
    pdf.setFontSize(size);
    pdf.setTextColor(74, 90, 88);
    pdf.text(line, ctx.margin + indent, ctx.y + size * 0.82);
    ctx.y += lineHeight;
  });
  flushQuoteBar(ctx, barStartY, ctx.y - 4);
  ctx.y += size * 0.75;
}

function drawPdfTable(ctx: PdfContext, block: Extract<MdBlock, { type: 'table' }>, format: ResolvedDocFormat): void {
  ensurePdfSpace(ctx, 100);
  autoTable(ctx.pdf, {
    head: [block.headers.map(inlineToPlain)],
    body: block.rows.map((row) => block.headers.map((_h, i) => inlineToPlain(row[i] ?? ''))),
    startY: ctx.y + 2,
    margin: { left: ctx.margin, right: ctx.margin, bottom: ctx.margin + 30 },
    theme: 'grid',
    styles: {
      font: ctx.fontFamily,
      fontSize: Math.max(9, format.fontSize - 2),
      textColor: [36, 49, 50],
      lineColor: [214, 205, 192],
      lineWidth: 0.5,
      cellPadding: 6,
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [229, 101, 69],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: { fillColor: [251, 248, 242] },
    showHead: 'everyPage',
  });
  const last = (ctx.pdf as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable;
  ctx.y = (last?.finalY ?? ctx.y) + 18;
}

function buildPdfCover(pdf: jsPDF, meta: DocExportMeta, format: ResolvedDocFormat, ctx: PdfContext): void {
  const centerX = ctx.pageWidth / 2;
  const contentWidth = ctx.contentWidth;
  const font = ctx.fontFamily;

  // Accent mark at the top left for a little editorial character.
  pdf.setFillColor(ACCENT[0], ACCENT[1], ACCENT[2]);
  pdf.rect(ctx.margin, ctx.margin, 42, 4, 'F');

  const titleSize = Math.round(format.fontSize * 2.05);
  pdf.setFont(font, 'bold');
  pdf.setFontSize(titleSize);
  const titleLines = pdf.splitTextToSize(meta.title || 'Untitled document', contentWidth - 26) as string[];
  const titleLineHeight = titleSize * 1.16;
  const totalTitleHeight = titleLines.length * titleLineHeight;
  let y = Math.max(ctx.margin + 120, ctx.pageHeight * 0.26 - totalTitleHeight * 0.2);
  pdf.setTextColor(INK[0], INK[1], INK[2]);
  titleLines.forEach((line) => {
    pdf.text(line, centerX, y + titleSize * 0.82, { align: 'center' });
    y += titleLineHeight;
  });

  y += 20;
  pdf.setFillColor(ACCENT[0], ACCENT[1], ACCENT[2]);
  pdf.rect(centerX - 26, y, 52, 3, 'F');
  y += 38;

  const details = [
    { text: meta.author, size: format.fontSize * 1.08, bold: true, color: INK },
    { text: meta.course, size: format.fontSize, bold: false, color: MUTED },
    { text: meta.instructor, size: format.fontSize, bold: false, color: MUTED },
    { text: meta.date, size: format.fontSize, bold: false, color: MUTED },
  ].filter((detail) => detail.text && detail.text.trim());

  details.forEach((detail) => {
    pdf.setFont(font, detail.bold ? 'bold' : 'normal');
    pdf.setFontSize(detail.size);
    pdf.setTextColor(detail.color[0], detail.color[1], detail.color[2]);
    const lines = pdf.splitTextToSize(inlineToPlain(detail.text), contentWidth - 60) as string[];
    lines.forEach((line) => {
      pdf.text(line, centerX, y, { align: 'center' });
      y += detail.size * 1.35;
    });
    y += 6;
  });
}

function renderPdfBlocks(ctx: PdfContext, blocks: MdBlock[]): void {
  const format = ctx.format;
  const base = format.fontSize;

  for (let blockIndex = 0; blockIndex < blocks.length; blockIndex++) {
    const block = blocks[blockIndex];
    if (block.type === 'heading') {
      const scale = block.level === 1 ? 1.7 : block.level === 2 ? 1.34 : 1.12;
      const size = base * scale;
      const topGap = block.level === 1 ? 8 : 7;
      const spacingAfter = size * 0.42;
      ctx.pdf.setFont(ctx.fontFamily, 'bold');
      ctx.pdf.setFontSize(size);
      const headingLines = ctx.pdf.splitTextToSize(inlineToPlain(block.text), ctx.contentWidth) as string[];
      const headingHeight = Math.max(1, headingLines.length) * size * 1.2;
      const bodyLinesHeight = base * Math.max(format.lineSpacing, 1.15) * 2;
      const next = blocks[blockIndex + 1];
      let nextNeeded = bodyLinesHeight;
      if (next?.type === 'table') {
        nextNeeded = Math.max(nextNeeded, 100);
      } else if (next?.type === 'heading') {
        const nextSize = base * (next.level === 1 ? 1.7 : next.level === 2 ? 1.34 : 1.12);
        ctx.pdf.setFont(ctx.fontFamily, 'bold');
        ctx.pdf.setFontSize(nextSize);
        const nextLines = ctx.pdf.splitTextToSize(inlineToPlain(next.text), ctx.contentWidth) as string[];
        nextNeeded =
          (next.level === 1 ? 8 : 7) +
          Math.max(1, nextLines.length) * nextSize * 1.2 +
          nextSize * 0.42 +
          bodyLinesHeight;
      }
      // Keep the heading with the start of the block that follows it.
      ensurePdfSpace(ctx, topGap + headingHeight + spacingAfter + nextNeeded);
      ctx.y += topGap;
      drawPdfParagraph(ctx, inlineToPlain(block.text), {
        size,
        leading: 1.2,
        bold: true,
        color: INK,
        spacingAfter: size * 0.42,
      });
      continue;
    }

    if (block.type === 'paragraph') {
      drawPdfParagraph(ctx, inlineToPlain(block.text), {
        size: base,
        leading: Math.max(format.lineSpacing, 1.15),
        color: INK,
        align: format.align === 'justify' ? 'justify' : 'left',
        spacingAfter: base * 0.72,
      });
      continue;
    }

    if (block.type === 'bullets') {
      drawPdfList(ctx, block.items, false, format);
      continue;
    }

    if (block.type === 'numbered') {
      drawPdfList(ctx, block.items, true, format);
      continue;
    }

    if (block.type === 'quote') {
      drawPdfQuote(ctx, block.text, format);
      continue;
    }

    if (block.type === 'divider') {
      ensurePdfSpace(ctx, 24);
      ctx.pdf.setDrawColor(214, 205, 192);
      ctx.pdf.setLineWidth(0.8);
      ctx.pdf.line(ctx.margin, ctx.y + 8, ctx.pageWidth - ctx.margin, ctx.y + 8);
      ctx.y += 24;
      continue;
    }

    if (block.type === 'table') {
      drawPdfTable(ctx, block, format);
    }
  }
}

export function buildDocPdf(meta: DocExportMeta, format: ResolvedDocFormat, options: DocExportOptions = {}): jsPDF {
  const dims = PAGE_POINTS[format.pageSize];
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'pt', format: [dims.width, dims.height], compress: true });
  pdf.setProperties({ title: meta.title || 'Untitled document', author: meta.author || 'MIAW agent', creator: 'MIAW agent' });

  const margin = format.margin * 72;
  const includeCover = options.includeCover ?? format.coverPage;
  const ctx: PdfContext = {
    pdf,
    format,
    fontFamily: fontPdfName(format.font),
    margin,
    contentWidth: dims.width - margin * 2,
    pageWidth: dims.width,
    pageHeight: dims.height,
    bottom: dims.height - margin - 26,
    y: margin,
    pageNumbers: options.pageNumbers !== false,
    contentStartPage: includeCover ? 2 : 1,
  };

  if (includeCover) {
    buildPdfCover(pdf, meta, format, ctx);
    pdf.addPage([dims.width, dims.height], 'portrait');
    ctx.y = margin;
  }

  renderPdfBlocks(ctx, parseMarkdown(meta.content));

  if (ctx.pageNumbers) {
    const total = pdf.getNumberOfPages();
    const contentPages = total - ctx.contentStartPage + 1;
    for (let page = ctx.contentStartPage; page <= total; page++) {
      pdf.setPage(page);
      pdf.setFont(ctx.fontFamily, 'normal');
      pdf.setFontSize(8.5);
      pdf.setTextColor(124, 133, 129);
      pdf.text(`Page ${page - ctx.contentStartPage + 1} of ${Math.max(1, contentPages)}`, dims.width / 2, dims.height - margin * 0.56, {
        align: 'center',
      });
    }
    pdf.setPage(total);
  } else {
    pdf.setPage(pdf.getNumberOfPages());
  }

  return pdf;
}

export function buildDocPdfBlob(meta: DocExportMeta, format: ResolvedDocFormat, options: DocExportOptions = {}): Blob {
  return buildDocPdf(meta, format, options).output('blob');
}

export { hexToRgb };
