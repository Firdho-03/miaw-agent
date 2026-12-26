import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  CircleCheck,
  Download,
  FileText,
  ListChecks,
  Pause,
  Pencil,
  Play,
  Plus,
  Presentation,
  RotateCcw,
  Timer,
  Trash2,
  Upload,
} from 'lucide-react';
import { ConfirmDialog, Field, Modal, PageHeader, Segmented } from '../components/ui';
import { getAssignmentResources, type AssignmentResources } from '../lib/assignments';
import { downloadText } from '../lib/files';
import { useRouter } from '../lib/router';
import { useApp } from '../lib/store';
import { PRIORITY_LABELS, tasksFromCSV, tasksToCSV, tasksToICS } from '../lib/study';
import type { Priority, Task } from '../types';
import { addDaysISO, cx, dueLabel, isOverdue, pluralize, todayISO } from '../lib/utils';

type Filter = 'all' | 'open' | 'done';
type TimerMode = 'focus' | 'break';

const PRIORITY_ORDER: Record<Priority, number> = { high: 0, medium: 1, low: 2 };
const FOCUS_SECONDS = 25 * 60;
const BREAK_SECONDS = 5 * 60;
const RING_RADIUS = 54;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

interface TaskFormState {
  title: string;
  course: string;
  due: string;
  priority: Priority;
  notes: string;
}

const EMPTY_FORM: TaskFormState = {
  title: '',
  course: '',
  due: '',
  priority: 'medium',
  notes: '',
};
const EMPTY_RESOURCES: AssignmentResources = { documents: [], readings: [], savedReadings: [], decks: [] };

