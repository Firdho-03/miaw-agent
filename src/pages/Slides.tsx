import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  FileText,
  Plus,
  Presentation,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { AskAiModal } from '../components/AskAi';
import { SlidePreview } from '../components/SlideCanvas';
import { ThemePicker } from '../components/ThemePicker';
import { ConfirmDialog, Field, Modal, PageHeader } from '../components/ui';
import { resolveSlideSettings } from '../lib/config';
import { ACCEPT_ATTR, extractFile } from '../lib/files';
import { importPptxFile } from '../lib/pptxImport';
import { useRouter } from '../lib/router';
import {
  DENSITY_HELP,
  DENSITY_LABELS,
  autoPickTheme,
  blankSlide,
  createBlankDeck,
  generateOutline,
  getTheme,
} from '../lib/slides';
import { useApp } from '../lib/store';
import type { Density, ThemeId } from '../types';
import { cx, formatRelativeTime, pluralize } from '../lib/utils';

const EXAMPLE_NOTES = `# The Science of Better Sleep

## Why sleep matters
- Sleep helps the brain consolidate new memories.
- A steady routine improves attention and emotional regulation.
- One short night can make complex decisions harder.

## A routine that works
- Keep the same wake time, even on weekends.
- Study in focused blocks earlier in the day.
- Dim screens and caffeine after early afternoon.

## What to remember
Sleep is part of studying, not a rival to it. Small habits repeated most nights protect focus better than last-minute sacrifices.`;

