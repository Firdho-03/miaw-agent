import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  Download,
  FileText,
  GraduationCap,
  Info,
  Presentation,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Upload,
} from 'lucide-react';
import { ConfirmDialog, Field, PageHeader, Segmented, Toggle } from '../components/ui';
import {
  backupFilename,
  buildWorkspaceBackup,
  getLastBackupAt,
  markBackupExported,
  parseWorkspaceBackup,
  type BackupSummary,
  type WorkspaceBackup,
} from '../lib/backup';
import {
  SMART_DOC_PRESETS,
  SMART_READER_DEFAULTS,
  SMART_SLIDE_DEFAULTS,
  formatSummary,
} from '../lib/config';
import {
  AI_PROVIDERS,
  describeProvider,
  fetchProviderModels,
  getChain,
  testProviderKey,
  useAiSettings,
  type AiProviderDef,
  type AiProviderId,
} from '../lib/ai';
import { downloadText, outputFormatLabel } from '../lib/files';
import { useApp } from '../lib/store';
import { DENSITY_HELP, DENSITY_LABELS, THEME_LIST, getTheme } from '../lib/slides';
import type {
  CitationStyle,
  ConverterConfig,
  Density,
  DocConfig,
  DocFont,
  OutputFormat,
  PageSize,
  ReaderConfig,
  ReaderFont,
  SlideConfig,
  ThemeId,
} from '../types';
import { cx, formatLongDate, formatRelativeTime, pluralize } from '../lib/utils';

type Mode = 'auto' | 'custom';

interface PendingRestore {
  backup: WorkspaceBackup;
  fileName: string;
  summary: BackupSummary;
}

function ModeSwitch({ value, onChange, label }: { value: Mode; onChange: (mode: Mode) => void; label: string }) {
  return (
    <Segmented
      value={value}
      onChange={onChange}
      size="sm"
      ariaLabel={label}
      options={[
        { value: 'auto', label: 'Auto' },
        { value: 'custom', label: 'Custom' },
      ]}
    />
  );
}

function AutoNote({ children }: { children: ReactNode }) {
  return (
    <div className="dev-auto-note">
      <Sparkles size={17} />
      <div>{children}</div>
    </div>
  );
}

