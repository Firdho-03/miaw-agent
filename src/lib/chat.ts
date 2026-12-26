import { uid } from './utils';

const CHAT_KEY = 'cove.chats.v1';
const MAX_THREADS = 40;
const MAX_MESSAGES = 200;
const MAX_CONTENT = 24000;

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  at: string;
  /** Provider that wrote an assistant message. */
  provider?: string;
  model?: string;
}

export interface ChatThread {
  id: string;
  title: string;
  messages: ChatMessage[];
  createdAt: string;
  updatedAt: string;
}

function cleanText(value: unknown, limit: number): string {
  return typeof value === 'string' ? value.slice(0, limit) : '';
}

function cleanStamp(value: unknown): string {
  if (typeof value !== 'string') return new Date().toISOString();
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time).toISOString() : new Date().toISOString();
}

function sanitizeThread(raw: unknown): ChatThread | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const record = raw as Record<string, unknown>;
  if (typeof record.id !== 'string' || !record.id.trim()) return null;
  const messages: ChatMessage[] = [];
  if (Array.isArray(record.messages)) {
    record.messages.slice(-MAX_MESSAGES).forEach((item) => {
      if (typeof item !== 'object' || item === null) return;
      const entry = item as Record<string, unknown>;
      if (entry.role !== 'user' && entry.role !== 'assistant') return;
      const content = cleanText(entry.content, MAX_CONTENT).trim();
      if (!content) return;
      messages.push({
        id: typeof entry.id === 'string' && entry.id ? entry.id : uid('msg'),
        role: entry.role,
        content,
        at: cleanStamp(entry.at),
        provider: cleanText(entry.provider, 80) || undefined,
        model: cleanText(entry.model, 160) || undefined,
      });
    });
  }
  const createdAt = cleanStamp(record.createdAt);
  return {
    id: record.id,
    title: cleanText(record.title, 80).trim() || 'New chat',
    messages,
    createdAt,
    updatedAt: cleanStamp(record.updatedAt ?? createdAt),
  };
}

/** Read saved chats. Bad or old entries are skipped. */
export function loadChats(): ChatThread[] {
  try {
    const raw = window.localStorage.getItem(CHAT_KEY);
    if (!raw) return [];
    const data = JSON.parse(raw) as unknown;
    if (!Array.isArray(data)) return [];
    return data
      .map(sanitizeThread)
      .filter((thread): thread is ChatThread => thread !== null)
      .slice(0, MAX_THREADS);
  } catch {
    return [];
  }
}

export function saveChats(threads: ChatThread[]): void {
  try {
    window.localStorage.setItem(CHAT_KEY, JSON.stringify(threads.slice(0, MAX_THREADS)));
  } catch {
    // Storage can be full or disabled. Chats then live for this session only.
  }
}

export function createThread(): ChatThread {
  const stamp = new Date().toISOString();
  return { id: uid('chat'), title: 'New chat', messages: [], createdAt: stamp, updatedAt: stamp };
}

export function createMessage(
  role: ChatMessage['role'],
  content: string,
  provider?: string,
  model?: string,
): ChatMessage {
  return {
    id: uid('msg'),
    role,
    content: content.slice(0, MAX_CONTENT),
    at: new Date().toISOString(),
    provider,
    model,
  };
}

/** A short chat title from the first user message. */
export function chatTitleFrom(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return 'New chat';
  return clean.length > 48 ? `${clean.slice(0, 47).trimEnd()}…` : clean;
}
