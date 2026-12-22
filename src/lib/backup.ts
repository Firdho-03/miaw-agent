import type {
  AppConfig,
  CitationStyle,
  Deck,
  Doc,
  DocAlign,
  DocFont,
  DocFormat,
  DocKind,
  PageSize,
  Priority,
  Reading,
  ReadingKind,
  Slide,
  SlideLayout,
  Source,
  Task,
  TaskStep,
  ThemeId,
} from '../types';
import { sanitizeConfig } from './config';
import { toISODate, uid } from './utils';

export const BACKUP_FORMAT = 'miaw-agent-backup';
export const BACKUP_VERSION = 1;

export interface BackupData {
  docs: Doc[];
  decks: Deck[];
  tasks: Task[];
  readings: Reading[];
  ignoredWords?: string[];
  config: AppConfig;
}

export interface WorkspaceBackup {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  exportedAt: string;
  data: BackupData;
}

export interface BackupSummary {
  documents: number;
  decks: number;
  tasks: number;
  readings: number;
  ownerName: string;
  exportedAt: string;
}

export type BackupParseResult =
  | { ok: true; backup: WorkspaceBackup; summary: BackupSummary }
  | { ok: false; error: string };

const DOC_KINDS: readonly DocKind[] = ['essay', 'lab', 'research', 'notes', 'cover', 'blank'];
const PAGE_SIZES: readonly PageSize[] = ['Letter', 'A4'];
const DOC_FONTS: readonly DocFont[] = ['serif', 'sans', 'mono'];
const DOC_ALIGNS: readonly DocAlign[] = ['left', 'justify'];
const CITATION_STYLES: readonly CitationStyle[] = ['APA', 'MLA', 'Harvard', 'Chicago'];
const LINE_SPACINGS = [1, 1.15, 1.5, 2];
const SLIDE_LAYOUTS: readonly SlideLayout[] = ['cover', 'section', 'bullets', 'twoCol', 'quote', 'stat', 'closing'];
const THEME_IDS: readonly ThemeId[] = ['editorial', 'midnight', 'botanic', 'sunbeam', 'swiss'];
const PRIORITIES: readonly Priority[] = ['low', 'medium', 'high'];
const READING_KINDS: readonly ReadingKind[] = ['pdf', 'docx', 'txt', 'md', 'csv'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

function numberInRange(value: unknown, fallback: number, min: number, max: number): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, n));
}

function stamp(value: unknown): string {
  return typeof value === 'string' && value.trim() ? value : new Date().toISOString();
}

function itemId(value: unknown, prefix: string): string {
  return typeof value === 'string' && value.trim() ? value.trim() : uid(prefix);
}

function sanitizeDocFormat(raw: unknown): DocFormat {
  const r = isRecord(raw) ? raw : {};
  const spacingRaw = numberInRange(r.lineSpacing, 1.5, 1, 2);
  const lineSpacing = LINE_SPACINGS.reduce(
    (best, current) => (Math.abs(current - spacingRaw) < Math.abs(best - spacingRaw) ? current : best),
    1.5,
  );

  return {
    mode: r.mode === 'custom' ? 'custom' : 'auto',
    pageSize: pick(r.pageSize, PAGE_SIZES, 'Letter'),
    font: pick(r.font, DOC_FONTS, 'serif'),
    fontSize: Math.round(numberInRange(r.fontSize, 12, 9, 18)),
    lineSpacing,
    margin: Math.round(numberInRange(r.margin, 1, 0.5, 2) * 4) / 4,
    align: pick(r.align, DOC_ALIGNS, 'left'),
    citationStyle: pick(r.citationStyle, CITATION_STYLES, 'APA'),
    coverPage: typeof r.coverPage === 'boolean' ? r.coverPage : false,
  };
}

