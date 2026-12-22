import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { BookOpen, Check, FileText, Info, Languages, ListChecks, Maximize2, PenLine, Presentation, RotateCcw, Scissors, Sparkles, Upload } from 'lucide-react';
import { Field, Modal } from './ui';
import {
  AI_OUTPUT_LABELS,
  AiError,
  FOCUS_BUDGET_CHARS,
  MAX_SOURCE_CHARS,
  cleanAiMarkdown,
  generateWithAi,
  getChain,
  isAbortError,
  loadSharedQuota,
  useAiSettings,
  willUseRetrieval,
  type AiOutput,
  type AiProviderId,
  type AiRetrievalInfo,
  type ParsedDeck,
} from '../lib/ai';
import { autoDocFormatFor, resolveSlideSettings } from '../lib/config';
import { ACCEPT_ATTR, extractFile } from '../lib/files';
import { countWords, markdownToHtml } from '../lib/markdown';
import { useRouter } from '../lib/router';
import { deckToText } from '../lib/retrieval';
import { autoPickTheme } from '../lib/slides';
import { useApp } from '../lib/store';
import { cx } from '../lib/utils';

export interface AskAiSource {
  text: string;
  title: string;
  /** Shown in the source card, for example “From Reader”. */
  label?: string;
  course?: string;
  taskIds?: string[];
  taskId?: string | null;
}

interface AskAiModalProps {
  open: boolean;
  onClose: () => void;
  defaultOutput?: AiOutput;
  /** When set, the module is already loaded (Reader file, current document). */
  source?: AskAiSource | null;
}

const OUTPUT_OPTIONS: { id: AiOutput; title: string; desc: string; icon: ComponentType<{ size?: number }> }[] = [
  {
    id: 'document',
    title: 'Study document',
    desc: 'Full notes with headings, key ideas, details, and review questions.',
    icon: FileText,
  },
  {
    id: 'summary',
    title: 'Summary',
    desc: 'A short recap, the key points, key terms, and review questions.',
    icon: ListChecks,
  },
  {
    id: 'slides',
    title: 'Slide deck',
    desc: 'A ready deck with a cover, content slides, and a closing slide.',
    icon: Presentation,
  },
];

const ACTION_OPTIONS: { id: AiOutput; title: string; desc: string; icon: ComponentType<{ size?: number }> }[] = [
  { id: 'rewrite', title: 'Rewrite clearly', desc: 'Same meaning, easier to read.', icon: PenLine },
  { id: 'shorten', title: 'Make shorter', desc: 'About half the length.', icon: Scissors },
  { id: 'expand', title: 'Make longer', desc: 'More detail from the same text.', icon: Maximize2 },
  { id: 'translate', title: 'Translate', desc: 'Into another language.', icon: Languages },
];

const LANGUAGES = [
  'English',
  'Spanish',
  'French',
  'German',
  'Italian',
  'Portuguese',
  'Chinese (Simplified)',
  'Japanese',
  'Korean',
  'Arabic',
  'Hindi',
  'Vietnamese',
  'Thai',
  'Indonesian',
  'Turkish',
  'Russian',
  'Polish',
  'Dutch',
  'Swedish',
];

function autoTitle(base: string, output: AiOutput): string {
  const clean = base.trim();
  if (!clean) return '';
  if (output === 'slides') return clean.slice(0, 120);
  if (output === 'summary') return `${clean} — Summary`.slice(0, 120);
  if (output === 'rewrite') return `${clean} — Rewritten`.slice(0, 120);
  if (output === 'shorten') return `${clean} — Shortened`.slice(0, 120);
  if (output === 'expand') return `${clean} — Expanded`.slice(0, 120);
  if (output === 'translate') return `${clean} — Translation`.slice(0, 120);
  return `${clean} — Study notes`.slice(0, 120);
}

function fallbackDocTitle(output: AiOutput): string {
  if (output === 'summary') return 'AI summary';
  if (output === 'document') return 'AI study notes';
  return `AI ${AI_OUTPUT_LABELS[output].toLowerCase()}`;
}

