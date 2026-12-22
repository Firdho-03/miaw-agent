import { WORD_LIST } from '../data/wordList';

export type WritingCategory = 'spelling' | 'grammar' | 'clarity';

export interface WritingIssue {
  id: string;
  category: WritingCategory;
  label: string;
  message: string;
  start: number;
  end: number;
  text: string;
  replacement?: string;
}

export interface ReadabilityStats {
  available: boolean;
  words: number;
  sentences: number;
  avgSentenceLength: number;
  fleschScore: number;
  gradeLevel: number;
  label: string;
  longSentences: number;
}

export interface WritingReport {
  issues: WritingIssue[];
  readability: ReadabilityStats;
  counts: Record<WritingCategory | 'total', number>;
}

/* -------------------------------------------------------------------------- */
/*                                 Dictionary                                 */
/* -------------------------------------------------------------------------- */

const DICTIONARY = new Set(WORD_LIST.split(/\s+/).filter(Boolean));
const DICT_WORDS = Array.from(DICTIONARY);
const WORDS_BY_LENGTH = new Map<number, string[]>();
DICT_WORDS.forEach((word) => {
  const bucket = WORDS_BY_LENGTH.get(word.length);
  if (bucket) bucket.push(word);
  else WORDS_BY_LENGTH.set(word.length, [word]);
});

// High-confidence fixes. Other likely typos are matched against the word list
// only when they are one edit away, so names and technical terms stay quiet.
const COMMON_MISSPELLINGS: Record<string, string> = {
  alot: 'a lot',
  aswell: 'as well',
  atleast: 'at least',
  infact: 'in fact',
  incase: 'in case',
  everytime: 'every time',
  eventhough: 'even though',
  thankyou: 'thank you',
  dont: "don't",
  doesnt: "doesn't",
  didnt: "didn't",
  isnt: "isn't",
  arent: "aren't",
  wasnt: "wasn't",
  werent: "weren't",
  hasnt: "hasn't",
  havent: "haven't",
  hadnt: "hadn't",
  wouldnt: "wouldn't",
  couldnt: "couldn't",
  shouldnt: "shouldn't",
  wont: "won't",
  cant: "can't",
  mustnt: "mustn't",
  youre: "you're",
  theyre: "they're",
  youve: "you've",
  theyve: "they've",
  weve: "we've",
  im: "I'm",
  ive: "I've",
  youll: "you'll",
  theyll: "they'll",
  itll: "it'll",
  thats: "that's",
  whats: "what's",
  thier: 'their',
  freind: 'friend',
  freinds: 'friends',
  beleive: 'believe',
  beleived: 'believed',
  recieve: 'receive',
  recieved: 'received',
  recieving: 'receiving',
  seperate: 'separate',
  seperated: 'separated',
  definately: 'definitely',
  definatly: 'definitely',
  occured: 'occurred',
  occuring: 'occurring',
  untill: 'until',
  wich: 'which',
  whcih: 'which',
  becuase: 'because',
  beacuse: 'because',
  becasue: 'because',
  acheive: 'achieve',
  acheived: 'achieved',
  arguement: 'argument',
  enviroment: 'environment',
  enviromental: 'environmental',
  goverment: 'government',
  neccessary: 'necessary',
  necessery: 'necessary',
  accomodate: 'accommodate',
  accomodation: 'accommodation',
  tommorow: 'tomorrow',
  tomorow: 'tomorrow',
  writting: 'writing',
  grammer: 'grammar',
  readibility: 'readability',
  importent: 'important',
  studing: 'studying',
  studnt: 'student',
  studnts: 'students',
  speling: 'spelling',
  teh: 'the',
  adn: 'and',
  taht: 'that',
  recomend: 'recommend',
  recomended: 'recommended',
  concious: 'conscious',
  concensus: 'consensus',
  curiousity: 'curiosity',
  dissapoint: 'disappoint',
  dissapointed: 'disappointed',
  embarass: 'embarrass',
  existance: 'existence',
  independant: 'independent',
  maintainance: 'maintenance',
  managment: 'management',
  occassion: 'occasion',
  persistant: 'persistent',
  priviledge: 'privilege',
  publically: 'publicly',
  reccomend: 'recommend',
  sucess: 'success',
  sucessful: 'successful',
  succesful: 'successful',
  truely: 'truly',
  wierd: 'weird',
  wether: 'whether',
  writen: 'written',
  begining: 'beginning',
  comming: 'coming',
  runing: 'running',
  stoped: 'stopped',
  planing: 'planning',
  studys: 'studies',
  analize: 'analyze',
  paralell: 'parallel',
  noticable: 'noticeable',
};

