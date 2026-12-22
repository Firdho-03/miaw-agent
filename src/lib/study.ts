import type { CitationStyle, Priority, Task } from '../types';
import { parseCSV, toCSV } from './files';
import { addDaysISO, parseISODate } from './utils';

/* -------------------------------------------------------------------------- */
/*                               Citation helper                              */
/* -------------------------------------------------------------------------- */

export interface CitationInput {
  authors: string;
  year: string;
  title: string;
  source: string;
  url: string;
}

function endWithPeriod(value: string): string {
  const clean = value.trim();
  if (!clean) return '';
  return /[.!?]$/.test(clean) ? clean : `${clean}.`;
}

function withoutTrailingPeriod(value: string): string {
  return value.trim().replace(/[.]+$/, '');
}

export function formatCitation(input: CitationInput, style: CitationStyle): string {
  const authors = input.authors.trim() || 'Author';
  const year = input.year.trim() || 'n.d.';
  const title = input.title.trim() || 'Title of work';
  const source = input.source.trim() || 'Source';
  const url = input.url.trim();

  if (style === 'MLA') {
    const tail = `${source}, ${year}${url ? `, ${url}` : ''}`;
    return `${endWithPeriod(authors)} "${withoutTrailingPeriod(title)}." ${endWithPeriod(tail)}`;
  }
  if (style === 'Harvard') {
    return `${authors} (${year}) ${endWithPeriod(title)} ${endWithPeriod(source)}${url ? ` Available at: ${url}.` : ''}`;
  }
  if (style === 'Chicago') {
    const tail = `${source} (${year})${url ? `, ${url}` : ''}`;
    return `${withoutTrailingPeriod(authors)}. "${withoutTrailingPeriod(title)}." ${endWithPeriod(tail)}`;
  }
  // APA (default)
  return `${authors} (${year}). ${endWithPeriod(title)} ${endWithPeriod(source)}${url ? ` ${url}` : ''}`.trim();
}

/** Format a quote as a Markdown blockquote followed by its citation. */
export function buildQuoteMarkdown(quote: string, citation: string): string {
  const lines = quote
    .replace(/\r\n?/g, '\n')
    .trim()
    .split('\n')
    .map((line) => (line.trim() ? `> ${line.trim()}` : '>'));
  const source = citation.trim();
  return source ? `${lines.join('\n')}\n\n${source}` : lines.join('\n');
}

/* -------------------------------------------------------------------------- */
/*                              Study planner files                           */
/* -------------------------------------------------------------------------- */

export const PRIORITY_LABELS: Record<Priority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
};

function normalizePriority(value: string): Priority {
  const v = value.trim().toLowerCase();
  if (v === 'high' || v === 'urgent' || v === '1') return 'high';
  if (v === 'low' || v === '3') return 'low';
  return 'medium';
}

function normalizeDone(value: string): boolean {
  return /^(true|yes|y|1|done|complete|completed)$/i.test(value.trim());
}

function normalizeDue(value: string): string {
  const clean = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;
  const parsed = new Date(clean);
  if (!Number.isNaN(parsed.getTime())) {
    return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`;
  }
  return addDaysISO(7);
}

export type ImportedTask = Pick<Task, 'title' | 'course' | 'due' | 'priority' | 'done' | 'notes'>;

export function tasksToCSV(tasks: Task[]): string {
  const rows: string[][] = [['Title', 'Course', 'Due', 'Priority', 'Done', 'Notes']];
  tasks.forEach((task) => {
    rows.push([task.title, task.course, task.due, task.priority, task.done ? 'yes' : 'no', task.notes]);
  });
  return `${toCSV(rows)}\r\n`;
}

export function tasksFromCSV(text: string): ImportedTask[] {
  const rows = parseCSV(text);
  if (!rows.length) return [];
  const header = rows[0].map((cell) => cell.trim().toLowerCase());
  const hasHeader = header.some((cell) => ['title', 'task', 'assignment', 'name'].includes(cell));
  const dataRows = hasHeader ? rows.slice(1) : rows;

  let titleIndex = 0;
  let courseIndex = 1;
  let dueIndex = 2;
  let priorityIndex = 3;
  let doneIndex = 4;
  let notesIndex = 5;

  if (hasHeader) {
    const find = (names: string[], fallback: number) => {
      const index = header.findIndex((cell) => names.includes(cell));
      return index >= 0 ? index : fallback;
    };
    titleIndex = find(['title', 'task', 'assignment', 'name'], 0);
    courseIndex = find(['course', 'subject', 'class'], 1);
    dueIndex = find(['due', 'due date', 'deadline', 'date'], 2);
    priorityIndex = find(['priority', 'importance'], 3);
    doneIndex = find(['done', 'completed', 'status'], 4);
    notesIndex = find(['notes', 'note', 'details'], 5);
  }

  const tasks: ImportedTask[] = [];
  dataRows.forEach((row) => {
    const title = (row[titleIndex] ?? '').trim();
    if (!title) return;
    tasks.push({
      title: title.slice(0, 140),
      course: (row[courseIndex] ?? '').trim().slice(0, 60),
      due: normalizeDue(row[dueIndex] ?? '') || addDaysISO(7),
      priority: normalizePriority(row[priorityIndex] ?? ''),
      done: normalizeDone(row[doneIndex] ?? ''),
      notes: (row[notesIndex] ?? '').trim().slice(0, 500),
    });
  });
  return tasks;
}

function icsEscape(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function icsFold(line: string): string {
  if (line.length <= 74) return line;
  const parts: string[] = [];
  let rest = line;
  parts.push(rest.slice(0, 74));
  rest = rest.slice(74);
  while (rest.length > 0) {
    parts.push(` ${rest.slice(0, 73)}`);
    rest = rest.slice(73);
  }
  return parts.join('\r\n');
}

function compactDate(iso: string): string {
  return iso.replace(/-/g, '');
}

function nextDayCompact(iso: string): string {
  const date = parseISODate(iso);
  date.setDate(date.getDate() + 1);
  return `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`;
}

function utcStamp(): string {
  return new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

export function tasksToICS(tasks: Task[], calendarName = 'MIAW agent Study Planner'): string {
  const stamp = utcStamp();
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//MIAW agent//Student Workspace//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${icsEscape(calendarName)}`,
  ];

  tasks
    .filter((task) => /^\d{4}-\d{2}-\d{2}$/.test(task.due))
    .forEach((task) => {
      const summary = icsFold(`SUMMARY:${icsEscape(task.title)}`);
      const description = icsFold(
        `DESCRIPTION:${icsEscape(
          [task.course ? `Course: ${task.course}` : '', task.notes, task.done ? 'Status: done' : 'Status: open']
            .filter(Boolean)
            .join('\n'),
        )}`,
      );
      const priority = task.priority === 'high' ? 1 : task.priority === 'low' ? 9 : 5;
      lines.push(
        'BEGIN:VEVENT',
        `UID:${task.id}@miaw.agent`,
        `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${compactDate(task.due)}`,
        `DTEND;VALUE=DATE:${nextDayCompact(task.due)}`,
        summary,
        description,
        task.course ? icsFold(`CATEGORIES:${icsEscape(task.course)}`) : '',
        `PRIORITY:${priority}`,
        `STATUS:${task.done ? 'COMPLETED' : 'CONFIRMED'}`,
        'END:VEVENT',
      );
    });

  lines.push('END:VCALENDAR');
  return `${lines.filter((line) => line !== '').join('\r\n')}\r\n`;
}