function sanitizeSlide(raw: unknown): Slide | null {
  if (!isRecord(raw)) return null;
  const id = itemId(raw.id, 'slide');
  return {
    id,
    layout: pick(raw.layout, SLIDE_LAYOUTS, 'bullets'),
    eyebrow: text(raw.eyebrow),
    title: text(raw.title),
    subtitle: text(raw.subtitle),
    body: text(raw.body),
    rightBody: text(raw.rightBody),
    stat: text(raw.stat),
    notes: text(raw.notes),
  };
}

function taskIdsOf(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return Array.from(new Set(raw.filter((id): id is string => typeof id === 'string' && id.trim() !== '').map((id) => id.trim())));
}

function sanitizeSources(raw: unknown): Source[] {
  if (!Array.isArray(raw)) return [];
  const sources: Source[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    const title = text(item.title).trim();
    const authors = text(item.authors).trim();
    if (!title && !authors) continue;
    sources.push({
      id: itemId(item.id, 'source'),
      authors,
      year: text(item.year).trim(),
      title,
      source: text(item.source).trim(),
      url: text(item.url).trim(),
    });
  }
  return sources;
}

function sanitizeDoc(raw: unknown): Doc | null {
  if (!isRecord(raw) || typeof raw.title !== 'string' || typeof raw.content !== 'string') return null;
  return {
    id: itemId(raw.id, 'doc'),
    title: raw.title,
    kind: pick(raw.kind, DOC_KINDS, 'blank'),
    course: text(raw.course),
    author: text(raw.author),
    instructor: text(raw.instructor),
    date: text(raw.date),
    content: raw.content,
    format: sanitizeDocFormat(raw.format),
    wordTarget:
      typeof raw.wordTarget === 'number' && Number.isFinite(raw.wordTarget) && raw.wordTarget > 0
        ? Math.round(raw.wordTarget)
        : null,
    taskIds: taskIdsOf(raw.taskIds),
    ai: text(raw.ai).slice(0, 120) || undefined,
    sources: sanitizeSources(raw.sources),
    createdAt: stamp(raw.createdAt),
    updatedAt: stamp(raw.updatedAt),
  };
}

function sanitizeDeck(raw: unknown): Deck | null {
  if (!isRecord(raw) || typeof raw.title !== 'string' || !Array.isArray(raw.slides) || raw.slides.length === 0) {
    return null;
  }
  const slides: Slide[] = [];
  for (const rawSlide of raw.slides) {
    const slide = sanitizeSlide(rawSlide);
    if (!slide) return null;
    slides.push(slide);
  }
  return {
    id: itemId(raw.id, 'deck'),
    title: raw.title,
    course: text(raw.course),
    themeId: pick(raw.themeId, THEME_IDS, 'editorial'),
    slides,
    taskIds: taskIdsOf(raw.taskIds),
    ai: text(raw.ai).slice(0, 120) || undefined,
    createdAt: stamp(raw.createdAt),
    updatedAt: stamp(raw.updatedAt),
  };
}

function sanitizeSteps(raw: unknown): TaskStep[] {
  if (!Array.isArray(raw)) return [];
  const steps: TaskStep[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    const label = text(item.text).trim();
    if (!label) continue;
    steps.push({ id: itemId(item.id, 'step'), text: label, done: item.done === true });
  }
  return steps;
}

function sanitizeIgnoredWords(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const words = raw
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  return Array.from(new Set(words));
}

function sanitizeTask(raw: unknown): Task | null {
  if (!isRecord(raw) || typeof raw.title !== 'string') return null;
  return {
    id: itemId(raw.id, 'task'),
    title: raw.title,
    course: text(raw.course),
    due: text(raw.due),
    priority: pick(raw.priority, PRIORITIES, 'medium'),
    done: typeof raw.done === 'boolean' ? raw.done : false,
    notes: text(raw.notes),
    steps: sanitizeSteps(raw.steps),
    focusSeconds:
      typeof raw.focusSeconds === 'number' && Number.isFinite(raw.focusSeconds) && raw.focusSeconds > 0
        ? Math.round(raw.focusSeconds)
        : 0,
    createdAt: stamp(raw.createdAt),
  };
}

