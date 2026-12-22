import { useMemo, useRef, useState, type ComponentType, type CSSProperties } from 'react';
import {
  ArrowLeft,
  BookMarked,
  Bold,
  Check,
  CircleAlert,
  CircleCheck,
  Copy,
  Download,
  Eye,
  EyeOff,
  Heading2,
  Italic,
  LayoutGrid,
  Lightbulb,
  List,
  ListOrdered,
  PenLine,
  Presentation,
  Quote,
  SeparatorHorizontal,
  Sparkles,
  SpellCheck,
  TextSearch,
  Trash2,
  X,
} from 'lucide-react';
import { AskAiModal } from '../components/AskAi';
import { AssignmentLinks } from '../components/AssignmentLinks';
import { Field, NotFound, Segmented, Toggle } from '../components/ui';
import {
  fontCss,
  formatSummary,
  lineSpacingLabel,
  resolveDocFormat,
  resolveSlideSettings,
} from '../lib/config';
import { buildDocPdfBlob, buildDocxBlob, type DocExportMeta } from '../lib/docExport';
import { downloadBlob } from '../lib/files';
import { countMarkdownWords, markdownToHtml, readingMinutes } from '../lib/markdown';
import { useRouter } from '../lib/router';
import { generateOutline } from '../lib/slides';
import { useApp } from '../lib/store';
import { formatCitation, type CitationInput } from '../lib/study';
import { kindLabel } from '../lib/templates';
import type { CitationStyle, DocFont, PageSize, ResolvedDocFormat, Source } from '../types';
import { analyzeWriting, type WritingCategory, type WritingIssue } from '../lib/writingCheck';
import { cx, pluralize, sanitizeFilename, uid } from '../lib/utils';

type EditorTab = 'write' | 'checks' | 'sources' | 'setup';
type ExportKind = 'docx' | 'pdf';

const EMPTY_CITATION: CitationInput = {
  authors: '',
  year: '',
  title: '',
  source: '',
  url: '',
};

const ISSUE_CATEGORIES: WritingCategory[] = ['spelling', 'grammar', 'clarity'];
const ISSUE_META: Record<WritingCategory, { label: string; icon: ComponentType<{ size?: number }> }> = {
  spelling: { label: 'Spelling', icon: SpellCheck },
  grammar: { label: 'Grammar', icon: PenLine },
  clarity: { label: 'Clarity & style', icon: Lightbulb },
};

function issueSnippet(content: string, issue: WritingIssue) {
  const fullText = content.slice(issue.start, issue.end);
  const clipped = fullText.length > 150;
  const shownText = clipped ? `${fullText.slice(0, 147).replace(/\s+\S*$/, '')}…` : fullText;
  const rawBefore = content.slice(Math.max(0, issue.start - 34), issue.start);
  const rawAfter = content.slice(issue.end, Math.min(content.length, issue.end + 44));
  const before = rawBefore.replace(/\s+/g, ' ').replace(/^ /, '');
  const after = rawAfter.replace(/\s+/g, ' ').replace(/ $/, '');
  return {
    before: `${issue.start > 34 ? '…' : ''}${before}`,
    text: shownText,
    after: clipped ? '' : `${after}${issue.end + 44 < content.length ? '…' : ''}`,
  };
}

