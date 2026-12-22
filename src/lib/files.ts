import type { OutputFormat, PageSize, ResolvedDocFormat } from '../types';
import { buildDocPdfBlob, buildDocxBlob } from './docExport';
import { htmlDocument, inlineToPlain, markdownToPlainText, parseMarkdown } from './markdown';
import { formatLongDate, sanitizeFilename } from './utils';

export type InputKind = 'pdf' | 'docx' | 'txt' | 'md' | 'csv';

export interface ExtractedDocument {
  /** Normalized content used for conversion and importing into Documents. */
  text: string;
  /** Clean text shown in Reader, with Markdown syntax removed. */
  displayText: string;
  rawText: string;
  kind: InputKind;
  pages?: number;
  fileName: string;
  size: number;
  title: string;
}

export const MAX_FILE_BYTES = 20 * 1024 * 1024;
export const ACCEPTED_EXTENSIONS = ['.pdf', '.docx', '.txt', '.md', '.markdown', '.csv'];
export const ACCEPT_ATTR = '.pdf,.docx,.txt,.md,.markdown,.csv';

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function downloadText(text: string, filename: string, mime = 'text/plain;charset=utf-8'): void {
  downloadBlob(new Blob([text], { type: mime }), filename);
}

export function extensionOf(name: string): string {
  const index = name.lastIndexOf('.');
  return index >= 0 ? name.slice(index).toLowerCase() : '';
}

export function inputKindOf(fileName: string): InputKind | null {
  const ext = extensionOf(fileName);
  if (ext === '.pdf') return 'pdf';
  if (ext === '.docx') return 'docx';
  if (ext === '.txt') return 'txt';
  if (ext === '.md' || ext === '.markdown') return 'md';
  if (ext === '.csv') return 'csv';
  return null;
}

export function kindLabel(kind: InputKind): string {
  if (kind === 'pdf') return 'PDF';
  if (kind === 'docx') return 'Word';
  if (kind === 'md') return 'Markdown';
  if (kind === 'csv') return 'CSV';
  return 'Text';
}

export function titleFromFilename(name: string): string {
  return name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Untitled document';
}

export function parseCSV(input: string): string[][] {
  const source = input.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (inQuotes) {
      if (ch === '"') {
        if (source[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (ch === '\r') {
      if (source[i + 1] !== '\n') {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
      }
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((value) => value.trim() !== ''));
}

export function toCSV(rows: string[][]): string {
  return rows
    .map((row) =>
      row
        .map((cell) => {
          const value = cell ?? '';
          if (/[",\r\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
          return value;
        })
        .join(','),
    )
    .join('\r\n');
}

function escapeTableCell(cell: string): string {
  return cell.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();
}

export function csvToMarkdown(input: string): string {
  const rows = parseCSV(input);
  if (!rows.length) return '';
  const width = rows.reduce((max, row) => Math.max(max, row.length), 0);
  const normalized = rows.map((row) => Array.from({ length: width }, (_v, i) => row[i] ?? ''));
  const [header, ...body] = normalized;
  const headLine = `| ${header.map(escapeTableCell).join(' | ')} |`;
  const separator = `| ${header.map(() => '---').join(' | ')} |`;
  const bodyLines = body.map((row) => `| ${row.map(escapeTableCell).join(' | ')} |`);
  return [headLine, separator, ...bodyLines].join('\n');
}

function cleanText(value: string): string {
  return value
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/^\n+|\n+$/g, '')
    .trim();
}

function linesToParagraphMarkdown(raw: string): string {
  const lines = raw
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      if (/^[•●▪◦]\s*/.test(line)) return `- ${line.replace(/^[•●▪◦]\s*/, '')}`;
      return line;
    });
  let output = '';
  let listKind: 'bullet' | 'numbered' | null = null;
  lines.forEach((line, index) => {
    const nextKind: 'bullet' | 'numbered' | null = /^[-*+]\s+/.test(line)
      ? 'bullet'
      : /^\d+[.)]\s+/.test(line)
        ? 'numbered'
        : null;
    if (index > 0) output += nextKind && nextKind === listKind ? '\n' : '\n\n';
    output += line;
    listKind = nextKind;
  });
  return output;
}

function joinPdfLines(lines: string[]): string {
  const cleaned = lines.map((line) => line.replace(/\s+/g, ' ').trim()).filter(Boolean);
  let output = '';
  cleaned.forEach((line, index) => {
    output += line;
    if (index < cleaned.length - 1) {
      const next = cleaned[index + 1];
      const bulletStart = /^(?:[-*•●▪◦]|\d+[.)])\s+/.test(next);
      const ending = /[.!?:]["'”’)\]]?$/.test(line);
      const shortLine = line.length < 58;
      output += ending || shortLine || bulletStart ? '\n\n' : ' ';
    }
  });
  return output;
}

async function extractPdf(file: File): Promise<{ text: string; pages: number }> {
  const pdfjs = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;

  const data = new Uint8Array(await file.arrayBuffer());
  let pdf: Awaited<ReturnType<typeof pdfjs.getDocument>['promise']>;
  try {
    pdf = await pdfjs.getDocument({ data }).promise;
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (/password/i.test(message)) throw new Error('This PDF is password-protected. Remove the password and try again.');
    throw new Error('MIAW agent could not open this PDF. It may be damaged or password-protected.');
  }

  const pageTexts: string[] = [];
  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
    const page = await pdf.getPage(pageNumber);
    const content = await page.getTextContent();
    const pageLines: string[] = [];
    let current = '';
    let lastY: number | null = null;

    content.items.forEach((rawItem) => {
      const item = rawItem as { str?: string; transform?: number[]; hasEOL?: boolean };
      if (typeof item.str !== 'string') return;
      const y = item.transform?.[5] ?? 0;
      if (lastY !== null && Math.abs(y - lastY) > 3) {
        if (current.trim()) pageLines.push(current);
        current = '';
      }
      if (item.hasEOL) {
        current += item.str;
        if (current.trim()) pageLines.push(current);
        current = '';
        lastY = null;
      } else {
        const needsSpace = current.length > 0 && !current.endsWith(' ') && item.str.length > 0 && !/^[,.;:!?)]/.test(item.str);
        current += (needsSpace ? ' ' : '') + item.str;
        lastY = y;
      }
    });
    if (current.trim()) pageLines.push(current);
    const joined = joinPdfLines(pageLines);
    if (joined.trim()) pageTexts.push(joined);
    page.cleanup();
  }

  const text = cleanText(pageTexts.join('\n\n'));
  if (!text) {
    throw new Error('This PDF has no selectable text. It may be a scanned image. Try a text-based PDF or paste the text instead.');
  }
  return { text, pages: pdf.numPages };
}

