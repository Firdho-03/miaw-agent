import { useEffect, useState } from 'react';
import type { Slide, SlideLayout } from '../types';
import { retrieveSource } from './retrieval';
import { blankSlide } from './slides';

/* -------------------------------------------------------------------------- */
/*                              Provider registry                             */
/* -------------------------------------------------------------------------- */

export type AiProviderId =
  | 'gemini'
  | 'groq'
  | 'openrouter'
  | 'openai'
  | 'anthropic'
  | 'mistral'
  | 'deepseek'
  | 'xai'
  | 'byteplus';

export type AiOutput = 'document' | 'summary' | 'slides' | 'rewrite' | 'shorten' | 'expand' | 'translate';
export type AiKeySource = 'own' | 'shared';

export interface AiProviderDef {
  id: AiProviderId;
  name: string;
  /** Request shape: OpenAI-compatible chat, Anthropic messages, or Gemini's OpenAI-compatible endpoint. */
  kind: 'openai' | 'anthropic' | 'gemini';
  baseUrl: string;
  /** Build-time env variable for the shared (public) key. */
  envKey: string;
  defaultModel: string;
  presets: string[];
  keyUrl: string;
  note: string;
}

export const AI_PROVIDERS: AiProviderDef[] = [
  {
    id: 'gemini',
    name: 'Google Gemini',
    kind: 'gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    envKey: 'VITE_AI_KEY_GEMINI',
    defaultModel: 'gemini-3.5-flash-lite',
    presets: ['gemini-3.5-flash-lite', 'gemini-helium', 'gemini-3.6-flash', 'gemini-3.8-flash', 'gemini-4-hydrogen'],
    keyUrl: 'https://aistudio.google.com/apikey',
    note: 'Free tier available. Long files.',
  },
  {
    id: 'groq',
    name: 'Groq',
    kind: 'openai',
    baseUrl: 'https://api.groq.com/openai/v1',
    envKey: 'VITE_AI_KEY_GROQ',
    defaultModel: 'openai/gpt-oss-120b',
    presets: ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b'],
    keyUrl: 'https://console.groq.com/keys',
    note: 'Very fast. Free tier available.',
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    kind: 'openai',
    baseUrl: 'https://openrouter.ai/api/v1',
    envKey: 'VITE_AI_KEY_OPENROUTER',
    defaultModel: 'nvidia/nemotron-3.5-lightning:free',
    presets: [
      'nvidia/nemotron-3.5-lightning:free',
      'z-ai/glm-5.3:free',
      'nvidia/nemotron-3-ultra-550b-a55b:free',
      'google/gemma-4-31b-it:free',
    ],
    keyUrl: 'https://openrouter.ai/keys',
    note: 'One key, many models. Free models have a daily limit.',
  },
  {
    id: 'openai',
    name: 'OpenAI',
    kind: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    envKey: 'VITE_AI_KEY_OPENAI',
    defaultModel: 'gpt-6-luna',
    presets: ['gpt-6-luna', 'gpt-6.2-sol', 'gpt-6.3-astra'],
    keyUrl: 'https://platform.openai.com/api-keys',
    note: 'Paid. Bring your own key.',
  },
  {
    id: 'anthropic',
    name: 'Anthropic Claude',
    kind: 'anthropic',
    baseUrl: 'https://api.anthropic.com/v1',
    envKey: 'VITE_AI_KEY_ANTHROPIC',
    defaultModel: 'claude-sonnet-5-5',
    presets: ['claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-opus-5-5'],
    keyUrl: 'https://console.anthropic.com/settings/keys',
    note: 'Paid. Strong writing.',
  },
  {
    id: 'mistral',
    name: 'Mistral AI',
    kind: 'openai',
    baseUrl: 'https://api.mistral.ai/v1',
    envKey: 'VITE_AI_KEY_MISTRAL',
    defaultModel: 'mistral-large-latest',
    presets: ['mistral-large-latest', 'mistral-5-flash', 'mistral-small-latest'],
    keyUrl: 'https://console.mistral.ai/api-keys',
    note: 'EU provider. Free trial tier.',
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    kind: 'openai',
    baseUrl: 'https://api.deepseek.com/v1',
    envKey: 'VITE_AI_KEY_DEEPSEEK',
    defaultModel: 'deepseek-chat',
    presets: ['deepseek-chat', 'deepseek-reasoner'],
    keyUrl: 'https://platform.deepseek.com/api_keys',
    note: 'Low cost. Bring your own key.',
  },
  {
    id: 'xai',
    name: 'xAI Grok',
    kind: 'openai',
    baseUrl: 'https://api.x.ai/v1',
    envKey: 'VITE_AI_KEY_XAI',
    defaultModel: 'grok-4.6',
    presets: ['grok-4.6', 'grok-4'],
    keyUrl: 'https://console.x.ai',
    note: 'Paid. Long context.',
  },
  {
    id: 'byteplus',
    name: 'BytePlus ModelArk',
    kind: 'openai',
    baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
    envKey: 'VITE_AI_KEY_BYTEPLUS',
    defaultModel: '',
    presets: [],
    keyUrl: 'https://console.byteplus.com/ark',
    note: 'Paste your endpoint ID as the model.',
  },
];