export function DocEditor({ docId }: { docId: string }) {
  const { docs, tasks, config, addDeck, updateDoc, ignoredWords, ignoreWord, unignoreWord, notify } = useApp();
  const { navigate, query } = useRouter();
  const doc = docs.find((item) => item.id === docId);
  const returnTask = tasks.find((item) => item.id === query.get('task')) ?? null;

  const [tab, setTab] = useState<EditorTab>('write');
  const [exporting, setExporting] = useState<ExportKind | null>(null);
  const [citation, setCitation] = useState<CitationInput>(EMPTY_CITATION);
  const [copied, setCopied] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const previewHtml = useMemo(() => (doc?.content.trim() ? markdownToHtml(doc.content) : ''), [doc?.content]);
  const report = useMemo(() => analyzeWriting(doc?.content ?? '', ignoredWords), [doc?.content, ignoredWords]);

  if (!doc) {
    return <NotFound onBack={() => navigate('/documents')} />;
  }

  const format = resolveDocFormat(doc, config);
  const words = countMarkdownWords(doc.content);
  const minutes = readingMinutes(words);
  const isCustom = doc.format.mode === 'custom';
  const target = doc.wordTarget;
  const goalPercent = target && target > 0 ? Math.min(100, Math.round((words / target) * 100)) : null;
  const previewFormatTags = formatSummary(format);
  const totalIssues = report.counts.total;
  const fixableIssues = report.issues.filter((issue) => Boolean(issue.replacement));
  const issueGroups = ISSUE_CATEGORIES.map((category) => ({
    category,
    ...ISSUE_META[category],
    items: report.issues.filter((issue) => issue.category === category),
  })).filter((group) => group.items.length > 0);
  const docSources = doc.sources ?? [];
  const sourceText = (source: Source) => formatCitation(source, format.citationStyle as CitationStyle);
  const tabNote =
    tab === 'write'
      ? 'Markdown shortcuts work too'
      : tab === 'checks'
        ? 'Spelling, grammar, and readability'
        : tab === 'sources'
          ? 'Saved sources and your reference list'
          : 'Every detail can be auto or custom';

  const pageWidthIn = format.pageSize === 'A4' ? 8.27 : 8.5;
  const pageRatio = format.pageSize === 'A4' ? 1.4142 : 11 / 8.5;
  const paperVars = {
    '--page-width-in': pageWidthIn,
    '--page-width-pt': pageWidthIn * 72,
    '--doc-size': format.fontSize,
    '--doc-leading': format.lineSpacing,
    '--doc-margin': format.margin,
    '--doc-font': fontCss(format.font),
    '--doc-align': format.align,
    '--page-ratio': pageRatio,
  } as CSSProperties;

  const autoCaption =
    config.documents.mode === 'custom'
      ? 'Auto is on. This document follows the workspace preset set in Developer controls.'
      : `Auto is on. MIAW agent is using a smart preset made for “${kindLabel(doc.kind)}”.`;

  const setFormatMode = (mode: 'auto' | 'custom') => {
    if (mode === (isCustom ? 'custom' : 'auto')) return;
    if (mode === 'custom') {
      updateDoc(doc.id, { format: { ...format, mode: 'custom' } });
    } else {
      updateDoc(doc.id, { format: { ...doc.format, mode: 'auto' } });
    }
  };

  const setCustomField = (patch: Partial<ResolvedDocFormat>) => {
    updateDoc(doc.id, { format: { ...doc.format, ...format, ...patch, mode: 'custom' } });
  };

  const applyEdit = (nextContent: string, selectionStart: number, selectionEnd: number) => {
    updateDoc(doc.id, { content: nextContent });
    window.requestAnimationFrame(() => {
      const textarea = textareaRef.current;
      if (!textarea) return;
      textarea.focus();
      textarea.setSelectionRange(selectionStart, selectionEnd);
    });
  };

  const wrapSelection = (before: string, after: string, placeholder: string) => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selected = doc.content.slice(start, end) || placeholder;
    const next = `${doc.content.slice(0, start)}${before}${selected}${after}${doc.content.slice(end)}`;
    applyEdit(next, start + before.length, start + before.length + selected.length);
  };

  const prefixSelection = (prefix: string, placeholder: string) => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const before = doc.content.slice(0, start);
    const after = doc.content.slice(end);
    const selected = doc.content.slice(start, end);

    if (selected.trim()) {
      const block = selected
        .split('\n')
        .map((line) => (line.trim() ? `${prefix}${line}` : line))
        .join('\n');
      applyEdit(`${before}${block}${after}`, start + prefix.length, start + block.length);
      return;
    }

    const needsBreak = before.length === 0 ? '' : before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';
    const insert = `${needsBreak}${prefix}${placeholder}`;
    const next = `${before}${insert}${after}`;
    const selStart = before.length + needsBreak.length + prefix.length;
    applyEdit(next, selStart, before.length + insert.length);
  };

  const insertBlock = (snippet: string) => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const before = doc.content.slice(0, start);
    const after = doc.content.slice(end);
    const needsBreak = before.length === 0 || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';
    const tail = after.startsWith('\n\n') || after.length === 0 ? '' : after.startsWith('\n') ? '\n' : '\n\n';
    const insert = `${needsBreak}${snippet}${tail}`;
    const next = `${before}${insert}${after}`;
    const cursor = before.length + insert.length;
    applyEdit(next, cursor, cursor);
  };

  const applyIssueFix = (issue: WritingIssue) => {
    if (!issue.replacement) return;
    const nextContent = `${doc.content.slice(0, issue.start)}${issue.replacement}${doc.content.slice(issue.end)}`;
    updateDoc(doc.id, { content: nextContent });
  };

  const applyAllSafeFixes = () => {
    const fixes = [...fixableIssues].sort((a, b) => b.start - a.start);
    let nextContent = doc.content;
    let applied = 0;
    let limit = Number.POSITIVE_INFINITY;
    for (const issue of fixes) {
      if (!issue.replacement || issue.end > limit) continue;
      nextContent = `${nextContent.slice(0, issue.start)}${issue.replacement}${nextContent.slice(issue.end)}`;
      limit = issue.start;
      applied += 1;
    }
    if (applied === 0) return;
    updateDoc(doc.id, { content: nextContent });
    notify(`${applied} safe ${pluralize(applied, 'fix')} applied.`);
  };

  const makeSlides = () => {
    if (!doc.content.trim()) {
      notify('Write some text before you make slides.', 'info');
      return;
    }
    const settings = resolveSlideSettings(config);
    const result = generateOutline({
      text: doc.content,
      title: doc.title,
      themeChoice: settings.themeId,
      density: 'auto',
      maxSlides: settings.maxSlides,
      defaultDensity: settings.density,
    });
    const deck = addDeck({
      title: result.title,
      course: doc.course,
      themeId: result.themeId,
      slides: result.slides,
      taskIds: doc.taskIds ?? [],
    });
    notify(`${deck.slides.length} ${pluralize(deck.slides.length, 'slide')} built from this document.`);
    navigate(`/slides/${deck.id}`);
  };

  const addSourceToList = () => {
    if (!citation.authors.trim() && !citation.title.trim()) {
      notify('Add an author or a title for this source first.', 'info');
      return;
    }
    const nextSources: Source[] = [
      ...docSources,
      {
        id: uid('source'),
        authors: citation.authors.trim(),
        year: citation.year.trim(),
        title: citation.title.trim(),
        source: citation.source.trim(),
        url: citation.url.trim(),
      },
    ];
    updateDoc(doc.id, { sources: nextSources });
    setCitation(EMPTY_CITATION);
    notify('Source added to your reference list.');
  };

  const removeSource = (sourceId: string) => {
    updateDoc(doc.id, { sources: docSources.filter((source) => source.id !== sourceId) });
  };

  const insertReferenceList = () => {
    if (docSources.length === 0) return;
    const refs = docSources.map((source) => sourceText(source)).join('\n\n');
    const separator = doc.content.trimEnd().length ? '\n\n' : '';
    const nextContent = `${doc.content.trimEnd()}${separator}## References\n\n${refs}\n`;
    updateDoc(doc.id, { content: nextContent });
    setTab('write');
    notify('Reference list added to the end of your document.');
  };

  const jumpToIssue = (issue: WritingIssue) => {
    setTab('write');
    window.requestAnimationFrame(() => {
      const textarea = textareaRef.current;
      if (!textarea) return;
      textarea.focus();
      textarea.setSelectionRange(issue.start, issue.end);
      const before = doc.content.slice(0, issue.start);
      const lineHeight = Number.parseFloat(window.getComputedStyle(textarea).lineHeight) || 26;
      const line = before.split('\n').length - 1;
      textarea.scrollTop = Math.max(0, line * lineHeight - textarea.clientHeight / 3);
    });
  };

  const handleExport = async (kind: ExportKind) => {
    setExporting(kind);
    try {
      // Let the button show its busy state before the synchronous PDF work begins.
      await new Promise((resolve) => window.setTimeout(resolve, 30));
      const meta: DocExportMeta = {
        title: doc.title,
        author: doc.author,
        course: doc.course,
        instructor: doc.instructor,
        date: doc.date,
        content: doc.content,
      };
      const filename = sanitizeFilename(doc.title || 'document', 'document');
      if (kind === 'docx') {
        const blob = await buildDocxBlob(meta, format);
        downloadBlob(blob, `${filename}.docx`);
      } else {
        const blob = buildDocPdfBlob(meta, format);
        downloadBlob(blob, `${filename}.pdf`);
      }
      notify(`${kind === 'docx' ? 'Word document' : 'PDF'} exported. Check your downloads.`);
    } catch (error) {
      console.error(error);
      notify('Export failed. Please try again.', 'error');
    } finally {
      setExporting(null);
    }
  };

  const citationText = formatCitation(citation, format.citationStyle as CitationStyle);

  const addCitationToDocument = () => {
    const separator = doc.content.trimEnd().length ? '\n\n' : '';
    const nextContent = `${doc.content.trimEnd()}${separator}${citationText}\n`;
    updateDoc(doc.id, { content: nextContent });
    setTab('write');
    notify('Citation added to the end of your document.');
    window.requestAnimationFrame(() => {
      const textarea = textareaRef.current;
      if (textarea) {
        textarea.focus();
        textarea.setSelectionRange(nextContent.length, nextContent.length);
      }
    });
  };

  const copyCitation = async () => {
    try {
      await navigator.clipboard.writeText(citationText);
      setCopied(true);
      notify('Citation copied to your clipboard.');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      notify('MIAW agent could not copy automatically. Select the citation text and copy it.', 'error');
    }
  };

  return (
    <div className="page-enter doc-editor">
      <div className="editor-topbar">
        <div className="editor-topbar-left">
          <button
            type="button"
            className="back-btn"
            onClick={() => navigate(returnTask ? `/assignments/${returnTask.id}` : '/documents')}
          >
            <ArrowLeft size={17} />
            {returnTask ? 'Back to assignment' : 'Documents'}
          </button>
          <span className="topbar-divider" aria-hidden="true" />
          <span className="pill pill-soft">{kindLabel(doc.kind)}</span>
          <span className="saved-note">
            <Check size={14} /> Saved on this device
          </span>
        </div>
        <div className="editor-topbar-actions">
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAiOpen(true)}>
            <Sparkles size={15} />
            Ask AI
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={makeSlides}>
            <Presentation size={15} />
            Make slides
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => void handleExport('docx')}
            disabled={exporting !== null}
          >
            <Download size={16} />
            {exporting === 'docx' ? 'Exporting…' : 'Word (.docx)'}
          </button>
          <button
            type="button"
            className="btn btn-accent btn-sm"
            onClick={() => void handleExport('pdf')}
            disabled={exporting !== null}
          >
            <Download size={16} />
            {exporting === 'pdf' ? 'Exporting…' : 'PDF (.pdf)'}
          </button>
        </div>
      </div>

      <div className="editor-title-row">
        <input
          className="doc-title-input"
          value={doc.title}
          onChange={(event) => updateDoc(doc.id, { title: event.target.value })}
          placeholder="Untitled document"
          aria-label="Document title"
        />
        <div className="doc-title-meta">
          {doc.course || 'Add your course in Page setup'} · {words.toLocaleString()} words · {minutes} min read
          {doc.ai && (
            <span className="pill pill-soft ai-made-pill" title={`Made with ${doc.ai}. Edit it as you like.`}>
              Made with AI
            </span>
          )}
        </div>
      </div>

      <div className="doc-workspace">
        <section className="card editor-pane" aria-label="Document editor">
          <div className="editor-tabs">
            <Segmented
              value={tab}
              onChange={(value) => setTab(value)}
              ariaLabel="Editor panel"
              options={[
                { value: 'write', label: 'Write' },
                { value: 'checks', label: totalIssues > 0 ? `Check (${totalIssues})` : 'Check' },
                { value: 'sources', label: docSources.length ? `Sources (${docSources.length})` : 'Sources' },
                { value: 'setup', label: 'Page setup' },
              ]}
            />
            <span className="editor-tab-note">{tabNote}</span>
          </div>

          {tab === 'write' ? (
            <div className="write-panel">
              <div className="editor-toolbar" role="toolbar" aria-label="Formatting tools">
                <button type="button" className="tool-btn" title="Heading" aria-label="Insert heading" onClick={() => prefixSelection('## ', 'Heading')}>
                  <Heading2 size={18} />
                </button>
                <button type="button" className="tool-btn" title="Bold" aria-label="Bold" onClick={() => wrapSelection('**', '**', 'bold text')}>
                  <Bold size={17} />
                </button>
                <button type="button" className="tool-btn" title="Italic" aria-label="Italic" onClick={() => wrapSelection('*', '*', 'italic text')}>
                  <Italic size={17} />
                </button>
                <span className="toolbar-divider" aria-hidden="true" />
                <button type="button" className="tool-btn" title="Bullet list" aria-label="Bullet list" onClick={() => prefixSelection('- ', 'List item')}>
                  <List size={18} />
                </button>
                <button type="button" className="tool-btn" title="Numbered list" aria-label="Numbered list" onClick={() => prefixSelection('1. ', 'List item')}>
                  <ListOrdered size={18} />
                </button>
                <button type="button" className="tool-btn" title="Quote" aria-label="Quote" onClick={() => prefixSelection('> ', 'Quote or key passage')}>
                  <Quote size={17} />
                </button>
                <span className="toolbar-divider" aria-hidden="true" />
                <button
                  type="button"
                  className="tool-btn"
                  title="Insert table"
                  aria-label="Insert table"
                  onClick={() =>
                    insertBlock('| Column 1 | Column 2 |\n| --- | --- |\n| Item | Detail |\n| Item | Detail |')
                  }
                >
                  <LayoutGrid size={17} />
                </button>
                <button
                  type="button"
                  className="tool-btn"
                  title="Divider"
                  aria-label="Insert divider"
                  onClick={() => insertBlock('---')}
                >
                  <SeparatorHorizontal size={18} />
                </button>
                <span className="toolbar-divider" aria-hidden="true" />
                <button
                  type="button"
                  className="tool-btn tool-btn-check"
                  title="Writing check"
                  aria-label="Open writing check"
                  onClick={() => setTab('checks')}
                >
                  <SpellCheck size={18} />
                  {totalIssues > 0 && <span className="tool-dot" aria-hidden="true" />}
                </button>
              </div>

              <textarea
                ref={textareaRef}
                className="doc-textarea"
                value={doc.content}
                onChange={(event) => updateDoc(doc.id, { content: event.target.value })}
                placeholder="Start writing here. Use ## for a heading, **bold** for emphasis, and - for a list."
                spellCheck="true"
                aria-label="Document content"
              />

              <div className="editor-status">
                <div className="editor-status-row">
                  <div className="word-count-line">
                    <strong>{words.toLocaleString()}</strong> {words === 1 ? 'word' : 'words'}
                    {target ? (
                      <span className="goal-text">
                        · {goalPercent}% of your {target.toLocaleString()}-word goal
                      </span>
                    ) : (
                      <span className="goal-text">· about {minutes} min to read</span>
                    )}
                  </div>
                  <button
                    type="button"
                    className={cx(
                      'writing-status-pill',
                      totalIssues > 0 ? 'has-issues' : report.readability.available ? 'is-clean' : '',
                    )}
                    onClick={() => setTab('checks')}
                  >
                    {totalIssues > 0 ? (
                      <CircleAlert size={14} />
                    ) : report.readability.available ? (
                      <CircleCheck size={14} />
                    ) : (
                      <SpellCheck size={14} />
                    )}
                    {totalIssues > 0
                      ? `${totalIssues} ${pluralize(totalIssues, 'issue')}`
                      : report.readability.available
                        ? 'Writing looks clean'
                        : 'Writing check'}
                  </button>
                </div>
                {target && (
                  <div className="goal-track" aria-hidden="true">
                    <span style={{ width: `${goalPercent ?? 0}%` }} />
                  </div>
                )}
              </div>
            </div>
          ) : tab === 'checks' ? (
            <div className="checks-panel">
              {(fixableIssues.length > 0 || ignoredWords.length > 0) && (
                <div className="check-toolbar">
                  {fixableIssues.length > 0 && (
                    <button type="button" className="btn btn-accent btn-sm" onClick={applyAllSafeFixes}>
                      <Sparkles size={15} />
                      Fix all safe ({fixableIssues.length})
                    </button>
                  )}
                  <span className="check-toolbar-note">
                    Safe fixes replace clear spelling, grammar, and wordy phrase issues. Long sentences and other notes stay as they are.
                  </span>
                </div>
              )}
              {report.readability.available ? (
                <>
                  <div className="check-summary-card">
                    <div className="check-score-block">
                      <div className="eyebrow">Readability</div>
                      <div className="check-score-line">
                        <strong>{report.readability.fleschScore}</strong>
                        <span>/ 100</span>
                      </div>
                      <span className="pill pill-teal">{report.readability.label}</span>
                    </div>
                    <div className="check-metric-grid">
                      <div className="check-metric">
                        <span>Avg. sentence</span>
                        <strong>{Math.round(report.readability.avgSentenceLength)} words</strong>
                      </div>
                      <div className="check-metric">
                        <span>Grade level</span>
                        <strong>Grade {report.readability.gradeLevel}</strong>
                      </div>
                      <div className="check-metric">
                        <span>Long sentences</span>
                        <strong>{report.readability.longSentences}</strong>
                      </div>
                    </div>
                  </div>
                  <p className="check-hint">
                    A higher reading ease score means the text is easier to read. Short sentences and common words raise the score.
                  </p>
                </>
              ) : (
                <div className="check-clean">
                  <SpellCheck size={22} />
                  <div>
                    <strong>Nothing to check yet.</strong>
                    <span>Start writing in the Write tab. Checks will appear here as you type.</span>
                  </div>
                </div>
              )}

              {report.readability.available &&
                (issueGroups.length > 0 ? (
                  <div className="check-groups">
                    {issueGroups.map((group) => {
                      const Icon = group.icon;
                      return (
                        <section className="check-group" key={group.category} aria-label={`${group.label} issues`}>
                          <div className="check-group-head">
                            <span className="check-group-title">
                              <Icon size={15} />
                              {group.label}
                            </span>
                            <span className="task-group-count">{group.items.length}</span>
                          </div>
                          <ul className="check-issue-list">
                            {group.items.map((issue) => {
                              const snippet = issueSnippet(doc.content, issue);
                              return (
                                <li key={issue.id} className={cx('check-issue', `tone-${issue.category}`)}>
                                  <div className="check-issue-copy">
                                    <div className="check-issue-snippet">
                                      {snippet.before}
                                      <mark>{snippet.text}</mark>
                                      {snippet.after}
                                    </div>
                                    <div className="check-issue-meta">
                                      <span className="check-issue-label">{issue.label}</span>
                                      <span>{issue.message}</span>
                                    </div>
                                    {issue.replacement && (
                                      <div className="check-issue-fix">
                                        <span>Replace with</span>
                                        <strong>{issue.replacement}</strong>
                                      </div>
                                    )}
                                  </div>
                                  <div className="check-issue-actions">
                                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => jumpToIssue(issue)}>
                                      <TextSearch size={14} />
                                      Find
                                    </button>
                                    {issue.replacement && (
                                      <button type="button" className="btn btn-accent btn-sm" onClick={() => applyIssueFix(issue)}>
                                        <Check size={14} />
                                        Fix
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      className="btn btn-ghost btn-sm"
                                      title={`Ignore “${issue.text}” in all documents`}
                                      onClick={() => ignoreWord(issue.text)}
                                    >
                                      <EyeOff size={14} />
                                      Ignore
                                    </button>
                                  </div>
                                </li>
                              );
                            })}
                          </ul>
                        </section>
                      );
                    })}
                  </div>
                ) : (
                  <div className="check-clean">
                    <CircleCheck size={22} />
                    <div>
                      <strong>No writing issues found.</strong>
                      <span>Spelling, grammar, and clarity look good. You can keep writing and check again.</span>
                    </div>
                  </div>
                ))}
              {ignoredWords.length > 0 && (
                <div className="check-ignored">
                  <div className="check-ignored-head">
                    <strong>Ignored words and phrases</strong>
                    <span>These are not flagged in any document.</span>
                  </div>
                  <div className="check-ignored-list">
                    {ignoredWords.map((word) => (
                      <span key={word} className="check-ignored-chip">
                        {word}
                        <button type="button" aria-label={`Stop ignoring ${word}`} onClick={() => unignoreWord(word)}>
                          <X size={13} />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              )}
              <p className="check-footnote">
                Checks run on this device. MIAW agent skips most names and technical terms.
              </p>
            </div>
          ) : tab === 'sources' ? (
            <div className="sources-panel">
              <section className="setup-section">
                <div className="setup-head">
                  <div>
                    <h3 className="setup-title">Add a source</h3>
                    <p className="setup-desc">
                      Save each source once. The list uses this document’s <strong>{format.citationStyle}</strong> style.
                    </p>
                  </div>
                  <span className="pill pill-accent">{format.citationStyle}</span>
                </div>
                <div className="form-grid two">
                  <Field label="Author(s)" className="span-two">
                    <input
                      value={citation.authors}
                      onChange={(event) => setCitation({ ...citation, authors: event.target.value })}
                      placeholder="Chen, M., & Patel, R."
                    />
                  </Field>
                  <Field label="Year">
                    <input
                      value={citation.year}
                      onChange={(event) => setCitation({ ...citation, year: event.target.value })}
                      placeholder="2024"
                    />
                  </Field>
                  <Field label="Title">
                    <input
                      value={citation.title}
                      onChange={(event) => setCitation({ ...citation, title: event.target.value })}
                      placeholder="Article or book title"
                    />
                  </Field>
                  <Field label="Source">
                    <input
                      value={citation.source}
                      onChange={(event) => setCitation({ ...citation, source: event.target.value })}
                      placeholder="Journal, book, or website"
                    />
                  </Field>
                  <Field label="URL (optional)">
                    <input
                      value={citation.url}
                      onChange={(event) => setCitation({ ...citation, url: event.target.value })}
                      placeholder="https://…"
                    />
                  </Field>
                </div>
                <div className="citation-preview">
                  <div className="citation-preview-label">Preview</div>
                  <p>{citationText}</p>
                </div>
                <div className="citation-actions">
                  <button type="button" className="btn btn-dark btn-sm" onClick={addSourceToList}>
                    <BookMarked size={15} />
                    Add to reference list
                  </button>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => void copyCitation()}>
                    {copied ? <Check size={15} /> : <Copy size={15} />}
                    {copied ? 'Copied' : 'Copy citation'}
                  </button>
                </div>
              </section>

              <section className="setup-section">
                <div className="setup-head">
                  <div>
                    <h3 className="setup-title">Saved sources</h3>
                    <p className="setup-desc">Your working reference list for this document.</p>
                  </div>
                  <span className="pill pill-soft">{docSources.length}</span>
                </div>
                {docSources.length > 0 ? (
                  <>
                    <ul className="source-list">
                      {docSources.map((source) => (
                        <li key={source.id} className="source-row">
                          <span className="source-text">{sourceText(source)}</span>
                          <button
                            type="button"
                            className="icon-btn icon-btn-danger"
                            title="Remove source"
                            aria-label={`Remove ${source.title || source.authors || 'source'}`}
                            onClick={() => removeSource(source.id)}
                          >
                            <Trash2 size={15} />
                          </button>
                        </li>
                      ))}
                    </ul>
                    <div className="citation-actions">
                      <button type="button" className="btn btn-accent btn-sm" onClick={insertReferenceList}>
                        <Sparkles size={15} />
                        Insert reference list in document
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="check-clean">
                    <BookMarked size={22} />
                    <div>
                      <strong>No saved sources yet.</strong>
                      <span>Add a source above. Then insert the full list at the end of your document when you are ready.</span>
                    </div>
                  </div>
                )}
                <p className="citation-note">Always check your course style guide before you submit.</p>
              </section>
            </div>
          ) : (
            <div className="setup-panel">
              <section className="setup-section">
                <div className="setup-head">
                  <div>
                    <h3 className="setup-title">Layout</h3>
                    <p className="setup-desc">{isCustom ? 'Custom values apply to this document only.' : autoCaption}</p>
                  </div>
                  <Segmented
                    value={isCustom ? 'custom' : 'auto'}
                    onChange={setFormatMode}
                    size="sm"
                    ariaLabel="Layout mode"
                    options={[
                      { value: 'auto', label: 'Auto' },
                      { value: 'custom', label: 'Custom' },
                    ]}
                  />
                </div>

                {!isCustom ? (
                  <div className="preset-summary">
                    <div className="preset-chips">
                      {formatSummary(format).map((item) => (
                        <span className="pill pill-paper" key={item}>
                          {item}
                        </span>
                      ))}
                      <span className="pill pill-paper">{format.align === 'justify' ? 'Justified text' : 'Left aligned'}</span>
                      <span className="pill pill-paper">{format.coverPage ? 'Cover page on' : 'No cover page'}</span>
                    </div>
                    <p className="preset-hint">
                      Switch to <strong>Custom</strong> to change the page size, type, spacing, margins, or citation style for this
                      file.
                    </p>
                  </div>
                ) : (
                  <div className="form-grid two">
                    <Field label="Page size">
                      <select
                        value={format.pageSize}
                        onChange={(event) => setCustomField({ pageSize: event.target.value as PageSize })}
                      >
                        <option value="Letter">Letter (8.5 × 11 in)</option>
                        <option value="A4">A4 (210 × 297 mm)</option>
                      </select>
                    </Field>
                    <Field label="Typeface">
                      <select value={format.font} onChange={(event) => setCustomField({ font: event.target.value as DocFont })}>
                        <option value="serif">Classic serif</option>
                        <option value="sans">Clean sans</option>
                        <option value="mono">Mono</option>
                      </select>
                    </Field>
                    <Field label="Font size">
                      <select value={format.fontSize} onChange={(event) => setCustomField({ fontSize: Number(event.target.value) })}>
                        {[9, 10, 11, 12, 13, 14, 15, 16, 17, 18].map((size) => (
                          <option key={size} value={size}>
                            {size} pt
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Line spacing">
                      <select
                        value={format.lineSpacing}
                        onChange={(event) => setCustomField({ lineSpacing: Number(event.target.value) })}
                      >
                        {[1, 1.15, 1.5, 2].map((value) => (
                          <option key={value} value={value}>
                            {lineSpacingLabel(value)}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Margins">
                      <select value={format.margin} onChange={(event) => setCustomField({ margin: Number(event.target.value) })}>
                        {[0.5, 0.75, 1, 1.25, 1.5, 2].map((value) => (
                          <option key={value} value={value}>
                            {value} in
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Text alignment">
                      <select
                        value={format.align}
                        onChange={(event) => setCustomField({ align: event.target.value as ResolvedDocFormat['align'] })}
                      >
                        <option value="left">Left aligned</option>
                        <option value="justify">Justified</option>
                      </select>
                    </Field>
                    <Field label="Citation style">
                      <select
                        value={format.citationStyle}
                        onChange={(event) => setCustomField({ citationStyle: event.target.value as CitationStyle })}
                      >
                        <option value="APA">APA</option>
                        <option value="MLA">MLA</option>
                        <option value="Harvard">Harvard</option>
                        <option value="Chicago">Chicago</option>
                      </select>
                    </Field>
                    <Field label="Word goal (optional)">
                      <input
                        type="number"
                        min={100}
                        step={50}
                        value={doc.wordTarget ?? ''}
                        placeholder="e.g. 900"
                        onChange={(event) => {
                          const value = event.target.value.trim();
                          updateDoc(doc.id, { wordTarget: value ? Math.max(1, Math.round(Number(value))) : null });
                        }}
                      />
                    </Field>
                    <div className="span-two">
                      <Toggle
                        checked={format.coverPage}
                        onChange={(checked) => setCustomField({ coverPage: checked })}
                        label="Add a cover page"
                        description="Places a title page before the main content in the preview and in exports."
                      />
                    </div>
                  </div>
                )}
              </section>

              <section className="setup-section">
                <div className="setup-head">
                  <div>
                    <h3 className="setup-title">Cover details</h3>
                    <p className="setup-desc">Used on the cover page and in document properties.</p>
                  </div>
                </div>
                <div className="form-grid two">
                  <Field label="Author">
                    <input value={doc.author} onChange={(event) => updateDoc(doc.id, { author: event.target.value })} placeholder="Your name" />
                  </Field>
                  <Field label="Course">
                    <input value={doc.course} onChange={(event) => updateDoc(doc.id, { course: event.target.value })} placeholder="e.g. PSYC 204" />
                  </Field>
                  <Field label="Instructor">
                    <input
                      value={doc.instructor}
                      onChange={(event) => updateDoc(doc.id, { instructor: event.target.value })}
                      placeholder="e.g. Dr. Reyes"
                    />
                  </Field>
                  <Field label="Submission date">
                    <input value={doc.date} onChange={(event) => updateDoc(doc.id, { date: event.target.value })} placeholder="17 December 2026" />
                  </Field>
                </div>
              </section>

              <section className="setup-section">
                <div className="setup-head">
                  <div>
                    <h3 className="setup-title">Linked assignments</h3>
                    <p className="setup-desc">
                      Pick the assignments that should show this document. If you pick none, it links by course code as before.
                    </p>
                  </div>
                </div>
                <AssignmentLinks
                  selected={doc.taskIds ?? []}
                  onChange={(taskIds) => updateDoc(doc.id, { taskIds })}
                />
              </section>

              <section className="setup-section citation-section">
                <div className="setup-head">
                  <div>
                    <h3 className="setup-title">Quick citation</h3>
                    <p className="setup-desc">
                      Formats a reference in <strong>{format.citationStyle}</strong>, following this document’s citation style.
                    </p>
                  </div>
                  <span className="pill pill-accent">{format.citationStyle}</span>
                </div>
                <div className="form-grid two">
                  <Field label="Author(s)" className="span-two">
                    <input
                      value={citation.authors}
                      onChange={(event) => setCitation({ ...citation, authors: event.target.value })}
                      placeholder="Chen, M., & Patel, R."
                    />
                  </Field>
                  <Field label="Year">
                    <input
                      value={citation.year}
                      onChange={(event) => setCitation({ ...citation, year: event.target.value })}
                      placeholder="2024"
                    />
                  </Field>
                  <Field label="Title">
                    <input
                      value={citation.title}
                      onChange={(event) => setCitation({ ...citation, title: event.target.value })}
                      placeholder="Article or book title"
                    />
                  </Field>
                  <Field label="Source">
                    <input
                      value={citation.source}
                      onChange={(event) => setCitation({ ...citation, source: event.target.value })}
                      placeholder="Journal, book, or website"
                    />
                  </Field>
                  <Field label="URL (optional)">
                    <input
                      value={citation.url}
                      onChange={(event) => setCitation({ ...citation, url: event.target.value })}
                      placeholder="https://…"
                    />
                  </Field>
                </div>
                <div className="citation-preview">
                  <div className="citation-preview-label">Preview</div>
                  <p>{citationText}</p>
                </div>
                <div className="citation-actions">
                  <button type="button" className="btn btn-dark btn-sm" onClick={addCitationToDocument}>
                    <Sparkles size={15} />
                    Add to the end of the document
                  </button>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => void copyCitation()}>
                    {copied ? <Check size={15} /> : <Copy size={15} />}
                    {copied ? 'Copied' : 'Copy citation'}
                  </button>
                </div>
                <p className="citation-note">Always check your course style guide before you submit.</p>
              </section>
            </div>
          )}
        </section>

        <section className="preview-pane" aria-label="Live document preview">
          <div className="preview-head">
            <span className="preview-label">
              <Eye size={16} />
              Live preview
            </span>
            <span className={cx('pill', isCustom ? 'pill-accent' : 'pill-teal')}>{isCustom ? 'Custom layout' : 'Auto layout'}</span>
          </div>
          <div className="preview-tags">
            {previewFormatTags.map((tag) => (
              <span key={tag} className="preview-tag">
                {tag}
              </span>
            ))}
            <span className="preview-tag">{format.coverPage ? 'Cover page' : 'No cover page'}</span>
          </div>
          <div className="paper-stage">
            {format.coverPage && (
              <div className="paper-container">
                <div className="paper cover-paper" style={paperVars}>
                  <div className="cover-paper-mark" aria-hidden="true" />
                  <div className="cover-paper-body">
                    <div className="cover-paper-kicker">{kindLabel(doc.kind)}</div>
                    <h1 className="cover-paper-title">{doc.title || 'Untitled document'}</h1>
                    <div className="cover-paper-rule" aria-hidden="true" />
                    {doc.author && <div className="cover-paper-author">{doc.author}</div>}
                    <div className="cover-paper-meta">
                      {doc.course && <span>{doc.course}</span>}
                      {doc.instructor && <span>{doc.instructor}</span>}
                      {doc.date && <span>{doc.date}</span>}
                    </div>
                  </div>
                </div>
              </div>
            )}
            {previewHtml ? (
              <div className="paper-container">
                <div className="paper" style={paperVars} dangerouslySetInnerHTML={{ __html: previewHtml }} />
              </div>
            ) : (
              <div className="paper-container">
                <div className="paper" style={paperVars}>
                  <p className="doc-empty">Your page is empty. Start writing on the left — the preview will update as you type.</p>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      <AskAiModal
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        defaultOutput="summary"
        source={{
          text: doc.content,
          title: doc.title,
          label: `From “${doc.title || 'Untitled document'}”`,
          course: doc.course,
          taskIds: doc.taskIds ?? [],
          taskId: returnTask?.id ?? null,
        }}
      />
    </div>
  );
}