export function Slides({ embedded = false }: { embedded?: boolean }) {
  const { decks, config, addDeck, deleteDeck, notify } = useApp();
  const { navigate, query } = useRouter();
  const settings = resolveSlideSettings(config);

  const [aiOpen, setAiOpen] = useState(false);
  const [blankOpen, setBlankOpen] = useState(false);
  const [blankTitle, setBlankTitle] = useState('');
  const [blankTheme, setBlankTheme] = useState<ThemeId | 'auto'>(settings.themeId);

  const [notesOpen, setNotesOpen] = useState(false);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteText, setNoteText] = useState('');
  const [noteTheme, setNoteTheme] = useState<ThemeId | 'auto'>(settings.themeId);
  const [noteDensity, setNoteDensity] = useState<Density | 'auto'>('auto');
  const [uploadedName, setUploadedName] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [importingPptx, setImportingPptx] = useState(false);

  const [confirmId, setConfirmId] = useState<string | null>(null);
  const notesFileRef = useRef<HTMLInputElement>(null);
  const pptxFileRef = useRef<HTMLInputElement>(null);

  const wantsNew = query.get('new') === '1';
  useEffect(() => {
    if (wantsNew) {
      setNotesOpen(true);
    }
  }, [wantsNew]);

  const sortedDecks = useMemo(
    () => [...decks].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [decks],
  );
  const confirmDeck = decks.find((deck) => deck.id === confirmId) ?? null;

  const clearNewQuery = () => {
    if (wantsNew) navigate('/slides', { replace: true });
  };

  const openBlank = () => {
    setBlankTitle('');
    setBlankTheme(settings.themeId);
    setBlankOpen(true);
  };

  const closeBlank = () => {
    setBlankOpen(false);
    clearNewQuery();
  };

  const resetNotesForm = () => {
    setNoteTitle('');
    setNoteText('');
    setNoteTheme(settings.themeId);
    setNoteDensity('auto');
    setUploadedName(null);
    setUploadError(null);
    if (notesFileRef.current) notesFileRef.current.value = '';
  };

  const openNotes = () => {
    resetNotesForm();
    setNotesOpen(true);
  };

  const closeNotes = () => {
    setNotesOpen(false);
    clearNewQuery();
  };

  const createBlank = () => {
    const deck = createBlankDeck(blankTitle, blankTheme);
    const created = addDeck({ title: deck.title, themeId: deck.themeId, slides: deck.slides });
    setBlankOpen(false);
    notify(`New deck created with the ${getTheme(created.themeId).name} theme.`);
    navigate(`/slides/${created.id}`);
  };

  const handleNotesFile = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setUploadError(null);
    try {
      const extracted = await extractFile(file);
      setNoteText(extracted.text);
      setUploadedName(extracted.fileName);
      if (!noteTitle.trim()) setNoteTitle(extracted.title);
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : 'MIAW agent could not read that file.');
    } finally {
      setUploading(false);
      if (notesFileRef.current) notesFileRef.current.value = '';
    }
  };

  const useExample = () => {
    setNoteTitle('The Science of Better Sleep');
    setNoteText(EXAMPLE_NOTES);
    setUploadedName(null);
    setUploadError(null);
  };

  const handlePptxFile = async (file: File | undefined) => {
    if (!file || importingPptx) return;
    setImportingPptx(true);
    try {
      const result = await importPptxFile(file, { themeChoice: settings.themeId });
      const created = addDeck({
        title: result.title,
        themeId: result.themeId,
        slides: result.slides,
      });
      const notePart = result.notesCount
        ? ` ${result.notesCount} ${pluralize(result.notesCount, 'speaker note')} kept.`
        : '';
      notify(
        `${created.slides.length} ${pluralize(created.slides.length, 'slide')} imported from PowerPoint.${notePart} MIAW agent applied the ${getTheme(created.themeId).name} theme.`,
      );
      navigate(`/slides/${created.id}`);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'MIAW agent could not import that PowerPoint file.', 'error');
    } finally {
      setImportingPptx(false);
      if (pptxFileRef.current) pptxFileRef.current.value = '';
    }
  };

  const handleGenerate = async () => {
    if (!noteText.trim() || generating) return;
    setGenerating(true);
    try {
      await new Promise((resolve) => window.setTimeout(resolve, 30));
      const result = generateOutline({
        text: noteText,
        title: noteTitle,
        themeChoice: noteTheme,
        density: noteDensity,
        maxSlides: settings.maxSlides,
        defaultDensity: settings.density,
      });
      const created = addDeck({
        title: result.title,
        themeId: result.themeId,
        slides: result.slides,
      });
      setNotesOpen(false);
      notify(
        `${created.slides.length} slides built${result.autoPickedTheme ? ` with the auto-picked ${getTheme(result.themeId).name} theme` : ` with the ${getTheme(result.themeId).name} theme`}.`,
      );
      navigate(`/slides/${created.id}`);
    } catch (error) {
      console.error(error);
      notify('MIAW agent could not build the deck. Try shorter notes or fewer headings.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const themeAutoHint =
    noteTheme === 'auto'
      ? `Auto-pick will choose a theme from your notes${noteText.trim() ? ` — likely ${getTheme(autoPickTheme(`${noteTitle} ${noteTitle} ${noteText}`)).name}` : ''}.`
      : `${getTheme(noteTheme).name} will be used for every slide. You can change it later.`;

  const densityHelp =
    noteDensity === 'auto'
      ? `Uses your workspace default: ${DENSITY_LABELS[settings.density]} (${DENSITY_HELP[settings.density].toLowerCase()}).`
      : DENSITY_HELP[noteDensity];

  const headerActions = (
    <>
      <input
        ref={pptxFileRef}
        type="file"
        accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"
        className="visually-hidden"
        aria-label="Import PowerPoint file"
        onChange={(event) => void handlePptxFile(event.target.files?.[0])}
      />
      <button
        type="button"
        className="btn btn-secondary"
        onClick={() => pptxFileRef.current?.click()}
        disabled={importingPptx}
      >
        <Upload size={17} />
        {importingPptx ? 'Reading slides…' : 'Import PPTX'}
      </button>
      <button type="button" className="btn btn-secondary" onClick={() => setAiOpen(true)}>
        <Sparkles size={17} />
        Ask AI
      </button>
      <button type="button" className="btn btn-secondary" onClick={openBlank}>
        <Plus size={17} />
        Blank deck
      </button>
      <button type="button" className="btn btn-accent" onClick={openNotes}>
        <Sparkles size={17} />
        Build from notes
      </button>
    </>
  );

  return (
    <div className="page-enter slides-page">
      {embedded ? (
        <div className="studio-toolbar">{headerActions}</div>
      ) : (
        <PageHeader
          eyebrow="Presentation studio"
          title="Slide Studio"
          subtitle="Turn notes into a designed deck, import a PowerPoint to edit it, or begin with a blank page. Every theme handles type, color, and layout so you can focus on the idea."
          actions={headerActions}
        />
      )}

      <section className="card studio-strip" aria-label="How Slide Studio works">
        <div className="studio-strip-lead">
          <span className="studio-strip-icon">
            <Sparkles size={20} />
          </span>
          <div>
            <strong>Notes in. A designed deck out.</strong>
            <span>Paste notes, or import a .pptx to edit its text and speaker notes in a fresh theme. Pictures, charts, and exact fonts are not copied.</span>
          </div>
        </div>
        <div className="studio-steps">
          <span><b>1</b> Add notes</span>
          <span><b>2</b> Pick a density</span>
          <span><b>3</b> Present or export</span>
        </div>
      </section>

      <section className="library-section" aria-labelledby="decks-heading">
        <div className="section-head">
          <div>
            <div className="eyebrow">Your library</div>
            <h2 id="decks-heading" className="section-title">
              Recent presentations
            </h2>
          </div>
          <span className="pill pill-soft">
            {decks.length} {pluralize(decks.length, 'deck')}
          </span>
        </div>

        {sortedDecks.length > 0 ? (
          <div className="deck-grid">
            {sortedDecks.map((deck) => {
              const theme = getTheme(deck.themeId);
              const cover = deck.slides[0] ?? blankSlide('cover');
              const subtitle = deck.slides[0]?.subtitle?.trim();
              return (
                <article key={deck.id} className="card deck-card">
                  <button type="button" className="deck-card-main" onClick={() => navigate(`/slides/${deck.id}`)}>
                    <div className="deck-card-preview">
                      <SlidePreview
                        slide={cover}
                        theme={theme}
                        deck={deck}
                        index={0}
                        total={deck.slides.length}
                        settings={settings}
                      />
                    </div>
                    <div className="deck-card-body">
                      <div className="deck-card-meta">
                        <span className="pill pill-paper">{theme.name}</span>
                        <span>{deck.slides.length} {pluralize(deck.slides.length, 'slide')}</span>
                        <span className="meta-dot" aria-hidden="true" />
                        <span>{formatRelativeTime(deck.updatedAt)}</span>
                      </div>
                      <h3 className="deck-card-title">{deck.title || 'Untitled presentation'}</h3>
                      <p className="deck-card-sub">{subtitle || 'Open to add a subtitle and shape your story.'}</p>
                    </div>
                  </button>
                  <div className="deck-card-foot">
                    <span className="doc-mode-label">
                      <Presentation size={15} />
                      {deck.slides.length} {pluralize(deck.slides.length, 'slide')} · {theme.name} theme
                    </span>
                    <div className="doc-card-actions">
                      <button
                        type="button"
                        className="icon-btn icon-btn-danger"
                        aria-label={`Delete ${deck.title || 'presentation'}`}
                        onClick={() => setConfirmId(deck.id)}
                      >
                        <Trash2 size={16} />
                      </button>
                      <button type="button" className="btn btn-dark btn-sm" onClick={() => navigate(`/slides/${deck.id}`)}>
                        Open
                        <ArrowRight size={15} />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="empty-card">
            <div className="empty-art">
              <Presentation size={30} />
            </div>
            <h3>No decks yet. Let’s make your first one.</h3>
            <p>Paste your notes, or import an existing PowerPoint and keep editing it here.</p>
            <div className="empty-actions">
              <button type="button" className="btn btn-secondary" onClick={() => pptxFileRef.current?.click()} disabled={importingPptx}>
                <Upload size={17} />
                {importingPptx ? 'Reading slides…' : 'Import PPTX'}
              </button>
              <button type="button" className="btn btn-accent" onClick={openNotes}>
                <Sparkles size={17} />
                Build from notes
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Blank deck modal */}
      <Modal
        open={blankOpen}
        onClose={closeBlank}
        title="Start a blank deck"
        description="Give it a name and choose a look. You can change both at any time."
        size="lg"
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={closeBlank}>
              Cancel
            </button>
            <button type="button" className="btn btn-accent" onClick={createBlank}>
              <Plus size={17} />
              Create deck
            </button>
          </>
        }
      >
        <div className="modal-form">
          <Field label="Deck title">
            <input
              value={blankTitle}
              onChange={(event) => setBlankTitle(event.target.value)}
              placeholder="e.g. The Future of Urban Gardens"
              autoFocus
            />
          </Field>
          <div>
            <div className="field-label">Theme</div>
            <ThemePicker value={blankTheme} onChange={setBlankTheme} includeAuto autoLabel="Matched to your title" />
          </div>
        </div>
      </Modal>

      {/* Build from notes modal */}
      <Modal
        open={notesOpen}
        onClose={closeNotes}
        title="Build a deck from your notes"
        description="Paste notes or upload a handout. MIAW agent keeps your ideas and turns them into a clear slide sequence."
        size="xl"
        footer={
          <>
            <span className="modal-foot-note">Up to {settings.maxSlides} slides · every slide stays editable</span>
            <button type="button" className="btn btn-ghost" onClick={closeNotes} disabled={generating}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-accent"
              onClick={() => void handleGenerate()}
              disabled={!noteText.trim() || generating || uploading}
            >
              <Sparkles size={17} />
              {generating ? 'Designing your deck…' : 'Generate slides'}
            </button>
          </>
        }
      >
        <div className="generate-grid">
          <div className="generate-input">
            <Field label="Deck title (optional)" hint="Leave blank and MIAW agent will use your first heading.">
              <input
                value={noteTitle}
                onChange={(event) => setNoteTitle(event.target.value)}
                placeholder="e.g. The Science of Better Sleep"
              />
            </Field>
            <div className="notes-field-head">
              <span className="field-label">Your notes</span>
              <div className="notes-field-actions">
                <button type="button" className="text-link" onClick={useExample}>
                  Use example notes
                </button>
                <button
                  type="button"
                  className="text-link"
                  onClick={() => notesFileRef.current?.click()}
                  disabled={uploading}
                >
                  <Upload size={14} />
                  {uploading ? 'Reading file…' : 'Upload notes'}
                </button>
              </div>
              <input
                ref={notesFileRef}
                type="file"
                accept={ACCEPT_ATTR}
                className="visually-hidden"
                onChange={(event) => void handleNotesFile(event.target.files?.[0])}
              />
            </div>
            <textarea
              className="notes-textarea"
              value={noteText}
              onChange={(event) => setNoteText(event.target.value)}
              placeholder={`Paste notes with headings, bullets, or plain paragraphs…\n\n## Key idea\n- First point\n- Second point`}
              aria-label="Notes to turn into slides"
            />
            {uploadedName && (
              <div className="upload-chip">
                <Check size={15} />
                <span>Loaded from {uploadedName}</span>
                <button type="button" className="upload-chip-clear" onClick={() => setUploadedName(null)}>
                  Keep pasted text instead
                </button>
              </div>
            )}
            {uploadError && (
              <div className="inline-error" role="alert">
                <FileText size={16} />
                <span>{uploadError}</span>
              </div>
            )}
          </div>

          <aside className="generate-options">
            <div>
              <div className="field-label">Theme</div>
              <ThemePicker value={noteTheme} onChange={setNoteTheme} includeAuto compact autoLabel="From the topic" />
              <p className="option-help">{themeAutoHint}</p>
            </div>
            <Field label="Slide density" hint={densityHelp}>
              <select
                value={noteDensity}
                onChange={(event) => setNoteDensity(event.target.value as Density | 'auto')}
              >
                <option value="auto">
                  Use workspace default ({DENSITY_LABELS[settings.density]})
                </option>
                <option value="concise">Concise — 3 bullets per slide</option>
                <option value="balanced">Balanced — 4 bullets per slide</option>
                <option value="detailed">Detailed — 6 bullets per slide</option>
              </select>
            </Field>
            <div className="generate-note">
              <strong>What MIAW agent will do</strong>
              <ul>
                <li>Use headings to organize sections.</li>
                <li>Turn sentences into short, readable bullets.</li>
                <li>Add a cover and closing slide.</li>
                <li>Choose an auto theme or use the one you picked.</li>
              </ul>
            </div>
          </aside>
        </div>
      </Modal>

      <AskAiModal open={aiOpen} onClose={() => setAiOpen(false)} defaultOutput="slides" />

      <ConfirmDialog
        open={Boolean(confirmDeck)}
        title="Delete this presentation?"
        message={
          confirmDeck
            ? `“${confirmDeck.title || 'Untitled presentation'}” and its ${confirmDeck.slides.length} slides will be removed from this device. You cannot undo this.`
            : ''
        }
        confirmLabel="Delete presentation"
        onClose={() => setConfirmId(null)}
        onConfirm={() => {
          if (confirmId) deleteDeck(confirmId);
          setConfirmId(null);
        }}
      />
    </div>
  );
}