function sanitizeReading(raw: unknown): Reading | null {
  if (!isRecord(raw) || typeof raw.title !== 'string' || typeof raw.text !== 'string') return null;
  const pages = typeof raw.pages === 'number' && Number.isFinite(raw.pages) && raw.pages > 0 ? Math.round(raw.pages) : undefined;
  return {
    id: itemId(raw.id, 'reading'),
    title: raw.title || 'Untitled reading',
    fileName: text(raw.fileName, raw.title || 'reading'),
    kind: pick(raw.kind, READING_KINDS, 'txt'),
    size: numberInRange(raw.size, raw.text.length, 0, 200 * 1024 * 1024),
    pages,
    text: raw.text,
    course: text(raw.course),
    taskIds: taskIdsOf(raw.taskIds),
    createdAt: stamp(raw.createdAt),
    updatedAt: stamp(raw.updatedAt),
  };
}

function hasDuplicateIds(items: Array<{ id: string }>): boolean {
  const seen = new Set<string>();
  for (const item of items) {
    if (seen.has(item.id)) return true;
    seen.add(item.id);
  }
  return false;
}

export function buildWorkspaceBackup(data: BackupData, now = new Date()): WorkspaceBackup {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    data: {
      docs: data.docs,
      decks: data.decks,
      tasks: data.tasks,
      readings: data.readings,
      ignoredWords: sanitizeIgnoredWords(data.ignoredWords),
      config: sanitizeConfig(data.config),
    },
  };
}

export function backupFilename(now = new Date()): string {
  return `miaw-agent-backup-${toISODate(now)}.json`;
}

export function summarizeBackup(backup: WorkspaceBackup): BackupSummary {
  return {
    documents: backup.data.docs.length,
    decks: backup.data.decks.length,
    tasks: backup.data.tasks.length,
    readings: backup.data.readings.length,
    ownerName: backup.data.config.workspace.ownerName,
    exportedAt: backup.exportedAt,
  };
}

export function parseWorkspaceBackup(rawText: string): BackupParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'That file is not valid JSON. Choose a MIAW agent backup file and try again.' };
  }

  if (!isRecord(parsed) || parsed.format !== BACKUP_FORMAT) {
    return { ok: false, error: 'That file is not a MIAW agent backup. Choose a file made with Export backup.' };
  }

  if (typeof parsed.version !== 'number' || !Number.isInteger(parsed.version) || parsed.version < 1) {
    return { ok: false, error: 'This backup file has an invalid version number.' };
  }

  if (parsed.version > BACKUP_VERSION) {
    return { ok: false, error: 'This backup was made with a newer version of MIAW agent. Update the app before you restore it.' };
  }

  if (!isRecord(parsed.data)) {
    return { ok: false, error: 'This backup file is incomplete. One of its sections is missing or damaged.' };
  }

  const {
    docs: rawDocs,
    decks: rawDecks,
    tasks: rawTasks,
    readings: rawReadings,
    ignoredWords: rawIgnoredWords,
    config: rawConfig,
  } = parsed.data;
  if (!Array.isArray(rawDocs) || !Array.isArray(rawDecks) || !Array.isArray(rawTasks) || !isRecord(rawConfig)) {
    return { ok: false, error: 'This backup file is incomplete. One of its sections is missing or damaged.' };
  }
  if (rawReadings !== undefined && !Array.isArray(rawReadings)) {
    return { ok: false, error: 'This backup contains a readings section with invalid data.' };
  }
  if (rawIgnoredWords !== undefined && (!Array.isArray(rawIgnoredWords) || rawIgnoredWords.some((item) => typeof item !== 'string'))) {
    return { ok: false, error: 'This backup contains an ignored words section with invalid data.' };
  }

  const docs: Doc[] = [];
  for (const raw of rawDocs) {
    const doc = sanitizeDoc(raw);
    if (!doc) return { ok: false, error: 'This backup contains a document with missing or invalid data.' };
    docs.push(doc);
  }

  const decks: Deck[] = [];
  for (const raw of rawDecks) {
    const deck = sanitizeDeck(raw);
    if (!deck) return { ok: false, error: 'This backup contains a slide deck with missing or invalid data.' };
    decks.push(deck);
  }

  const tasks: Task[] = [];
  for (const raw of rawTasks) {
    const task = sanitizeTask(raw);
    if (!task) return { ok: false, error: 'This backup contains a task with missing or invalid data.' };
    tasks.push(task);
  }

  const readings: Reading[] = [];
  for (const raw of rawReadings ?? []) {
    const reading = sanitizeReading(raw);
    if (!reading) return { ok: false, error: 'This backup contains a saved reading with missing or invalid data.' };
    readings.push(reading);
  }

  if (
    hasDuplicateIds(docs) ||
    hasDuplicateIds(decks) ||
    hasDuplicateIds(tasks) ||
    hasDuplicateIds(readings) ||
    decks.some((deck) => hasDuplicateIds(deck.slides))
  ) {
    return { ok: false, error: 'This backup has duplicate item IDs and cannot be restored safely.' };
  }

  const backup: WorkspaceBackup = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : '',
    data: {
      docs,
      decks,
      tasks,
      readings,
      ignoredWords: sanitizeIgnoredWords(rawIgnoredWords),
      config: sanitizeConfig(rawConfig),
    },
  };

  return { ok: true, backup, summary: summarizeBackup(backup) };
}

