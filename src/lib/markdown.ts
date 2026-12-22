export type MdBlock =
  | { type: 'heading'; level: 1 | 2 | 3; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'bullets'; items: string[] }
  | { type: 'numbered'; items: string[] }
  | { type: 'quote'; text: string }
  | { type: 'divider' }
  | { type: 'table'; headers: string[]; rows: string[][] };

function isDivider(line: string): boolean {
  return /^([-*_])(?:\s*\1){2,}$/.test(line.trim());
}

function parseTableRow(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|') && !trimmed.endsWith('\\|')) trimmed = trimmed.slice(0, -1);
  const cells: string[] = [];
  let cell = '';
  for (let i = 0; i < trimmed.length; i++) {
    if (trimmed[i] === '\\' && trimmed[i + 1] === '|') {
      cell += '|';
      i++;
    } else if (trimmed[i] === '|') {
      cells.push(cell.trim());
      cell = '';
    } else {
      cell += trimmed[i];
    }
  }
  cells.push(cell.trim());
  return cells;
}

function isTableSeparator(line: string | undefined): boolean {
  if (!line) return false;
  const trimmed = line.trim();
  if (!trimmed.includes('-') || !trimmed.includes('|')) return false;
  const cells = parseTableRow(trimmed);
  return cells.length > 0 && cells.every((cell) => /^:?-{2,}:?$/.test(cell));
}

function isTableStart(lines: string[], index: number): boolean {
  return lines[index]?.trim().startsWith('|') === true && isTableSeparator(lines[index + 1]);
}

function startsBlock(lines: string[], index: number): boolean {
  const line = lines[index]?.trim() ?? '';
  if (!line) return true;
  if (/^#{1,6}\s+/.test(line)) return true;
  if (isDivider(line)) return true;
  if (/^[-*+]\s+/.test(line)) return true;
  if (/^\d+[.)]\s+/.test(line)) return true;
  if (line.startsWith('>')) return true;
  if (isTableStart(lines, index)) return true;
  return false;
}

/** A small, predictable Markdown subset used by the editor, preview, and exporters. */
export function parseMarkdown(markdown: string): MdBlock[] {
  const lines = (markdown ?? '').replace(/\r\n?/g, '\n').split('\n');
  const blocks: MdBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) {
      i++;
      continue;
    }

    const heading = line.match(/^(#{1,6})\s+(.+?)\s*#*$/);
    if (heading) {
      const level = Math.min(3, heading[1].length) as 1 | 2 | 3;
      blocks.push({ type: 'heading', level, text: heading[2].trim() });
      i++;
      continue;
    }

    if (isDivider(line)) {
      blocks.push({ type: 'divider' });
      i++;
      continue;
    }

    if (isTableStart(lines, i)) {
      const headers = parseTableRow(lines[i]);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(parseTableRow(lines[i]));
        i++;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    if (line.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      blocks.push({ type: 'quote', text: quoteLines.join(' ').trim() });
      continue;
    }

    if (/^[-*+]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*+]\s+/, ''));
        i++;
      }
      blocks.push({ type: 'bullets', items });
      continue;
    }

    if (/^\d+[.)]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+[.)]\s+/, ''));
        i++;
      }
      blocks.push({ type: 'numbered', items });
      continue;
    }

    const paragraph: string[] = [line];
    i++;
    while (i < lines.length && !startsBlock(lines, i)) {
      paragraph.push(lines[i].trim());
      i++;
    }
    blocks.push({ type: 'paragraph', text: paragraph.join(' ') });
  }

  return blocks;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Render a small inline Markdown subset. All input is escaped first. */