function formatClock(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function Planner() {
  const { tasks, docs, decks, readings, addTask, updateTask, deleteTask, importTasks, notify } = useApp();
  const { navigate } = useRouter();
  const [filter, setFilter] = useState<Filter>('all');
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<TaskFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmTask, setConfirmTask] = useState<Task | null>(null);
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<TimerMode>('focus');
  const [secondsLeft, setSecondsLeft] = useState(FOCUS_SECONDS);
  const [running, setRunning] = useState(false);
  const [sessions, setSessions] = useState(0);

  const today = todayISO();
  const weekEnd = addDaysISO(7);

  const openTasks = useMemo(
    () =>
      tasks
        .filter((task) => !task.done)
        .sort((a, b) => a.due.localeCompare(b.due) || PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]),
    [tasks],
  );
  const completedTasks = useMemo(
    () => tasks.filter((task) => task.done).sort((a, b) => b.due.localeCompare(a.due)),
    [tasks],
  );
  const dueNow = openTasks.filter((task) => task.due <= today).length;

  const resourceMap = useMemo(
    () => new Map(tasks.map((task) => [task.id, getAssignmentResources(task, docs, decks, readings)])),
    [tasks, docs, decks, readings],
  );

  const groups = useMemo(() => {
    const result: { key: string; label: string; hint: string; items: Task[] }[] = [];
    if (filter !== 'done') {
      const buckets: Record<string, Task[]> = { overdue: [], today: [], week: [], later: [] };
      openTasks.forEach((task) => {
        if (task.due < today) buckets.overdue.push(task);
        else if (task.due === today) buckets.today.push(task);
        else if (task.due <= weekEnd) buckets.week.push(task);
        else buckets.later.push(task);
      });
      if (buckets.overdue.length) result.push({ key: 'overdue', label: 'Overdue', hint: 'Give these a little care first', items: buckets.overdue });
      if (buckets.today.length) result.push({ key: 'today', label: 'Today', hint: 'Your focus for the day', items: buckets.today });
      if (buckets.week.length) result.push({ key: 'week', label: 'Next 7 days', hint: 'Coming up soon', items: buckets.week });
      if (buckets.later.length) result.push({ key: 'later', label: 'Later', hint: 'On the horizon', items: buckets.later });
    }
    if (filter !== 'open' && completedTasks.length) {
      result.push({ key: 'done', label: 'Completed', hint: 'Finished — nicely done', items: completedTasks });
    }
    return result;
  }, [filter, openTasks, completedTasks, today, weekEnd]);

  /* ------------------------------ Focus timer ----------------------------- */

  useEffect(() => {
    if (!running) return;
    const interval = window.setInterval(() => {
      setSecondsLeft((value) => Math.max(0, value - 1));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [running]);

  useEffect(() => {
    if (secondsLeft > 0 || !running) return;
    setRunning(false);
    if (mode === 'focus') {
      setSessions((value) => value + 1);
      notify('Focus session complete. Take a five-minute break.');
      setMode('break');
      setSecondsLeft(BREAK_SECONDS);
    } else {
      notify('Break is over. Ready for another focus round?');
      setMode('focus');
      setSecondsLeft(FOCUS_SECONDS);
    }
  }, [secondsLeft, running, mode, notify]);

  const timerDuration = mode === 'focus' ? FOCUS_SECONDS : BREAK_SECONDS;
  const timerProgress = 1 - secondsLeft / timerDuration;
  const ringOffset = RING_CIRCUMFERENCE * (1 - timerProgress);

  const selectTimerMode = (nextMode: TimerMode) => {
    setMode(nextMode);
    setRunning(false);
    setSecondsLeft(nextMode === 'focus' ? FOCUS_SECONDS : BREAK_SECONDS);
  };

  const resetTimer = () => {
    setRunning(false);
    setSecondsLeft(mode === 'focus' ? FOCUS_SECONDS : BREAK_SECONDS);
  };

  const timerStartLabel = running
    ? 'Pause'
    : secondsLeft === timerDuration
      ? mode === 'focus'
        ? 'Start focus'
        : 'Start break'
      : 'Resume';

  /* ------------------------------- Task modal ----------------------------- */

  const openNewTask = () => {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, due: today });
    setFormError(null);
    setTaskModalOpen(true);
  };

  const openEditTask = (task: Task) => {
    setEditingId(task.id);
    setForm({
      title: task.title,
      course: task.course,
      due: task.due,
      priority: task.priority,
      notes: task.notes,
    });
    setFormError(null);
    setTaskModalOpen(true);
  };

  const closeTaskModal = () => {
    setTaskModalOpen(false);
    setEditingId(null);
    setFormError(null);
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!form.title.trim()) {
      setFormError('Give your task a short, clear name.');
      return;
    }
    if (!form.due) {
      setFormError('Choose a due date for this task.');
      return;
    }
    if (editingId) {
      updateTask(editingId, {
        title: form.title.trim(),
        course: form.course.trim(),
        due: form.due,
        priority: form.priority,
        notes: form.notes.trim(),
      });
      notify('Task updated.');
    } else {
      addTask({
        title: form.title.trim(),
        course: form.course.trim(),
        due: form.due,
        priority: form.priority,
        notes: form.notes.trim(),
      });
      notify('Task added to your planner.');
    }
    closeTaskModal();
  };

  /* ------------------------------ Planner files --------------------------- */

  const handleImport = async (file: File | undefined) => {
    if (!file) return;
    setImporting(true);
    try {
      if (!/\.csv$/i.test(file.name) && file.type !== 'text/csv') {
        notify('Choose a CSV file to import tasks.', 'error');
        return;
      }
      const text = await file.text();
      const parsed = tasksFromCSV(text);
      if (!parsed.length) {
        notify('No tasks found in that CSV. Check that it has a title column or a title in the first column.', 'error');
        return;
      }
      const count = importTasks(parsed);
      setFilter('all');
      notify(`${count} ${pluralize(count, 'task')} imported into your planner.`);
    } catch (error) {
      console.error(error);
      notify('MIAW agent could not import that CSV file.', 'error');
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const exportCsv = () => {
    downloadText(tasksToCSV(tasks), 'miaw-agent-study-planner.csv', 'text/csv;charset=utf-8');
    notify('Task list exported as CSV.');
  };

  const exportCalendar = () => {
    if (!tasks.length) {
      notify('Add a task before exporting a calendar file.', 'info');
      return;
    }
    downloadText(tasksToICS(tasks), 'miaw-agent-study-planner.ics', 'text/calendar;charset=utf-8');
    notify('Calendar file exported. Open it to add deadlines to your calendar app.');
  };

  const emptyMessage =
    filter === 'done'
      ? { title: 'Nothing completed yet.', text: 'Check off a task when it is done and it will land here.' }
      : filter === 'open'
        ? { title: 'No open tasks.', text: 'A clear list. Add something new when you are ready.' }
        : { title: 'Your planner is a blank page.', text: 'Add your first deadline, or import a CSV task list.' };

  return (
    <div className="page-enter planner-page">
      <PageHeader
        eyebrow="Study planner & assignments"
        title="Plan the week. Finish the work."
        subtitle="Keep deadlines, courses, and priorities in one calm list. Open a task to see its documents, readings, and decks, or use the focus timer and export your plan."
        actions={
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              className="visually-hidden"
              onChange={(event) => void handleImport(event.target.files?.[0])}
            />
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => fileInputRef.current?.click()}
              disabled={importing}
            >
              <Upload size={17} />
              {importing ? 'Importing…' : 'Import CSV'}
            </button>
            <button type="button" className="btn btn-accent" onClick={openNewTask}>
              <Plus size={18} />
              Add task
            </button>
          </>
        }
      />

      <div className="planner-stats">
        <div className="planner-stat stat-open">
          <span className="planner-stat-icon">
            <ListChecks size={19} />
          </span>
          <div>
            <strong>{openTasks.length}</strong>
            <span>Open {pluralize(openTasks.length, 'task')}</span>
          </div>
        </div>
        <div className="planner-stat stat-due">
          <span className="planner-stat-icon">
            <CalendarDays size={19} />
          </span>
          <div>
            <strong>{dueNow}</strong>
            <span>Due today or earlier</span>
          </div>
        </div>
        <div className="planner-stat stat-done">
          <span className="planner-stat-icon">
            <CircleCheck size={19} />
          </span>
          <div>
            <strong>{completedTasks.length}</strong>
            <span>Completed</span>
          </div>
        </div>
      </div>

      <div className="planner-layout">
        <section className="card planner-card">
          <div className="planner-card-head">
            <div>
              <div className="eyebrow">Deadlines & to-dos</div>
              <h2 className="card-title">Your tasks</h2>
            </div>
            <Segmented
              value={filter}
              onChange={setFilter}
              size="sm"
              ariaLabel="Filter tasks"
              options={[
                { value: 'all', label: `All (${tasks.length})` },
                { value: 'open', label: `Open (${openTasks.length})` },
                { value: 'done', label: `Done (${completedTasks.length})` },
              ]}
            />
          </div>

          {groups.length > 0 ? (
            <div className="task-groups">
              {groups.map((group) => (
                <div className="task-group" key={group.key}>
                  <div className="task-group-head">
                    <span className={cx('task-group-title', group.key === 'overdue' && 'is-overdue')}>{group.label}</span>
                    <span className="task-group-count">{group.items.length}</span>
                    <span className="task-group-hint">{group.hint}</span>
                  </div>
                  <ul className="planner-list">
                    {group.items.map((task) => {
                      const resources = resourceMap.get(task.id) ?? EMPTY_RESOURCES;
                      const readingCount = resources.readings.length + resources.savedReadings.length;
                      return (
                        <li key={task.id} className={cx('planner-task', task.done && 'is-done')}>
                          <button
                            type="button"
                            className={cx('task-check', task.done && 'is-checked')}
                            aria-label={task.done ? `Mark “${task.title}” as open` : `Mark “${task.title}” as done`}
                            aria-pressed={task.done}
                            onClick={() => updateTask(task.id, { done: !task.done })}
                          >
                            <Check size={13} strokeWidth={3} />
                          </button>
                          <div className="planner-task-copy">
                            <button
                              type="button"
                              className="planner-task-title"
                              title="Open assignment"
                              onClick={() => navigate(`/assignments/${task.id}`)}
                            >
                              {task.title}
                            </button>
                            <div className="planner-task-meta">
                              {task.course && <span className="tag">{task.course}</span>}
                              <span className={cx('due-text', !task.done && isOverdue(task.due) && 'is-overdue')}>
                                {task.done ? `Due ${dueLabel(task.due).toLowerCase()}` : dueLabel(task.due)}
                              </span>
                              <span className={cx('priority-pill', `priority-${task.priority}`)}>{task.priority}</span>
                            </div>
                            <div className="assignment-index-materials">
                              <span>
                                <FileText size={14} />
                                {resources.documents.length} {pluralize(resources.documents.length, 'document')}
                              </span>
                              <span>
                                <BookOpen size={14} />
                                {readingCount} {pluralize(readingCount, 'reading')}
                              </span>
                              <span>
                                <Presentation size={14} />
                                {resources.decks.length} {pluralize(resources.decks.length, 'deck')}
                              </span>
                            </div>
                            {task.notes && <p className="planner-task-notes">{task.notes}</p>}
                          </div>
                          <div className="planner-task-tools">
                            <div className="planner-task-actions">
                              <button
                                type="button"
                                className="icon-btn"
                                aria-label={`Edit “${task.title}”`}
                                title="Edit task"
                                onClick={() => openEditTask(task)}
                              >
                                <Pencil size={16} />
                              </button>
                              <button
                                type="button"
                                className="icon-btn icon-btn-danger"
                                aria-label={`Delete “${task.title}”`}
                                title="Delete task"
                                onClick={() => setConfirmTask(task)}
                              >
                                <Trash2 size={16} />
                              </button>
                            </div>
                            <button
                              type="button"
                              className="btn btn-dark btn-sm planner-task-open"
                              onClick={() => navigate(`/assignments/${task.id}`)}
                            >
                              Open
                              <ArrowRight size={15} />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          ) : (
            <div className="mini-empty planner-empty">
              <CircleCheck size={22} />
              <div>
                <strong>{emptyMessage.title}</strong>
                <span>{emptyMessage.text}</span>
              </div>
              {filter !== 'done' && (
                <button type="button" className="btn btn-dark btn-sm" onClick={openNewTask}>
                  <Plus size={15} />
                  Add task
                </button>
              )}
            </div>
          )}
        </section>

        <aside className="planner-side">
          <section className="card timer-card">
            <div className="eyebrow">Deep work</div>
            <h2 className="card-title">Focus timer</h2>
            <Segmented
              value={mode}
              onChange={selectTimerMode}
              size="sm"
              ariaLabel="Timer mode"
              options={[
                { value: 'focus', label: 'Focus · 25 min' },
                { value: 'break', label: 'Break · 5 min' },
              ]}
            />
            <div className="timer-body">
              <div className="timer-ring-wrap">
                <svg className="timer-ring" viewBox="0 0 128 128" aria-hidden="true">
                  <circle className="timer-ring-bg" cx="64" cy="64" r={RING_RADIUS} />
                  <circle
                    className={cx('timer-ring-progress', mode === 'break' && 'is-break')}
                    cx="64"
                    cy="64"
                    r={RING_RADIUS}
                    strokeDasharray={RING_CIRCUMFERENCE}
                    strokeDashoffset={ringOffset}
                  />
                </svg>
                <div className="timer-time" aria-live="off">
                  <strong>{formatClock(secondsLeft)}</strong>
                  <span>{mode === 'focus' ? 'Focus' : 'Break'}</span>
                </div>
              </div>
              <div className="timer-actions">
                <button
                  type="button"
                  className={cx('btn', running ? 'btn-dark' : 'btn-accent')}
                  onClick={() => setRunning((value) => !value)}
                  disabled={secondsLeft === 0}
                >
                  {running ? <Pause size={17} /> : <Play size={17} />}
                  {timerStartLabel}
                </button>
                <button type="button" className="btn btn-secondary" onClick={resetTimer}>
                  <RotateCcw size={16} />
                  Reset
                </button>
              </div>
            </div>
            <div className="timer-sessions">
              <Timer size={15} />
              <span>
                {sessions === 0
                  ? 'No focus sessions yet today. One round is 25 minutes.'
                  : `${sessions} focus ${pluralize(sessions, 'session')} completed today.`}
              </span>
            </div>
          </section>

          <section className="card export-card">
            <div className="eyebrow">Take it with you</div>
            <h2 className="card-title">Export your plan</h2>
            <p className="side-desc">Use the files in your calendar, spreadsheet, or study group.</p>
            <button type="button" className="btn btn-secondary btn-block" onClick={exportCalendar}>
              <CalendarDays size={17} />
              Download calendar (.ics)
            </button>
            <button type="button" className="btn btn-secondary btn-block" onClick={exportCsv}>
              <Download size={17} />
              Export tasks (.csv)
            </button>
            <p className="export-note">
              CSV columns: title, course, due date, priority, done, notes. Import the same file later to bring tasks back.
            </p>
          </section>
        </aside>
      </div>

      <Modal
        open={taskModalOpen}
        onClose={closeTaskModal}
        title={editingId ? 'Edit task' : 'Add a task'}
        description={editingId ? 'Update the details and keep moving.' : 'A small, clear next step is easier to start.'}
        size="md"
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={closeTaskModal}>
              Cancel
            </button>
            <button type="submit" form="task-form" className="btn btn-accent">
              {editingId ? 'Save changes' : 'Add task'}
            </button>
          </>
        }
      >
        <form id="task-form" className="modal-form" onSubmit={handleSubmit}>
          <Field label="Task" className="span-two">
            <input
              value={form.title}
              onChange={(event) => setForm({ ...form, title: event.target.value })}
              placeholder="e.g. Finish the PSYC 204 essay draft"
              autoFocus
            />
          </Field>
          <Field label="Course or area (optional)">
            <input
              value={form.course}
              onChange={(event) => setForm({ ...form, course: event.target.value })}
              placeholder="e.g. PSYC 204"
            />
          </Field>
          <Field label="Due date">
            <input
              type="date"
              value={form.due}
              onChange={(event) => setForm({ ...form, due: event.target.value })}
            />
          </Field>
          <Field label="Priority">
            <select
              value={form.priority}
              onChange={(event) => setForm({ ...form, priority: event.target.value as Priority })}
            >
              <option value="high">{PRIORITY_LABELS.high}</option>
              <option value="medium">{PRIORITY_LABELS.medium}</option>
              <option value="low">{PRIORITY_LABELS.low}</option>
            </select>
          </Field>
          <Field label="Notes (optional)" className="span-two">
            <textarea
              rows={3}
              value={form.notes}
              onChange={(event) => setForm({ ...form, notes: event.target.value })}
              placeholder="Anything you want to remember when you come back to this task."
            />
          </Field>
          {formError && (
            <div className="inline-error span-two" role="alert">
              {formError}
            </div>
          )}
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmTask)}
        title="Delete this task?"
        message={confirmTask ? `“${confirmTask.title}” will be removed from your planner.` : ''}
        confirmLabel="Delete task"
        onClose={() => setConfirmTask(null)}
        onConfirm={() => {
          if (confirmTask) deleteTask(confirmTask.id);
          setConfirmTask(null);
        }}
      />
    </div>
  );
}
