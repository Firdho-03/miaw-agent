import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import {
  ArrowRight,
  BookMarked,
  FilePlus2,
  FileText,
  GraduationCap,
  ListChecks,
  NotebookPen,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { AskAiModal } from '../components/AskAi';
import { ConfirmDialog, Modal, PageHeader } from '../components/ui';
import { autoDocFormatFor } from '../lib/config';
import { ACCEPT_ATTR, extractFile } from '../lib/files';
import { countMarkdownWords, markdownToPlainText } from '../lib/markdown';
import { useRouter } from '../lib/router';
import { useApp } from '../lib/store';
import { DOC_TEMPLATES, kindLabel, type DocTemplate } from '../lib/templates';
import type { DocKind } from '../types';
import { cx, formatRelativeTime, pluralize } from '../lib/utils';

const TEMPLATE_ICONS: Record<DocKind, ComponentType<{ size?: number }>> = {
  essay: FileText,
  lab: NotebookPen,
  research: BookMarked,
  notes: ListChecks,
  cover: GraduationCap,
  blank: FilePlus2,
};

function excerptOf(content: string): string {
  const plain = markdownToPlainText(content).replace(/\s+/g, ' ').trim();
  if (plain.length <= 132) return plain;
  return `${plain.slice(0, 132).replace(/\s+\S*$/, '')}…`;
}

export function Documents({ embedded = false }: { embedded?: boolean }) {
  const { docs, config, createDoc, addImportedDoc, deleteDoc, notify } = useApp();
  const { navigate, query } = useRouter();
  const [showTemplates, setShowTemplates] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const wantsNew = query.get('new') === '1';
  useEffect(() => {
    if (wantsNew) setShowTemplates(true);
  }, [wantsNew]);

  const closeTemplates = () => {
    setShowTemplates(false);
    if (wantsNew) navigate('/documents', { replace: true });
  };

  const sortedDocs = useMemo(
    () => [...docs].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [docs],
  );
  const confirmDoc = docs.find((doc) => doc.id === confirmId) ?? null;

  const startTemplate = (kind: DocKind) => {
    const doc = createDoc(kind);
    setShowTemplates(false);
    navigate(`/documents/${doc.id}`);
  };

  const handleImport = async (file: File | undefined) => {
    if (!file) return;
    setImporting(true);
    try {
      const extracted = await extractFile(file);
      const doc = addImportedDoc(extracted.title, extracted.text, autoDocFormatFor('blank'));
      notify(`Imported “${extracted.title}”. You can edit and export it now.`);
      navigate(`/documents/${doc.id}`);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'MIAW agent could not import that file.', 'error');
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const headerActions = (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept={ACCEPT_ATTR}
        className="visually-hidden"
        onChange={(event) => void handleImport(event.target.files?.[0])}
      />
      <button type="button" className="btn btn-secondary" onClick={() => setAiOpen(true)}>
        <Sparkles size={17} />
        Ask AI
      </button>
      <button
        type="button"
        className="btn btn-secondary"
        onClick={() => fileInputRef.current?.click()}
        disabled={importing}
      >
        <Upload size={17} />
        {importing ? 'Reading…' : 'Import file'}
      </button>
      <button type="button" className="btn btn-accent" onClick={() => setShowTemplates(true)}>
        <Plus size={18} />
        New document
      </button>
    </>
  );

  return (
    <div className="page-enter">
      {embedded ? (
        <div className="studio-toolbar">{headerActions}</div>
      ) : (
        <PageHeader
          eyebrow="Writing studio"
          title="Documents"
          subtitle="Start from a structure made for the task, shape every page, then export a polished Word or PDF file."
          actions={headerActions}
        />
      )}

      <section className="template-section" aria-labelledby="template-heading">
        <div className="section-head">
          <div>
            <div className="eyebrow">Document with specific needs</div>
            <h2 id="template-heading" className="section-title">
              Pick a starting point
            </h2>
          </div>
          <p className="section-note">
            Each template comes with a smart layout. You can switch to custom formatting whenever you like.
          </p>
        </div>
        <div className="template-ribbon">
          {DOC_TEMPLATES.map((template) => {
            const Icon = TEMPLATE_ICONS[template.kind];
            return (
              <button
                key={template.kind}
                type="button"
                className={cx('template-chip', `tone-${template.kind}`)}
                onClick={() => startTemplate(template.kind)}
              >
                <span className="template-chip-icon">
                  <Icon size={19} />
                </span>
                <span className="template-chip-copy">
                  <strong>{template.name}</strong>
                  <span>{template.tagline}</span>
                </span>
                <ArrowRight size={16} className="template-chip-arrow" />
              </button>
            );
          })}
        </div>
      </section>

      <section className="library-section" aria-labelledby="library-heading">
        <div className="section-head">
          <div>
            <div className="eyebrow">Your library</div>
            <h2 id="library-heading" className="section-title">
              Recent documents
            </h2>
          </div>
          <span className="pill pill-soft">
            {docs.length} {pluralize(docs.length, 'document')}
          </span>
        </div>

        {sortedDocs.length > 0 ? (
          <div className="doc-grid">
            {sortedDocs.map((doc) => {
              const words = countMarkdownWords(doc.content);
              const Icon = TEMPLATE_ICONS[doc.kind];
              return (
                <article key={doc.id} className="doc-card">
                  <button type="button" className="doc-card-main" onClick={() => navigate(`/documents/${doc.id}`)}>
                    <div className="doc-card-top">
                      <span className={cx('doc-kind-icon', `tone-${doc.kind}`)}>
                        <Icon size={19} />
                      </span>
                      <span className="doc-card-pills">
                        {doc.ai && (
                          <span className="pill pill-soft ai-made-pill" title={`Made with ${doc.ai}. Edit it as you like.`}>
                            Made with AI
                          </span>
                        )}
                        <span className="pill pill-soft">{kindLabel(doc.kind)}</span>
                      </span>
                    </div>
                    <h3 className="doc-card-title">{doc.title || 'Untitled document'}</h3>
                    <p className="doc-card-excerpt">{excerptOf(doc.content) || 'This page is waiting for your first words.'}</p>
                    <div className="doc-card-meta">
                      <span>{doc.course || 'No course added'}</span>
                      <span className="meta-dot" aria-hidden="true" />
                      <span>{words.toLocaleString()} words</span>
                      <span className="meta-dot" aria-hidden="true" />
                      <span>{formatRelativeTime(doc.updatedAt)}</span>
                    </div>
                  </button>
                  <div className="doc-card-foot">
                    <span className="doc-mode-label">
                      {doc.format.mode === 'custom' ? 'Custom layout' : config.documents.mode === 'custom' ? 'Workspace preset' : 'Smart layout'}
                    </span>
                    <div className="doc-card-actions">
                      <button
                        type="button"
                        className="icon-btn icon-btn-danger"
                        aria-label={`Delete ${doc.title || 'document'}`}
                        onClick={() => setConfirmId(doc.id)}
                      >
                        <Trash2 size={16} />
                      </button>
                      <button type="button" className="btn btn-dark btn-sm" onClick={() => navigate(`/documents/${doc.id}`)}>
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
              <FileText size={30} />
            </div>
            <h3>Your library is ready for its first page.</h3>
            <p>Choose a template above, or import a file you already have.</p>
            <button type="button" className="btn btn-accent" onClick={() => setShowTemplates(true)}>
              <Plus size={17} />
              New document
            </button>
          </div>
        )}
      </section>

      <Modal
        open={showTemplates}
        onClose={closeTemplates}
        title="Start a new document"
        description="Choose a format built for the job. Every detail is editable after you begin."
        size="lg"
      >
        <div className="template-modal-grid">
          {DOC_TEMPLATES.map((template: DocTemplate) => {
            const Icon = TEMPLATE_ICONS[template.kind];
            return (
              <button
                key={template.kind}
                type="button"
                className={cx('template-option', `tone-${template.kind}`)}
                onClick={() => startTemplate(template.kind)}
              >
                <span className="template-option-icon">
                  <Icon size={22} />
                </span>
                <span className="template-option-copy">
                  <span className="template-option-top">
                    <strong>{template.name}</strong>
                    <span>{template.tagline}</span>
                  </span>
                  <span className="template-option-desc">{template.description}</span>
                </span>
                <ArrowRight size={17} className="template-option-arrow" />
              </button>
            );
          })}
        </div>
        <div className="modal-tip">
          <strong>Tip:</strong> have a handout or draft already? Close this window and choose <em>Import file</em> to turn a
          PDF, Word document, or text file into an editable page. Or choose <em>Ask AI</em> and let AI write notes or a summary
          for you.
        </div>
      </Modal>

      <AskAiModal open={aiOpen} onClose={() => setAiOpen(false)} defaultOutput="document" />

      <ConfirmDialog
        open={Boolean(confirmDoc)}
        title="Delete this document?"
        message={
          confirmDoc
            ? `“${confirmDoc.title || 'Untitled document'}” will be removed from this device. You cannot undo this.`
            : ''
        }
        confirmLabel="Delete document"
        onClose={() => setConfirmId(null)}
        onConfirm={() => {
          if (confirmId) deleteDoc(confirmId);
          setConfirmId(null);
        }}
      />
    </div>
  );
}