export const AI_PROVIDER_IDS: AiProviderId[] = AI_PROVIDERS.map((provider) => provider.id);
export const DEFAULT_AI_ORDER: AiProviderId[] = [
  'gemini',
  'groq',
  'openrouter',
  'openai',
  'anthropic',
  'mistral',
  'deepseek',
  'xai',
  'byteplus',
];

export const AI_OUTPUT_LABELS: Record<AiOutput, string> = {
  document: 'Study document',
  summary: 'Summary',
  slides: 'Slide deck',
  rewrite: 'Rewritten text',
  shorten: 'Shorter text',
  expand: 'Longer text',
  translate: 'Translation',
};

/** Longest module text sent to a provider. Longer modules are cut with a note. */
export const MAX_SOURCE_CHARS = 60000;

/**
 * Long modules with a Focus use local retrieval: the browser picks the parts that match
 * the focus and sends only those, up to this many characters.
 */
export const FOCUS_BUDGET_CHARS = 14000;

const RETRIEVAL_OUTPUTS: AiOutput[] = ['document', 'summary', 'slides'];

/** True when Ask AI will search the module and send the best matching parts. */
export function willUseRetrieval(output: AiOutput, sourceText: string, prompt: string): boolean {
  return (
    RETRIEVAL_OUTPUTS.includes(output) && prompt.trim().length > 0 && sourceText.trim().length > FOCUS_BUDGET_CHARS
  );
}

export interface AiRetrievalInfo {
  /** Parts sent to the AI, and parts in the whole module. */
  used: number;
  total: number;
  sentChars: number;
  sourceChars: number;
  /** True when focus words matched and scoring chose the parts. */
  matched: boolean;
}

const STORAGE_KEY = 'cove.ai.v1';
const CHANGE_EVENT = 'cove:ai-change';

/* -------------------------------------------------------------------------- */
/*                                  Settings                                  */
/* -------------------------------------------------------------------------- */

export interface AiSettings {
  order: AiProviderId[];
  keys: Partial<Record<AiProviderId, string>>;
  models: Partial<Record<AiProviderId, string>>;
  catalog: Partial<Record<AiProviderId, string[]>>;
}

function isProviderId(value: unknown): value is AiProviderId {
  return typeof value === 'string' && (AI_PROVIDER_IDS as string[]).includes(value);
}

function cleanString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function defaultAiSettings(): AiSettings {
  return { order: [...DEFAULT_AI_ORDER], keys: {}, models: {}, catalog: {} };
}

export function sanitizeAiSettings(raw: unknown): AiSettings {
  const base = defaultAiSettings();
  if (typeof raw !== 'object' || raw === null) return base;
  const record = raw as Record<string, unknown>;

  if (Array.isArray(record.order)) {
    const seen = new Set<AiProviderId>();
    const order: AiProviderId[] = [];
    record.order.forEach((item) => {
      if (isProviderId(item) && !seen.has(item)) {
        seen.add(item);
        order.push(item);
      }
    });
    DEFAULT_AI_ORDER.forEach((id) => {
      if (!seen.has(id)) order.push(id);
    });
    base.order = order;
  }

  const readMap = (value: unknown, limit: number): Record<string, string> => {
    const out: Record<string, string> = {};
    if (typeof value !== 'object' || value === null) return out;
    Object.entries(value as Record<string, unknown>).forEach(([id, entry]) => {
      if (!isProviderId(id)) return;
      const text = cleanString(entry);
      if (text) out[id] = text.slice(0, limit);
    });
    return out;
  };
  base.keys = readMap(record.keys, 400) as AiSettings['keys'];
  base.models = readMap(record.models, 160) as AiSettings['models'];

  if (typeof record.catalog === 'object' && record.catalog !== null) {
    const catalog: Partial<Record<AiProviderId, string[]>> = {};
    Object.entries(record.catalog as Record<string, unknown>).forEach(([id, entry]) => {
      if (!isProviderId(id) || !Array.isArray(entry)) return;
      const list = entry
        .filter((item): item is string => typeof item === 'string')
        .map((item) => item.trim())
        .filter(Boolean)
        .slice(0, 150);
      if (list.length) catalog[id] = list;
    });
    base.catalog = catalog;
  }

  return base;
}

export function loadAiSettings(): AiSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? sanitizeAiSettings(JSON.parse(raw)) : defaultAiSettings();
  } catch {
    return defaultAiSettings();
  }
}