async function extractDocx(file: File): Promise<string> {
  type MammothApi = {
    extractRawText(input: { arrayBuffer: ArrayBuffer }): Promise<{ value: string; messages: unknown[] }>;
  };
  const mod = (await import('mammoth/mammoth.browser')) as unknown as MammothApi & { default?: MammothApi };
  const mammoth = mod.default ?? mod;
  const arrayBuffer = await file.arrayBuffer();
  let raw = '';
  try {
    const result = await mammoth.extractRawText({ arrayBuffer });
    raw = result.value ?? '';
  } catch {
    throw new Error('MIAW agent could not read this Word file. Make sure it is a .docx document.');
  }
  if (!raw.trim()) throw new Error('This Word document is empty or contains no selectable text.');
  return linesToParagraphMarkdown(raw);
}

export async function extractFile(file: File): Promise<ExtractedDocument> {
  const kind = inputKindOf(file.name);
  if (!kind) {
    throw new Error('Unsupported file type. Upload a PDF, DOCX, TXT, MD, or CSV file.');
  }
  if (file.size === 0) throw new Error('This file is empty.');
  if (file.size > MAX_FILE_BYTES) throw new Error('This file is larger than 20 MB. Choose a smaller file.');

  const title = titleFromFilename(file.name);
  let text = '';
  let displayText = '';
  let rawText = '';
  let pages: number | undefined;

  if (kind === 'pdf') {
    const result = await extractPdf(file);
    text = result.text;
    displayText = result.text;
    rawText = result.text;
    pages = result.pages;
  } else if (kind === 'docx') {
    text = await extractDocx(file);
    displayText = markdownToPlainText(text) || text;
    rawText = text;
  } else if (kind === 'csv') {
    const raw = await file.text();
    rawText = raw;
    text = csvToMarkdown(raw);
    if (!text) throw new Error('This CSV file has no rows to read.');
    displayText = markdownToPlainText(text) || text;
  } else {
    const raw = await file.text();
    rawText = raw;
    text = cleanText(raw);
    if (!text) throw new Error('This file is empty.');
    displayText = kind === 'md' ? markdownToPlainText(raw) || text : text;
  }

  return {
    text,
    displayText,
    rawText,
    kind,
    pages,
    fileName: file.name,
    size: file.size,
    title,
  };
}

