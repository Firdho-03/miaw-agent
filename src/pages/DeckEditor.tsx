import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Download,
  Eye,
  FileText,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { AssignmentLinks } from '../components/AssignmentLinks';
import { SlidePreview } from '../components/SlideCanvas';
import { ThemePicker } from '../components/ThemePicker';
import { Field, NotFound } from '../components/ui';
import { autoDocFormatFor, resolveSlideSettings } from '../lib/config';
import { downloadBlob } from '../lib/files';
import { useRouter } from '../lib/router';
import { deckToPdfBlob, deckToPptxBlob, slideDeckFilename } from '../lib/slideExport';
import {
  LAYOUTS,
  LAYOUT_HINTS,
  LAYOUT_LABELS,
  blankSlide,
  changeSlideLayout,
  getTheme,
  slideCountLabel,
} from '../lib/slides';
import { useApp } from '../lib/store';
import type { Slide, SlideLayout } from '../types';
import { cx, uid } from '../lib/utils';

type ExportKind = 'pptx' | 'pdf';

export function DeckEditor({ deckId }: { deckId: string }) {
  const { decks, tasks, config, updateDeck, addImportedDoc, notify } = useApp();
  const { navigate, query } = useRouter();
  const deck = decks.find((item) => item.id === deckId);
  const returnTask = tasks.find((item) => item.id === query.get('task')) ?? null;
  const settings = resolveSlideSettings(config);

  const [selectedIndex, setSelectedIndex] = useState(0);
  const [presenting, setPresenting] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  const [exporting, setExporting] = useState<ExportKind | null>(null);

  useEffect(() => {
    if (!presenting || !deck) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPresenting(false);
        setShowNotes(false);
      } else if (event.key === 'ArrowRight' || event.key === ' ' || event.key === 'PageDown') {
        event.preventDefault();
        setSelectedIndex((index) => Math.min(deck.slides.length - 1, index + 1));
      } else if (event.key === 'ArrowLeft' || event.key === 'PageUp') {
        event.preventDefault();
        setSelectedIndex((index) => Math.max(0, index - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [presenting, deck]);

  if (!deck) {
    return <NotFound onBack={() => navigate('/slides')} />;
  }

  const theme = getTheme(deck.themeId);
  const total = deck.slides.length;
  const safeIndex = Math.min(Math.max(selectedIndex, 0), total - 1);
  const current = deck.slides[safeIndex];

  const updateCurrent = (patch: Partial<Slide>) => {
    updateDeck(deck.id, {
      slides: deck.slides.map((slide, index) => (index === safeIndex ? { ...slide, ...patch } : slide)),
    });
  };

  const changeLayout = (layout: SlideLayout) => {
    updateDeck(deck.id, {
      slides: deck.slides.map((slide, index) => (index === safeIndex ? changeSlideLayout(slide, layout) : slide)),
    });
  };

  const addSlide = () => {
    const newSlide = blankSlide('bullets');
    const next = [...deck.slides.slice(0, safeIndex + 1), newSlide, ...deck.slides.slice(safeIndex + 1)];
    updateDeck(deck.id, { slides: next });
    setSelectedIndex(safeIndex + 1);
  };

  const duplicateSlide = () => {
    const copy: Slide = { ...current, id: uid('slide') };
    const next = [...deck.slides.slice(0, safeIndex + 1), copy, ...deck.slides.slice(safeIndex + 1)];
    updateDeck(deck.id, { slides: next });
    setSelectedIndex(safeIndex + 1);
  };

  const deleteSlide = () => {
    if (total <= 1) {
      notify('A deck needs at least one slide.', 'error');
      return;
    }
    const next = deck.slides.filter((_slide, index) => index !== safeIndex);
    updateDeck(deck.id, { slides: next });
    setSelectedIndex(Math.min(safeIndex, next.length - 1));
  };

  const moveSlide = (direction: -1 | 1) => {
    const target = safeIndex + direction;
    if (target < 0 || target >= total) return;
    const next = [...deck.slides];
    [next[safeIndex], next[target]] = [next[target], next[safeIndex]];
    updateDeck(deck.id, { slides: next });
    setSelectedIndex(target);
  };

  const exitPresent = () => {
    setPresenting(false);
    setShowNotes(false);
  };

  const handleExport = async (kind: ExportKind) => {
    setExporting(kind);
    try {
      await new Promise((resolve) => window.setTimeout(resolve, 30));
      const currentSettings = resolveSlideSettings(config);
      if (kind === 'pptx') {
        const blob = await deckToPptxBlob(deck, currentSettings);
        downloadBlob(blob, slideDeckFilename(deck, 'pptx'));
      } else {
        const blob = deckToPdfBlob(deck, currentSettings);
        downloadBlob(blob, slideDeckFilename(deck, 'pdf'));
      }
      notify(`${kind === 'pptx' ? 'PowerPoint deck' : 'Slide PDF'} exported. Check your downloads.`);
    } catch (error) {
      console.error(error);
      notify('Export failed. Please try again.', 'error');
    } finally {
      setExporting(null);
    }
  };

  const makeStudyNotes = () => {
    const lines: string[] = [`# ${deck.title || 'Untitled presentation'} — study notes`, ''];
    deck.slides.forEach((slide, index) => {
      const heading = slide.title.trim() || slide.eyebrow.trim() || `Slide ${index + 1}`;
      lines.push(`## ${heading}`, '');
      if (slide.subtitle.trim()) lines.push(`> ${slide.subtitle.trim()}`, '');
      if (slide.stat.trim()) lines.push(`**${slide.stat.trim()}**`, '');
      const pushBody = (body: string) => {
        body
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean)
          .forEach((line) => {
            lines.push(`- ${line.replace(/^[-*•]\s*/, '')}`);
          });
      };
      pushBody(slide.body);
      pushBody(slide.rightBody);
      if (slide.notes.trim()) lines.push('', `**Speaker notes:** ${slide.notes.trim()}`);
      lines.push('');
    });
    const doc = addImportedDoc(
      `${deck.title || 'Untitled presentation'} — study notes`,
      lines.join('\n').trim(),
      autoDocFormatFor('notes'),
      { kind: 'notes', course: deck.course, taskIds: deck.taskIds ?? [] },
    );
    notify('Study notes created from this deck.');
    navigate(`/documents/${doc.id}`);
  };

  const layout = current.layout;
  const showEyebrow = layout !== 'closing';
  const showTitle = layout !== 'quote';
  const showSubtitle = layout === 'cover' || layout === 'section' || layout === 'closing' || layout === 'quote';
  const subtitleLabel = layout === 'quote' ? 'Attribution or source' : 'Subtitle';

  return (
    <div className="page-enter deck-editor">
      <div className="editor-topbar">
        <div className="editor-topbar-left">
          <button
            type="button"
            className="back-btn"
            onClick={() => navigate(returnTask ? `/assignments/${returnTask.id}` : '/slides')}
          >
            <ArrowLeft size={17} />
            {returnTask ? 'Back to assignment' : 'Slide Studio'}
          </button>
          <span className="topbar-divider" aria-hidden="true" />
          <span className="pill pill-soft">{theme.name} theme</span>
          <span className="saved-note">
            <Check size={14} /> Saved on this device
          </span>
        </div>
        <div className="editor-topbar-actions">
          <button type="button" className="btn btn-secondary btn-sm" onClick={makeStudyNotes}>
            <FileText size={15} />
            Make study notes
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPresenting(true)}>
            <Play size={15} />
            Present
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => void handleExport('pdf')}
            disabled={exporting !== null}
          >
            <Download size={15} />
            {exporting === 'pdf' ? 'Exporting…' : 'PDF'}
          </button>
          <button
            type="button"
            className="btn btn-accent btn-sm"
            onClick={() => void handleExport('pptx')}
            disabled={exporting !== null}
          >
            <Download size={15} />
            {exporting === 'pptx' ? 'Exporting…' : 'PowerPoint (.pptx)'}
          </button>
        </div>
      </div>

      <div className="editor-title-row deck-title-row">
        <input
          className="doc-title-input"
          value={deck.title}
          onChange={(event) => updateDeck(deck.id, { title: event.target.value })}
          placeholder="Untitled presentation"
          aria-label="Deck title"
        />
        <div className="doc-title-meta">
          {slideCountLabel(total)} · {theme.name} theme · {deck.course || 'Add a course or event in the Design panel'}
          {deck.ai && (
            <span className="pill pill-soft ai-made-pill" title={`Made with ${deck.ai}. Edit it as you like.`}>
              Made with AI
            </span>
          )}
        </div>
      </div>

      <div className="deck-workspace">
        <aside className="deck-rail" aria-label="Slides in this deck">
          <div className="rail-head">
            <span>Slides</span>
            <span className="pill pill-soft">{total}</span>
          </div>
          <div className="rail-list">
            {deck.slides.map((slide, index) => (
              <button
                key={slide.id}
                type="button"
                className={cx('rail-thumb', index === safeIndex && 'is-active')}
                onClick={() => setSelectedIndex(index)}
                aria-label={`Select slide ${index + 1}: ${slide.title || LAYOUT_LABELS[slide.layout]}`}
                aria-current={index === safeIndex ? 'true' : undefined}
              >
                <span className="rail-thumb-top">
                  <span className="rail-num">{String(index + 1).padStart(2, '0')}</span>
                  <span className="rail-layout">{LAYOUT_LABELS[slide.layout]}</span>
                </span>
                <span className="rail-thumb-preview">
                  <SlidePreview slide={slide} theme={theme} deck={deck} index={index} total={total} settings={settings} />
                </span>
              </button>
            ))}
          </div>
          <button type="button" className="rail-add" onClick={addSlide}>
            <Plus size={16} />
            Add slide
          </button>
        </aside>

        <section className="deck-stage" aria-label="Slide canvas">
          <div className="stage-toolbar">
            <div className="stage-nav">
              <button
                type="button"
                className="icon-btn"
                onClick={() => setSelectedIndex((index) => Math.max(0, index - 1))}
                disabled={safeIndex === 0}
                aria-label="Previous slide"
              >
                <ChevronLeft size={18} />
              </button>
              <span className="stage-count">
                Slide <strong>{safeIndex + 1}</strong> of {total}
              </span>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setSelectedIndex((index) => Math.min(total - 1, index + 1))}
                disabled={safeIndex === total - 1}
                aria-label="Next slide"
              >
                <ChevronRight size={18} />
              </button>
            </div>
            <div className="stage-actions">
              <button
                type="button"
                className="icon-btn"
                title="Move slide up"
                aria-label="Move slide up"
                onClick={() => moveSlide(-1)}
                disabled={safeIndex === 0}
              >
                <ChevronUp size={18} />
              </button>
              <button
                type="button"
                className="icon-btn"
                title="Move slide down"
                aria-label="Move slide down"
                onClick={() => moveSlide(1)}
                disabled={safeIndex === total - 1}
              >
                <ChevronDown size={18} />
              </button>
              <span className="topbar-divider" aria-hidden="true" />
              <button type="button" className="icon-btn" title="Duplicate slide" aria-label="Duplicate slide" onClick={duplicateSlide}>
                <Copy size={17} />
              </button>
              <button
                type="button"
                className="icon-btn icon-btn-danger"
                title="Delete slide"
                aria-label="Delete slide"
                onClick={deleteSlide}
                disabled={total <= 1}
              >
                <Trash2 size={17} />
              </button>
            </div>
          </div>

          <div className="stage-canvas-wrap">
            <div className="stage-frame">
              <SlidePreview slide={current} theme={theme} deck={deck} index={safeIndex} total={total} settings={settings} />
            </div>
            <p className="stage-caption">{LAYOUT_HINTS[layout]}</p>
          </div>
        </section>

        <aside className="deck-inspector card" aria-label="Design and slide content">
          <div className="inspector-section">
            <div className="inspector-head">
              <h3>Design</h3>
              <span className="inspector-note">Applies to all slides</span>
            </div>
            <ThemePicker
              value={deck.themeId}
              onChange={(value) => {
                if (value !== 'auto') updateDeck(deck.id, { themeId: value });
              }}
              includeAuto={false}
              compact
            />
            <Field label="Course or event (optional)" className="inspector-course">
              <input
                value={deck.course}
                onChange={(event) => updateDeck(deck.id, { course: event.target.value })}
                placeholder="e.g. STAT 101 · Week 6"
              />
            </Field>
            <div className="inspector-links">
              <span className="field-label">Linked assignments</span>
              <AssignmentLinks
                selected={deck.taskIds ?? []}
                onChange={(taskIds) => updateDeck(deck.id, { taskIds })}
              />
              <span className="field-hint">Pick none to link by course code.</span>
            </div>
          </div>

          <div className="inspector-section">
            <div className="inspector-head">
              <h3>Slide {safeIndex + 1}</h3>
              <span className="pill pill-paper">{LAYOUT_LABELS[layout]}</span>
            </div>
            <Field label="Layout" hint={LAYOUT_HINTS[layout]}>
              <select value={layout} onChange={(event) => changeLayout(event.target.value as SlideLayout)}>
                {LAYOUTS.map((option) => (
                  <option key={option} value={option}>
                    {LAYOUT_LABELS[option]}
                  </option>
                ))}
              </select>
            </Field>

            {showEyebrow && (
              <Field label="Eyebrow">
                <input
                  value={current.eyebrow}
                  onChange={(event) => updateCurrent({ eyebrow: event.target.value })}
                  placeholder="e.g. KEY IDEAS"
                />
              </Field>
            )}

            {layout === 'stat' && (
              <Field label="Big number">
                <input
                  value={current.stat}
                  onChange={(event) => updateCurrent({ stat: event.target.value })}
                  placeholder="e.g. 72%"
                />
              </Field>
            )}

            {showTitle && (
              <Field label={layout === 'bullets' || layout === 'twoCol' ? 'Headline' : 'Title'}>
                <textarea
                  rows={2}
                  value={current.title}
                  onChange={(event) => updateCurrent({ title: event.target.value })}
                  placeholder="Write a short, clear title"
                />
              </Field>
            )}

            {showSubtitle && (
              <Field label={subtitleLabel}>
                <textarea
                  rows={2}
                  value={current.subtitle}
                  onChange={(event) => updateCurrent({ subtitle: event.target.value })}
                  placeholder={layout === 'quote' ? 'Who said it, or where it comes from' : 'A short supporting line'}
                />
              </Field>
            )}

            {layout === 'bullets' && (
              <Field label="Bullets" hint="One point per line. Keep each line short enough to scan.">
                <textarea
                  rows={7}
                  value={current.body}
                  onChange={(event) => updateCurrent({ body: event.target.value })}
                  placeholder={'First point\nSecond point\nThird point'}
                />
              </Field>
            )}

            {layout === 'twoCol' && (
              <>
                <Field label="Left column" hint="One point per line.">
                  <textarea
                    rows={5}
                    value={current.body}
                    onChange={(event) => updateCurrent({ body: event.target.value })}
                    placeholder={'Left point one\nLeft point two'}
                  />
                </Field>
                <Field label="Right column" hint="One point per line.">
                  <textarea
                    rows={5}
                    value={current.rightBody}
                    onChange={(event) => updateCurrent({ rightBody: event.target.value })}
                    placeholder={'Right point one\nRight point two'}
                  />
                </Field>
              </>
            )}

            {layout === 'quote' && (
              <Field label="Quote">
                <textarea
                  rows={4}
                  value={current.body}
                  onChange={(event) => updateCurrent({ body: event.target.value })}
                  placeholder="Add a memorable quote"
                />
              </Field>
            )}

            {layout === 'stat' && (
              <Field label="Explanation" hint="One or two sentences that explain why the number matters.">
                <textarea
                  rows={4}
                  value={current.body}
                  onChange={(event) => updateCurrent({ body: event.target.value })}
                  placeholder="Explain the number in plain language."
                />
              </Field>
            )}
          </div>

          <div className="inspector-section">
            <Field label="Speaker notes" hint="Saved in PowerPoint notes and shown in Present mode.">
              <textarea
                rows={3}
                value={current.notes}
                onChange={(event) => updateCurrent({ notes: event.target.value })}
                placeholder="What do you want to remember to say?"
              />
            </Field>
          </div>
        </aside>
      </div>

      {presenting &&
        createPortal(
          <div className="present-overlay" role="dialog" aria-modal="true" aria-label="Presentation mode">
            <div className="present-topbar">
              <span className="present-count">
                {safeIndex + 1} / {total}
              </span>
              <div className="present-top-actions">
                <button type="button" className="present-pill-btn" onClick={() => setShowNotes((value) => !value)}>
                  <Eye size={16} />
                  {showNotes ? 'Hide notes' : 'Notes'}
                </button>
                <button type="button" className="present-close" onClick={exitPresent} aria-label="Exit presentation">
                  <X size={20} />
                </button>
              </div>
            </div>

            <div className="present-stage">
              <div className="present-frame">
                <SlidePreview slide={current} theme={theme} deck={deck} index={safeIndex} total={total} settings={settings} />
              </div>
            </div>

            <button
              type="button"
              className="present-nav present-prev"
              onClick={() => setSelectedIndex((index) => Math.max(0, index - 1))}
              disabled={safeIndex === 0}
              aria-label="Previous slide"
            >
              <ChevronLeft size={30} />
            </button>
            <button
              type="button"
              className="present-nav present-next"
              onClick={() => setSelectedIndex((index) => Math.min(total - 1, index + 1))}
              disabled={safeIndex === total - 1}
              aria-label="Next slide"
            >
              <ChevronRight size={30} />
            </button>

            {showNotes && (
              <div className="present-notes">
                <strong>Speaker notes</strong>
                <p>{current.notes.trim() || 'No notes for this slide yet.'}</p>
              </div>
            )}
            <div className="present-rotate-hint">Turn your phone sideways to make the slide bigger.</div>
            <div className="present-hint">Use ← → to move · Esc to exit</div>
          </div>,
          document.body,
        )}
    </div>
  );
}
