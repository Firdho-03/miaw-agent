import { useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ClipboardPaste,
  Download,
  FileText,
  Info,
  Quote,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { AskAiModal } from '../components/AskAi';
import { AssignmentLinks } from '../components/AssignmentLinks';
import { Field, Modal, PageHeader } from '../components/ui';
import { effectiveCourseForTask } from '../lib/assignments';
import { autoDocFormatFor, resolveConverterSettings, resolveDocFormat, resolveReaderSettings } from '../lib/config';
import {
  ACCEPT_ATTR,
  READER_SAMPLE,
  convertToBlob,
  downloadBlob,
  extractFile,
  kindLabel as inputKindLabel,
  outputFormatLabel,
  type ExtractedDocument,
} from '../lib/files';
import { countWords, markdownToPlainText, readingMinutes } from '../lib/markdown';
import { useRouter } from '../lib/router';
import { useApp } from '../lib/store';
import { buildQuoteMarkdown, formatCitation, type CitationInput } from '../lib/study';
import type { OutputFormat, Reading } from '../types';
import { clamp, cx, formatBytes, formatRelativeTime, pluralize } from '../lib/utils';

interface FormatOption {
  value: OutputFormat;
  label: string;
  ext: string;
  note: string;
}

const FORMAT_OPTIONS: FormatOption[] = [
  { value: 'docx', label: 'Word document', ext: '.docx', note: 'Editable and formatted' },
  { value: 'pdf', label: 'PDF', ext: '.pdf', note: 'Print-ready pages' },
  { value: 'md', label: 'Markdown', ext: '.md', note: 'Headings and lists kept' },
  { value: 'html', label: 'Web page', ext: '.html', note: 'Styled, opens in a browser' },
  { value: 'txt', label: 'Plain text', ext: '.txt', note: 'Simple and universal' },
];

function readingDisplayText(reading: Reading): string {
  if (reading.kind === 'pdf' || reading.kind === 'txt') return reading.text;
  return markdownToPlainText(reading.text) || reading.text;
}

function extractedFromReading(reading: Reading): ExtractedDocument {
  return {
    text: reading.text,
    displayText: readingDisplayText(reading),
    rawText: reading.text,
    kind: reading.kind,
    pages: reading.pages,
    fileName: reading.fileName,
    size: reading.size,
    title: reading.title,
  };
}

function readSelectedQuote(article: HTMLElement | null): string {
  if (!article) return '';
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return '';
  const range = selection.getRangeAt(0);
  if (!article.contains(range.commonAncestorContainer)) return '';
  return selection
    .toString()
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, 2000);
}