/* -------------------------------------------------------------------------- */
/*                          Conversion to other formats                       */
/* -------------------------------------------------------------------------- */

export interface ConvertRequest {
  text: string;
  title: string;
  format: OutputFormat;
  pageSize: PageSize;
  pageNumbers: boolean;
}

export interface ConvertResult {
  blob: Blob;
  filename: string;
  mime: string;
  format: OutputFormat;
}

const CONVERTER_FORMAT: Omit<ResolvedDocFormat, 'pageSize'> = {
  font: 'sans',
  fontSize: 11,
  lineSpacing: 1.5,
  margin: 1,
  align: 'left',
  citationStyle: 'APA',
  coverPage: false,
};

export function outputFormatLabel(format: OutputFormat): string {
  if (format === 'docx') return 'Word (.docx)';
  if (format === 'pdf') return 'PDF (.pdf)';
  if (format === 'md') return 'Markdown (.md)';
  if (format === 'html') return 'Web page (.html)';
  return 'Plain text (.txt)';
}

export async function convertToBlob(request: ConvertRequest): Promise<ConvertResult> {
  const title = request.title.trim() || 'Converted document';
  const base = sanitizeFilename(title, 'converted-document');
  const format: ResolvedDocFormat = { ...CONVERTER_FORMAT, pageSize: request.pageSize };
  const meta = {
    title,
    author: '',
    course: '',
    instructor: '',
    date: formatLongDate(),
    content: request.text,
  };

  if (request.format === 'docx') {
    return {
      blob: await buildDocxBlob(meta, format, { pageNumbers: request.pageNumbers, includeCover: false }),
      filename: `${base}.docx`,
      mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      format: 'docx',
    };
  }
  if (request.format === 'pdf') {
    return {
      blob: buildDocPdfBlob(meta, format, { pageNumbers: request.pageNumbers, includeCover: false }),
      filename: `${base}.pdf`,
      mime: 'application/pdf',
      format: 'pdf',
    };
  }
  if (request.format === 'html') {
    return {
      blob: new Blob([htmlDocument(title, request.text)], { type: 'text/html;charset=utf-8' }),
      filename: `${base}.html`,
      mime: 'text/html;charset=utf-8',
      format: 'html',
    };
  }
  if (request.format === 'md') {
    return {
      blob: new Blob([`${request.text.trim()}\n`], { type: 'text/markdown;charset=utf-8' }),
      filename: `${base}.md`,
      mime: 'text/markdown;charset=utf-8',
      format: 'md',
    };
  }
  return {
    blob: new Blob([`${markdownToPlainText(request.text)}\n`], { type: 'text/plain;charset=utf-8' }),
    filename: `${base}.txt`,
    mime: 'text/plain;charset=utf-8',
    format: 'txt',
  };
}

export function plainPreview(markdown: string): string {
  const blocks = parseMarkdown(markdown);
  const plain = blocks
    .map((block) => {
      if (block.type === 'heading' || block.type === 'paragraph' || block.type === 'quote') return inlineToPlain(block.text);
      if (block.type === 'bullets' || block.type === 'numbered') return block.items.map(inlineToPlain).join(' ');
      if (block.type === 'table') return [block.headers.join(' '), ...block.rows.map((row) => row.join(' '))].join(' ');
      return '';
    })
    .join(' ');
  return plain;
}

export const READER_SAMPLE = `# Reading smart: a quick handout

Active reading is a conversation with a text, not a race to the last page. These notes give you a simple method you can use for journal articles, textbook chapters, and lecture handouts.

## Before you read: set a purpose
- Turn the title and headings into two or three questions.
- Skim the introduction, figures, and final paragraph for the main claim.
- Decide what you need from the text: an overview, a method, or specific evidence.

## While you read: collect signposts
Notice how the author moves from one idea to the next. Words like "however," "therefore," and "for example" tell you what kind of move is coming.

> Read with a pencil in hand. A short margin note is worth more than a perfect highlight.

## After you read: close the book and recall
Write a three-sentence summary from memory, then check what you missed. This small act of retrieval makes the next review faster.

| Stage | Time | Output |
| --- | --- | --- |
| Preview | 3 minutes | Two questions |
| Read | 20 minutes | Margin notes |
| Recall | 5 minutes | Three-sentence summary |

## Quick checklist
1. Can I state the author's main claim in one sentence?
2. Can I explain one piece of evidence without looking?
3. What question would I ask the author?

Use this handout as a template for your next reading session. Then convert it to Word, PDF, or plain text with the panel beside it.`;