export function saveAiSettings(next: AiSettings): void {
  const clean = sanitizeAiSettings(next);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Storage can be full or disabled. AI settings then live for this session only.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function useAiSettings(): [AiSettings, (next: AiSettings) => void] {
  const [settings, setSettings] = useState<AiSettings>(() => loadAiSettings());
  useEffect(() => {
    const reload = () => setSettings(loadAiSettings());
    window.addEventListener(CHANGE_EVENT, reload);
    window.addEventListener('storage', reload);
    return () => {
      window.removeEventListener(CHANGE_EVENT, reload);
      window.removeEventListener('storage', reload);
    };
  }, []);
  return [settings, saveAiSettings];
}

/** Shared key from the build environment, if the site owner set one. */
export function publicKeyOf(def: AiProviderDef): string {
  const env = import.meta.env as unknown as Record<string, string | undefined>;
  return cleanString(env[def.envKey]);
}

export interface AiProviderState {
  def: AiProviderDef;
  /** Key that will be used: the user's own key first, then the shared key. */
  key: string;
  keySource: AiKeySource | null;
  hasOwnKey: boolean;
  hasSharedKey: boolean;
  model: string;
  ready: boolean;
}

export function describeProvider(settings: AiSettings, def: AiProviderDef): AiProviderState {
  const own = cleanString(settings.keys[def.id]);
  const shared = publicKeyOf(def);
  const key = own || shared;
  const model = cleanString(settings.models[def.id]) || def.defaultModel;
  return {
    def,
    key,
    keySource: own ? 'own' : shared ? 'shared' : null,
    hasOwnKey: Boolean(own),
    hasSharedKey: Boolean(shared),
    model,
    ready: Boolean(key && model),
  };
}

export interface AiChainItem {
  id: AiProviderId;
  name: string;
  def: AiProviderDef;
  key: string;
  keySource: AiKeySource;
  model: string;
}

/** Providers that can run right now, in the order set in Developer controls. */
export function getChain(settings: AiSettings): AiChainItem[] {
  const byId = new Map(AI_PROVIDERS.map((def) => [def.id, def]));
  const chain: AiChainItem[] = [];
  settings.order.forEach((id) => {
    const def = byId.get(id);
    if (!def) return;
    const state = describeProvider(settings, def);
    if (!state.ready || !state.keySource) return;
    chain.push({ id: def.id, name: def.name, def, key: state.key, keySource: state.keySource, model: state.model });
  });
  return chain;
}

/* -------------------------------------------------------------------------- */
/*                          Shared-key daily quota                            */
/* -------------------------------------------------------------------------- */

/** Soft limit per browser each day for requests that use a shared key. Own keys are not limited. */
export const SHARED_DAILY_LIMIT = 20;
const QUOTA_KEY = 'cove.ai.quota.v1';

function todayKey(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

export interface AiQuotaState {
  used: number;
  limit: number;
  left: number;
}

/** Requests left today on shared keys for this browser. The count resets on a new day. */
export function loadSharedQuota(): AiQuotaState {
  let used = 0;
  try {
    const raw = window.localStorage.getItem(QUOTA_KEY);
    if (raw) {
      const data = JSON.parse(raw) as { day?: unknown; used?: unknown };
      if (data?.day === todayKey() && typeof data.used === 'number' && Number.isFinite(data.used)) {
        used = Math.max(0, Math.floor(data.used));
      }
    }
  } catch {
    used = 0;
  }
  return { used, limit: SHARED_DAILY_LIMIT, left: Math.max(0, SHARED_DAILY_LIMIT - used) };
}

function addSharedQuotaUse(): void {
  const current = loadSharedQuota();
  try {
    window.localStorage.setItem(QUOTA_KEY, JSON.stringify({ day: todayKey(), used: current.used + 1 }));
  } catch {
    // Storage can be full or disabled. The soft guard then does nothing.
  }
}

/* -------------------------------------------------------------------------- */
/*                              Prompts and parsing                            */
/* -------------------------------------------------------------------------- */

const SYSTEM_PROMPT =
  'You are the study assistant inside MIAW agent, a workspace for college students. You write clear, accurate study material from the module the student gives you. Use simple, direct language. Do not invent facts, examples, quotes, or numbers that are not in the module. If the module does not cover something, leave it out. Write in the same language as the module unless the student asks for another language. Return only the requested content, with no preamble or closing remarks.';

function truncateSource(text: string): { text: string; truncated: boolean } {
  const clean = text.replace(/\r\n?/g, '\n').trim();
  if (clean.length <= MAX_SOURCE_CHARS) return { text: clean, truncated: false };
  return { text: clean.slice(0, MAX_SOURCE_CHARS), truncated: true };
}

function focusLine(prompt: string): string {
  const clean = prompt.trim();
  return clean ? `\nStudent request (follow it when it does not conflict with the rules above): ${clean}\n` : '';
}

interface BuiltPrompt {
  system: string;
  user: string;
  retrieval: AiRetrievalInfo | null;
}

function buildMessages(
  output: AiOutput,
  sourceText: string,
  title: string,
  prompt: string,
  maxSlides: number,
): BuiltPrompt {
  let text: string;
  let retrieval: AiRetrievalInfo | null = null;
  if (willUseRetrieval(output, sourceText, prompt)) {
    const picked = retrieveSource(sourceText, { budget: FOCUS_BUDGET_CHARS, query: prompt, title });
    text = picked.text;
    retrieval = {
      used: picked.used,
      total: picked.total,
      sentChars: picked.sentChars,
      sourceChars: sourceText.trim().length,
      matched: picked.matched,
    };
  } else {
    text = truncateSource(sourceText).text;
  }
  const focus = focusLine(prompt);
  const moduleBlock = `\n--- MODULE START ---\n${text}\n--- MODULE END ---`;

  if (output === 'slides') {
    const slideLimit = Math.max(3, Math.round(maxSlides));
    const contentSlides = Math.max(1, slideLimit - 2);
    const user = `Turn this module into a presentation: "${title}".${focus}
Return ONLY valid JSON. Do not wrap it in Markdown or code fences. Use this exact shape:
{"title":"Deck title","slides":[{"layout":"cover","eyebrow":"","title":"Deck title","subtitle":"One-line subtitle","body":"","rightBody":"","stat":"","notes":"Speaker notes"}]}

Rules:
- The first slide has layout "cover" and the last slide has layout "closing" (title "Thank you", subtitle "Questions & discussion").
- Use at most ${slideLimit} slides in total, including the cover and the closing slide. That leaves up to ${contentSlides} content slides. Use fewer if the module is short.
- Content slides use one of these layouts:
  "bullets": body has 3 to 5 lines, one point per line, each line 10 words or fewer. Put the section label in eyebrow.
  "twoCol": body and rightBody each have 3 to 4 short lines.
  "section": a section divider with a title and a short subtitle.
  "quote": a short quotation from the module in body and the source in subtitle. Use only if the module has a quotation.
  "stat": one key number in stat and one short sentence in body. Use only if the module has a number.
- Put 1 or 2 helpful sentences in notes for the presenter on every content slide.
- Keep every title under 60 characters and every body line under 80 characters.${moduleBlock}`;
    return { system: SYSTEM_PROMPT, user, retrieval };
  }

  if (output === 'summary') {
    const user = `Write a concise study summary of this module: "${title}".${focus}
Return Markdown with exactly these sections:
## Summary
3 to 6 sentences that explain the main idea and why it matters.
## Key points
4 to 8 bullets with the most important facts or claims.
## Key terms
3 to 8 bullets in the form "**Term** - short definition". Include only terms that appear in the module.
## Review questions
3 questions a student should be able to answer after reading the module.${moduleBlock}`;
    return { system: SYSTEM_PROMPT, user, retrieval };
  }

  if (output === 'rewrite') {
    const user = `Rewrite this text to make it clearer and easier to read: "${title}".${focus}
Return Markdown only, with no preamble or closing remarks.
Rules:
- Keep the same meaning, facts, and point of view. Do not add facts.
- Keep the same headings and general structure.
- Use short sentences and common words where it helps.
- Do not add a title at the top.${moduleBlock}`;
    return { system: SYSTEM_PROMPT, user, retrieval };
  }

  if (output === 'shorten') {
    const user = `Shorten this text: "${title}".${focus}
Return Markdown only, with no preamble or closing remarks.
Rules:
- Cut the length to about half. Keep the most important ideas and details.
- Remove repetition, filler, and weak examples.
- Keep the headings. Do not add facts. Do not add a title at the top.${moduleBlock}`;
    return { system: SYSTEM_PROMPT, user, retrieval };
  }

  if (output === 'expand') {
    const user = `Expand this text with more detail: "${title}".${focus}
Return Markdown only, with no preamble or closing remarks.
Rules:
- Explain each main idea more fully.
- Add examples or steps only when the text supports them. Do not invent facts, numbers, or sources.
- Keep the headings. Do not add a title at the top.${moduleBlock}`;
    return { system: SYSTEM_PROMPT, user, retrieval };
  }

  if (output === 'translate') {
    const user = `Translate this text into the target language in the student request: "${title}".${focus}
Return Markdown only, with no preamble or closing remarks.
Rules:
- Translate all of the text into the target language.
- Keep the Markdown structure, headings, lists, and bold text.
- Keep names, formulas, and code as they are.
- Do not add or remove content. Do not add a title at the top.${moduleBlock}`;
    return { system: SYSTEM_PROMPT, user, retrieval };
  }

  const user = `Create a complete study document from this module: "${title}".${focus}
Write Markdown with clear ## section headings. Include a short overview, the key concepts with definitions, the important details and examples, and 3 to 5 review questions at the end. Use bullet lists where they help. Bold key terms. Do not add a title at the top; the app shows the title above the document.${moduleBlock}`;
  return { system: SYSTEM_PROMPT, user, retrieval };
}

/** Remove a wrapping code fence if the model added one. */
export function cleanAiMarkdown(text: string): string {
  const trimmed = text.trim();
  const fenced = trimmed.match(/^```(?:markdown|md)?\s*\n([\s\S]*?)\n```$/i);
  return (fenced ? fenced[1] : trimmed).trim();
}

function asText(value: unknown, max = 500): string {
  if (typeof value === 'string') return value.trim().slice(0, max);
  if (Array.isArray(value)) return value.map((item) => asText(item, max)).filter(Boolean).join('\n').slice(0, max * 2);
  return '';
}

function bodyLines(value: unknown): string {
  const raw = asText(value, 1400);
  return raw
    .split('\n')
    .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim())
    .filter(Boolean)
    .slice(0, 8)
    .join('\n');
}

const SLIDE_LAYOUTS: SlideLayout[] = ['cover', 'section', 'bullets', 'twoCol', 'quote', 'stat', 'closing'];

export interface ParsedDeck {
  title: string;
  slides: Slide[];
}

/** Read the AI slide reply. Throws when the reply is not a usable deck. */
export function parseAiSlides(raw: string, fallbackTitle: string, maxSlides = 30): ParsedDeck {
  const slideLimit = Math.max(3, Math.min(30, Math.round(maxSlides)));
  const unfenced = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/, '')
    .trim();
  const start = unfenced.indexOf('{');
  const end = unfenced.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('the reply was not a slide outline');
  let data: unknown;
  try {
    data = JSON.parse(unfenced.slice(start, end + 1));
  } catch {
    throw new Error('the reply was not valid JSON');
  }
  if (typeof data !== 'object' || data === null) throw new Error('the reply was not a slide outline');
  const record = data as Record<string, unknown>;
  if (!Array.isArray(record.slides) || record.slides.length < 2) throw new Error('the reply had too few slides');

  const title = asText(record.title, 96) || fallbackTitle.trim() || 'Untitled presentation';
  const slides: Slide[] = [];
  record.slides.slice(0, 30).forEach((item) => {
    if (typeof item !== 'object' || item === null) return;
    const entry = item as Record<string, unknown>;
    const layout = SLIDE_LAYOUTS.includes(entry.layout as SlideLayout) ? (entry.layout as SlideLayout) : 'bullets';
    slides.push(
      blankSlide(layout, {
        eyebrow: asText(entry.eyebrow, 60),
        title: asText(entry.title, 120),
        subtitle: asText(entry.subtitle, 220),
        body: bodyLines(entry.body),
        rightBody: bodyLines(entry.rightBody),
        stat: asText(entry.stat, 24),
        notes: asText(entry.notes, 600),
      }),
    );
  });
  if (slides.length < 2) throw new Error('the reply had too few slides');

  if (slides[0].layout !== 'cover') {
    slides.unshift(blankSlide('cover', { title, subtitle: '' }));
  }
  if (slides.length > slideLimit) {
    slides.length = slideLimit;
    if (slides[slides.length - 1].layout !== 'closing') {
      slides[slides.length - 1] = blankSlide('closing', { title: 'Thank you', subtitle: 'Questions & discussion' });
    }
  } else if (slides[slides.length - 1].layout !== 'closing') {
    slides.push(blankSlide('closing', { title: 'Thank you', subtitle: 'Questions & discussion' }));
  }
  return { title, slides };
}