const CONTRACTIONS = new Set([
  "don't", "doesn't", "didn't", "can't", "couldn't", "won't", "wouldn't", "shouldn't",
  "isn't", "aren't", "wasn't", "weren't", "haven't", "hasn't", "hadn't", "mustn't",
  "needn't", "you're", "they're", "we're", "i'm", "i've", "i'll", "i'd", "it's",
  "that's", "there's", "what's", "who's", "where's", "when's", "why's", "how's",
  "let's", "he's", "she's", "we've", "they've", "you've", "we'll", "they'll",
  "you'll", "he'll", "she'll", "we'd", "they'd", "you'd", "he'd", "she'd",
  "could've", "would've", "should've", "might've", "must've", "y'all",
]);

const editDistanceCache = new Map<string, string | null>();

function editDistanceAtMost(a: string, b: string, max = 2): number {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > max) return max + 1;
  let prev2: number[] = [];
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let value = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        value = Math.min(value, prev2[j - 2] + 1);
      }
      cur[j] = value;
      if (value < rowMin) rowMin = value;
    }
    if (rowMin > max) return max + 1;
    prev2 = prev;
    prev = cur;
  }
  return prev[n];
}

function hasKnownInflection(word: string, depth = 0): boolean {
  if (DICTIONARY.has(word)) return true;
  if (word.length <= 2 || depth >= 2) return false;
  const check = (value: string) => hasKnownInflection(value, depth + 1);
  const checkBase = (base: string) => {
    if (check(base) || check(`${base}e`)) return true;
    if (base.length > 1 && base[base.length - 1] === base[base.length - 2] && check(base.slice(0, -1))) return true;
    if (base.endsWith('i') && check(`${base.slice(0, -1)}y`)) return true;
    return false;
  };

  if (word.startsWith('un') && word.length > 4 && check(word.slice(2))) return true;

  if (word.endsWith('s') && word.length > 3) {
    if (checkBase(word.slice(0, -1))) return true;
    if (word.endsWith('es')) {
      const base = word.slice(0, -2);
      if (check(base) || checkBase(`${base}e`) || check(`${base}e`)) return true;
    }
    if (word.endsWith('ies') && check(`${word.slice(0, -3)}y`)) return true;
  }

  for (const suffix of ['ed', 'ing']) {
    if (!word.endsWith(suffix) || word.length <= suffix.length + 2) continue;
    if (checkBase(word.slice(0, -suffix.length))) return true;
  }

  if (word.endsWith('ly') && word.length > 4) {
    if (check(word.slice(0, -2))) return true;
    if (word.endsWith('ally') && check(word.slice(0, -4))) return true;
    if (word.endsWith('ily') && check(`${word.slice(0, -3)}y`)) return true;
  }

  for (const suffix of ['er', 'est']) {
    if (!word.endsWith(suffix) || word.length <= suffix.length + 2) continue;
    if (checkBase(word.slice(0, -suffix.length))) return true;
  }

  if (word.endsWith('en') && word.length > 4) {
    const base = word.slice(0, -2);
    if (check(base) || check(`${base}e`) || check(word.slice(0, -1))) return true;
  }

  if (word.endsWith('ness') && word.length > 5) {
    if (checkBase(word.slice(0, -4))) return true;
  }
  if (word.endsWith('ment') && word.length > 5) {
    if (checkBase(word.slice(0, -4))) return true;
  }
  if (word.endsWith('ful') && word.length > 4) {
    if (checkBase(word.slice(0, -3))) return true;
  }
  if (word.endsWith('less') && word.length > 5) {
    if (checkBase(word.slice(0, -4))) return true;
  }
  if (word.endsWith('able') && word.length > 5) {
    if (checkBase(word.slice(0, -4))) return true;
  }
  if (word.endsWith('ible') && word.length > 5) {
    if (checkBase(word.slice(0, -4))) return true;
  }
  if (word.endsWith('ous') && word.length > 4) {
    if (checkBase(word.slice(0, -3))) return true;
  }

  return false;
}

