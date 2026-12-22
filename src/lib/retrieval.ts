/**
 * Local retrieval for Ask AI ("RAG" without a server).
 *
 * When a module is long and the student writes a Focus, the browser splits the module
 * into small parts, scores each part by how well it matches the focus words, and sends
 * only the best parts that fit the budget. No new key, no outside service.
 */

export interface RetrievedSource {
  /** Text to send to the AI provider: the chosen parts, in their original order. */
  text: string;
  /** Number of parts sent. */
  used: number;
  /** Total number of parts in the module. */
  total: number;
  sentChars: number;
  /** True when the focus matched at least one word in the module, so scoring picked the parts. */
  matched: boolean;
}

export interface RetrieveOptions {
  /** Largest number of characters to send. */
  budget: number;
  /** The student's Focus text. */
  query: string;
  /** Module title. Its words count a little toward the match. */
  title?: string;
}

/** Size of one part of the module, in characters. */
const CHUNK_CHARS = 1100;

const STOP_WORDS = new Set([
  'about', 'above', 'after', 'again', 'against', 'all', 'also', 'and', 'any', 'are', 'because', 'been', 'before',
  'being', 'below', 'between', 'both', 'but', 'can', 'could', 'create', 'did', 'does', 'doing', 'down', 'during',
  'each', 'explain', 'few', 'focus', 'for', 'from', 'further', 'give', 'had', 'has', 'have', 'having', 'her', 'here',
  'hers', 'him', 'his', 'how', 'include', 'into', 'its', 'itself', 'just', 'like', 'make', 'more', 'most', 'much',
  'must', 'need', 'not', 'now', 'off', 'once', 'only', 'other', 'our', 'ours', 'out', 'over', 'own', 'please', 'same',
  'she', 'should', 'some', 'such', 'than', 'that', 'the', 'their', 'theirs', 'them', 'then', 'there', 'these', 'they',
  'this', 'those', 'through', 'too', 'under', 'until', 'very', 'want', 'was', 'were', 'what', 'when', 'where', 'which',
  'while', 'who', 'whom', 'why', 'will', 'with', 'would', 'write', 'you', 'your', 'yours', 'using', 'use', 'from',
  'document', 'documents', 'summary', 'notes', 'slide', 'slides', 'deck', 'module', 'text', 'material', 'content',
  'brief', 'short', 'simple', 'clearly', 'based', 'main', 'key', 'important', 'help',
]);

/** Very light English stemmer, good enough for matching related words. */
function stem(word: string): string {
  let w = word;
  if (w.length > 4 && w.endsWith('ies')) return `${w.slice(0, -3)}y`;
  if (w.length > 5 && w.endsWith('ing')) w = w.slice(0, -3);
  else if (w.length > 4 && w.endsWith('ed')) w = w.slice(0, -2);
  else if (w.length > 4 && /(s|x|z|ch|sh)es$/.test(w)) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) w = w.slice(0, -1);
  return w;
}

function tokenize(text: string): string[] {
  const words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const out: string[] = [];
  for (const word of words) {
    if (word.length < 3 || STOP_WORDS.has(word) || /^\d+$/.test(word)) continue;
    out.push(stem(word));
  }
  return out;
}

interface Chunk {
  index: number;
  text: string;
}

/** Split a module into parts of about CHUNK_CHARS characters, keeping paragraphs together. */
export function splitChunks(text: string, target = CHUNK_CHARS): Chunk[] {
  const clean = text.replace(/\r\n?/g, '\n').trim();
  if (!clean) return [];
  const paragraphs = clean
    .split(/\n{2,}/)
    .map((para) => para.trim())
    .filter(Boolean);
  const chunks: Chunk[] = [];
  let buffer = '';
  const flush = () => {
    if (buffer.trim()) {
      chunks.push({ index: chunks.length, text: buffer.trim() });
      buffer = '';
    }
  };
  for (const para of paragraphs) {
    if (para.length > target) {
      flush();
      let rest = para;
      while (rest.length > target) {
        let cut = rest.lastIndexOf('\n', target);
        if (cut < target * 0.5) cut = rest.lastIndexOf('. ', target);
        if (cut < target * 0.5) cut = rest.lastIndexOf(' ', target);
        if (cut < target * 0.5) cut = target;
        chunks.push({ index: chunks.length, text: rest.slice(0, cut + 1).trim() });
        rest = rest.slice(cut + 1).trimStart();
      }
      if (rest.trim()) chunks.push({ index: chunks.length, text: rest.trim() });
      continue;
    }
    if (buffer && buffer.length + para.length + 2 > target) flush();
    buffer = buffer ? `${buffer}\n\n${para}` : para;
  }
  flush();
  return chunks;
}