/* -------------------------------------------------------------------------- */
/*                                Provider call                               */
/* -------------------------------------------------------------------------- */

const REQUEST_TIMEOUT_MS = 100000;

class AttemptError extends Error {
  readonly userMessage: string;
  constructor(userMessage: string) {
    super(userMessage);
    this.name = 'AttemptError';
    this.userMessage = userMessage;
  }
}

export interface AiAttempt {
  providerId: AiProviderId;
  providerName: string;
  message: string;
}

export class AiError extends Error {
  readonly attempts: AiAttempt[];
  constructor(message: string, attempts: AiAttempt[]) {
    super(message);
    this.name = 'AiError';
    this.attempts = attempts;
  }
}

export function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

function abortError(): DOMException {
  return new DOMException('Aborted', 'AbortError');
}

function serverMessage(payload: unknown): string {
  if (typeof payload !== 'object' || payload === null) return '';
  const record = payload as Record<string, unknown>;
  const errorField = record.error;
  if (typeof errorField === 'string') return errorField.slice(0, 180);
  if (typeof errorField === 'object' && errorField !== null) {
    const msg = (errorField as Record<string, unknown>).message;
    if (typeof msg === 'string') return msg.slice(0, 180);
  }
  if (typeof record.message === 'string') return record.message.slice(0, 180);
  return '';
}