export function Reader() {
  const {
    config,
    docs,
    decks,
    tasks,
    readings,
    addImportedDoc,
    updateDoc,
    addReading,
    updateReading,
    deleteReading,
    notify,
  } = useApp();
  const { navigate, query } = useRouter();
  const readerDefaults = resolveReaderSettings(config);
  const converterDefaults = resolveConverterSettings(config);
  const taskParam = query.get('task');
  const readingParam = query.get('reading');
  const activeTask = tasks.find((task) => task.id === taskParam) ?? null;
  const activeCourse = activeTask ? effectiveCourseForTask(activeTask, docs, decks, readings) : '';

  const [extracted, setExtracted] = useState<ExtractedDocument | null>(null);
  const [readingId, setReadingId] = useState<string | null>(null);
  const [pasteMode, setPasteMode] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [search, setSearch] = useState('');
  const [fontSize, setFontSize] = useState<number>(readerDefaults.fontSize);
  const [outputFormat, setOutputFormat] = useState<OutputFormat>(converterDefaults.format);
  const [converting, setConverting] = useState(false);
  const [lastConverted, setLastConverted] = useState<string | null>(null);
  const [selectedQuote, setSelectedQuote] = useState('');
  const [quoteOpen, setQuoteOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [quoteDraft, setQuoteDraft] = useState('');
  const [quoteDocId, setQuoteDocId] = useState('');
  const [quoteCitation, setQuoteCitation] = useState<CitationInput>({
    authors: '',
    year: '',
    title: '',
    source: '',
    url: '',
  });
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const readerTextRef = useRef<HTMLElement>(null);

  const words = extracted ? countWords(extracted.displayText) : 0;
  const minutes = readingMinutes(words);
  const currentReading = readings.find((reading) => reading.id === readingId) ?? null;
  const sortedReadings = useMemo(
    () => [...readings].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [readings],
  );

  const searchResult = useMemo(() => {
    if (!extracted || !search.trim()) return { nodes: (extracted?.displayText ?? '') as ReactNode, count: 0 };
    const query = search.trim();
    const lowerText = extracted.displayText.toLowerCase();
    const lowerQuery = query.toLowerCase();
    const nodes: ReactNode[] = [];
    let cursor = 0;
    let count = 0;
    let index = lowerText.indexOf(lowerQuery, cursor);
    while (index !== -1 && count < 400) {
      if (index > cursor) nodes.push(extracted.displayText.slice(cursor, index));
      nodes.push(
        <mark key={`${index}-${count}`} className="reader-mark">
          {extracted.displayText.slice(index, index + query.length)}
        </mark>,
      );
      cursor = index + query.length;
      count++;
      index = lowerText.indexOf(lowerQuery, cursor);
    }
    nodes.push(extracted.displayText.slice(cursor));
    return { nodes, count };
  }, [extracted, search]);

  useEffect(() => {
    if (!extracted) return;
    const onSelectionChange = () => {
      const quote = readSelectedQuote(readerTextRef.current);
      if (quote) setSelectedQuote(quote);
    };
    document.addEventListener('selectionchange', onSelectionChange);
    return () => document.removeEventListener('selectionchange', onSelectionChange);
  }, [extracted]);

  useEffect(() => {
    if (!readingParam) return;
    const reading = readings.find((item) => item.id === readingParam);
    if (!reading || readingId === reading.id) return;
    setExtracted(extractedFromReading(reading));
    setReadingId(reading.id);
    setError(null);
    setSearch('');
    setLastConverted(null);
    setSelectedQuote('');
    setQuoteOpen(false);
  }, [readingParam, readings, readingId]);

  const readingUrl = (id: string) => `/reader?reading=${id}${activeTask ? `&task=${activeTask.id}` : ''}`;

  const resetReadingView = () => {
    setError(null);
    setSearch('');
    setLastConverted(null);
    setSelectedQuote('');
    setQuoteOpen(false);
    setOutputFormat(converterDefaults.format);
  };

  const saveReading = (result: ExtractedDocument): { reading: Reading; isNew: boolean } => {
    const existing = readings.find(
      (item) => item.fileName === result.fileName && item.title === result.title && item.text === result.text,
    );
    if (existing) {
      const patch: Partial<Reading> = {};
      if (activeTask && !existing.taskIds.includes(activeTask.id)) {
        patch.taskIds = [...existing.taskIds, activeTask.id];
      }
      if (activeCourse && !existing.course.trim()) patch.course = activeCourse;
      if (Object.keys(patch).length) updateReading(existing.id, patch);
      return { reading: { ...existing, ...patch }, isNew: false };
    }
    const reading = addReading({
      title: result.title,
      fileName: result.fileName,
      kind: result.kind,
      size: result.size,
      pages: result.pages,
      text: result.text,
      course: activeCourse,
      taskIds: activeTask ? [activeTask.id] : [],
    });
    return { reading, isNew: true };
  };

  const openReading = (reading: Reading) => {
    resetReadingView();
    setExtracted(extractedFromReading(reading));
    setReadingId(reading.id);
    navigate(readingUrl(reading.id));
  };

  const askAiAboutReading = (reading: Reading) => {
    openReading(reading);
    setAiOpen(true);
  };

  const resetFile = () => {
    setExtracted(null);
    setReadingId(null);
    setError(null);
    setSearch('');
    setLastConverted(null);
    setPasteMode(false);
    setPasteText('');
    setSelectedQuote('');
    setQuoteOpen(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (readingParam) navigate(`/reader${activeTask ? `?task=${activeTask.id}` : ''}`, { replace: true });
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setLoading(true);
    setError(null);
    try {
      const result = await extractFile(file);
      const { reading, isNew } = saveReading(result);
      resetReadingView();
      setExtracted(result);
      setReadingId(reading.id);
      navigate(readingUrl(reading.id), { replace: true });
      notify(isNew ? (activeTask ? 'Reading saved and linked to this assignment.' : 'Reading saved to your library.') : 'Reading is already in your library.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'MIAW agent could not read that file.');
      setExtracted(null);
      setReadingId(null);
    } finally {
      setLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragOver(false);
    const file = event.dataTransfer.files?.[0];
    if (file) void handleFile(file);
  };

  const handlePasteSubmit = () => {
    const text = pasteText.trim();
    if (!text) {
      setError('Paste some text first, then choose “Read this text”.');
      return;
    }
    setError(null);
    const result: ExtractedDocument = {
      text,
      displayText: text,
      rawText: text,
      kind: 'txt',
      fileName: 'Pasted notes',
      size: new Blob([text]).size,
      title: 'Pasted notes',
    };
    const { reading, isNew } = saveReading(result);
    resetReadingView();
    setExtracted(result);
    setReadingId(reading.id);
    navigate(readingUrl(reading.id), { replace: true });
    notify(isNew ? (activeTask ? 'Reading saved and linked to this assignment.' : 'Reading saved to your library.') : 'Reading is already in your library.');
  };

  const loadSample = () => {
    setError(null);
    const result: ExtractedDocument = {
      text: READER_SAMPLE,
      displayText: markdownToPlainText(READER_SAMPLE),
      rawText: READER_SAMPLE,
      kind: 'md',
      fileName: 'reading-smart.md',
      size: new Blob([READER_SAMPLE]).size,
      title: 'Reading smart: a quick handout',
    };
    const { reading, isNew } = saveReading(result);
    resetReadingView();
    setExtracted(result);
    setReadingId(reading.id);
    navigate(readingUrl(reading.id), { replace: true });
    notify(isNew ? (activeTask ? 'Sample saved and linked to this assignment.' : 'Sample saved to your library.') : 'Sample is already in your library.');
  };

  const handleConvert = async () => {
    if (!extracted) return;
    setConverting(true);
    try {
      await new Promise((resolve) => window.setTimeout(resolve, 30));
      const result = await convertToBlob({
        text: extracted.text,
        title: extracted.title,
        format: outputFormat,
        pageSize: converterDefaults.pageSize,
        pageNumbers: converterDefaults.pageNumbers,
      });
      downloadBlob(result.blob, result.filename);
      setLastConverted(result.filename);
      notify(`Converted to ${result.filename}. Check your downloads.`);
    } catch (err) {
      console.error(err);
      notify('Conversion failed. Please try again.', 'error');
    } finally {
      setConverting(false);
    }
  };

  const openInDocuments = () => {
    if (!extracted) return;
    const taskIds = currentReading?.taskIds.length ? currentReading.taskIds : activeTask ? [activeTask.id] : [];
    const course = currentReading?.course || activeCourse;
    const doc = addImportedDoc(extracted.title, extracted.text, autoDocFormatFor('blank'), { course, taskIds });
    notify(
      activeTask
        ? 'File opened as a new document and linked to this assignment. Edit it, format it, or export it again.'
        : 'File opened as a new document. Edit it, format it, or export it again.',
    );
    navigate(`/documents/${doc.id}${activeTask ? `?task=${activeTask.id}` : ''}`);
  };

  const openQuoteModal = () => {
    if (!extracted) return;
    const liveQuote = readSelectedQuote(readerTextRef.current);
    setQuoteDraft(liveQuote || selectedQuote);
    setQuoteCitation({
      authors: '',
      year: '',
      title: extracted.title,
      source: extracted.fileName,
      url: '',
    });
    const linkedDocId = activeTask ? docs.find((doc) => doc.taskIds?.includes(activeTask.id))?.id : undefined;
    setQuoteDocId((current) => linkedDocId ?? (docs.some((doc) => doc.id === current) ? current : docs[0]?.id ?? ''));
    setQuoteError(null);
    setQuoteOpen(true);
  };

  const quoteTargetDoc = docs.find((doc) => doc.id === quoteDocId) ?? null;
  const quoteStyle = quoteTargetDoc ? resolveDocFormat(quoteTargetDoc, config).citationStyle : 'APA';
  const quoteCitationText = formatCitation(quoteCitation, quoteStyle);

  const insertQuote = () => {
    const quote = quoteDraft.trim();
    if (!quote) {
      setQuoteError('Choose or type a quote first.');
      return;
    }
    const target = docs.find((doc) => doc.id === quoteDocId);
    if (!target) {
      setQuoteError('Choose a document for this quote.');
      return;
    }
    const style = resolveDocFormat(target, config).citationStyle;
    const citation = formatCitation(quoteCitation, style);
    const block = buildQuoteMarkdown(quote, citation);
    const base = target.content.trimEnd();
    updateDoc(target.id, { content: `${base}${base ? '\n\n' : ''}${block}\n` });
    setQuoteOpen(false);
    setQuoteDraft('');
    setQuoteError(null);
    setSelectedQuote('');
    window.getSelection()?.removeAllRanges();
    notify(`Quote added to “${target.title || 'Untitled document'}” using ${style} style.`);
  };

  const readingFont =
    readerDefaults.font === 'serif'
      ? "'Fraunces Variable', Georgia, 'Times New Roman', serif"
      : "'DM Sans Variable', 'DM Sans', sans-serif";

  return (
    <div className="page-enter reader-page">
      {activeTask && (
        <div className="assignment-topbar reader-topbar">
          <button type="button" className="back-btn" onClick={() => navigate(`/assignments/${activeTask.id}`)}>
            <ArrowLeft size={16} />
            Back to assignment
          </button>
          <span className="pill pill-accent">{activeTask.title}</span>
        </div>
      )}
      <PageHeader
        eyebrow="Reader & converter"
        title="Read anything. Turn it into anything."
        subtitle="Open a PDF, Word file, text file, Markdown, or CSV. Read it comfortably, search inside it, then convert it to Word, PDF, Markdown, HTML, or plain text."
        actions={
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept={ACCEPT_ATTR}
              className="visually-hidden"
              onChange={(event) => void handleFile(event.target.files?.[0])}
            />
            {extracted ? (
              <>
                <button type="button" className="btn btn-secondary" onClick={() => setAiOpen(true)}>
                  <Sparkles size={17} />
                  Ask AI
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => fileInputRef.current?.click()} disabled={loading}>
                  <Upload size={17} />
                  Replace file
                </button>
                <button type="button" className="btn btn-ghost" onClick={resetFile}>
                  <X size={17} />
                  Close file
                </button>
              </>
            ) : (
              <>
                <button type="button" className="btn btn-secondary" onClick={loadSample}>
                  <Sparkles size={17} />
                  Try a sample
                </button>
                <button type="button" className="btn btn-accent" onClick={() => fileInputRef.current?.click()} disabled={loading}>
                  <Upload size={17} />
                  {loading ? 'Reading…' : 'Choose file'}
                </button>
              </>
            )}
          </>
        }
      />

      {!extracted ? (
        <>
          {sortedReadings.length > 0 && (
            <section className="card reader-library" aria-labelledby="saved-readings-heading">
              <div className="section-head">
                <div>
                  <div className="eyebrow">Saved on this device</div>
                  <h2 id="saved-readings-heading" className="section-title">
                    Saved readings
                  </h2>
                </div>
                <span className="pill pill-soft">
                  {sortedReadings.length} {pluralize(sortedReadings.length, 'reading')}
                </span>
              </div>
              <ul className="reader-library-list">
                {sortedReadings.map((reading) => (
                  <li key={reading.id} className="reader-library-row">
                    <button type="button" className="reader-library-main" onClick={() => openReading(reading)}>
                      <span className="assignment-item-icon">
                        <BookOpen size={17} />
                      </span>
                      <span className="assignment-item-copy">
                        <strong>{reading.title || 'Untitled reading'}</strong>
                        <span>
                          Saved reading · {reading.kind.toUpperCase()} · {reading.course || 'No course'} ·{' '}
                          {formatRelativeTime(reading.updatedAt)}
                        </span>
                      </span>
                      <ArrowRight size={15} className="assignment-item-arrow" />
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm reader-library-ai"
                      aria-label={`Ask AI about ${reading.title || 'this reading'}`}
                      onClick={() => askAiAboutReading(reading)}
                    >
                      <Sparkles size={14} />
                      Ask AI
                    </button>
                    <button
                      type="button"
                      className="icon-btn icon-btn-danger"
                      aria-label={`Remove ${reading.title || 'reading'} from library`}
                      onClick={() => deleteReading(reading.id)}
                    >
                      <Trash2 size={16} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <div className="reader-empty-grid">
          <section className="card upload-card">
            <div
              className={cx('dropzone', dragOver && 'is-over', loading && 'is-loading')}
              onDragOver={(event) => {
                event.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
            >
              <div className="dropzone-art" aria-hidden="true">
                <span className="dropzone-ring" />
                {loading ? <span className="spinner spinner-lg" /> : <Upload size={30} />}
              </div>
              <h2>{loading ? 'Reading your file…' : dragOver ? 'Drop it right here' : 'Drop a file to open it'}</h2>
              <p>
                {loading
                  ? 'MIAW agent is pulling the text out on your device.'
                  : 'or choose a file from your computer. Your file stays on this device.'}
              </p>
              <button type="button" className="btn btn-dark" onClick={() => fileInputRef.current?.click()} disabled={loading}>
                <Upload size={17} />
                Choose a file
              </button>
              <div className="format-chips" aria-label="Supported file types">
                {['PDF', 'DOCX', 'TXT', 'MD', 'CSV'].map((format) => (
                  <span key={format} className="format-chip">
                    {format}
                  </span>
                ))}
              </div>
              <span className="dropzone-limit">Up to 20 MB per file</span>
              {error && (
                <div className="inline-error" role="alert">
                  <Info size={17} />
                  <span>{error}</span>
                </div>
              )}
            </div>

            <div className="reader-feature-row">
              <div className="reader-feature">
                <span className="feature-icon tone-notes">
                  <BookOpen size={18} />
                </span>
                <div>
                  <strong>Read comfortably</strong>
                  <span>Adjust text size and search every page.</span>
                </div>
              </div>
              <div className="reader-feature">
                <span className="feature-icon tone-essay">
                  <Download size={18} />
                </span>
                <div>
                  <strong>Convert cleanly</strong>
                  <span>Export to Word, PDF, Markdown, HTML, or TXT.</span>
                </div>
              </div>
              <div className="reader-feature">
                <span className="feature-icon tone-research">
                  <FileText size={18} />
                </span>
                <div>
                  <strong>Keep editing</strong>
                  <span>Send the text or a quote to Documents for full formatting.</span>
                </div>
              </div>
            </div>
          </section>

          <aside className="card paste-card">
            <div className="paste-head">
              <span className="paste-icon">
                <ClipboardPaste size={20} />
              </span>
              <div>
                <h2 className="card-title">No file handy?</h2>
                <p>Paste an article, handout, or your own notes.</p>
              </div>
            </div>
            {pasteMode ? (
              <>
                <textarea
                  className="paste-textarea"
                  value={pasteText}
                  onChange={(event) => setPasteText(event.target.value)}
                  placeholder="Paste your text here…"
                  aria-label="Paste text to read"
                />
                <div className="paste-actions">
                  <button type="button" className="btn btn-accent btn-block" onClick={handlePasteSubmit}>
                    <BookOpen size={17} />
                    Read this text
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPasteMode(false)}>
                    Cancel
                  </button>
                </div>
              </>
            ) : (
              <button type="button" className="paste-open" onClick={() => setPasteMode(true)}>
                <ClipboardPaste size={18} />
                Paste text instead
                <ArrowRight size={16} />
              </button>
            )}
            {error && pasteMode && (
              <div className="inline-error" role="alert">
                <Info size={17} />
                <span>{error}</span>
              </div>
            )}
            <div className="privacy-note">
              <Info size={16} />
              <p>
                Reading and conversion happen in your browser. MIAW agent does not upload your files to a server.
              </p>
            </div>
          </aside>
          </div>
        </>
      ) : (
        <div className="reader-layout">
          <section className="card reader-card">
            <div className="reader-filebar">
              <div className="reader-file-id">
                <span className="file-badge">
                  <FileText size={20} />
                </span>
                <div>
                  <strong>{extracted.title}</strong>
                  <span>
                    {inputKindLabel(extracted.kind)} · {extracted.fileName} · {formatBytes(extracted.size)}
                    {extracted.pages ? ` · ${extracted.pages} ${pluralize(extracted.pages, 'page')}` : ''}
                  </span>
                </div>
              </div>
              <div className="reader-stat-chips">
                <span className="stat-chip">{words.toLocaleString()} words</span>
                <span className="stat-chip">~{minutes} min read</span>
              </div>
            </div>

            <div className="reader-toolbar">
              <div className="reader-search">
                <Search size={17} aria-hidden="true" />
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search inside this document…"
                  aria-label="Search inside document"
                />
                {search.trim() && (
                  <span className="search-count">
                    {searchResult.count === 0 ? 'No matches' : `${searchResult.count} ${pluralize(searchResult.count, 'match', 'matches')}`}
                  </span>
                )}
              </div>
              <div className="reader-toolbar-actions">
                <button
                  type="button"
                  className={cx('btn btn-sm reader-quote-btn', selectedQuote ? 'btn-accent' : 'btn-secondary')}
                  onClick={openQuoteModal}
                >
                  <Quote size={15} />
                  {selectedQuote ? 'Quote selection' : 'Send quote'}
                </button>
                <div className="reader-text-controls" aria-label="Reading text size">
                  <button
                    type="button"
                    className="text-size-btn"
                    onClick={() => setFontSize((value) => clamp(value - 1, 14, 26))}
                    aria-label="Decrease text size"
                    disabled={fontSize <= 14}
                  >
                    A−
                  </button>
                  <span className="text-size-value">{fontSize}px</span>
                  <button
                    type="button"
                    className="text-size-btn"
                    onClick={() => setFontSize((value) => clamp(value + 1, 14, 26))}
                    aria-label="Increase text size"
                    disabled={fontSize >= 26}
                  >
                    A+
                  </button>
                  {fontSize !== readerDefaults.fontSize && (
                    <button
                      type="button"
                      className="icon-btn"
                      title="Reset to workspace text size"
                      aria-label="Reset text size"
                      onClick={() => setFontSize(readerDefaults.fontSize)}
                    >
                      <RotateCcw size={15} />
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div
              className="reader-scroll"
              onMouseUp={() => {
                const quote = readSelectedQuote(readerTextRef.current);
                if (quote) setSelectedQuote(quote);
              }}
            >
              <article
                ref={readerTextRef}
                className="reader-text"
                style={{ fontSize: `${fontSize}px`, lineHeight: readerDefaults.lineHeight, fontFamily: readingFont }}
              >
                {searchResult.nodes}
              </article>
            </div>
          </section>

          <aside className="reader-side">
            <section className="card convert-card">
              <div className="eyebrow">Export</div>
              <h2 className="card-title">Convert & download</h2>
              <p className="side-desc">Pick a format. Your original file stays untouched.</p>
              <div className="format-options" role="radiogroup" aria-label="Output format">
                {FORMAT_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={outputFormat === option.value}
                    className={cx('format-option', outputFormat === option.value && 'is-active')}
                    onClick={() => setOutputFormat(option.value)}
                  >
                    <span className="radio-dot" aria-hidden="true" />
                    <span className="format-option-copy">
                      <strong>{option.label}</strong>
                      <span>{option.note}</span>
                    </span>
                    <span className="format-ext">{option.ext}</span>
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="btn btn-accent btn-block btn-lg"
                onClick={() => void handleConvert()}
                disabled={converting}
              >
                <Download size={18} />
                {converting ? 'Converting…' : `Convert & download ${outputFormat === 'docx' ? '.docx' : `.${outputFormat}`}`}
              </button>
              {lastConverted && (
                <div className="converted-note">
                  <Sparkles size={15} />
                  Last download: <strong>{lastConverted}</strong>
                </div>
              )}
              <div className="convert-divider">
                <span>or keep working</span>
              </div>
              <button type="button" className="btn btn-secondary btn-block" onClick={openInDocuments}>
                <FileText size={17} />
                Open in Documents
                <ArrowRight size={16} />
              </button>
              <button type="button" className="btn btn-secondary btn-block" onClick={() => setAiOpen(true)}>
                <Sparkles size={17} />
                Ask AI: notes, summary, or slides
              </button>
            </section>

            {currentReading && (
              <section className="card reader-link-card">
                <div className="eyebrow">Saved reading</div>
                <h2 className="card-title">Course &amp; assignments</h2>
                <p className="side-desc">This reading stays in your library on this device.</p>
                <Field label="Course (optional)">
                  <input
                    value={currentReading.course}
                    onChange={(event) => updateReading(currentReading.id, { course: event.target.value })}
                    placeholder="e.g. PSYC 204"
                  />
                </Field>
                <div className="field">
                  <span className="field-label">Linked assignments</span>
                  <AssignmentLinks
                    selected={currentReading.taskIds}
                    onChange={(taskIds) => updateReading(currentReading.id, { taskIds })}
                  />
                  <span className="field-hint">Pick none to link by course code.</span>
                </div>
              </section>
            )}

            <section className="card side-info-card">
              <h3>Workspace settings in use</h3>
              <ul>
                <li>
                  <span>Reading font</span>
                  <strong>{readerDefaults.font === 'serif' ? 'Serif' : 'Sans'} · {readerDefaults.lineHeight} line height</strong>
                </li>
                <li>
                  <span>Export page</span>
                  <strong>{converterDefaults.pageSize}</strong>
                </li>
                <li>
                  <span>Page numbers</span>
                  <strong>{converterDefaults.pageNumbers ? 'Included' : 'Off'}</strong>
                </li>
              </ul>
              <p className="side-info-note">
                Defaults come from Developer controls. Reading text size is adjustable for this session only.
              </p>
              <div className="side-info-current">
                <span>Selected export</span>
                <strong>{outputFormatLabel(outputFormat)}</strong>
              </div>
            </section>
          </aside>
        </div>
      )}

      <Modal
        open={quoteOpen}
        onClose={() => setQuoteOpen(false)}
        title="Send quote to a document"
        description="Add a highlight or quote from this reading to a document. MIAW agent appends it with a citation in the document’s style."
        size="lg"
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setQuoteOpen(false)}>
              Cancel
            </button>
            <button type="button" className="btn btn-accent" onClick={insertQuote} disabled={!docs.length}>
              <Quote size={16} />
              Add to document
            </button>
          </>
        }
      >
        <div className="modal-form">
          <Field label="Quote or highlight" hint="Select text in the reading pane, or type and edit the quote here.">
            <textarea
              rows={4}
              value={quoteDraft}
              onChange={(event) => setQuoteDraft(event.target.value)}
              placeholder="Select text above, or type a quote…"
            />
          </Field>

          {docs.length > 0 ? (
            <Field
              label="Add to document"
              hint={quoteTargetDoc ? `Citation style: ${quoteStyle} · from Page setup` : undefined}
            >
              <select value={quoteDocId} onChange={(event) => setQuoteDocId(event.target.value)}>
                {docs.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.title || 'Untitled document'}
                  </option>
                ))}
              </select>
            </Field>
          ) : (
            <div className="inline-error" role="alert">
              <Info size={17} />
              <span>No documents yet. Create one in Documents, then come back to send this quote.</span>
            </div>
          )}

          <div className="form-grid two">
            <Field label="Author(s)">
              <input
                value={quoteCitation.authors}
                onChange={(event) => setQuoteCitation((prev) => ({ ...prev, authors: event.target.value }))}
                placeholder="e.g. Smith, J."
              />
            </Field>
            <Field label="Year">
              <input
                value={quoteCitation.year}
                onChange={(event) => setQuoteCitation((prev) => ({ ...prev, year: event.target.value }))}
                placeholder="e.g. 2024"
              />
            </Field>
            <Field label="Title">
              <input
                value={quoteCitation.title}
                onChange={(event) => setQuoteCitation((prev) => ({ ...prev, title: event.target.value }))}
              />
            </Field>
            <Field label="Source">
              <input
                value={quoteCitation.source}
                onChange={(event) => setQuoteCitation((prev) => ({ ...prev, source: event.target.value }))}
              />
            </Field>
            <Field label="URL (optional)" className="span-two">
              <input
                value={quoteCitation.url}
                onChange={(event) => setQuoteCitation((prev) => ({ ...prev, url: event.target.value }))}
                placeholder="https://…"
              />
            </Field>
          </div>

          <div className="quote-citation-preview">
            <div className="citation-preview-label">Citation preview · {quoteStyle}</div>
            <p>{quoteCitationText}</p>
          </div>

          {quoteError && (
            <div className="inline-error" role="alert">
              <Info size={17} />
              <span>{quoteError}</span>
            </div>
          )}
        </div>
      </Modal>

      <AskAiModal
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        defaultOutput="document"
        source={
          extracted
            ? {
                text: extracted.text,
                title: extracted.title,
                label: `${extracted.title} · ${extracted.fileName}`,
                course: currentReading?.course || activeCourse,
                taskIds: currentReading?.taskIds.length ? currentReading.taskIds : activeTask ? [activeTask.id] : [],
                taskId: activeTask?.id ?? null,
              }
            : null
        }
      />
    </div>
  );
}