interface LibraryItem {
  key: string;
  kind: 'Document' | 'Slide deck' | 'Reading';
  title: string;
  text: string;
}

function retrievalNote(info: AiRetrievalInfo): string {
  if (!info.matched) {
    return `No word from your focus was found in the module, so AI read the first ${info.used} of ${info.total} parts.`;
  }
  return `AI searched the module and read the ${info.used} of ${info.total} parts that best match your focus (${info.sentChars.toLocaleString()} of ${info.sourceChars.toLocaleString()} characters).`;
}

interface AiErrorState {
  title: string;
  lines: string[];
}

interface AiPreview {
  output: AiOutput;
  title: string;
  providerName: string;
  model: string;
  usedFallback: boolean;
  /** Cleaned markdown for a document or rework action. */
  content?: string;
  deck?: ParsedDeck;
  /** Set when local retrieval chose the module parts for a Focus. */
  retrieval?: AiRetrievalInfo | null;
}

interface AskAiDraft {
  output: AiOutput;
  sourceText: string;
  sourceTitle: string;
  uploadName: string | null;
  title: string;
  titleTouched: boolean;
  prompt: string;
  language: string;
  /** A result that was shown but not saved yet. */
  preview: AiPreview | null;
}

/** Last module text that failed to run or was not saved. Kept so the student can try again later. */
let lastDraft: AskAiDraft | null = null;