function contentText(rawContent: unknown): string {
  if (typeof rawContent === 'string') return rawContent;
  if (Array.isArray(rawContent)) {
    return rawContent
      .map((part) => (typeof part === 'string' ? part : typeof part?.text === 'string' ? part.text : ''))
      .join('');
  }
  return '';
}

/**
 * Read a server-sent event stream (OpenAI-compatible chunks or Anthropic deltas)
 * and call onPartial with the full text so far after each chunk.
 */
async function readEventStream(
  response: Response,
  def: AiProviderDef,
  onPartial: (text: string) => void,
  options: { timedOut: () => boolean; signal?: AbortSignal },
): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) throw new AttemptError(`${def.name} sent a reply that could not be read.`);
  const decoder = new TextDecoder();
  let buffer = '';
  let text = '';
  let finishReason = '';
  let streamError = '';

  const handlePayload = (payload: string) => {
    if (!payload || payload === '[DONE]') return;
    let data: Record<string, unknown>;
    try {
      data = JSON.parse(payload) as Record<string, unknown>;
    } catch {
      return;
    }
    if (data?.error) {
      streamError = serverMessage(data) || 'the provider stopped the reply';
      return;
    }
    if (def.kind === 'anthropic') {
      if (data.type === 'content_block_delta') {
        const delta = data.delta as { type?: unknown; text?: unknown } | undefined;
        if (delta?.type === 'text_delta' && typeof delta.text === 'string') text += delta.text;
      } else if (data.type === 'message_delta') {
        const delta = data.delta as { stop_reason?: unknown } | undefined;
        if (typeof delta?.stop_reason === 'string') {
          finishReason = delta.stop_reason === 'max_tokens' ? 'length' : 'stop';
        }
      }
      return;
    }
    const choice = (data.choices as { delta?: { content?: unknown }; finish_reason?: unknown }[] | undefined)?.[0];
    if (choice) {
      const piece = contentText(choice.delta?.content);
      if (piece) text += piece;
      if (typeof choice.finish_reason === 'string') finishReason = choice.finish_reason;
    }
  };

  const handleBlock = (block: string) => {
    const dataLines = block
      .split(/\r?\n/)
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trimStart());
    if (dataLines.length) handlePayload(dataLines.join('\n'));
  };

  try {
    while (!streamError) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let match: RegExpExecArray | null;
      while ((match = /\r?\n\r?\n/.exec(buffer))) {
        const block = buffer.slice(0, match.index);
        buffer = buffer.slice(match.index + match[0].length);
        handleBlock(block);
        if (streamError) break;
      }
      onPartial(text);
    }
    if (streamError) {
      await reader.cancel().catch(() => undefined);
      throw new AttemptError(`${def.name} stopped the reply: ${streamError.replace(/\.$/, '')}.`);
    }
    buffer += decoder.decode();
    if (buffer.trim()) handleBlock(buffer);
  } catch (error) {
    if (error instanceof AttemptError) throw error;
    if (options.signal?.aborted) throw abortError();
    if (options.timedOut()) throw new AttemptError(`${def.name} took too long to answer.`);
    if (isAbortError(error)) throw new AttemptError(`${def.name} stopped the reply early.`);
    throw new AttemptError(`${def.name} stopped the reply early. Check your internet connection.`);
  }

  const clean = text.trim();
  if (!clean) {
    if (finishReason === 'length') {
      throw new AttemptError(`${def.name} ran out of space before it wrote the answer.`);
    }
    throw new AttemptError(`${def.name} returned an empty reply.`);
  }
  onPartial(clean);
  return clean;
}