export function DevSettings() {
  const { docs: documents, decks, tasks, readings, ignoredWords, config, saveConfig, resetConfig, restoreBackup, notify } = useApp();
  const [ownerDraft, setOwnerDraft] = useState(config.workspace.ownerName);
  const [footerDraft, setFooterDraft] = useState(config.slides.footerText);
  const [maxSlidesDraft, setMaxSlidesDraft] = useState(String(config.slides.maxSlides));
  const [aiSettings, saveAiSettings] = useAiSettings();
  const [aiKeyDrafts, setAiKeyDrafts] = useState<Partial<Record<AiProviderId, string>>>({});
  const [aiModelDrafts, setAiModelDrafts] = useState<Partial<Record<AiProviderId, string>>>({});
  const [aiCatalogLoading, setAiCatalogLoading] = useState<AiProviderId | null>(null);
  const [aiTesting, setAiTesting] = useState<AiProviderId | null>(null);
  const [aiTestResults, setAiTestResults] = useState<
    Partial<Record<AiProviderId, { ok: boolean; message: string }>>
  >({});
  const [copied, setCopied] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [pendingRestore, setPendingRestore] = useState<PendingRestore | null>(null);
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(() => getLastBackupAt());
  const importRef = useRef<HTMLInputElement>(null);
  const backupRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setOwnerDraft(config.workspace.ownerName);
  }, [config.workspace.ownerName]);

  useEffect(() => {
    setFooterDraft(config.slides.footerText);
  }, [config.slides.footerText]);

  useEffect(() => {
    setMaxSlidesDraft(String(config.slides.maxSlides));
  }, [config.slides.maxSlides]);

  const configJson = useMemo(() => JSON.stringify(config, null, 2), [config]);

  const updateDocs = (patch: Partial<DocConfig>) => saveConfig({ ...config, documents: { ...config.documents, ...patch } });
  const updateSlides = (patch: Partial<SlideConfig>) => saveConfig({ ...config, slides: { ...config.slides, ...patch } });
  const updateReader = (patch: Partial<ReaderConfig>) => saveConfig({ ...config, reader: { ...config.reader, ...patch } });
  const updateConverter = (patch: Partial<ConverterConfig>) =>
    saveConfig({ ...config, converter: { ...config.converter, ...patch } });

  const aiChain = getChain(aiSettings);
  const aiOrderedDefs = aiSettings.order
    .map((id) => AI_PROVIDERS.find((def) => def.id === id))
    .filter((def): def is AiProviderDef => Boolean(def));

  const commitAiKey = (def: AiProviderDef) => {
    const draft = aiKeyDrafts[def.id];
    if (draft === undefined) return;
    const value = draft.trim();
    setAiKeyDrafts((prev) => {
      const next = { ...prev };
      delete next[def.id];
      return next;
    });
    if (value === (aiSettings.keys[def.id] ?? '')) return;
    saveAiSettings({ ...aiSettings, keys: { ...aiSettings.keys, [def.id]: value } });
    notify(value ? `${def.name} key saved in this browser.` : `${def.name} key removed.`, value ? 'success' : 'info');
  };

  const clearAiKey = (def: AiProviderDef) => {
    setAiKeyDrafts((prev) => {
      const next = { ...prev };
      delete next[def.id];
      return next;
    });
    saveAiSettings({ ...aiSettings, keys: { ...aiSettings.keys, [def.id]: '' } });
    notify(`${def.name} key removed.`, 'info');
  };

  const commitAiModel = (def: AiProviderDef) => {
    const draft = aiModelDrafts[def.id];
    if (draft === undefined) return;
    const value = draft.trim();
    setAiModelDrafts((prev) => {
      const next = { ...prev };
      delete next[def.id];
      return next;
    });
    if (value === (aiSettings.models[def.id] ?? '')) return;
    saveAiSettings({ ...aiSettings, models: { ...aiSettings.models, [def.id]: value } });
    notify(value ? `${def.name} will use ${value}.` : `${def.name} uses the default model.`, 'info');
  };

  const moveAiProvider = (id: AiProviderId, direction: -1 | 1) => {
    const index = aiSettings.order.indexOf(id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= aiSettings.order.length) return;
    const order = [...aiSettings.order];
    [order[index], order[target]] = [order[target], order[index]];
    saveAiSettings({ ...aiSettings, order });
  };

  const testAiProvider = async (def: AiProviderDef) => {
    const state = describeProvider(aiSettings, def);
    if (!state.key) {
      notify(`Add a ${def.name} key first, then test it.`, 'info');
      return;
    }
    if (!state.model) {
      notify(`Set a model for ${def.name} first, then test it.`, 'info');
      return;
    }
    setAiTesting(def.id);
    try {
      const reply = await testProviderKey(def, state.key, state.model);
      const message = reply ? `Works. ${def.name} answered: “${reply}”.` : `Works. ${def.name} answered.`;
      setAiTestResults((prev) => ({ ...prev, [def.id]: { ok: true, message } }));
      notify(`${def.name} works with ${state.model}.`, 'success');
    } catch (error) {
      const message = error instanceof Error && error.message ? error.message : 'The test failed.';
      setAiTestResults((prev) => ({ ...prev, [def.id]: { ok: false, message } }));
      notify(`${def.name} test failed. ${message}`, 'error');
    } finally {
      setAiTesting(null);
    }
  };

  const loadAiModels = async (def: AiProviderDef) => {
    const state = describeProvider(aiSettings, def);
    if (!state.key) {
      notify(`Add a ${def.name} key first, then load its model list.`, 'info');
      return;
    }
    setAiCatalogLoading(def.id);
    try {
      const models = await fetchProviderModels(def, state.key);
      if (!models.length) throw new Error('The provider returned no models.');
      saveAiSettings({ ...aiSettings, catalog: { ...aiSettings.catalog, [def.id]: models } });
      notify(`${models.length} ${pluralize(models.length, 'model')} loaded from ${def.name}.`);
    } catch (error) {
      notify(`Could not load models from ${def.name}. ${error instanceof Error ? error.message : ''}`.trim(), 'error');
    } finally {
      setAiCatalogLoading(null);
    }
  };

  const commitOwner = () => {
    const name = ownerDraft.trim();
    if (!name) {
      setOwnerDraft(config.workspace.ownerName);
      return;
    }
    if (name !== config.workspace.ownerName) {
      saveConfig({ ...config, workspace: { ...config.workspace, ownerName: name } });
      notify('Profile name updated.');
    }
  };

  const commitFooter = () => {
    const footerText = footerDraft.trim();
    if (footerText !== config.slides.footerText) updateSlides({ footerText });
    else setFooterDraft(footerText);
  };

  const commitMaxSlides = () => {
    const value = Math.round(Number(maxSlidesDraft));
    if (!maxSlidesDraft.trim() || !Number.isFinite(value)) {
      setMaxSlidesDraft(String(config.slides.maxSlides));
      return;
    }
    const maxSlides = Math.min(30, Math.max(5, value));
    if (maxSlides !== config.slides.maxSlides) updateSlides({ maxSlides });
    setMaxSlidesDraft(String(maxSlides));
  };

  const copyJson = async () => {
    try {
      await navigator.clipboard.writeText(configJson);
      setCopied(true);
      notify('Configuration JSON copied.');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      notify('MIAW agent could not copy automatically. Select the JSON and copy it manually.', 'error');
    }
  };

  const exportJson = () => {
    downloadText(configJson, 'miaw-agent-config.json', 'application/json;charset=utf-8');
    notify('Configuration exported as miaw-agent-config.json.');
  };

  const importJson = async (file: File | undefined) => {
    if (!file) return;
    try {
      if (!/\.json$/i.test(file.name) && file.type !== 'application/json') {
        notify('Choose a .json configuration file to import.', 'error');
        return;
      }
      const text = await file.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        notify('That file is not valid JSON. Check the syntax and try again.', 'error');
        return;
      }
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        notify('That JSON must be an object with MIAW agent configuration keys.', 'error');
        return;
      }
      saveConfig(parsed as typeof config);
      notify('Configuration imported. Every group was validated and saved.');
    } catch (error) {
      console.error(error);
      notify('MIAW agent could not import that configuration file.', 'error');
    } finally {
      if (importRef.current) importRef.current.value = '';
    }
  };

  const exportBackup = () => {
    const filename = backupFilename();
    const backup = buildWorkspaceBackup({ docs: documents, decks, tasks, readings, ignoredWords, config });
    downloadText(JSON.stringify(backup, null, 2), filename, 'application/json;charset=utf-8');
    markBackupExported();
    setLastBackupAt(new Date().toISOString());
    notify(`Backup exported as ${filename}. Keep the file safe.`);
  };

  const chooseBackup = async (file: File | undefined) => {
    if (!file) return;
    try {
      if (!/\.json$/i.test(file.name) && file.type !== 'application/json') {
        notify('Choose a MIAW agent backup file (.json) to restore.', 'error');
        return;
      }
      const result = parseWorkspaceBackup(await file.text());
      if (!result.ok) {
        notify(result.error, 'error');
        return;
      }
      setPendingRestore({ backup: result.backup, fileName: file.name, summary: result.summary });
    } catch (error) {
      console.error(error);
      notify('MIAW agent could not read that backup file.', 'error');
    } finally {
      if (backupRef.current) backupRef.current.value = '';
    }
  };

  const describeBackup = (fileName: string, summary: BackupSummary): string => {
    const savedAt = new Date(summary.exportedAt);
    const savedOn = summary.ownerName
      ? ` It was saved for ${summary.ownerName}${Number.isNaN(savedAt.getTime()) ? '' : ` on ${formatLongDate(savedAt)}`}.`
      : '';
    return `“${fileName}” contains ${summary.documents} ${pluralize(summary.documents, 'document')}, ${summary.decks} slide ${pluralize(summary.decks, 'deck')}, ${summary.tasks} ${pluralize(summary.tasks, 'task')}, ${summary.readings} saved ${pluralize(summary.readings, 'reading')}, and all settings.${savedOn} Restoring replaces the data on this device. This cannot be undone.`;
  };

  const restorePendingBackup = () => {
    if (!pendingRestore) return;
    const { backup, summary } = pendingRestore;
    const saved = restoreBackup(backup);
    if (saved) {
      notify(
        `Backup restored: ${summary.documents} ${pluralize(summary.documents, 'document')}, ${summary.decks} slide ${pluralize(summary.decks, 'deck')}, ${summary.tasks} ${pluralize(summary.tasks, 'task')}, ${summary.readings} saved ${pluralize(summary.readings, 'reading')}, and all settings.`,
      );
    } else {
      notify(
        'Backup loaded for this session, but the browser could not save it. Keep this tab open and export a backup now.',
        'error',
      );
    }
  };

  const docs = config.documents;
  const slides = config.slides;
  const reader = config.reader;
  const converter = config.converter;
  const essayPreset = formatSummary(SMART_DOC_PRESETS.essay);
  const labPreset = formatSummary(SMART_DOC_PRESETS.lab);
  const notesPreset = formatSummary(SMART_DOC_PRESETS.notes);
  const researchPreset = formatSummary(SMART_DOC_PRESETS.research);

  return (
    <div className="page-enter dev-page">
      <PageHeader
        eyebrow="Developer controls"
        title="Control room"
        subtitle="Every default in MIAW agent can run on Auto or on values you set. Changes save automatically and apply across the workspace."
        actions={
          <button type="button" className="btn btn-secondary" onClick={() => setResetOpen(true)}>
            <RotateCcw size={17} />
            Reset settings
          </button>
        }
      />

      <section className="dev-intro">
        <div className="dev-intro-card">
          <span className="dev-intro-icon is-auto">
            <Sparkles size={19} />
          </span>
          <div>
            <strong>Auto</strong>
            <p>Smart defaults tuned for each task. Documents adapt to their type; slides pick a theme from the topic.</p>
          </div>
        </div>
        <div className="dev-intro-card">
          <span className="dev-intro-icon is-custom">
            <SlidersHorizontal size={19} />
          </span>
          <div>
            <strong>Custom</strong>
            <p>Your values become the workspace preset. Every new or “Auto” item follows them until you change them.</p>
          </div>
        </div>
      </section>

      <div className="dev-grid">
        <div className="dev-main">
          {/* Backup & restore */}
          <section className="card dev-card backup-card">
            <div className="dev-card-head">
              <div className="dev-card-title-wrap">
                <span className="dev-card-icon tone-backup">
                  <Download size={20} />
                </span>
                <div>
                  <h2 className="dev-card-title">Backup &amp; restore</h2>
                  <p className="dev-card-desc">
                    Save every document, deck, task, saved reading, and setting in one file. Load the file on another device to
                    bring your workspace with you.
                  </p>
                </div>
              </div>
            </div>
            <div className="backup-summary" aria-label="Current workspace contents">
              <div className="backup-stat">
                <span>Documents</span>
                <strong>{documents.length}</strong>
              </div>
              <div className="backup-stat">
                <span>Decks</span>
                <strong>{decks.length}</strong>
              </div>
              <div className="backup-stat">
                <span>Tasks</span>
                <strong>{tasks.length}</strong>
              </div>
              <div className="backup-stat">
                <span>Readings</span>
                <strong>{readings.length}</strong>
              </div>
              <div className="backup-stat">
                <span>Settings</span>
                <strong className="backup-stat-word">Included</strong>
              </div>
            </div>
            <div className="backup-actions">
              <button type="button" className="btn btn-accent btn-sm" onClick={exportBackup}>
                <Download size={15} />
                Export backup
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => backupRef.current?.click()}>
                <Upload size={15} />
                Restore backup
              </button>
              <input
                ref={backupRef}
                type="file"
                accept=".json,application/json"
                className="visually-hidden"
                aria-label="Choose backup file to restore"
                onChange={(event) => void chooseBackup(event.target.files?.[0])}
              />
            </div>
            <p className="config-note backup-last">
              Last backup: {lastBackupAt ? formatRelativeTime(lastBackupAt) : 'not yet'}
            </p>
            <p className="config-note">
              The backup file includes the full text of your documents and slides. Keep it private. Restoring a backup replaces
              the documents, decks, tasks, and settings on this device.
            </p>
          </section>

          {/* AI assistant */}
          <section className="card dev-card ai-card" id="ai-assistant">
            <div className="dev-card-head">
              <div className="dev-card-title-wrap">
                <span className="dev-card-icon tone-ai">
                  <Sparkles size={20} />
                </span>
                <div>
                  <h2 className="dev-card-title">AI assistant</h2>
                  <p className="dev-card-desc">
                    Let students ask AI to make a study document, a summary, or a slide deck from an uploaded module. They
                    can also rewrite, shorten, expand, or translate text. Use the shared keys, your own keys, or both.
                  </p>
                </div>
              </div>
              <span className={cx('pill', aiChain.length ? 'pill-teal' : 'pill-soft')}>
                {aiChain.length ? `${aiChain.length} ready` : 'No key yet'}
              </span>
            </div>

            {aiChain.length ? (
              <div className="ai-status">
                <Check size={16} />
                <span>
                  <strong>AI is ready.</strong> Ask AI tries providers in this order:{' '}
                  {aiChain.map((item) => `${item.name} (${item.keySource === 'own' ? 'your key' : 'shared key'})`).join(' → ')}.
                </span>
              </div>
            ) : (
              <div className="ai-status is-warn">
                <Sparkles size={16} />
                <span>
                  <strong>AI is off until a key is added.</strong> Paste your own key below, or set a shared key with{' '}
                  <code>VITE_AI_KEY_GEMINI</code>, <code>VITE_AI_KEY_GROQ</code>, or <code>VITE_AI_KEY_OPENROUTER</code> when you
                  build the site. Everything else keeps working without AI.
                </span>
              </div>
            )}

            <div className="ai-provider-list">
              {aiOrderedDefs.map((def, index) => {
                const provider = describeProvider(aiSettings, def);
                const options = aiSettings.catalog[def.id]?.length ? aiSettings.catalog[def.id]! : def.presets;
                const keyDraft = aiKeyDrafts[def.id] ?? '';
                const modelValue = aiModelDrafts[def.id] ?? aiSettings.models[def.id] ?? '';
                return (
                  <div key={def.id} className={cx('ai-provider-row', provider.ready && 'is-ready')}>
                    <div className="ai-provider-head">
                      <span className="ai-rank">{index + 1}</span>
                      <div className="ai-provider-copy">
                        <strong>{def.name}</strong>
                        <span>{def.note}</span>
                      </div>
                      <span
                        className={cx(
                          'pill',
                          provider.keySource === 'own'
                            ? 'pill-teal'
                            : provider.keySource === 'shared'
                              ? 'pill-accent'
                              : 'pill-soft',
                        )}
                      >
                        {provider.keySource === 'own'
                          ? 'Own key'
                          : provider.keySource === 'shared'
                            ? 'Shared key'
                            : 'No key'}
                      </span>
                      <div className="ai-order-btns">
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label={`Move ${def.name} earlier`}
                          title="Use earlier"
                          disabled={index === 0}
                          onClick={() => moveAiProvider(def.id, -1)}
                        >
                          <ChevronUp size={16} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label={`Move ${def.name} later`}
                          title="Use later"
                          disabled={index === aiOrderedDefs.length - 1}
                          onClick={() => moveAiProvider(def.id, 1)}
                        >
                          <ChevronDown size={16} />
                        </button>
                      </div>
                    </div>
                    <div className="form-grid two dev-form ai-provider-fields">
                      <Field
                        label="Your API key (optional)"
                        hint={
                          provider.hasOwnKey
                            ? 'Saved in this browser only. Paste a new key to replace it.'
                            : provider.hasSharedKey
                              ? 'A shared key is active. Paste your own key to use it first.'
                              : 'No key yet. Paste yours, or use a shared key.'
                        }
                      >
                        <div className="ai-key-line">
                          <input
                            type="password"
                            value={keyDraft}
                            onChange={(event) => setAiKeyDrafts((prev) => ({ ...prev, [def.id]: event.target.value }))}
                            onBlur={() => commitAiKey(def)}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter') {
                                event.preventDefault();
                                (event.target as HTMLInputElement).blur();
                              }
                            }}
                            placeholder={
                              provider.hasOwnKey
                                ? 'Saved ••••••••'
                                : provider.hasSharedKey
                                  ? 'Shared key active'
                                  : `Paste your ${def.name} key`
                            }
                            autoComplete="off"
                            spellCheck={false}
                          />
                          {provider.hasOwnKey && (
                            <button type="button" className="btn btn-ghost btn-sm" onClick={() => clearAiKey(def)}>
                              Clear
                            </button>
                          )}
                        </div>
                      </Field>
                      <Field label="Model" hint={`Leave blank for the default: ${def.defaultModel || 'set your endpoint ID'}`}>
                        <input
                          list={`ai-models-${def.id}`}
                          value={modelValue}
                          onChange={(event) => setAiModelDrafts((prev) => ({ ...prev, [def.id]: event.target.value }))}
                          onBlur={() => commitAiModel(def)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              event.preventDefault();
                              (event.target as HTMLInputElement).blur();
                            }
                          }}
                          placeholder={def.defaultModel || 'ep-… endpoint ID'}
                          autoComplete="off"
                          spellCheck={false}
                        />
                        <datalist id={`ai-models-${def.id}`}>
                          {options.map((model) => (
                            <option key={model} value={model} />
                          ))}
                        </datalist>
                      </Field>
                    </div>
                    <div className="ai-provider-foot">
                      <a className="ai-link" href={def.keyUrl} target="_blank" rel="noreferrer">
                        Get a {def.name} key ↗
                      </a>
                      <div className="ai-provider-actions">
                        <button
                          type="button"
                          className="text-link ai-load-link"
                          onClick={() => void testAiProvider(def)}
                          disabled={!provider.ready || aiTesting === def.id || aiTesting !== null}
                        >
                          <Sparkles size={13} />
                          {aiTesting === def.id ? 'Testing key…' : 'Test key'}
                        </button>
                        <button
                          type="button"
                          className="text-link ai-load-link"
                          onClick={() => void loadAiModels(def)}
                          disabled={!provider.key || aiCatalogLoading === def.id}
                        >
                          <RefreshCw size={13} />
                          {aiCatalogLoading === def.id ? 'Loading models…' : 'Load model list'}
                        </button>
                      </div>
                    </div>
                    {aiTestResults[def.id] && (
                      <div
                        className={cx('ai-test-result', aiTestResults[def.id]!.ok ? 'is-ok' : 'is-fail')}
                        role="status"
                      >
                        {aiTestResults[def.id]!.ok ? <Check size={14} /> : <Info size={14} />}
                        <span>{aiTestResults[def.id]!.message}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <p className="config-note">
              Ask AI uses the first ready provider. If it is busy, out of quota, or fails, the next one takes over. Keys stay in
              this browser only and are never put in backup files or configuration JSON. Shared keys can be seen by anyone who
              opens the site, so use free tiers or keys with a spending limit on them.
            </p>
          </section>

          {/* Documents */}
          <section className="card dev-card">
            <div className="dev-card-head">
              <div className="dev-card-title-wrap">
                <span className="dev-card-icon tone-doc">
                  <FileText size={20} />
                </span>
                <div>
                  <h2 className="dev-card-title">Documents</h2>
                  <p className="dev-card-desc">Page setup for “Auto” documents. A document set to Custom keeps its own values.</p>
                </div>
              </div>
              <ModeSwitch value={docs.mode} onChange={(mode) => updateDocs({ mode })} label="Documents mode" />
            </div>

            {docs.mode === 'auto' ? (
              <div className="dev-auto-body">
                <AutoNote>
                  <strong>Smart presets are active.</strong> Each document type gets a layout made for its job.
                </AutoNote>
                <div className="preset-table">
                  <div className="preset-row">
                    <strong>Essay</strong>
                    <span>{essayPreset.join(' · ')}</span>
                  </div>
                  <div className="preset-row">
                    <strong>Lab report</strong>
                    <span>{labPreset.join(' · ')}</span>
                  </div>
                  <div className="preset-row">
                    <strong>Study notes</strong>
                    <span>{notesPreset.join(' · ')}</span>
                  </div>
                  <div className="preset-row">
                    <strong>Research paper</strong>
                    <span>{researchPreset.join(' · ')} · cover page</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="form-grid two dev-form">
                <Field label="Page size">
                  <select value={docs.pageSize} onChange={(event) => updateDocs({ pageSize: event.target.value as PageSize })}>
                    <option value="Letter">Letter (8.5 × 11 in)</option>
                    <option value="A4">A4 (210 × 297 mm)</option>
                  </select>
                </Field>
                <Field label="Typeface">
                  <select value={docs.font} onChange={(event) => updateDocs({ font: event.target.value as DocFont })}>
                    <option value="serif">Classic serif</option>
                    <option value="sans">Clean sans</option>
                    <option value="mono">Mono</option>
                  </select>
                </Field>
                <Field label="Font size">
                  <select value={docs.fontSize} onChange={(event) => updateDocs({ fontSize: Number(event.target.value) })}>
                    {[9, 10, 11, 12, 13, 14, 15, 16, 17, 18].map((size) => (
                      <option key={size} value={size}>
                        {size} pt
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Line spacing">
                  <select value={docs.lineSpacing} onChange={(event) => updateDocs({ lineSpacing: Number(event.target.value) })}>
                    {[1, 1.15, 1.5, 2].map((value) => (
                      <option key={value} value={value}>
                        {value === 1 ? 'Single' : value === 2 ? 'Double' : `${value} spaced`}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Margins">
                  <select value={docs.margin} onChange={(event) => updateDocs({ margin: Number(event.target.value) })}>
                    {[0.5, 0.75, 1, 1.25, 1.5, 2].map((value) => (
                      <option key={value} value={value}>
                        {value} in
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Alignment">
                  <select
                    value={docs.align}
                    onChange={(event) => updateDocs({ align: event.target.value as DocConfig['align'] })}
                  >
                    <option value="left">Left aligned</option>
                    <option value="justify">Justified</option>
                  </select>
                </Field>
                <Field label="Citation style">
                  <select
                    value={docs.citationStyle}
                    onChange={(event) => updateDocs({ citationStyle: event.target.value as CitationStyle })}
                  >
                    <option value="APA">APA</option>
                    <option value="MLA">MLA</option>
                    <option value="Harvard">Harvard</option>
                    <option value="Chicago">Chicago</option>
                  </select>
                </Field>
                <div className="span-two">
                  <Toggle
                    checked={docs.coverPage}
                    onChange={(coverPage) => updateDocs({ coverPage })}
                    label="Add a cover page to Auto documents"
                    description="A title page appears before the content, in the preview and in Word/PDF exports."
                  />
                </div>
              </div>
            )}
          </section>

          {/* Slides */}
          <section className="card dev-card">
            <div className="dev-card-head">
              <div className="dev-card-title-wrap">
                <span className="dev-card-icon tone-slides">
                  <Presentation size={20} />
                </span>
                <div>
                  <h2 className="dev-card-title">Slides</h2>
                  <p className="dev-card-desc">Defaults for building decks from notes, blank decks, and deck export options.</p>
                </div>
              </div>
              <ModeSwitch value={slides.mode} onChange={(mode) => updateSlides({ mode })} label="Slides mode" />
            </div>

            {slides.mode === 'auto' ? (
              <div className="dev-auto-body">
                <AutoNote>
                  <strong>Smart slide defaults are active.</strong> MIAW agent keeps decks clear and presentation-ready.
                </AutoNote>
                <div className="preset-table">
                  <div className="preset-row">
                    <strong>Theme</strong>
                    <span>Auto-picked from the deck title and notes</span>
                  </div>
                  <div className="preset-row">
                    <strong>Density</strong>
                    <span>Balanced · {DENSITY_HELP.balanced.toLowerCase()}</span>
                  </div>
                  <div className="preset-row">
                    <strong>Length</strong>
                    <span>Up to {SMART_SLIDE_DEFAULTS.maxSlides} slides, including cover and closing</span>
                  </div>
                  <div className="preset-row">
                    <strong>Footer</strong>
                    <span>Slide numbers on · footer shows the deck title</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="form-grid two dev-form">
                <Field label="Default theme" hint="Used as the starting choice for new decks.">
                  <select
                    value={slides.themeId}
                    onChange={(event) => updateSlides({ themeId: event.target.value as ThemeId | 'auto' })}
                  >
                    <option value="auto">Auto-pick from the topic</option>
                    {THEME_LIST.map((theme) => (
                      <option key={theme.id} value={theme.id}>
                        {theme.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Slide density" hint={DENSITY_HELP[slides.density]}>
                  <select
                    value={slides.density}
                    onChange={(event) => updateSlides({ density: event.target.value as Density })}
                  >
                    {(Object.keys(DENSITY_LABELS) as Density[]).map((density) => (
                      <option key={density} value={density}>
                        {DENSITY_LABELS[density]}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Maximum slides" hint="Range: 5 to 30, including cover and closing. Press Enter or click away to save.">
                  <input
                    type="number"
                    min={5}
                    max={30}
                    value={maxSlidesDraft}
                    onChange={(event) => setMaxSlidesDraft(event.target.value)}
                    onBlur={commitMaxSlides}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault();
                        (event.target as HTMLInputElement).blur();
                      }
                    }}
                  />
                </Field>
                <Field label="Footer text" hint="Leave blank to show each deck’s own title. Press Enter or click away to save.">
                  <input
                    value={footerDraft}
                    onChange={(event) => setFooterDraft(event.target.value)}
                    onBlur={commitFooter}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault();
                        (event.target as HTMLInputElement).blur();
                      }
                    }}
                    placeholder="e.g. Study Skills Seminar"
                  />
                </Field>
                <div className="span-two dev-toggles">
                  <Toggle
                    checked={slides.showSlideNumbers}
                    onChange={(showSlideNumbers) => updateSlides({ showSlideNumbers })}
                    label="Show slide numbers"
                    description="Shown at the bottom right of slides, except on the cover."
                  />
                  <Toggle
                    checked={slides.showFooter}
                    onChange={(showFooter) => updateSlides({ showFooter })}
                    label="Show the footer line"
                    description="Shown at the bottom left of slides, except on the cover."
                  />
                </div>
              </div>
            )}
          </section>

          {/* Reader */}
          <section className="card dev-card">
            <div className="dev-card-head">
              <div className="dev-card-title-wrap">
                <span className="dev-card-icon tone-reader">
                  <BookOpen size={20} />
                </span>
                <div>
                  <h2 className="dev-card-title">Reader</h2>
                  <p className="dev-card-desc">Starting type settings for the reading view. Students can still adjust text size for a session.</p>
                </div>
              </div>
              <ModeSwitch value={reader.mode} onChange={(mode) => updateReader({ mode })} label="Reader mode" />
            </div>

            {reader.mode === 'auto' ? (
              <div className="dev-auto-body">
                <AutoNote>
                  <strong>Comfortable reading defaults are active.</strong> Clean sans-serif text, 18 px, with generous line spacing.
                </AutoNote>
                <div className="preset-table">
                  <div className="preset-row">
                    <strong>Type</strong>
                    <span>{SMART_READER_DEFAULTS.font === 'sans' ? 'Clean sans-serif' : 'Classic serif'}</span>
                  </div>
                  <div className="preset-row">
                    <strong>Text size</strong>
                    <span>{SMART_READER_DEFAULTS.fontSize} px</span>
                  </div>
                  <div className="preset-row">
                    <strong>Line height</strong>
                    <span>{SMART_READER_DEFAULTS.lineHeight}</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="form-grid two dev-form">
                <Field label="Reading typeface">
                  <select value={reader.font} onChange={(event) => updateReader({ font: event.target.value as ReaderFont })}>
                    <option value="sans">Clean sans-serif</option>
                    <option value="serif">Classic serif</option>
                  </select>
                </Field>
                <Field label={`Text size — ${reader.fontSize} px`}>
                  <input
                    type="range"
                    min={14}
                    max={26}
                    step={1}
                    value={reader.fontSize}
                    onChange={(event) => updateReader({ fontSize: Number(event.target.value) })}
                  />
                </Field>
                <Field label={`Line height — ${reader.lineHeight}`} className="span-two">
                  <input
                    type="range"
                    min={1.3}
                    max={2.4}
                    step={0.05}
                    value={reader.lineHeight}
                    onChange={(event) => updateReader({ lineHeight: Number(event.target.value) })}
                  />
                </Field>
              </div>
            )}
          </section>

          {/* Converter */}
          <section className="card dev-card">
            <div className="dev-card-head">
              <div className="dev-card-title-wrap">
                <span className="dev-card-icon tone-convert">
                  <RefreshCw size={20} />
                </span>
                <div>
                  <h2 className="dev-card-title">Converter</h2>
                  <p className="dev-card-desc">Starting export format and page settings for files converted in Reader &amp; Convert.</p>
                </div>
              </div>
              <ModeSwitch value={converter.mode} onChange={(mode) => updateConverter({ mode })} label="Converter mode" />
            </div>

            {converter.mode === 'auto' ? (
              <div className="dev-auto-body">
                <AutoNote>
                  <strong>Simple conversion defaults are active.</strong> Word output, Letter pages, and page numbers on.
                </AutoNote>
                <div className="preset-table">
                  <div className="preset-row">
                    <strong>Default format</strong>
                    <span>Word (.docx) · 11 pt sans · 1.5 line spacing</span>
                  </div>
                  <div className="preset-row">
                    <strong>Page setup</strong>
                    <span>Letter · 1″ margins · page numbers on</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="form-grid two dev-form">
                <Field label="Default output format">
                  <select
                    value={converter.format}
                    onChange={(event) => updateConverter({ format: event.target.value as OutputFormat })}
                  >
                    {(['docx', 'pdf', 'md', 'html', 'txt'] as OutputFormat[]).map((format) => (
                      <option key={format} value={format}>
                        {outputFormatLabel(format)}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Page size for Word & PDF" hint="Other formats ignore page settings.">
                  <select
                    value={converter.pageSize}
                    onChange={(event) => updateConverter({ pageSize: event.target.value as PageSize })}
                  >
                    <option value="Letter">Letter (8.5 × 11 in)</option>
                    <option value="A4">A4 (210 × 297 mm)</option>
                  </select>
                </Field>
                <div className="span-two">
                  <Toggle
                    checked={converter.pageNumbers}
                    onChange={(pageNumbers) => updateConverter({ pageNumbers })}
                    label="Add page numbers to Word & PDF exports"
                    description="Appears at the bottom center of each page."
                  />
                </div>
              </div>
            )}
          </section>
        </div>

        <aside className="dev-side">
          <section className="card dev-card">
            <div className="dev-card-title-wrap">
              <span className="dev-card-icon tone-profile">
                <GraduationCap size={20} />
              </span>
              <div>
                <h2 className="dev-card-title">Workspace profile</h2>
                <p className="dev-card-desc">A friendly hello on Home and the author name for new documents.</p>
              </div>
            </div>
            <Field label="Your name" hint="Press Enter or click away to save.">
              <input
                value={ownerDraft}
                onChange={(event) => setOwnerDraft(event.target.value)}
                onBlur={commitOwner}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    (event.target as HTMLInputElement).blur();
                  }
                }}
                placeholder="e.g. Maya Chen"
                maxLength={60}
              />
            </Field>
            <div className="profile-preview">
              <span className="avatar avatar-sm">{ownerDraft.trim() ? ownerDraft.trim().slice(0, 1).toUpperCase() : 'C'}</span>
              <div>
                <strong>{ownerDraft.trim() || 'Your name'}</strong>
                <span>Student workspace</span>
              </div>
            </div>
          </section>

          <section className="card dev-card config-card">
            <div className="dev-card-title-wrap">
              <span className="dev-card-icon tone-json">
                <Code2 size={20} />
              </span>
              <div>
                <h2 className="dev-card-title">Configuration JSON</h2>
                <p className="dev-card-desc">The full parameter set, ready to commit, share, or load on another device.</p>
              </div>
            </div>
            <pre className="config-json" tabIndex={0} aria-label="Current configuration JSON">
              {configJson}
            </pre>
            <div className="config-actions">
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => void copyJson()}>
                {copied ? <Check size={15} /> : <Copy size={15} />}
                {copied ? 'Copied' : 'Copy JSON'}
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={exportJson}>
                <Download size={15} />
                Export .json
              </button>
              <button type="button" className="btn btn-dark btn-sm" onClick={() => importRef.current?.click()}>
                <Upload size={15} />
                Import .json
              </button>
              <input
                ref={importRef}
                type="file"
                accept=".json,application/json"
                className="visually-hidden"
                onChange={(event) => void importJson(event.target.files?.[0])}
              />
            </div>
            <p className="config-note">
              Import checks every key and value against the allowed ranges. Missing keys fall back to MIAW agent’s defaults.
            </p>
          </section>

          <section className="card dev-card dev-current-card">
            <h3>Active modes</h3>
            <ul className="mode-list">
              <li>
                <span>Documents</span>
                <span className={cx('mode-pill', docs.mode === 'custom' && 'is-custom')}>{docs.mode}</span>
              </li>
              <li>
                <span>Slides</span>
                <span className={cx('mode-pill', slides.mode === 'custom' && 'is-custom')}>{slides.mode}</span>
              </li>
              <li>
                <span>Reader</span>
                <span className={cx('mode-pill', reader.mode === 'custom' && 'is-custom')}>{reader.mode}</span>
              </li>
              <li>
                <span>Converter</span>
                <span className={cx('mode-pill', converter.mode === 'custom' && 'is-custom')}>{converter.mode}</span>
              </li>
            </ul>
            <p className="dev-current-note">
              {slides.mode === 'custom' && slides.themeId !== 'auto'
                ? `New decks will default to the ${getTheme(slides.themeId).name} theme.`
                : 'New decks will start with an auto-picked theme.'}
            </p>
          </section>
        </aside>
      </div>

      <ConfirmDialog
        open={Boolean(pendingRestore)}
        title="Restore this backup?"
        message={pendingRestore ? describeBackup(pendingRestore.fileName, pendingRestore.summary) : ''}
        confirmLabel="Restore backup"
        onClose={() => setPendingRestore(null)}
        onConfirm={restorePendingBackup}
      />

      <ConfirmDialog
        open={resetOpen}
        title="Reset developer settings?"
        message="Every group returns to its recommended Auto or default value. Your documents, decks, tasks, and profile name stay as they are."
        confirmLabel="Reset settings"
        onClose={() => setResetOpen(false)}
        onConfirm={() => {
          resetConfig();
          setResetOpen(false);
        }}
      />
    </div>
  );
}