function isKnownWord(word: string): boolean {
  if (DICTIONARY.has(word)) return true;
  if (word.length <= 2) return true;
  if (word.includes("'")) {
    if (CONTRACTIONS.has(word)) return true;
    const base = word.replace(/'s$/, '').replace(/'$/, '');
    if (base !== word && hasKnownInflection(base)) return true;
    return false;
  }
  return hasKnownInflection(word);
}

function findSpellingSuggestion(word: string): string | null {
  if (editDistanceCache.has(word)) return editDistanceCache.get(word) ?? null;
  if (word.length < 3) return null;
  const lengths = [word.length, word.length + 1, word.length - 1];
  let suggestion: string | null = null;
  for (const length of lengths) {
    if (length < 2) continue;
    const bucket = WORDS_BY_LENGTH.get(length);
    if (!bucket) continue;
    for (const candidate of bucket) {
      if (editDistanceAtMost(word, candidate) === 1) {
        suggestion = candidate;
        break;
      }
    }
    if (suggestion) break;
  }
  editDistanceCache.set(word, suggestion);
  return suggestion;
}

function matchCase(original: string, replacement: string): string {
  if (!original || !replacement) return replacement;
  const letters = original.replace(/[^A-Za-z]/g, '');
  if (letters.length > 1 && letters === letters.toUpperCase()) return replacement.toUpperCase();
  if (/^\p{Lu}/u.test(original)) {
    return `${replacement[0].toUpperCase()}${replacement.slice(1)}`;
  }
  return replacement;
}

/* -------------------------------------------------------------------------- */
/*                               Markdown masking                             */
/* -------------------------------------------------------------------------- */

/** Replace Markdown syntax with spaces without changing string offsets. */
function maskMarkdown(markdown: string): string {
  const chars = markdown.split('');
  const blank = (start: number, end: number) => {
    for (let i = start; i < end; i++) {
      if (chars[i] !== '\n') chars[i] = ' ';
    }
  };

  for (const match of markdown.matchAll(/```[\s\S]*?```/g)) {
    blank(match.index ?? 0, (match.index ?? 0) + match[0].length);
  }
  for (const match of markdown.matchAll(/`[^`\n]*`/g)) {
    blank(match.index ?? 0, (match.index ?? 0) + match[0].length);
  }
  for (const match of markdown.matchAll(/!?\[[^\]]*\]\([^)\n]*\)/g)) {
    blank(match.index ?? 0, (match.index ?? 0) + match[0].length);
  }
  for (const match of markdown.matchAll(/<[^>\n]+>/g)) {
    blank(match.index ?? 0, (match.index ?? 0) + match[0].length);
  }

  let offset = 0;
  for (const line of markdown.split('\n')) {
    const divider = /^\s*([-*_])(?:\s*\1){2,}\s*$/.test(line);
    const tableSeparator =
      line.includes('|') && /^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(line) && /-{2,}/.test(line);
    if (divider || tableSeparator) {
      blank(offset, offset + line.length);
    } else {
      const prefix = line.match(/^(\s{0,3}#{1,6}\s+|\s*>+\s?|\s*[-*+]\s+|\s*\d+[.)]\s+)/);
      if (prefix) blank(offset, offset + prefix[0].length);
      if (line.trim().startsWith('|')) {
        for (let i = 0; i < line.length; i++) {
          if (line[i] === '|') chars[offset + i] = ' ';
        }
      }
    }
    offset += line.length + 1;
  }

  for (let i = 0; i < markdown.length; i++) {
    const char = markdown[i];
    if (char === '*' || char === '`' || char === '~') {
      chars[i] = ' ';
    } else if (char === '_') {
      const prev = i > 0 ? markdown[i - 1] : '';
      const next = i < markdown.length - 1 ? markdown[i + 1] : '';
      if (!/[A-Za-z0-9]/.test(prev) || !/[A-Za-z0-9]/.test(next)) chars[i] = ' ';
    }
  }

  return chars.join('');
}