export interface WireMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

async function callProvider(
  def: AiProviderDef,
  key: string,
  model: string,
  messages: WireMessage[],
  output: AiOutput,
  signal?: AbortSignal,
  timeoutMs = REQUEST_TIMEOUT_MS,
  onPartial?: (text: string) => void,
  temperature = 0.4,
): Promise<string> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const onAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener('abort', onAbort, { once: true });
  }

  const maxTokens =
    output === 'slides' ? 3500 : output === 'summary' ? 1800 : output === 'shorten' ? 3000 : 4000;
  let url: string;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  let body: Record<string, unknown>;

  if (def.kind === 'anthropic') {
    url = `${def.baseUrl}/messages`;
    headers['x-api-key'] = key;
    headers['anthropic-version'] = '2023-06-01';
    headers['anthropic-dangerous-direct-browser-access'] = 'true';
    body = {
      model,
      max_tokens: maxTokens,
      system: messages
        .filter((message) => message.role === 'system')
        .map((message) => message.content)
        .join('\n\n'),
      messages: messages
        .filter((message) => message.role !== 'system')
        .map((message) => ({ role: message.role, content: message.content })),
    };
  } else {
    url = `${def.baseUrl}/chat/completions`;
    headers.Authorization = `Bearer ${key}`;
    if (def.id === 'openrouter') {
      headers['X-Title'] = 'MIAW agent';
      headers['HTTP-Referer'] = window.location.origin;
    }
    body = {
      model,
      messages,
      temperature,
    };
    // Thinking models can spend the whole token budget on hidden reasoning and send no text.
    // Keep reasoning short: Google calls it reasoning_effort, OpenRouter calls it reasoning.effort.
    if (def.kind === 'gemini') body.reasoning_effort = 'minimal';
    if (def.id === 'openrouter') body.reasoning = { enabled: false };
    if (def.id === 'openai') body.max_completion_tokens = maxTokens;
    else body.max_tokens = maxTokens;
  }
  // Stream only for the dialog. Test key and model list stay simple one-shot requests.
  if (onPartial) body.stream = true;

  try {
    let response: Response;
    try {
      response = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal: controller.signal });
    } catch {
      if (signal?.aborted) throw abortError();
      if (timedOut) throw new AttemptError(`${def.name} took too long to answer.`);
      throw new AttemptError(`Could not reach ${def.name}. Check your internet connection.`);
    }

    if (!response.ok) {
      let payload: unknown = null;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }
      const detail = serverMessage(payload);
      if (response.status === 401 || response.status === 403) {
        throw new AttemptError(`${def.name} rejected the API key. Check the key in Developer controls.`);
      }
      if (response.status === 429) throw new AttemptError(`${def.name} is busy or out of quota (rate limit).`);
      if (response.status === 413) {
        throw new AttemptError(`${def.name} said the module is too big for this model. Try a shorter module or another provider.`);
      }
      if (response.status === 404 || /model/i.test(detail)) {
        throw new AttemptError(`${def.name} could not use the model “${model}”. ${detail}`.trim());
      }
      if (response.status >= 500) throw new AttemptError(`${def.name} had a server problem (${response.status}).`);
      throw new AttemptError(`${def.name} refused the request (${response.status}).${detail ? ` ${detail}` : ''}`);
    }

    // Streaming reply: show the text as it arrives.
    if (onPartial && response.body && /text\/event-stream/i.test(response.headers.get('content-type') ?? '')) {
      return await readEventStream(response, def, onPartial, { timedOut: () => timedOut, signal });
    }

    let data: unknown;
    try {
      data = await response.json();
    } catch {
      throw new AttemptError(`${def.name} sent a reply that could not be read.`);
    }

    if (def.kind === 'anthropic') {
      const content = (data as { content?: { type?: string; text?: string }[] })?.content;
      const text = Array.isArray(content)
        ? content
            .filter((part) => part?.type === 'text' && typeof part.text === 'string')
            .map((part) => part.text)
            .join('\n')
            .trim()
        : '';
      if (!text) throw new AttemptError(`${def.name} returned an empty reply.`);
      return text;
    }

    const choice = (data as { choices?: { message?: { content?: unknown }; finish_reason?: unknown }[] })?.choices?.[0];
    const text = contentText(choice?.message?.content).trim();
    if (!text) {
      if (choice?.finish_reason === 'length') {
        throw new AttemptError(`${def.name} ran out of space before it wrote the answer.`);
      }
      throw new AttemptError(`${def.name} returned an empty reply.`);
    }
    return text;
  } finally {
    window.clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', onAbort);
  }
}