/* ------------------------------ Backup reminders --------------------------- */

// Small local record of backup safety. It stays apart from workspace data so it
// is never part of a backup file.
const SAFETY_KEY = 'cove.backup.v1';
const REMIND_AFTER_MS = 14 * 86400000;
const SNOOZE_FOR_MS = 7 * 86400000;

interface BackupSafety {
  lastBackupAt?: string;
  snoozeUntil?: string;
}

function readBackupSafety(): BackupSafety {
  try {
    const raw = window.localStorage.getItem(SAFETY_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    const value = parsed as Record<string, unknown>;
    return {
      lastBackupAt: typeof value.lastBackupAt === 'string' ? value.lastBackupAt : undefined,
      snoozeUntil: typeof value.snoozeUntil === 'string' ? value.snoozeUntil : undefined,
    };
  } catch {
    return {};
  }
}

function writeBackupSafety(state: BackupSafety): void {
  try {
    window.localStorage.setItem(SAFETY_KEY, JSON.stringify(state));
  } catch {
    // Storage can be full or disabled. The reminder still works for this session.
  }
}

export function getLastBackupAt(): string | null {
  return readBackupSafety().lastBackupAt ?? null;
}

export function markBackupExported(now = new Date()): void {
  writeBackupSafety({ lastBackupAt: now.toISOString() });
  // Ask the browser to keep this site's data. Some browsers may ask the student.
  try {
    const request = navigator.storage?.persist?.();
    if (request) void request.catch(() => {});
  } catch {
    // Persistent storage is not available here. The backup file still works.
  }
}

export function snoozeBackupReminder(now = new Date()): void {
  writeBackupSafety({ ...readBackupSafety(), snoozeUntil: new Date(now.getTime() + SNOOZE_FOR_MS).toISOString() });
}

/** True when a backup is due and the student has not chosen "Later". */
export function backupReminderDue(now = new Date()): boolean {
  const state = readBackupSafety();
  const snoozeUntil = state.snoozeUntil ? new Date(state.snoozeUntil).getTime() : NaN;
  if (!Number.isNaN(snoozeUntil) && snoozeUntil > now.getTime()) return false;
  if (!state.lastBackupAt) return true;
  const last = new Date(state.lastBackupAt).getTime();
  if (Number.isNaN(last)) return true;
  return now.getTime() - last > REMIND_AFTER_MS;
}