function assemble(chunks: Chunk[], picked: number[], total: number, matched: boolean): RetrievedSource {
  const chosen = new Set(picked);
  const text = chunks
    .filter((chunk) => chosen.has(chunk.index))
    .map((chunk) => chunk.text)
    .join('\n\n');
  return { text, used: chosen.size, total, sentChars: text.length, matched };
}

/**
 * Pick the parts of a module that best match the focus, up to the budget.
 * If the whole module fits, it is sent as is.
 */
export function retrieveSource(sourceText: string, options: RetrieveOptions): RetrievedSource {
  const clean = sourceText.replace(/\r\n?/g, '\n').trim();
  const chunks = splitChunks(clean);
  const total = chunks.length;
  if (!clean) return { text: '', used: 0, total: 0, sentChars: 0, matched: false };
  if (clean.length <= options.budget || total <= 1) {
    return { text: clean, used: total, total, sentChars: clean.length, matched: false };
  }

  const budget = Math.max(500, options.budget);
  const docs = chunks.map((chunk) => tokenize(chunk.text));
  const totalTerms = docs.reduce((sum, terms) => sum + terms.length, 0);
  const avgLen = totalTerms / total || 1;

  const df = new Map<string, number>();
  docs.forEach((terms) => {
    new Set(terms).forEach((term) => df.set(term, (df.get(term) ?? 0) + 1));
  });

  const queryTerms = Array.from(new Set(tokenize(`${options.query} ${options.title ?? ''}`)));
  const terms = queryTerms.filter((term) => (df.get(term) ?? 0) > 0);

  if (!terms.length) {
    // No focus word appears anywhere in the module. Send the first parts.
    const picked: number[] = [];
    let usedChars = 0;
    for (const chunk of chunks) {
      const size = chunk.text.length + 2;
      if (picked.length && usedChars + size > budget) break;
      picked.push(chunk.index);
      usedChars += size;
    }
    return assemble(chunks, picked, total, false);
  }

  const k1 = 1.2;
  const b = 0.75;
  const ranked = docs
    .map((docTerms, index) => {
      const counts = new Map<string, number>();
      docTerms.forEach((term) => counts.set(term, (counts.get(term) ?? 0) + 1));
      const len = docTerms.length || 1;
      let score = 0;
      let matchedTerms = 0;
      for (const term of terms) {
        const tf = counts.get(term) ?? 0;
        if (!tf) continue;
        matchedTerms += 1;
        const idf = Math.log(1 + total / (1 + (df.get(term) ?? 0)));
        const denom = tf + k1 * (1 - b + b * (len / avgLen));
        score += idf * ((tf * (k1 + 1)) / denom);
      }
      // Parts that cover more different focus words rank higher.
      score *= 1 + matchedTerms / terms.length;
      return { index, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b2) => b2.score - a.score || a.index - b2.index);

  const picked: number[] = [];
  let usedChars = 0;
  for (const item of ranked) {
    const size = chunks[item.index].text.length + 2;
    if (usedChars + size > budget) continue;
    picked.push(item.index);
    usedChars += size;
    if (usedChars >= budget * 0.98) break;
  }
  if (!picked.length && chunks.length) picked.push(0);
  picked.sort((a, b2) => a - b2);
  return assemble(chunks, picked, total, true);
}

/** Turn a slide deck into plain text, so it can be used as a module. */
export function deckToText(deck: { title: string; slides: { title: string; subtitle: string; body: string; rightBody: string; stat: string; notes: string }[] }): string {
  const blocks: string[] = [];
  if (deck.title.trim()) blocks.push(deck.title.trim());
  deck.slides.forEach((slide, index) => {
    const lines = [
      slide.title,
      slide.subtitle,
      slide.body,
      slide.rightBody,
      slide.stat ? `Key number: ${slide.stat}` : '',
      slide.notes ? `Speaker notes: ${slide.notes}` : '',
    ]
      .map((line) => (line ?? '').trim())
      .filter(Boolean);
    if (lines.length) blocks.push(`Slide ${index + 1}: ${lines.join('\n')}`);
  });
  return blocks.join('\n\n');
}