export interface AiRunParams {
  output: AiOutput;
  sourceText: string;
  sourceTitle: string;
  prompt: string;
  /** Workspace "Maximum slides" setting. Used as the deck limit for slides. */
  maxSlides?: number;
  /** Use only these providers, in chain order. Used to pick one provider or to skip failed ones. */
  onlyProviders?: AiProviderId[];
  /** Use this model for one request instead of the model from Developer controls. */
  modelOverride?: { providerId: AiProviderId; model: string } | null;
  signal?: AbortSignal;
  onAttempt?: (item: AiChainItem, index: number, total: number) => void;
  /** Called with the full reply text so far while a provider streams its answer. */
  onText?: (text: string) => void;
}

export interface AiRunResult {
  text: string;
  deck?: ParsedDeck;
  providerId: AiProviderId;
  providerName: string;
  model: string;
  keySource: AiKeySource;
  usedFallback: boolean;
  attempts: AiAttempt[];
  /** Set when local retrieval chose the module parts for a Focus. */
  retrieval: AiRetrievalInfo | null;
}

/**
 * Ask the first ready provider for a result. If it has no key, is rate-limited,
 * or fails, try the next provider in the chain.
 */
export async function generateWithAi(settings: AiSettings, params: AiRunParams): Promise<AiRunResult> {
  const all = getChain(settings);
  const chain = params.onlyProviders ? all.filter((item) => params.onlyProviders!.includes(item.id)) : all;
  if (!chain.length) {
    throw new AiError('No AI provider has a key yet.', []);
  }
  // Soft daily guard for shared keys: stop when this browser used them up for today.
  if (chain.every((item) => item.keySource === 'shared') && loadSharedQuota().left <= 0) {
    throw new AiError(
      `The shared keys reached today's limit of ${SHARED_DAILY_LIMIT} requests for this browser. Add your own key in Developer controls to keep going. The limit resets tomorrow.`,
      [],
    );
  }
  const maxSlides = params.maxSlides ?? 12;
  const built = buildMessages(params.output, params.sourceText, params.sourceTitle, params.prompt, maxSlides);
  const messages: WireMessage[] = [
    { role: 'system', content: built.system },
    { role: 'user', content: built.user },
  ];
  const attempts: AiAttempt[] = [];

  for (let index = 0; index < chain.length; index += 1) {
    if (params.signal?.aborted) throw abortError();
    const item = chain[index];
    params.onAttempt?.(item, index, chain.length);
    const model =
      params.modelOverride && params.modelOverride.providerId === item.id ? params.modelOverride.model : item.model;
    try {
      const text = await callProvider(
        item.def,
        item.key,
        model,
        messages,
        params.output,
        params.signal,
        REQUEST_TIMEOUT_MS,
        params.onText,
      );
      let deck: ParsedDeck | undefined;
      if (params.output === 'slides') {
        try {
          deck = parseAiSlides(text, params.sourceTitle, maxSlides);
        } catch (error) {
          throw new AttemptError(
            `${item.name} sent a slide outline that could not be read${error instanceof Error && error.message ? ` (${error.message})` : ''}.`,
          );
        }
      }
      if (item.keySource === 'shared') addSharedQuotaUse();
      return {
        text,
        deck,
        providerId: item.id,
        providerName: item.name,
        model,
        keySource: item.keySource,
        usedFallback: index > 0,
        attempts,
        retrieval: built.retrieval,
      };
    } catch (error) {
      if (isAbortError(error) || params.signal?.aborted) throw abortError();
      if (item.keySource === 'shared') addSharedQuotaUse();
      const message =
        error instanceof AttemptError
          ? error.userMessage
          : error instanceof Error && error.message
            ? error.message
            : 'Unknown error.';
      attempts.push({ providerId: item.id, providerName: item.name, message });
    }
  }

  throw new AiError('Every AI provider failed.', attempts);
}

/** Send a tiny request to check that a key and model work. Returns the short reply. */
export async function testProviderKey(def: AiProviderDef, key: string, model: string): Promise<string> {
  const reply = await callProvider(
    def,
    key,
    model,
    [
      { role: 'system', content: 'You are a connection test. Reply with one short word.' },
      { role: 'user', content: 'Reply with the single word: OK' },
    ],
    'summary',
    undefined,
    20000,
  );
  return reply.replace(/\s+/g, ' ').trim().slice(0, 40);
}

/* -------------------------------------------------------------------------- */
/*                                    Chat                                    */
/* -------------------------------------------------------------------------- */

export interface AiChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

const CHAT_SYSTEM_PROMPT =
  'You are the study chat assistant inside MIAW agent, a workspace for college students. Answer clearly and accurately in simple, direct language. Help the student understand, practice, and study. If you are not sure about a fact, say so. Keep answers focused; use short paragraphs, lists, or Markdown when they help. Reply in the same language as the student.';

const CHAT_HISTORY_MAX_TURNS = 16;
const CHAT_HISTORY_MAX_CHARS = 24000;