export function renderInlineHtml(text: string): string {
  const codes: string[] = [];
  let safe = escapeHtml(text).replace(/`([^`]+)`/g, (_match, code: string) => {
    codes.push(code);
    return `\u0000${codes.length - 1}\u0000`;
  });

  safe = safe.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>',
  );
  safe = safe.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  safe = safe.replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>');
  safe = safe.replace(/(^|\W)_([^_]+)_(?=\W|$)/g, '$1<em>$2</em>');

  return safe.replace(/\u0000(\d+)\u0000/g, (_match, index: string) => {
    const code = codes[Number(index)] ?? '';
    return `<code>${escapeHtml(code)}</code>`;
  });
}

export function inlineToPlain(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\((?:https?:\/\/)?[^\s)]+\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/(^|[^*])\*([^*]+)\*/g, '$1$2')
    .replace(/(^|\W)_([^_]+)_(?=\W|$)/g, '$1$2')
    .replace(/\s+/g, ' ')
    .trim();
}

export function blocksToHtml(blocks: MdBlock[]): string {
  return blocks
    .map((block) => {
      switch (block.type) {
        case 'heading':
          return `<h${block.level} class="doc-h${block.level}">${renderInlineHtml(block.text)}</h${block.level}>`;
        case 'paragraph':
          return `<p>${renderInlineHtml(block.text)}</p>`;
        case 'bullets':
          return `<ul>${block.items.map((item) => `<li>${renderInlineHtml(item)}</li>`).join('')}</ul>`;
        case 'numbered':
          return `<ol>${block.items.map((item) => `<li>${renderInlineHtml(item)}</li>`).join('')}</ol>`;
        case 'quote':
          return `<blockquote><p>${renderInlineHtml(block.text)}</p></blockquote>`;
        case 'divider':
          return '<hr />';
        case 'table': {
          const head = block.headers.map((cell) => `<th>${renderInlineHtml(cell)}</th>`).join('');
          const rows = block.rows
            .map((row) => `<tr>${row.map((cell) => `<td>${renderInlineHtml(cell)}</td>`).join('')}</tr>`)
            .join('');
          return `<div class="doc-table-wrap"><table class="doc-table"><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>`;
        }
        default:
          return '';
      }
    })
    .join('\n');
}

export function markdownToHtml(markdown: string): string {
  return blocksToHtml(parseMarkdown(markdown));
}

export function marksToText(markdown: string): string {
  const blocks = parseMarkdown(markdown);
  const chunks: string[] = [];
  blocks.forEach((block) => {
    switch (block.type) {
      case 'heading':
        chunks.push(inlineToPlain(block.text));
        break;
      case 'paragraph':
        chunks.push(inlineToPlain(block.text));
        break;
      case 'bullets':
        chunks.push(block.items.map((item) => `• ${inlineToPlain(item)}`).join('\n'));
        break;
      case 'numbered':
        chunks.push(block.items.map((item, index) => `${index + 1}. ${inlineToPlain(item)}`).join('\n'));
        break;
      case 'quote':
        chunks.push(`“${inlineToPlain(block.text)}”`);
        break;
      case 'divider':
        chunks.push('────────────');
        break;
      case 'table': {
        const header = block.headers.map(inlineToPlain).join('\t');
        const rows = block.rows.map((row) => row.map(inlineToPlain).join('\t'));
        chunks.push([header, ...rows].join('\n'));
        break;
      }
    }
  });
  return chunks.join('\n\n').replace(/\n{3,}/g, '\n\n').trim();
}

export function markdownToPlainText(markdown: string): string {
  return marksToText(markdown);
}

export function countWords(text: string): number {
  const tokens = text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu);
  return tokens ? tokens.length : 0;
}

export function countMarkdownWords(markdown: string): number {
  return countWords(marksToText(markdown));
}

export function readingMinutes(words: number): number {
  return Math.max(1, Math.ceil(words / 220));
}

export function htmlDocument(title: string, markdown: string): string {
  const safeTitle = escapeHtml(title || 'Converted document');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${safeTitle}</title>
<style>
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #f4f0e7; color: #223031; font-family: Georgia, 'Times New Roman', serif; line-height: 1.65; }
  main { max-width: 760px; margin: 48px auto; padding: 64px 72px; background: #fffdf8; border: 1px solid #e5ded1; border-radius: 6px; }
  h1, h2, h3 { font-family: 'Trebuchet MS', 'Segoe UI', sans-serif; line-height: 1.2; color: #182526; }
  h1 { font-size: 2.1rem; margin: 0 0 1.2rem; }
  h2 { font-size: 1.45rem; margin: 2rem 0 .7rem; }
  h3 { font-size: 1.15rem; margin: 1.5rem 0 .5rem; }
  p { margin: 0 0 1rem; }
  ul, ol { padding-left: 1.4rem; margin: 0 0 1rem; }
  li { margin-bottom: .35rem; }
  blockquote { margin: 1.25rem 0; padding: .25rem 1.25rem; border-left: 4px solid #e56545; color: #4c5a58; font-style: italic; }
  hr { border: 0; border-top: 1px solid #ddd5c8; margin: 1.75rem 0; }
  table { width: 100%; border-collapse: collapse; margin: 1rem 0 1.5rem; font-family: 'Segoe UI', sans-serif; font-size: .95rem; }
  th, td { border: 1px solid #d9d2c5; padding: 8px 10px; text-align: left; }
  th { background: #f4eee3; }
  a { color: #b74328; }
  code { background: #f1ece2; padding: 1px 5px; border-radius: 4px; font-size: .92em; }
  @media print { body { background: white; } main { border: 0; margin: 0; padding: 0; max-width: none; } }
  @media (max-width: 640px) { main { margin: 0; padding: 32px 22px; border: 0; border-radius: 0; } }
</style>
</head>
<body>
<main>
${blocksToHtml(parseMarkdown(markdown))}
</main>
</body>
</html>`;
}
