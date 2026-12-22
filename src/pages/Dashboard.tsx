import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  Download,
  FileText,
  ListChecks,
  Plus,
  Presentation,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  backupFilename,
  backupReminderDue,
  buildWorkspaceBackup,
  getLastBackupAt,
  markBackupExported,
  snoozeBackupReminder,
} from '../lib/backup';
import { downloadText } from '../lib/files';
import { useApp } from '../lib/store';
import { useRouter } from '../lib/router';
import { kindLabel } from '../lib/templates';
import {
  cx,
  dueLabel,
  firstName,
  formatRelativeTime,
  formatWeekdayDate,
  greetingFor,
  isOverdue,
  todayISO,
} from '../lib/utils';

const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 } as const;

export function Dashboard() {
  const { docs, decks, tasks, readings, ignoredWords, config, addTask, updateTask, notify } = useApp();
  const { navigate } = useRouter();
  const [quickTitle, setQuickTitle] = useState('');
  const [backupNoteHidden, setBackupNoteHidden] = useState(false);
  const now = new Date();
  const today = todayISO();
  const name = firstName(config.workspace.ownerName);

  const openTasks = useMemo(
    () =>
      tasks
        .filter((task) => !task.done)
        .sort((a, b) => a.due.localeCompare(b.due) || PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]),
    [tasks],
  );
  const focusTasks = openTasks.slice(0, 4);
  const completed = tasks.filter((task) => task.done).length;
  const progress = tasks.length ? Math.round((completed / tasks.length) * 100) : 0;
  const dueToday = openTasks.filter((task) => task.due <= today).length;

  const recent = useMemo(() => {
    const items = [
      ...docs.map((doc) => ({
        type: 'doc' as const,
        id: doc.id,
        title: doc.title,
        meta: `${kindLabel(doc.kind)}${doc.course ? ` · ${doc.course}` : ''}`,
        updatedAt: doc.updatedAt,
        to: `/documents/${doc.id}`,
      })),
      ...decks.map((deck) => ({
        type: 'deck' as const,
        id: deck.id,
        title: deck.title,
        meta: `${deck.slides.length} slides${deck.course ? ` · ${deck.course}` : ''}`,
        updatedAt: deck.updatedAt,
        to: `/slides/${deck.id}`,
      })),
    ];
    return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 4);
  }, [docs, decks]);

  const handleQuickAdd = (event: FormEvent) => {
    event.preventDefault();
    const title = quickTitle.trim();
    if (!title) return;
    addTask({ title, course: '', due: today, priority: 'medium', notes: '' });
    setQuickTitle('');
  };

  const lastBackupAt = getLastBackupAt();
  const hasWork = docs.length + decks.length + tasks.length + readings.length > 0;
  const showBackupReminder = !backupNoteHidden && hasWork && backupReminderDue();

  const exportBackup = () => {
    const filename = backupFilename();
    const backup = buildWorkspaceBackup({ docs, decks, tasks, readings, ignoredWords, config });
    downloadText(JSON.stringify(backup, null, 2), filename, 'application/json;charset=utf-8');
    markBackupExported();
    setBackupNoteHidden(true);
    notify(`Backup exported as ${filename}. Keep the file safe.`);
  };

  const dayNumber = now.getDate();
  const monthName = now.toLocaleDateString('en-US', { month: 'long' });

  return (
    <div className="page-enter dash-page">
      <section className="dash-hero">
        <div className="hero-copy">
          <div className="hero-eyebrow">{formatWeekdayDate(now)}</div>
          <h1 className="hero-title">
            {greetingFor(now)}, {name}<span className="hero-period">.</span>
          </h1>
          <p className="hero-sub">
            {dueToday > 0
              ? `${dueToday} ${dueToday === 1 ? 'task is' : 'tasks are'} waiting for your attention today. Start with one small step.`
              : 'Your desk is clear for now. A good moment to start something new or get ahead.'}
          </p>
          <div className="hero-actions">
            <button type="button" className="btn btn-accent btn-lg" onClick={() => navigate('/documents?new=1')}>
              <Plus size={18} />
              New document
            </button>
            <button type="button" className="btn btn-hero-ghost btn-lg" onClick={() => navigate('/reader')}>
              <BookOpen size={18} />
              Read or convert a file
            </button>
          </div>
        </div>
        <div className="hero-date" aria-hidden="true">
          <div className="hero-date-ring" />
          <div className="hero-date-inner">
            <span className="hero-date-day">{dayNumber}</span>
            <span className="hero-date-month">{monthName}</span>
            <span className="hero-date-note">one day at a time</span>
          </div>
        </div>
      </section>

      {showBackupReminder && (
        <section className="card backup-reminder" aria-label="Backup reminder">
          <span className="backup-reminder-icon" aria-hidden="true">
            <ShieldCheck size={19} />
          </span>
          <div className="backup-reminder-copy">
            <strong>Keep your work safe.</strong>
            <span>
              {lastBackupAt
                ? `Your last backup was ${formatRelativeTime(lastBackupAt)}. Make a new backup to keep your work safe.`
                : 'Your work lives only in this browser. Export a backup file to move it to another device or get it back later.'}
            </span>
          </div>
          <div className="backup-reminder-actions">
            <button type="button" className="btn btn-accent btn-sm" onClick={exportBackup}>
              <Download size={15} />
              Export backup
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                snoozeBackupReminder();
                setBackupNoteHidden(true);
              }}
            >
              Later
            </button>
          </div>
        </section>
      )}

      <div className="dash-grid">
        <div className="dash-main">
          <section className="card focus-card">
            <div className="card-head">
              <div>
                <div className="eyebrow">Up next</div>
                <h2 className="card-title">Today’s focus</h2>
              </div>
              <button type="button" className="text-link" onClick={() => navigate('/planner')}>
                Open planner <ArrowRight size={15} />
              </button>
            </div>

            {focusTasks.length > 0 ? (
              <ul className="focus-list">
                {focusTasks.map((task) => (
                  <li key={task.id} className="focus-item">
                    <button
                      type="button"
                      className="task-check"
                      aria-label={`Mark “${task.title}” as done`}
                      onClick={() => updateTask(task.id, { done: true })}
                    >
                      <Check size={13} strokeWidth={3} />
                    </button>
                    <div className="focus-copy">
                      <button
                        type="button"
                        className="focus-title focus-title-link"
                        title="Open assignment"
                        onClick={() => navigate(`/assignments/${task.id}`)}
                      >
                        {task.title}
                      </button>
                      <span className="focus-meta">
                        {task.course && <span className="tag">{task.course}</span>}
                        <span className={cx('due-text', isOverdue(task.due) && 'is-overdue')}>{dueLabel(task.due)}</span>
                      </span>
                    </div>
                    <span className={cx('priority-pill', `priority-${task.priority}`)}>{task.priority}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="mini-empty">
                <Sparkles size={20} />
                <div>
                  <strong>Nothing open right now.</strong>
                  <span>Add a small task below or take the win.</span>
                </div>
              </div>
            )}

            <form className="quick-add" onSubmit={handleQuickAdd}>
              <Plus size={17} aria-hidden="true" />
              <input
                type="text"
                value={quickTitle}
                onChange={(event) => setQuickTitle(event.target.value)}
                placeholder="Add a task for today…"
                aria-label="Add a task for today"
              />
              <button type="submit" className="btn btn-dark btn-sm" disabled={!quickTitle.trim()}>
                Add
              </button>
            </form>
          </section>

          <section className="card recent-card">
            <div className="card-head">
              <div>
                <div className="eyebrow">Pick up where you left off</div>
                <h2 className="card-title">Recent work</h2>
              </div>
            </div>
            {recent.length > 0 ? (
              <div className="recent-list">
                {recent.map((item) => (
                  <button
                    key={`${item.type}-${item.id}`}
                    type="button"
                    className="recent-item"
                    onClick={() => navigate(item.to)}
                  >
                    <span className={cx('recent-icon', item.type === 'deck' ? 'is-deck' : 'is-doc')}>
                      {item.type === 'deck' ? <Presentation size={19} /> : <FileText size={19} />}
                    </span>
                    <span className="recent-copy">
                      <strong>{item.title}</strong>
                      <span>{item.meta}</span>
                    </span>
                    <span className="recent-time">{formatRelativeTime(item.updatedAt)}</span>
                    <ArrowRight size={17} className="recent-arrow" />
                  </button>
                ))}
              </div>
            ) : (
              <div className="mini-empty">
                <FileText size={20} />
                <div>
                  <strong>No work here yet.</strong>
                  <span>Start a document or a slide deck and it will show up here.</span>
                </div>
              </div>
            )}
          </section>
        </div>

        <aside className="dash-side">
          <section className="card quick-card">
            <div className="card-head">
              <h2 className="card-title">Quick start</h2>
            </div>
            <div className="quick-grid">
              <button type="button" className="quick-action quick-write" onClick={() => navigate('/documents?new=1')}>
                <span className="quick-icon">
                  <FileText size={20} />
                </span>
                <span className="quick-copy">
                  <strong>Write</strong>
                  <span>Essays, labs & notes</span>
                </span>
              </button>
              <button type="button" className="quick-action quick-read" onClick={() => navigate('/reader')}>
                <span className="quick-icon">
                  <BookOpen size={20} />
                </span>
                <span className="quick-copy">
                  <strong>Read & convert</strong>
                  <span>PDF, Word, text & more</span>
                </span>
              </button>
              <button type="button" className="quick-action quick-slides" onClick={() => navigate('/slides?new=1')}>
                <span className="quick-icon">
                  <Presentation size={20} />
                </span>
                <span className="quick-copy">
                  <strong>Design slides</strong>
                  <span>From notes to a deck</span>
                </span>
              </button>
              <button type="button" className="quick-action quick-plan" onClick={() => navigate('/planner')}>
                <span className="quick-icon">
                  <ListChecks size={20} />
                </span>
                <span className="quick-copy">
                  <strong>Plan</strong>
                  <span>Deadlines & focus time</span>
                </span>
              </button>
            </div>
          </section>

          <section className="card glance-card">
            <div className="card-head">
              <h2 className="card-title">At a glance</h2>
              <span className="pill pill-soft">This semester</span>
            </div>
            <div className="glance-grid">
              <button type="button" className="glance-stat" onClick={() => navigate('/documents')}>
                <strong>{docs.length}</strong>
                <span>Documents</span>
              </button>
              <button type="button" className="glance-stat" onClick={() => navigate('/slides')}>
                <strong>{decks.length}</strong>
                <span>Decks</span>
              </button>
              <button type="button" className="glance-stat" onClick={() => navigate('/planner')}>
                <strong>{openTasks.length}</strong>
                <span>Open tasks</span>
              </button>
            </div>
            <div className="progress-block">
              <div className="progress-label">
                <span>Task progress</span>
                <span>
                  {completed} of {tasks.length} done
                </span>
              </div>
              <div className="progress-track" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
                <span style={{ width: `${progress}%` }} />
              </div>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