/** Keep the newest turns that fit in the chat window. The newest turn (the new question) always stays. */
export function trimChatHistory(turns: AiChatTurn[]): AiChatTurn[] {
  const out: AiChatTurn[] = [];
  let chars = 0;
  for (let index = turns.length - 1; index >= 0; index -= 1) {
    const content = turns[index].content.trim();
    if (!content) continue;
    if (out.length >= CHAT_HISTORY_MAX_TURNS) break;
    if (index < turns.length - 1 && chars + content.length > CHAT_HISTORY_MAX_CHARS) break;
    out.unshift({ role: turns[index].role, content: content.slice(0, CHAT_HISTORY_MAX_CHARS) });
    chars += content.length;
  }
  return out;
}

export interface ChatRunParams {
  /** The conversation so far. The last turn must be the new user message. */
  messages: AiChatTurn[];
  onlyProviders?: AiProviderId[];
  signal?: AbortSignal;
  onAttempt?: (item: AiChainItem, index: number, total: number) => void;
  /** Called with the full reply text so far while a provider streams its answer. */
  onText?: (text: string) => void;
}

export interface ChatRunResult {
  text: string;
  providerId: AiProviderId;
  providerName: string;
  model: string;
  keySource: AiKeySource;
  usedFallback: boolean;
  attempts: AiAttempt[];
}

/** Send a chat conversation to the first ready provider. Falls back like Ask AI. */
export async function chatWithAi(settings: AiSettings, params: ChatRunParams): Promise<ChatRunResult> {
  const all = getChain(settings);
  const chain = params.onlyProviders ? all.filter((item) => params.onlyProviders!.includes(item.id)) : all;
  if (!chain.length) {
    throw new AiError('No AI provider has a key yet.', []);
  }
  if (chain.every((item) => item.keySource === 'shared') && loadSharedQuota().left <= 0) {
    throw new AiError(
      `The shared keys reached today's limit of ${SHARED_DAILY_LIMIT} requests for this browser. Add your own key in Developer controls to keep going. The limit resets tomorrow.`,
      [],
    );
  }
  const turns = trimChatHistory(params.messages);
  if (!turns.length || turns[turns.length - 1].role !== 'user') {
    throw new Error('Type a message first.');
  }
  const wire: WireMessage[] = [{ role: 'system', content: CHAT_SYSTEM_PROMPT }, ...turns];
  const attempts: AiAttempt[] = [];

  for (let index = 0; index < chain.length; index += 1) {
    if (params.signal?.aborted) throw abortError();
    const item = chain[index];
    params.onAttempt?.(item, index, chain.length);
    try {
      const text = await callProvider(
        item.def,
        item.key,
        item.model,
        wire,
        'document',
        params.signal,
        REQUEST_TIMEOUT_MS,
        params.onText,
        0.7,
      );
      if (item.keySource === 'shared') addSharedQuotaUse();
      return {
        text,
        providerId: item.id,
        providerName: item.name,
        model: item.model,
        keySource: item.keySource,
        usedFallback: index > 0,
        attempts,
      };
    } catch (error) {
      if (isAbortError(error) || params.signal?.aborted) throw abortError();
      if (item.keySource === 'shared') addSharedQuotaUse();
      const message =
        error instanceof AttemptError
          ? error.userMessage
          : error instanceof Error && error.message
            ? error.message
            : 'Unknown error.';
      attempts.push({ providerId: item.id, providerName: item.name, message });
    }
  }

  throw new AiError('Every AI provider failed.', attempts);
}

/* -------------------------------------------------------------------------- */
/*                               Model catalogues                             */
/* -------------------------------------------------------------------------- */

const NON_CHAT_MODEL = /(whisper|tts|embed|moderation|guard|audio|realtime|image|dall|sora|transcribe|lyria|robotics|live)/i;

/** Ask the provider which models the key can use. Optional helper for Settings. */
export async function fetchProviderModels(def: AiProviderDef, key: string): Promise<string[]> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 20000);
  try {
    let url: string;
    const headers: Record<string, string> = {};
    if (def.id === 'gemini') {
      url = 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=200';
      headers['x-goog-api-key'] = key;
    } else if (def.kind === 'anthropic') {
      url = `${def.baseUrl}/models?limit=100`;
      headers['x-api-key'] = key;
      headers['anthropic-version'] = '2023-06-01';
      headers['anthropic-dangerous-direct-browser-access'] = 'true';
    } else {
      url = `${def.baseUrl}/models`;
      headers.Authorization = `Bearer ${key}`;
    }

    const response = await fetch(url, { headers, signal: controller.signal });
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) throw new Error('The provider rejected the key.');
      throw new Error(`The provider answered with status ${response.status}.`);
    }
    const data = (await response.json()) as { data?: { id?: unknown }[]; models?: { name?: unknown; supportedGenerationMethods?: unknown }[] };
    let ids: string[] = [];
    if (Array.isArray(data.data)) {
      ids = data.data.map((item) => (typeof item?.id === 'string' ? item.id : ''));
    } else if (Array.isArray(data.models)) {
      ids = data.models
        .filter((item) => {
          const methods = item?.supportedGenerationMethods;
          return !Array.isArray(methods) || methods.includes('generateContent');
        })
        .map((item) => (typeof item?.name === 'string' ? item.name.replace(/^models\//, '') : ''));
    }
    const unique = Array.from(new Set(ids.map((id) => id.trim()).filter(Boolean)));
    const chatOnly = unique.filter((id) => !NON_CHAT_MODEL.test(id));
    return (chatOnly.length ? chatOnly : unique).sort((a, b) => a.localeCompare(b)).slice(0, 150);
  } finally {
    window.clearTimeout(timeout);
  }
}