const WORD_PATTERN = /[\p{L}][\p{L}'’]*/gu;

function countWordTokens(text: string): number {
  const matches = text.match(WORD_PATTERN);
  return matches ? matches.length : 0;
}

function isSentenceStart(masked: string, index: number): boolean {
  let i = index - 1;
  while (i >= 0 && (masked[i] === ' ' || masked[i] === '\t')) i--;
  if (i < 0) return true;
  return /[.!?\n:]/.test(masked[i]);
}

function countSyllables(word: string): number {
  let clean = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!clean) return 0;
  if (clean.length <= 3) return 1;
  clean = clean.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '');
  clean = clean.replace(/^y/, '');
  const groups = clean.match(/[aeiouy]{1,2}/g);
  return groups ? Math.max(1, groups.length) : 1;
}

interface SentenceRange {
  start: number;
  end: number;
  words: number;
}

function splitSentenceRanges(masked: string): SentenceRange[] {
  const ranges: SentenceRange[] = [];
  const regex = /[^.!?\n]+(?:[.!?]+|$)/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(masked))) {
    const raw = match[0];
    if (!raw.trim()) continue;
    const lead = raw.length - raw.trimStart().length;
    const trail = raw.length - raw.trimEnd().length;
    const start = match.index + lead;
    const end = match.index + raw.length - trail;
    if (end <= start) continue;
    ranges.push({ start, end, words: countWordTokens(masked.slice(start, end)) });
  }
  return ranges;
}

function readabilityLabel(score: number): string {
  if (score >= 70) return 'Easy to read';
  if (score >= 60) return 'Plain English';
  if (score >= 50) return 'Fairly dense';
  if (score >= 30) return 'Dense';
  return 'Very dense';
}

const WORDY_PHRASES: { pattern: RegExp; replacement: string; message: string }[] = [
  { pattern: /\bdue to the fact that\b/gi, replacement: 'because', message: '“because” is shorter and clearer.' },
  { pattern: /\bin order to\b/gi, replacement: 'to', message: '“to” is shorter and clearer.' },
  { pattern: /\bat this point in time\b/gi, replacement: 'now', message: '“now” is shorter and clearer.' },
  { pattern: /\bin the event that\b/gi, replacement: 'if', message: '“if” is shorter and clearer.' },
  { pattern: /\ba large number of\b/gi, replacement: 'many', message: '“many” is shorter and clearer.' },
  { pattern: /\ba small number of\b/gi, replacement: 'a few', message: '“a few” is shorter and clearer.' },
  { pattern: /\b(has|have) the ability to\b/gi, replacement: 'can', message: '“can” is shorter and clearer.' },
  { pattern: /\bin spite of the fact that\b/gi, replacement: 'although', message: '“although” is shorter and clearer.' },
  { pattern: /\bfor the purpose of\b/gi, replacement: 'for', message: '“for” is shorter and clearer.' },
  { pattern: /\bwith regard to\b/gi, replacement: 'about', message: '“about” is shorter and clearer.' },
  { pattern: /\bit is important to note that\b/gi, replacement: 'note that', message: '“note that” is shorter and clearer.' },
];

/* -------------------------------------------------------------------------- */
/*                                  Analysis                                  */
/* -------------------------------------------------------------------------- */