export function AskAiModal({ open, onClose, defaultOutput = 'document', source = null }: AskAiModalProps) {
  const { config, addImportedDoc, addDeck, notify, docs, decks, readings } = useApp();
  const { navigate } = useRouter();
  const [aiSettings] = useAiSettings();

  const [output, setOutput] = useState<AiOutput>(defaultOutput);
  const [sourceText, setSourceText] = useState('');
  const [sourceTitle, setSourceTitle] = useState('');
  const [uploadName, setUploadName] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [titleTouched, setTitleTouched] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [language, setLanguage] = useState('English');
  const [providerId, setProviderId] = useState<'auto' | AiProviderId>('auto');
  const [failedIds, setFailedIds] = useState<AiProviderId[]>([]);
  const [running, setRunning] = useState(false);
  const [attempt, setAttempt] = useState<{ name: string; index: number } | null>(null);
  const [error, setError] = useState<AiErrorState | null>(null);
  const [preview, setPreview] = useState<AiPreview | null>(null);
  const [streamText, setStreamText] = useState('');
  const [confirmCut, setConfirmCut] = useState(false);
  const [modelChoice, setModelChoice] = useState('');
  const [libraryOpen, setLibraryOpen] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const streamRef = useRef<HTMLDivElement | null>(null);

  // Keep the newest part of a streaming reply in view.
  useEffect(() => {
    const node = streamRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [streamText]);

  // Existing documents, decks, and saved readings that Ask AI can use as a module.
  const libraryItems = useMemo<LibraryItem[]>(() => {
    const docItems: LibraryItem[] = docs.map((doc) => ({
      key: `doc:${doc.id}`,
      kind: 'Document',
      title: doc.title || 'Untitled document',
      text: doc.content ?? '',
    }));
    const deckItems: LibraryItem[] = decks.map((deck) => ({
      key: `deck:${deck.id}`,
      kind: 'Slide deck',
      title: deck.title || 'Untitled deck',
      text: deckToText(deck),
    }));
    const readingItems: LibraryItem[] = readings.map((reading) => ({
      key: `reading:${reading.id}`,
      kind: 'Reading',
      title: reading.title || reading.fileName || 'Saved reading',
      text: reading.text ?? '',
    }));
    return [...docItems, ...deckItems, ...readingItems].filter((item) => item.text.trim().length > 0);
  }, [docs, decks, readings]);

  // Reset the form each time the dialog opens. The source is captured once.
  useEffect(() => {
    if (!open) {
      abortRef.current?.abort();
      return;
    }
    const draft = !source ? lastDraft : null;
    const initialText = draft ? draft.sourceText : source?.text ?? '';
    const initialTitle = draft ? draft.sourceTitle : source?.title ?? '';
    const initialOutput = draft ? draft.output : defaultOutput;
    setOutput(initialOutput);
    setSourceText(initialText);
    setSourceTitle(initialTitle);
    setUploadName(draft ? draft.uploadName : null);
    setUploading(false);
    setUploadError(null);
    setTitle(draft ? draft.title : autoTitle(initialTitle, initialOutput));
    setTitleTouched(draft ? draft.titleTouched : false);
    setPrompt(draft ? draft.prompt : '');
    setLanguage(draft ? draft.language : 'English');
    setProviderId('auto');
    setFailedIds([]);
    setRunning(false);
    setAttempt(null);
    setError(null);
    setPreview(draft ? draft.preview : null);
    setStreamText('');
    setConfirmCut(false);
    setModelChoice('');
    setLibraryOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const makeDraft = (next: AiPreview | null): AskAiDraft => ({
    output,
    sourceText,
    sourceTitle,
    uploadName,
    title,
    titleTouched,
    prompt,
    language,
    preview: next,
  });

  const chain = getChain(aiSettings);
  const remainingProviders = chain.filter((item) => !failedIds.includes(item.id));
  const hasSource = sourceText.trim().length > 0;
  const sourceChars = sourceText.trim().length;
  const longSource = sourceChars > MAX_SOURCE_CHARS;
  const cutChars = longSource ? sourceChars - MAX_SOURCE_CHARS : 0;
  const canRun = hasSource && chain.length > 0 && !running && !uploading;
  const label = AI_OUTPUT_LABELS[output].toLowerCase();
  const draftedSlides = (streamText.match(/"layout"\s*:/g) ?? []).length;
  const quota = loadSharedQuota();
  const sharedInChain = chain.some((item) => item.keySource === 'shared');
  const retrievalOutput = output === 'document' || output === 'summary' || output === 'slides';
  const retrievalActive = willUseRetrieval(output, sourceText, prompt);
  const chosenProvider = providerId === 'auto' ? null : chain.find((item) => item.id === providerId) ?? null;
  const modelOptions = chosenProvider
    ? Array.from(
        new Set([
          ...chosenProvider.def.presets,
          ...(aiSettings.catalog[chosenProvider.id] ?? []),
          ...(aiSettings.models[chosenProvider.id] ? [aiSettings.models[chosenProvider.id] as string] : []),
        ]),
      ).filter((name) => name !== chosenProvider.model)
    : [];

  const chooseOutput = (next: AiOutput) => {
    setOutput(next);
    setConfirmCut(false);
    if (!titleTouched) setTitle(autoTitle(sourceTitle, next));
    setError(null);
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setUploadError(null);
    try {
      const extracted = await extractFile(file);
      setSourceText(extracted.text);
      setSourceTitle(extracted.title);
      setUploadName(extracted.fileName);
      lastDraft = null;
      if (!titleTouched) setTitle(autoTitle(extracted.title, output));
      setError(null);
      setConfirmCut(false);
      setModelChoice('');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'MIAW agent could not read that file.');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const clearSource = () => {
    lastDraft = null;
    setSourceText('');
    setSourceTitle('');
    setUploadName(null);
    setUploadError(null);
    setConfirmCut(false);
    setLibraryOpen(false);
    if (!titleTouched) setTitle(autoTitle('', output));
  };

  const pickLibrary = (item: LibraryItem) => {
    lastDraft = null;
    setSourceText(item.text);
    setSourceTitle(item.title);
    setUploadName(null);
    setUploadError(null);
    setLibraryOpen(false);
    setConfirmCut(false);
    setModelChoice('');
    setError(null);
    if (!titleTouched) setTitle(autoTitle(item.title, output));
  };

  const requestClose = () => {
    if (running) {
      abortRef.current?.abort();
      // Keep the pasted module so the student can try again later.
      if (!source) lastDraft = makeDraft(null);
    }
    onClose();
  };

  const run = async (only?: AiProviderId[]) => {
    const text = sourceText.trim();
    if (!text || !chain.length || running) return;
    const controller = new AbortController();
    abortRef.current = controller;
    const previousFailed = only ? failedIds : [];
    setRunning(true);
    setConfirmCut(false);
    setError(null);
    setAttempt(null);
    setPreview(null);
    setFailedIds([]);
    setStreamText('');

    try {
      const baseTitle = sourceTitle.trim();
      const requestedTitle = (title.trim() || autoTitle(baseTitle, output)).slice(0, 120);
      const slideSettings = resolveSlideSettings(config);
      const effectivePrompt =
        output === 'translate'
          ? `Translate the text into ${language.trim() || 'English'}. ${prompt.trim()}`.trim()
          : prompt;
      const result = await generateWithAi(aiSettings, {
        output,
        sourceText: text,
        sourceTitle: baseTitle || 'Uploaded module',
        prompt: effectivePrompt,
        maxSlides: slideSettings.maxSlides,
        onlyProviders: only ?? (providerId !== 'auto' ? [providerId] : undefined),
        modelOverride:
          providerId !== 'auto' && chosenProvider && modelChoice
            ? { providerId: chosenProvider.id, model: modelChoice }
            : undefined,
        signal: controller.signal,
        onAttempt: (item, index) => {
          setAttempt({ name: item.name, index });
          setStreamText('');
        },
        onText: (partial) => setStreamText(partial),
      });

      // Keep the result in the dialog first. The student saves it on purpose.
      const base: Omit<AiPreview, 'content' | 'deck'> = {
        output,
        title: requestedTitle,
        providerName: result.providerName,
        model: result.model,
        usedFallback: result.usedFallback,
        retrieval: result.retrieval,
      };
      const next: AiPreview =
        output === 'slides'
          ? { ...base, deck: result.deck ?? (() => { throw new Error('The AI reply did not include slides.'); })() }
          : { ...base, content: cleanAiMarkdown(result.text) };
      setPreview(next);
      lastDraft = makeDraft(next);
    } catch (err) {
      if (isAbortError(err)) {
        setError(null);
      } else if (err instanceof AiError) {
        lastDraft = makeDraft(null);
        // When nothing was sent (for example, the shared daily limit), do not offer "Try next provider".
        const attemptIds = err.attempts.length
          ? err.attempts.map((item) => item.providerId)
          : chain.map((item) => item.id);
        setFailedIds(Array.from(new Set([...previousFailed, ...attemptIds])));
        setError({
          title: 'AI could not make this file yet.',
          lines: err.attempts.length
            ? err.attempts.map((item) => `${item.providerName}: ${item.message}`)
            : [err.message],
        });
      } else {
        lastDraft = makeDraft(null);
        setError({
          title: 'AI could not finish.',
          lines: [err instanceof Error && err.message ? err.message : 'Please try again.'],
        });
      }
    } finally {
      setRunning(false);
      setAttempt(null);
      setStreamText('');
      if (abortRef.current === controller) abortRef.current = null;
    }
  };

  const savePreview = () => {
    if (!preview) return;
    const course = source?.course ?? '';
    const taskIds = source?.taskIds ?? [];
    const taskSuffix = source?.taskId ? `?task=${source.taskId}` : '';
    const backupNote = preview.usedFallback ? ' as a backup provider' : '';
    const ai = `${preview.providerName} · ${preview.model}`;
    if (preview.output === 'slides' && preview.deck) {
      const slideSettings = resolveSlideSettings(config);
      const deckTitle = (preview.title || preview.deck.title || 'AI slide deck').slice(0, 120);
      const themeId =
        slideSettings.themeId === 'auto'
          ? autoPickTheme(`${deckTitle} ${preview.deck.title} ${sourceText.slice(0, 3000)}`)
          : slideSettings.themeId;
      const deck = addDeck({ title: deckTitle, course, themeId, slides: preview.deck.slides, taskIds, ai });
      lastDraft = null;
      setPreview(null);
      notify(`AI built “${deck.title}” with ${deck.slides.length} slides using ${preview.providerName}${backupNote}.`);
      onClose();
      navigate(`/slides/${deck.id}${taskSuffix}`);
      return;
    }
    if (preview.content === undefined) return;
    const docTitle = (preview.title || fallbackDocTitle(preview.output)).slice(0, 120);
    const doc = addImportedDoc(docTitle, preview.content, autoDocFormatFor('notes'), { kind: 'notes', course, taskIds, ai });
    lastDraft = null;
    setPreview(null);
    notify(`AI wrote “${doc.title}” using ${preview.providerName}${backupNote}.`);
    onClose();
    navigate(`/documents/${doc.id}${taskSuffix}`);
  };

  const discardPreview = () => {
    setPreview(null);
    if (lastDraft) lastDraft = { ...lastDraft, preview: null };
  };

  return (
    <Modal
      open={open}
      onClose={requestClose}
      title="Ask AI"
      description="Let AI make a study document, a summary, or a slide deck from your module, or rewrite, shorten, expand, or translate text. You can edit every word after."
      size="lg"
      footer={
        <>
          <span className="modal-foot-note">
            {confirmCut
              ? 'This module is longer than the AI limit. The extra text will not be sent.'
              : running
                ? 'AI is writing. Cancel stops it and keeps your module text.'
                : preview
                  ? `Made by ${preview.providerName}${preview.usedFallback ? ' as a backup provider' : ''} · not saved yet`
                  : 'Made from your module · every result stays editable'}
          </span>
          {confirmCut ? (
            <>
              <button type="button" className="btn btn-ghost" onClick={() => setConfirmCut(false)}>
                Go back
              </button>
              <button
                type="button"
                className="btn btn-accent"
                onClick={() => {
                  setConfirmCut(false);
                  void run();
                }}
                disabled={!canRun}
              >
                <Sparkles size={17} />
                Send first {MAX_SOURCE_CHARS.toLocaleString()} characters
              </button>
            </>
          ) : preview ? (
            <div className="ai-preview-actions">
              <button type="button" className="btn btn-ghost" onClick={discardPreview} disabled={running}>
                Discard
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => void run()} disabled={running || !hasSource}>
                <RotateCcw size={15} />
                Try again
              </button>
              <button type="button" className="btn btn-accent" onClick={savePreview} disabled={running}>
                <Check size={16} />
                Save {preview.output === 'slides' ? 'deck' : 'document'}
              </button>
            </div>
          ) : (
            <>
              <button type="button" className="btn btn-ghost" onClick={requestClose}>
                {running ? 'Cancel' : 'Close'}
              </button>
              <button
                type="button"
                className="btn btn-accent"
                onClick={() => (longSource && !retrievalActive ? setConfirmCut(true) : void run())}
                disabled={!canRun}
              >
                {running ? <span className="spinner" /> : <Sparkles size={17} />}
                {running ? 'AI is writing…' : `Generate ${label}`}
              </button>
            </>
          )}
        </>
      }
    >
      <div className="modal-form ai-form">
        {preview ? (
          <>
            <div className="ai-preview-head">
              <div>
                <strong>
                  {preview.title ||
                    (preview.output === 'slides'
                      ? preview.deck?.title || 'AI slide deck'
                      : fallbackDocTitle(preview.output))}
                </strong>
                <span>
                  {preview.deck
                    ? `${preview.deck.slides.length} slides`
                    : `${countWords(preview.content ?? '').toLocaleString()} words`}
                  {' · '}made by {preview.providerName}
                  {preview.model ? ` · ${preview.model}` : ''}
                </span>
              </div>
              <span className="pill pill-soft">Preview · not saved yet</span>
            </div>
            {preview.retrieval && (
              <div className="ai-retrieval-note">
                <Sparkles size={15} />
                <span>{retrievalNote(preview.retrieval)}</span>
              </div>
            )}
            {preview.deck ? (
              <ol className="ai-preview-slides">
                {preview.deck.slides.map((slide, index) => (
                  <li key={slide.id || index}>
                    <span className="ai-preview-num">{index + 1}</span>
                    <div>
                      <strong>{slide.title}</strong>
                      {(slide.subtitle || slide.body) && <em>{(slide.subtitle || slide.body).slice(0, 140)}</em>}
                    </div>
                    <span className="ai-preview-layout">{slide.layout.replace(/-/g, ' ')}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <div className="ai-preview-body" dangerouslySetInnerHTML={{ __html: markdownToHtml(preview.content ?? '') }} />
            )}
            <div className="ai-preview-warning" role="note">
              <Info size={15} />
              <span>
                <strong>AI can be wrong.</strong> Check facts, numbers, names, and quotes against your module before you
                use this result.
              </span>
            </div>
            <div className="ai-preview-note">
              <Info size={15} />
              <span>
                <strong>Save</strong> adds it to your library. <strong>Try again</strong> asks AI once more.{' '}
                <strong>Discard</strong> throws it away and keeps your text.
              </span>
            </div>
          </>
        ) : (
          <>
        {source ? (
          <div className="ai-source-card">
            <span className="ai-source-icon">
              <FileText size={18} />
            </span>
            <div className="ai-source-copy">
              <strong>{source.label || source.title || 'Uploaded module'}</strong>
              <span>
                {hasSource
                  ? `${countWords(source.text).toLocaleString()} words loaded for AI`
                  : 'This source has no text yet. Add some text first.'}
              </span>
            </div>
          </div>
        ) : hasSource ? (
          <div className="ai-source-card">
            <span className="ai-source-icon">
              <Check size={18} />
            </span>
            <div className="ai-source-copy">
              <strong>{uploadName || sourceTitle || 'Pasted text'}</strong>
              <span>
                {countWords(sourceText).toLocaleString()} words · {sourceText.trim().length.toLocaleString()} characters
              </span>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={clearSource} disabled={running}>
              Change
            </button>
          </div>
        ) : (
          <div className="ai-source-upload">
            <div className="ai-upload-row">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => fileRef.current?.click()}
                disabled={uploading || running}
              >
                <Upload size={15} />
                {uploading ? 'Reading file…' : 'Upload a module'}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setLibraryOpen((value) => !value)}
                disabled={uploading || running || libraryItems.length === 0}
              >
                <BookOpen size={15} />
                {libraryOpen ? 'Hide library' : libraryItems.length ? 'Pick from my library' : 'Library is empty'}
              </button>
              <span className="ai-upload-hint">PDF, DOCX, TXT, MD, or CSV. Up to 20 MB. Or paste the text below.</span>
              <input
                ref={fileRef}
                type="file"
                accept={ACCEPT_ATTR}
                className="visually-hidden"
                aria-label="Upload a module for AI"
                onChange={(event) => void handleFile(event.target.files?.[0])}
              />
            </div>
            {libraryOpen && (
              <div className="ai-library" role="listbox" aria-label="Pick a module from your library">
                {(['Document', 'Slide deck', 'Reading'] as const).map((kind) => {
                  const items = libraryItems.filter((item) => item.kind === kind);
                  if (!items.length) return null;
                  return (
                    <div key={kind} className="ai-library-group">
                      <span className="ai-library-label">{kind === 'Slide deck' ? 'Slide decks' : `${kind}s`}</span>
                      {items.map((item) => (
                        <button
                          key={item.key}
                          type="button"
                          role="option"
                          aria-selected={false}
                          className="ai-library-item"
                          onClick={() => pickLibrary(item)}
                          disabled={running}
                        >
                          <strong>{item.title}</strong>
                          <span>{countWords(item.text).toLocaleString()} words</span>
                        </button>
                      ))}
                    </div>
                  );
                })}
              </div>
            )}
            <textarea
              className="ai-paste-text"
              rows={5}
              value={sourceText}
              onChange={(event) => {
                lastDraft = null;
                setSourceText(event.target.value);
                setSourceTitle('');
                setUploadName(null);
                setConfirmCut(false);
                if (!titleTouched) setTitle(autoTitle('', output));
              }}
              placeholder="Paste the module text here…"
              aria-label="Module text for AI"
              disabled={running}
            />
            {uploadError && (
              <div className="inline-error" role="alert">
                <Info size={16} />
                <span>{uploadError}</span>
              </div>
            )}
          </div>
        )}

        {retrievalActive ? (
          <div className="ai-retrieval-note" role="status">
            <Sparkles size={15} />
            <span>
              Focus is on, so AI will search this module and send only the parts that match it: up to{' '}
              {FOCUS_BUDGET_CHARS.toLocaleString()} of {sourceChars.toLocaleString()} characters.
            </span>
          </div>
        ) : longSource ? (
          <div className="ai-long-note" role="status">
            <Info size={15} />
            <span>
              This module has {sourceChars.toLocaleString()} characters. AI can read only the first{' '}
              {MAX_SOURCE_CHARS.toLocaleString()}. The last {cutChars.toLocaleString()} characters will not be sent.
              {retrievalOutput ? ' Add a Focus below to send only the parts that match it.' : ''}
            </span>
          </div>
        ) : null}

        <div>
          <div className="field-label">What should AI make?</div>
          <div className="ai-output-grid" role="radiogroup" aria-label="AI output">
            {OUTPUT_OPTIONS.map((option) => {
              const Icon = option.icon;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={output === option.id}
                  className={cx('ai-output-card', output === option.id && 'is-active')}
                  onClick={() => chooseOutput(option.id)}
                  disabled={running}
                >
                  <span className="ai-output-icon">
                    <Icon size={19} />
                  </span>
                  <strong>{option.title}</strong>
                  <span>{option.desc}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="field-label">Or rework this text</div>
          <div className="ai-action-grid" role="radiogroup" aria-label="AI rework actions">
            {ACTION_OPTIONS.map((option) => {
              const Icon = option.icon;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={output === option.id}
                  className={cx('ai-action-card', output === option.id && 'is-active')}
                  onClick={() => chooseOutput(option.id)}
                  disabled={running}
                >
                  <Icon size={16} />
                  <span>
                    <strong>{option.title}</strong>
                    <em>{option.desc}</em>
                  </span>
                </button>
              );
            })}
          </div>
          <span className="ai-action-note">Makes a new document. Your original text stays as it is.</span>
        </div>

        {output === 'translate' && (
          <Field label="Translate to" hint="Pick a language from the list, or type any other language.">
            <input
              list="ai-languages"
              value={language}
              onChange={(event) => setLanguage(event.target.value)}
              placeholder="e.g. Spanish"
              maxLength={40}
              disabled={running}
            />
            <datalist id="ai-languages">
              {LANGUAGES.map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
          </Field>
        )}

        <Field
          label="Title"
          hint={
            title.trim()
              ? 'You can change it later in the editor.'
              : output === 'slides'
                ? 'Leave blank and AI names the deck from the module.'
                : 'Leave blank and MIAW agent names it from the module.'
          }
        >
          <input
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
              setTitleTouched(true);
            }}
            placeholder={
              output === 'slides'
                ? 'e.g. The Science of Better Sleep'
                : output === 'summary'
                  ? 'e.g. PSYC 204 — Summary'
                  : output === 'document'
                    ? 'e.g. PSYC 204 — Study notes'
                    : 'Leave blank to name it from the source'
            }
            maxLength={120}
            disabled={running}
          />
        </Field>

        {chain.length > 0 && (
          <Field
            label="Provider"
            hint={
              providerId === 'auto'
                ? 'Automatic tries each ready provider in order. A busy or failed provider is skipped.'
                : `Only ${chain.find((item) => item.id === providerId)?.name ?? 'this provider'} is used for this request.`
            }
          >
            <select
              value={providerId}
              onChange={(event) => {
                setProviderId(event.target.value as 'auto' | AiProviderId);
                setModelChoice('');
                setConfirmCut(false);
              }}
              disabled={running}
            >
              <option value="auto">Automatic (try in order)</option>
              {chain.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} ({item.keySource === 'own' ? 'your key' : 'shared key'})
                </option>
              ))}
            </select>
          </Field>
        )}

        {chosenProvider && modelOptions.length > 0 && (
          <Field
            label="Model for this request"
            hint="Default uses the model set in Developer controls. Your choice here is not saved."
          >
            <select
              value={modelChoice}
              onChange={(event) => setModelChoice(event.target.value)}
              disabled={running}
            >
              <option value="">Default ({chosenProvider.model})</option>
              {modelOptions.map((name) => (
                <option key={name} value={name}>
                  {name}
                  {name === aiSettings.models[chosenProvider.id] ? ' (set in Developer controls)' : ''}
                </option>
              ))}
            </select>
          </Field>
        )}

        <Field label="Focus (optional)" hint="Example: “Focus on chapter 3 and explain the key experiments.”">
          <textarea
            rows={2}
            value={prompt}
            onChange={(event) => {
              setPrompt(event.target.value);
              setConfirmCut(false);
            }}
            placeholder="What should AI focus on? Leave blank for a full overview."
            disabled={running}
          />
        </Field>

        {running && (
          <div className="ai-run" role="status">
            <span className="spinner" />
            <div>
              <strong>{attempt ? `Asking ${attempt.name}…` : 'Starting AI…'}</strong>
              <span>
                {attempt && attempt.index > 0
                  ? 'The first provider did not answer. Trying the backup provider now.'
                  : 'Large modules can take up to a minute.'}
              </span>
            </div>
          </div>
        )}

        {running &&
          streamText.trim().length > 0 &&
          (output === 'slides' ? (
            <div className="ai-stream-count" role="status">
              <span className="spinner" />
              <span>
                {draftedSlides > 0
                  ? `Slide outline is arriving… ${draftedSlides} slide${draftedSlides === 1 ? '' : 's'} drafted so far.`
                  : 'Slide outline is arriving…'}
              </span>
            </div>
          ) : (
            <div className="ai-stream">
              <div className="ai-stream-head">
                <span className="ai-stream-dot" />
                <span>Reply so far · {countWords(streamText).toLocaleString()} words</span>
              </div>
              <div className="ai-stream-body" ref={streamRef} aria-live="polite">
                {streamText}
              </div>
            </div>
          ))}

        {!running &&
          (chain.length === 0 ? (
            <div className="ai-setup-note" role="status">
              <Info size={17} />
              <div>
                <strong>No AI key is set yet.</strong>
                <span>
                  Add a key in Developer controls → AI assistant. You can use your own key, or the site owner can add shared
                  keys for everyone.
                </span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    onClose();
                    navigate('/settings');
                  }}
                >
                  Open AI settings
                </button>
              </div>
            </div>
          ) : (
            <div className="ai-chain-note">
              <Sparkles size={16} />
              <span>
                Ready: {chain.map((item) => `${item.name} (${item.keySource === 'own' ? 'your key' : 'shared key'})`).join(' → ')}.
                If one is busy or fails, the next one is used.
                {sharedInChain &&
                  ` Shared keys: ${quota.left} of ${quota.limit} requests left today in this browser.`}
              </span>
            </div>
          ))}

        {error && (
          <div className="inline-error ai-error" role="alert">
            <Info size={17} />
            <div>
              <strong>{error.title}</strong>
              <ul>
                {error.lines.map((line, index) => (
                  <li key={index}>{line}</li>
                ))}
              </ul>
              <div className="ai-error-actions">
                {remainingProviders.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => void run(remainingProviders.map((item) => item.id))}
                    disabled={running || !hasSource}
                  >
                    <Sparkles size={14} />
                    Try next provider
                  </button>
                )}
                <span>
                  Your module text is kept. Close the dialog and come back to try again with the same text.
                </span>
              </div>
              <span>Check your keys in Developer controls, or try again.</span>
            </div>
          </div>
        )}

        <div className="ai-privacy">
          <Info size={14} />
          <span>Only when you click Generate, the module text goes to the AI provider. Nothing is sent before that.</span>
        </div>
          </>
        )}
      </div>
    </Modal>
  );
}