export function analyzeWriting(markdown: string, ignoredWords: string[] = []): WritingReport {
  const issues: WritingIssue[] = [];
  const seen = new Set<string>();
  const ignored = new Set(ignoredWords.map((word) => word.trim().toLowerCase()).filter(Boolean));

  const pushIssue = (
    category: WritingCategory,
    label: string,
    message: string,
    start: number,
    end: number,
    replacement?: string,
  ) => {
    const text = markdown.slice(start, end);
    if (!text.trim() || end <= start) return;
    if (ignored.has(text.trim().toLowerCase())) return;
    const key = `${category}:${start}:${end}`;
    if (seen.has(key)) return;
    seen.add(key);
    issues.push({ id: key, category, label, message, start, end, text, replacement });
  };

  const masked = maskMarkdown(markdown);

  /* -------------------------------- Spelling ------------------------------- */

  WORD_PATTERN.lastIndex = 0;
  let token: RegExpExecArray | null;
  while ((token = WORD_PATTERN.exec(masked))) {
    const raw = token[0];
    const start = token.index;
    const end = start + raw.length;
    if (start > 0 && /\d/.test(masked[start - 1])) continue;
    if (end < masked.length && /\d/.test(masked[end])) continue;

    if (/[^A-Za-z'’]/.test(raw)) continue;
    const lower = raw.toLowerCase().replace(/’/g, "'");
    if (lower === 'i' && raw === 'i') {
      if (markdown.slice(start, start + 4).toLowerCase() !== 'i.e.') {
        pushIssue('grammar', 'Capitalization', 'Capitalize “I” when you talk about yourself.', start, end, 'I');
      }
      continue;
    }
    if (raw.length < 3) continue;

    const direct = COMMON_MISSPELLINGS[lower];
    if (direct) {
      pushIssue('spelling', 'Spelling', `Try “${direct}” instead of “${raw}”.`, start, end, matchCase(raw, direct));
      continue;
    }

    // Skip names, acronyms, and most capitalized words. Common misspellings
    // with a capital letter were already handled above.
    if (/^\p{Lu}/u.test(raw)) continue;
    if (!/[a-z]/i.test(raw)) continue;
    if (lower.includes("'")) continue;
    if (isKnownWord(lower)) continue;

    const suggestion = findSpellingSuggestion(lower);
    if (!suggestion) continue;
    pushIssue(
      'spelling',
      'Spelling',
      `Try “${suggestion}” instead of “${raw}”.`,
      start,
      end,
      matchCase(raw, suggestion),
    );
  }

  /* -------------------------------- Grammar -------------------------------- */

  // Articles: a / an
  for (const match of masked.matchAll(/\ba\s+([a-z][a-z'-]*)/gi)) {
    const word = match[1];
    if (!/^[aeiou]/i.test(word)) continue;
    if (/^(uni|use|user|usual|eu|one|once|ubiq|uk|utop|utensil)/i.test(word)) continue;
    const start = match.index ?? 0;
    const wordStart = start + match[0].lastIndexOf(word);
    const rawWord = markdown.slice(wordStart, wordStart + word.length);
    if (rawWord.length > 1 && rawWord === rawWord.toUpperCase()) continue;
    const article = markdown.slice(start, start + 1);
    pushIssue(
      'grammar',
      'Article',
      `Use “an” before “${word}”.`,
      start,
      start + 1,
      matchCase(article, 'an'),
    );
  }

  for (const match of masked.matchAll(/\ban\s+([a-z][a-z'-]*)/gi)) {
    const word = match[1];
    if (word.length < 2 || /^[aeiou]/i.test(word)) continue;
    if (/^(hour|honest|honor|honour|heir|herb)/i.test(word)) continue;
    const start = match.index ?? 0;
    const wordStart = start + match[0].lastIndexOf(word);
    const rawWord = markdown.slice(wordStart, wordStart + word.length);
    if (rawWord.length > 1 && rawWord === rawWord.toUpperCase()) continue;
    const article = markdown.slice(start, start + 2);
    pushIssue(
      'grammar',
      'Article',
      `Use “a” before “${word}”.`,
      start,
      start + 2,
      matchCase(article, 'a'),
    );
  }

  for (const match of masked.matchAll(/\ba\s+(hour|honest|honor|honour|heir|herb)\b/gi)) {
    const start = match.index ?? 0;
    const article = markdown.slice(start, start + 1);
    pushIssue(
      'grammar',
      'Article',
      `Use “an” before “${match[1]}”.`,
      start,
      start + 1,
      matchCase(article, 'an'),
    );
  }

  // could of / should of / would of
  for (const match of masked.matchAll(/\b(could|should|would|must|might)\s+of\b/gi)) {
    const start = match.index ?? 0;
    const replacement = matchCase(match[0], `${match[1]} have`);
    pushIssue(
      'grammar',
      'Verb form',
      `Use “${match[1]} have” instead of “${match[1]} of”.`,
      start,
      start + match[0].length,
      replacement,
    );
  }

  // its / it's
  for (const match of masked.matchAll(
    /\bits\s+(a|an|the|not|been|going|important|clear|possible|hard|easy|necessary|useful|better|best|likely|unlikely|true|false)\b/gi,
  )) {
    const start = match.index ?? 0;
    pushIssue(
      'grammar',
      'Apostrophe',
      'Use “it’s” (it is or it has) here.',
      start,
      start + 3,
      matchCase(markdown.slice(start, start + 3), "it's"),
    );
  }
  for (const match of masked.matchAll(/\bits\s+time\s+(to|for)\b/gi)) {
    const start = match.index ?? 0;
    pushIssue(
      'grammar',
      'Apostrophe',
      'Use “it’s” (it is or it has) here.',
      start,
      start + 3,
      matchCase(markdown.slice(start, start + 3), "it's"),
    );
  }
  for (const match of masked.matchAll(
    /\bit's\s+(own|purpose|role|effect|impact|value|meaning|importance|size|shape|color|colour|name|goal|aim|result|results|structure|function)\b/gi,
  )) {
    const start = match.index ?? 0;
    pushIssue(
      'grammar',
      'Apostrophe',
      'Use “its” (belonging to it) here.',
      start,
      start + 3,
      matchCase(markdown.slice(start, start + 3), 'its'),
    );
  }

  // their / there / they're
  for (const match of masked.matchAll(/\btheir\s+(is|are|was|were)\b/gi)) {
    const start = match.index ?? 0;
    pushIssue(
      'grammar',
      'Word choice',
      `Use “there ${match[1]}” here.`,
      start,
      start + match[0].length,
      matchCase(match[0], `there ${match[1]}`),
    );
  }
  for (const match of masked.matchAll(
    /\bthere\s+(own|house|home|car|books|book|work|job|ideas|idea|goals|goal|class|classes|teacher|teachers|parents|friends|family|team|lives|life)\b/gi,
  )) {
    const start = match.index ?? 0;
    pushIssue(
      'grammar',
      'Word choice',
      'Use “their” to show who owns something.',
      start,
      start + match[0].length,
      matchCase(match[0], `their ${match[1]}`),
    );
  }
  for (const match of masked.matchAll(/\bthey're\s+own\b/gi)) {
    const start = match.index ?? 0;
    pushIssue(
      'grammar',
      'Word choice',
      'Use “their own” here.',
      start,
      start + match[0].length,
      matchCase(match[0], 'their own'),
    );
  }

  // your / you're
  for (const match of masked.matchAll(/\byour\s+(welcome|going|doing|coming|supposed|not)\b/gi)) {
    const start = match.index ?? 0;
    pushIssue(
      'grammar',
      'Word choice',
      `Use “you’re” (you are) before “${match[1]}”.`,
      start,
      start + match[0].length,
      matchCase(match[0], `you're ${match[1]}`),
    );
  }
  for (const match of masked.matchAll(
    /\byou're\s+(own|house|home|car|books|book|work|job|ideas|idea|goals|goal|class|teacher|name|friend|friends|family|writing|essay|paper|notes)\b/gi,
  )) {
    const start = match.index ?? 0;
    pushIssue(
      'grammar',
      'Word choice',
      'Use “your” to show who owns something.',
      start,
      start + match[0].length,
      matchCase(match[0], `your ${match[1]}`),
    );
  }

  // Possessive pronouns do not take an apostrophe.
  for (const match of masked.matchAll(/\b(their|your|our)'s\b/gi)) {
    const start = match.index ?? 0;
    pushIssue(
      'grammar',
      'Apostrophe',
      `“${match[1]}s” does not need an apostrophe.`,
      start,
      start + match[0].length,
      matchCase(match[0], `${match[1]}s`),
    );
  }

  // Subject-verb agreement.
  const agreementRules: { pattern: RegExp; replace: (match: RegExpExecArray) => string; message: string }[] = [
    { pattern: /\b(he|she|it)\s+don't\b/gi, replace: (m) => `${m[1]} doesn't`, message: 'Use “doesn’t” with he, she, or it.' },
    { pattern: /\b(he|she|it)\s+have\b/gi, replace: (m) => `${m[1]} has`, message: 'Use “has” with he, she, or it.' },
    { pattern: /\b(we|they|you)\s+was\b/gi, replace: (m) => `${m[1]} were`, message: 'Use “were” with we, they, or you.' },
    { pattern: /\bI\s+are\b/g, replace: () => 'I am', message: 'Use “I am”.' },
    { pattern: /\bI\s+is\b/g, replace: () => 'I am', message: 'Use “I am”.' },
    { pattern: /\b(he|she|it)\s+are\b/gi, replace: (m) => `${m[1]} is`, message: 'Use “is” with he, she, or it.' },
    {
      pattern: /\b(students|people|children|teachers|results|findings|participants|researchers|authors|methods)\s+(is|was|has|does)\b/gi,
      replace: (m) => {
        const plural: Record<string, string> = { is: 'are', was: 'were', has: 'have', does: 'do' };
        return `${m[1]} ${plural[m[2].toLowerCase()] ?? m[2]}`;
      },
      message: 'Use a plural verb with a plural subject.',
    },
    {
      pattern: /\bthere\s+(is|was)\s+(many|several|few|two|three|four|five|six|seven|eight|nine|ten|multiple|numerous|both)\b/gi,
      replace: (m) => `there ${m[1].toLowerCase() === 'is' ? 'are' : 'were'} ${m[2]}`,
      message: 'Use “there are” or “there were” with a plural subject.',
    },
  ];

  for (const rule of agreementRules) {
    for (const match of masked.matchAll(rule.pattern)) {
      const start = match.index ?? 0;
      pushIssue(
        'grammar',
        'Agreement',
        rule.message,
        start,
        start + match[0].length,
        matchCase(match[0], rule.replace(match)),
      );
    }
  }

  // Common set phrases.
  const phraseRules: { pattern: RegExp; replacement: string; message: string }[] = [
    { pattern: /\bbetween you and I\b/gi, replacement: 'between you and me', message: 'Use “between you and me”.' },
    {
      pattern: /\bfor all intensive purposes\b/gi,
      replacement: 'for all intents and purposes',
      message: 'The usual phrase is “for all intents and purposes”.',
    },
    {
      pattern: /\bcould care less\b/gi,
      replacement: "couldn't care less",
      message: 'Use “couldn’t care less” to mean you do not care at all.',
    },
    { pattern: /\bon accident\b/gi, replacement: 'by accident', message: 'Use “by accident”.' },
  ];
  for (const rule of phraseRules) {
    for (const match of masked.matchAll(rule.pattern)) {
      const start = match.index ?? 0;
      pushIssue(
        'grammar',
        'Phrase',
        rule.message,
        start,
        start + match[0].length,
        matchCase(match[0], rule.replacement),
      );
    }
  }

  // Repeated words.
  for (const match of masked.matchAll(/\b([A-Za-z][A-Za-z'’]*)\s+\1\b/gi)) {
    const word = match[1];
    if (['had', 'that', 'very', 'no', 'ha', 'blah'].includes(word.toLowerCase())) continue;
    const start = match.index ?? 0;
    pushIssue(
      'grammar',
      'Repeated word',
      `“${word}” appears twice in a row. Remove one.`,
      start,
      start + match[0].length,
      matchCase(match[0], word),
    );
  }

  // Spacing around punctuation.
  for (const match of masked.matchAll(/,([A-Za-z])/g)) {
    const start = match.index ?? 0;
    pushIssue('grammar', 'Spacing', 'Add a space after the comma.', start, start + match[0].length, `, ${match[1]}`);
  }
  for (const match of masked.matchAll(/([;:!?])([A-Za-z])/g)) {
    const start = match.index ?? 0;
    pushIssue(
      'grammar',
      'Spacing',
      'Add a space after the punctuation mark.',
      start,
      start + match[0].length,
      `${match[1]} ${match[2]}`,
    );
  }
  for (const match of masked.matchAll(/([a-z]{2})\.([A-Z][a-z]+)/g)) {
    const start = match.index ?? 0;
    pushIssue('grammar', 'Spacing', 'Add a space after the period.', start, start + match[0].length, `${match[1]}. ${match[2]}`);
  }
  for (const match of masked.matchAll(/[ \t]+([,.;:!?])/g)) {
    const start = match.index ?? 0;
    const punctuation = match[1];
    pushIssue('grammar', 'Spacing', 'Remove the space before the punctuation.', start, start + match[0].length, punctuation);
  }

  /* ------------------------------- Readability ------------------------------ */

  const wordTokens = masked.match(WORD_PATTERN) ?? [];
  const words = wordTokens.length;
  const sentenceRanges = splitSentenceRanges(masked);
  const countedSentences = sentenceRanges.filter((sentence) => sentence.words > 0);
  const sentenceCount = Math.max(1, countedSentences.length);

  for (const sentence of sentenceRanges) {
    if (sentence.words < 30) continue;
    pushIssue(
      'clarity',
      'Long sentence',
      `This sentence has ${sentence.words} words. Try splitting it into two.`,
      sentence.start,
      sentence.end,
    );
  }

  for (const phrase of WORDY_PHRASES) {
    for (const match of masked.matchAll(phrase.pattern)) {
      const start = match.index ?? 0;
      const replacement = matchCase(match[0], phrase.replacement);
      pushIssue(
        'clarity',
        'Wordy phrase',
        `“${match[0].trim()}” is wordy. Try “${replacement}”.`,
        start,
        start + match[0].length,
        replacement,
      );
    }
  }

  const syllables = wordTokens.reduce((total, word) => total + countSyllables(word), 0);
  let readability: ReadabilityStats;
  if (words === 0) {
    readability = {
      available: false,
      words: 0,
      sentences: 0,
      avgSentenceLength: 0,
      fleschScore: 0,
      gradeLevel: 0,
      label: 'Add some text',
      longSentences: 0,
    };
  } else {
    const avgSentenceLength = words / sentenceCount;
    const avgSyllables = syllables / words;
    const score = Math.max(0, Math.min(100, 206.835 - 1.015 * avgSentenceLength - 84.6 * avgSyllables));
    const grade = Math.max(0, 0.39 * avgSentenceLength + 11.8 * avgSyllables - 15.59);
    readability = {
      available: true,
      words,
      sentences: sentenceCount,
      avgSentenceLength: Math.round(avgSentenceLength * 10) / 10,
      fleschScore: Math.round(score),
      gradeLevel: Math.round(grade),
      label: readabilityLabel(score),
      longSentences: sentenceRanges.filter((sentence) => sentence.words >= 30).length,
    };
  }

  const categoryOrder: Record<WritingCategory, number> = { spelling: 0, grammar: 1, clarity: 2 };
  issues.sort((a, b) => a.start - b.start || categoryOrder[a.category] - categoryOrder[b.category]);

  const counts: WritingReport['counts'] = {
    spelling: 0,
    grammar: 0,
    clarity: 0,
    total: issues.length,
  };
  issues.forEach((issue) => {
    counts[issue.category] += 1;
  });

  return { issues: issues.slice(0, 200), readability, counts };
}
