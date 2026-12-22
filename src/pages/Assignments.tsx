import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  FileText,
  Link2,
  ListChecks,
  Pause,
  Pencil,
  Play,
  Plus,
  Presentation,
  RotateCcw,
  Timer,
  Trash2,
} from 'lucide-react';
import { Field, Modal, PageHeader, Segmented } from '../components/ui';
import {
  courseCodeLabel,
  effectiveCourseForTask,
  getAssignmentResources,
  isLinkedToTask,
  type AssignmentResources,
} from '../lib/assignments';
import { resolveSlideSettings } from '../lib/config';
import { countMarkdownWords, countWords, markdownToPlainText } from '../lib/markdown';
import { useRouter } from '../lib/router';
import { createBlankDeck } from '../lib/slides';
import { useApp } from '../lib/store';
import { PRIORITY_LABELS } from '../lib/study';
import { kindLabel } from '../lib/templates';
import type { Priority, Task } from '../types';
import {
  cx,
  dueLabel,
  formatLongDate,
  formatRelativeTime,
  isOverdue,
  parseISODate,
  pluralize,
  uid,
} from '../lib/utils';

const PRIORITY_ORDER: Record<Priority, number> = { high: 0, medium: 1, low: 2 };
const EMPTY_RESOURCES: AssignmentResources = { documents: [], readings: [], savedReadings: [], decks: [] };
type LinkKind = 'documents' | 'readings' | 'decks';
type FocusMode = 'focus' | 'break';
const FOCUS_SECONDS = 25 * 60;
const BREAK_SECONDS = 5 * 60;
const RING_RADIUS = 54;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function formatClock(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

interface TaskFormState {
  title: string;
  course: string;
  due: string;
  priority: Priority;
  notes: string;
}

function taskToForm(task: Task): TaskFormState {
  return {
    title: task.title,
    course: task.course,
    due: task.due,
    priority: task.priority,
    notes: task.notes,
  };
}

export function Assignments() {
  const { tasks, docs, decks, readings, updateTask } = useApp();
  const { navigate } = useRouter();

  const openTasks = useMemo(
    () =>
      tasks
        .filter((task) => !task.done)
        .sort((a, b) => a.due.localeCompare(b.due) || PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]),
    [tasks],
  );
  const doneTasks = useMemo(
    () => tasks.filter((task) => task.done).sort((a, b) => b.due.localeCompare(a.due)),
    [tasks],
  );

  const groups = useMemo(() => {
    const result: { key: string; label: string; hint: string; items: Task[] }[] = [];
    if (openTasks.length) {
      result.push({ key: 'open', label: 'Open assignments', hint: 'Pick one and keep everything for it together', items: openTasks });
    }
    if (doneTasks.length) {
      result.push({ key: 'done', label: 'Completed', hint: 'Finished — nicely done', items: doneTasks });
    }
    return result;
  }, [openTasks, doneTasks]);

  const resourceMap = useMemo(
    () => new Map(tasks.map((task) => [task.id, getAssignmentResources(task, docs, decks, readings)])),
    [tasks, docs, decks, readings],
  );

  return (
    <div className="page-enter assignments-page">
      <PageHeader
        eyebrow="Assignments"
        title="One assignment. Everything in one place."
        subtitle="Open a task to see its notes, documents, readings, and decks together. Finish the work without moving between sections."
        actions={
          <button type="button" className="btn btn-secondary" onClick={() => navigate('/planner')}>
            <ListChecks size={17} />
            Open planner
          </button>
        }
      />

      {groups.length > 0 ? (
        <section className="card assignment-index-card" aria-label="Your assignments">
          {groups.map((group) => (
            <div className="task-group" key={group.key}>
              <div className="task-group-head">
                <span className="task-group-title">{group.label}</span>
                <span className="task-group-count">{group.items.length}</span>
                <span className="task-group-hint">{group.hint}</span>
              </div>
              <ul className="planner-list">
                {group.items.map((task) => {
                  const resources = resourceMap.get(task.id) ?? EMPTY_RESOURCES;
                  return (
                    <li key={task.id} className={cx('planner-task assignment-index-row', task.done && 'is-done')}>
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
                            {resources.readings.length + resources.savedReadings.length}{' '}
                            {pluralize(resources.readings.length + resources.savedReadings.length, 'reading')}
                          </span>
                          <span>
                            <Presentation size={14} />
                            {resources.decks.length} {pluralize(resources.decks.length, 'deck')}
                          </span>
                        </div>
                      </div>
                      <div className="assignment-index-actions">
                        <button
                          type="button"
                          className="btn btn-dark btn-sm"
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
        </section>
      ) : (
        <div className="empty-card">
          <div className="empty-art">
            <ListChecks size={30} />
          </div>
          <h3>No assignments yet.</h3>
          <p>Add a task in the planner, then come back to see its work in one place.</p>
          <button type="button" className="btn btn-accent" onClick={() => navigate('/planner')}>
            Open planner
          </button>
        </div>
      )}
    </div>
  );
}

export function AssignmentView({ taskId }: { taskId: string }) {
  const {
    tasks,
    docs,
    decks,
    readings,
    config,
    updateTask,
    updateDoc,
    updateDeck,
    updateReading,
    createDoc,
    addDeck,
    notify,
  } = useApp();
  const { navigate } = useRouter();
  const task = tasks.find((item) => item.id === taskId) ?? null;

  const [editOpen, setEditOpen] = useState(false);
  const [linkKind, setLinkKind] = useState<LinkKind | null>(null);
  const [form, setForm] = useState<TaskFormState>({
    title: '',
    course: '',
    due: '',
    priority: 'medium',
    notes: '',
  });
  const [formError, setFormError] = useState<string | null>(null);

  const [newStep, setNewStep] = useState('');
  const [timerMode, setTimerMode] = useState<FocusMode>('focus');
  const [secondsLeft, setSecondsLeft] = useState(FOCUS_SECONDS);
  const [running, setRunning] = useState(false);
  const tasksRef = useRef(tasks);

  useEffect(() => {
    tasksRef.current = tasks;
  }, [tasks]);

  useEffect(() => {
    setRunning(false);
    setTimerMode('focus');
    setSecondsLeft(FOCUS_SECONDS);
    setNewStep('');
  }, [taskId]);

  useEffect(() => {
    if (!running) return;
    const interval = window.setInterval(() => {
      setSecondsLeft((value) => Math.max(0, value - 1));
      if (timerMode === 'focus') {
        const current = tasksRef.current.find((item) => item.id === taskId)?.focusSeconds ?? 0;
        updateTask(taskId, { focusSeconds: current + 1 });
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [running, timerMode, taskId, updateTask]);

  useEffect(() => {
    if (secondsLeft > 0 || !running) return;
    setRunning(false);
    if (timerMode === 'focus') {
      notify('Focus session complete. Take a five-minute break.');
      setTimerMode('break');
      setSecondsLeft(BREAK_SECONDS);
    } else {
      notify('Break is over. Ready for another focus round?');
      setTimerMode('focus');
      setSecondsLeft(FOCUS_SECONDS);
    }
  }, [secondsLeft, running, timerMode, notify]);

  const resources = useMemo(
    () => (task ? getAssignmentResources(task, docs, decks, readings) : EMPTY_RESOURCES),
    [task, docs, decks, readings],
  );
  const course = task ? effectiveCourseForTask(task, docs, decks, readings) : '';

  const linkable = useMemo(() => {
    if (!task) return { documents: [], readingDocs: [], savedReadings: [], decks: [] };
    const isFree = (item: { course: string; taskIds?: string[] }) => !isLinkedToTask(item, task, docs, decks, readings);
    const readingDocs = docs.filter((doc) => doc.kind === 'notes' && isFree(doc));
    return {
      documents: docs.filter((doc) => doc.kind !== 'notes' && isFree(doc)),
      readingDocs,
      savedReadings: readings.filter(isFree),
      decks: decks.filter(isFree),
    };
  }, [task, docs, decks, readings]);

  if (!task) {
    return (
      <div className="page-enter assignment-page">
        <div className="assignment-topbar">
          <button type="button" className="back-btn" onClick={() => navigate('/assignments')}>
            <ArrowLeft size={16} />
            Assignments
          </button>
        </div>
        <div className="empty-card">
          <div className="empty-art">
            <ListChecks size={30} />
          </div>
          <h3>We could not find that assignment.</h3>
          <p>It may have been removed from the planner. Choose another assignment to keep working.</p>
          <button type="button" className="btn btn-accent" onClick={() => navigate('/assignments')}>
            Back to assignments
          </button>
        </div>
      </div>
    );
  }

  const openEdit = () => {
    setForm(taskToForm(task));
    setFormError(null);
    setEditOpen(true);
  };

  const closeEdit = () => {
    setEditOpen(false);
    setFormError(null);
  };

  const toggleDone = () => {
    updateTask(task.id, { done: !task.done });
    notify(task.done ? 'Assignment reopened.' : 'Assignment marked done.');
  };

  const handleEditSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!form.title.trim()) {
      setFormError('Give your task a short, clear name.');
      return;
    }
    if (!form.due) {
      setFormError('Choose a due date for this task.');
      return;
    }
    updateTask(task.id, {
      title: form.title.trim(),
      course: form.course.trim(),
      due: form.due,
      priority: form.priority,
      notes: form.notes.trim(),
    });
    closeEdit();
    notify('Task updated.');
  };

  const startDocument = (kind: 'blank' | 'notes') => {
    if (!course) return;
    const doc = createDoc(kind);
    updateDoc(doc.id, { course, taskIds: [taskId] });
    notify(kind === 'notes' ? 'Reading notes started for this assignment.' : 'New document started for this assignment.');
    navigate(`/documents/${doc.id}?task=${taskId}`);
  };

  const startDeck = () => {
    if (!course) return;
    const settings = resolveSlideSettings(config);
    const base = createBlankDeck(`${courseCodeLabel(course) || 'Assignment'} presentation`, settings.themeId);
    const deck = addDeck({ title: base.title, course, themeId: base.themeId, slides: base.slides, taskIds: [taskId] });
    notify('New deck started for this assignment.');
    navigate(`/slides/${deck.id}?task=${taskId}`);
  };

  const steps = task.steps ?? [];
  const stepsDone = steps.filter((step) => step.done).length;
  const focusTotal = task.focusSeconds ?? 0;
  const timerDuration = timerMode === 'focus' ? FOCUS_SECONDS : BREAK_SECONDS;
  const ringOffset = RING_CIRCUMFERENCE * (1 - secondsLeft / timerDuration);

  const selectTimerMode = (nextMode: FocusMode) => {
    setTimerMode(nextMode);
    setRunning(false);
    setSecondsLeft(nextMode === 'focus' ? FOCUS_SECONDS : BREAK_SECONDS);
  };

  const resetTimer = () => {
    setRunning(false);
    setSecondsLeft(timerDuration);
  };

  const addStep = (event: FormEvent) => {
    event.preventDefault();
    const label = newStep.trim();
    if (!label) return;
    updateTask(task.id, { steps: [...steps, { id: uid('step'), text: label, done: false }] });
    setNewStep('');
  };

  const toggleStep = (stepId: string) => {
    updateTask(task.id, {
      steps: steps.map((step) => (step.id === stepId ? { ...step, done: !step.done } : step)),
    });
  };

  const removeStep = (stepId: string) => {
    updateTask(task.id, { steps: steps.filter((step) => step.id !== stepId) });
  };

  const timerStartLabel = running
    ? 'Pause'
    : secondsLeft === timerDuration
      ? timerMode === 'focus'
        ? 'Start focus'
        : 'Start break'
      : 'Resume';

  const linkCourse = (current: string) => (current.trim() ? current : course || task?.course.trim() || '');

  const linkDoc = (id: string) => {
    const item = docs.find((doc) => doc.id === id);
    if (!item) return;
    const nextLinks = Array.from(new Set([...(item.taskIds ?? []), taskId]));
    updateDoc(id, { taskIds: nextLinks, course: linkCourse(item.course) });
    notify(`Linked “${item.title || 'Untitled document'}” to this assignment.`);
  };

  const linkSavedReading = (id: string) => {
    const item = readings.find((reading) => reading.id === id);
    if (!item) return;
    const nextLinks = Array.from(new Set([...item.taskIds, taskId]));
    updateReading(id, { taskIds: nextLinks, course: linkCourse(item.course) });
    notify(`Linked “${item.title || 'Untitled reading'}” to this assignment.`);
  };

  const linkDeck = (id: string) => {
    const item = decks.find((deck) => deck.id === id);
    if (!item) return;
    const nextLinks = Array.from(new Set([...(item.taskIds ?? []), taskId]));
    updateDeck(id, { taskIds: nextLinks, course: linkCourse(item.course) });
    notify(`Linked “${item.title || 'Untitled presentation'}” to this assignment.`);
  };

  const linkTitle =
    linkKind === 'documents' ? 'Link an existing document' : linkKind === 'readings' ? 'Link an existing reading' : 'Link an existing deck';
  const noLinkables =
    linkKind === 'documents'
      ? linkable.documents.length === 0
      : linkKind === 'readings'
        ? linkable.readingDocs.length + linkable.savedReadings.length === 0
        : linkable.decks.length === 0;

  const noteText = task.notes.trim();
  const priorityNote =
    task.priority === 'high' ? 'Do this first' : task.priority === 'medium' ? 'Normal pace' : 'When you have time';

  return (
    <div className="page-enter assignment-page">
      <div className="assignment-topbar">
        <button type="button" className="back-btn" onClick={() => navigate('/assignments')}>
          <ArrowLeft size={16} />
          Assignments
        </button>
        <span className={cx('pill', task.done ? 'pill-teal' : 'pill-accent')}>
          {task.done ? 'Completed' : 'Open'}
        </span>
      </div>

      <PageHeader
        eyebrow={course || 'General assignment'}
        title={task.title}
        subtitle={
          task.done
            ? 'This assignment is marked done. Reopen it if you need to keep working.'
            : 'Keep the task, writing, readings, and slides for this assignment in one place.'
        }
        actions={
          <>
            <button type="button" className="btn btn-secondary" onClick={openEdit}>
              <Pencil size={16} />
              Edit task
            </button>
            <button
              type="button"
              className={cx('btn', task.done ? 'btn-secondary' : 'btn-accent')}
              onClick={toggleDone}
            >
              <Check size={17} />
              {task.done ? 'Reopen' : 'Mark done'}
            </button>
          </>
        }
      />

      <section className="card assignment-task-card" aria-label="Task notes and details">
        <div className="assignment-task-notes">
          <div className="eyebrow">Task notes</div>
          <p className={cx('assignment-task-note-text', !noteText && 'is-empty')}>
            {noteText || 'No notes yet. Add steps, questions, or a checklist so you can pick up where you left off.'}
          </p>
        </div>
        <div className="assignment-facts">
          <div className="assignment-fact">
            <span>
              <CalendarDays size={14} />
              Due
            </span>
            <strong className={cx(!task.done && isOverdue(task.due) && 'is-overdue')}>{dueLabel(task.due)}</strong>
            <small>{formatLongDate(parseISODate(task.due))}</small>
          </div>
          <div className="assignment-fact">
            <span>Priority</span>
            <strong>{PRIORITY_LABELS[task.priority]}</strong>
            <small>{priorityNote}</small>
          </div>
          <div className="assignment-fact">
            <span>Status</span>
            <strong>{task.done ? 'Completed' : 'In progress'}</strong>
            <small>{task.done ? 'Nice work.' : 'Still open'}</small>
          </div>
        </div>
      </section>

      <div className="assignment-work-grid">
        <section className="card assignment-steps-card" aria-labelledby="assignment-steps-heading">
          <div className="assignment-panel-head">
            <span className="assignment-panel-icon">
              <ListChecks size={19} />
            </span>
            <div className="assignment-panel-copy">
              <h2 id="assignment-steps-heading" className="card-title">
                Steps
              </h2>
              <p>Break the work into small next actions.</p>
            </div>
            <span className="pill pill-soft">
              {stepsDone}/{steps.length}
            </span>
          </div>

          {steps.length > 0 ? (
            <>
              <div className="goal-track assignment-step-track" aria-hidden="true">
                <span style={{ width: `${steps.length ? Math.round((stepsDone / steps.length) * 100) : 0}%` }} />
              </div>
              <ul className="assignment-step-list">
                {steps.map((step) => (
                  <li key={step.id} className={cx('assignment-step', step.done && 'is-done')}>
                    <button
                      type="button"
                      className={cx('task-check', step.done && 'is-checked')}
                      aria-label={step.done ? `Mark “${step.text}” as open` : `Mark “${step.text}” as done`}
                      aria-pressed={step.done}
                      onClick={() => toggleStep(step.id)}
                    >
                      <Check size={13} strokeWidth={3} />
                    </button>
                    <span className="assignment-step-text">{step.text}</span>
                    <button
                      type="button"
                      className="icon-btn icon-btn-danger"
                      title="Remove step"
                      aria-label={`Remove step “${step.text}”`}
                      onClick={() => removeStep(step.id)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <div className="assignment-empty">
              <strong>No steps yet.</strong>
              <span>Add the first small step, for example “Find two sources”.</span>
            </div>
          )}

          <form className="assignment-step-form" onSubmit={addStep}>
            <input
              value={newStep}
              onChange={(event) => setNewStep(event.target.value)}
              placeholder="Add a step…"
              aria-label="New step"
              maxLength={140}
            />
            <button type="submit" className="btn btn-secondary btn-sm" disabled={!newStep.trim()}>
              <Plus size={15} />
              Add step
            </button>
          </form>
        </section>

        <section className="card assignment-timer-card timer-card" aria-labelledby="assignment-timer-heading">
          <div className="eyebrow">Focus on this assignment</div>
          <h2 id="assignment-timer-heading" className="card-title">
            Focus timer
          </h2>
          <Segmented
            value={timerMode}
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
                  className={cx('timer-ring-progress', timerMode === 'break' && 'is-break')}
                  cx="64"
                  cy="64"
                  r={RING_RADIUS}
                  strokeDasharray={RING_CIRCUMFERENCE}
                  strokeDashoffset={ringOffset}
                />
              </svg>
              <div className="timer-time" aria-live="off">
                <strong>{formatClock(secondsLeft)}</strong>
                <span>{timerMode === 'focus' ? 'Focus' : 'Break'}</span>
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
              {focusTotal > 0
                ? focusTotal < 60
                  ? `${focusTotal} sec focused on this assignment.`
                  : `${Math.round(focusTotal / 60)} min focused on this assignment.`
                : 'No focus time yet. One round is 25 minutes.'}
            </span>
          </div>
        </section>
      </div>

      <div className="assignment-materials-grid">
        <section className="card assignment-panel" aria-labelledby="assignment-documents-heading">
          <div className="assignment-panel-head">
            <span className="assignment-panel-icon">
              <FileText size={19} />
            </span>
            <div className="assignment-panel-copy">
              <h2 id="assignment-documents-heading" className="card-title">
                Documents
              </h2>
              <p>Drafts and final writing.</p>
            </div>
            <span className="pill pill-soft">{resources.documents.length}</span>
          </div>

          {resources.documents.length > 0 ? (
            <ul className="assignment-item-list">
              {resources.documents.map((doc) => {
                const words = countMarkdownWords(doc.content);
                return (
                  <li key={doc.id}>
                    <button
                      type="button"
                      className="assignment-item"
                      onClick={() => navigate(`/documents/${doc.id}?task=${taskId}`)}
                    >
                      <span className="assignment-item-icon">
                        <FileText size={17} />
                      </span>
                      <span className="assignment-item-copy">
                        <strong>{doc.title || 'Untitled document'}</strong>
                        <span>
                          {kindLabel(doc.kind)} · {words.toLocaleString()} words · {formatRelativeTime(doc.updatedAt)}
                        </span>
                      </span>
                      <ArrowRight size={15} className="assignment-item-arrow" />
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="assignment-empty">
              <strong>No documents yet.</strong>
              <span>Start a draft here, or link an existing document so it stays with this assignment.</span>
            </div>
          )}

          <div className="assignment-panel-foot">
            {course ? (
              <button type="button" className="text-link" onClick={() => startDocument('blank')}>
                <Plus size={14} />
                New document
              </button>
            ) : (
              <button type="button" className="text-link" onClick={openEdit}>
                <Pencil size={14} />
                Add a course
              </button>
            )}
            <button type="button" className="text-link" onClick={() => setLinkKind('documents')}>
              <Link2 size={14} />
              Link existing
            </button>
            <button type="button" className="text-link" onClick={() => navigate('/documents')}>
              All documents
              <ArrowRight size={14} />
            </button>
          </div>
        </section>

        <section className="card assignment-panel" aria-labelledby="assignment-readings-heading">
          <div className="assignment-panel-head">
            <span className="assignment-panel-icon">
              <BookOpen size={19} />
            </span>
            <div className="assignment-panel-copy">
              <h2 id="assignment-readings-heading" className="card-title">
                Readings
              </h2>
              <p>Reading notes and study guides.</p>
            </div>
            <span className="pill pill-soft">{resources.readings.length + resources.savedReadings.length}</span>
          </div>

          {resources.readings.length + resources.savedReadings.length > 0 ? (
            <ul className="assignment-item-list">
              {resources.savedReadings.map((reading) => {
                const words = countWords(markdownToPlainText(reading.text) || reading.text);
                return (
                  <li key={reading.id}>
                    <button
                      type="button"
                      className="assignment-item"
                      onClick={() => navigate(`/reader?reading=${reading.id}&task=${taskId}`)}
                    >
                      <span className="assignment-item-icon">
                        <BookOpen size={17} />
                      </span>
                      <span className="assignment-item-copy">
                        <strong>{reading.title || 'Untitled reading'}</strong>
                        <span>
                          Saved reading · {reading.kind.toUpperCase()} · {words.toLocaleString()} words ·{' '}
                          {formatRelativeTime(reading.updatedAt)}
                        </span>
                      </span>
                      <ArrowRight size={15} className="assignment-item-arrow" />
                    </button>
                  </li>
                );
              })}
              {resources.readings.map((doc) => {
                const words = countMarkdownWords(doc.content);
                return (
                  <li key={doc.id}>
                    <button
                      type="button"
                      className="assignment-item"
                      onClick={() => navigate(`/documents/${doc.id}?task=${taskId}`)}
                    >
                      <span className="assignment-item-icon">
                        <BookOpen size={17} />
                      </span>
                      <span className="assignment-item-copy">
                        <strong>{doc.title || 'Untitled study notes'}</strong>
                        <span>
                          {kindLabel(doc.kind)} · {words.toLocaleString()} words · {formatRelativeTime(doc.updatedAt)}
                        </span>
                      </span>
                      <ArrowRight size={15} className="assignment-item-arrow" />
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="assignment-empty">
              <strong>No readings yet.</strong>
              <span>Open Reader to read a file, or create reading notes here. Both stay with this assignment.</span>
            </div>
          )}

          <div className="assignment-panel-foot">
            {course ? (
              <button type="button" className="text-link" onClick={() => startDocument('notes')}>
                <Plus size={14} />
                New reading notes
              </button>
            ) : (
              <button type="button" className="text-link" onClick={openEdit}>
                <Pencil size={14} />
                Add a course
              </button>
            )}
            <button type="button" className="text-link" onClick={() => setLinkKind('readings')}>
              <Link2 size={14} />
              Link existing
            </button>
            <button type="button" className="text-link" onClick={() => navigate(`/reader?task=${taskId}`)}>
              Open Reader
              <ArrowRight size={14} />
            </button>
          </div>
        </section>

        <section className="card assignment-panel" aria-labelledby="assignment-decks-heading">
          <div className="assignment-panel-head">
            <span className="assignment-panel-icon">
              <Presentation size={19} />
            </span>
            <div className="assignment-panel-copy">
              <h2 id="assignment-decks-heading" className="card-title">
                Decks
              </h2>
              <p>Slides for a talk or class share.</p>
            </div>
            <span className="pill pill-soft">{resources.decks.length}</span>
          </div>

          {resources.decks.length > 0 ? (
            <ul className="assignment-item-list">
              {resources.decks.map((deck) => (
                <li key={deck.id}>
                  <button
                    type="button"
                    className="assignment-item"
                    onClick={() => navigate(`/slides/${deck.id}?task=${taskId}`)}
                  >
                    <span className="assignment-item-icon">
                      <Presentation size={17} />
                    </span>
                    <span className="assignment-item-copy">
                      <strong>{deck.title || 'Untitled presentation'}</strong>
                      <span>
                        {deck.slides.length} {pluralize(deck.slides.length, 'slide')} · {formatRelativeTime(deck.updatedAt)}
                      </span>
                    </span>
                    <ArrowRight size={15} className="assignment-item-arrow" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="assignment-empty">
              <strong>No decks yet.</strong>
              <span>Start a deck here, or link an existing deck so it stays with this assignment.</span>
            </div>
          )}

          <div className="assignment-panel-foot">
            {course ? (
              <button type="button" className="text-link" onClick={startDeck}>
                <Plus size={14} />
                New deck
              </button>
            ) : (
              <button type="button" className="text-link" onClick={openEdit}>
                <Pencil size={14} />
                Add a course
              </button>
            )}
            <button type="button" className="text-link" onClick={() => setLinkKind('decks')}>
              <Link2 size={14} />
              Link existing
            </button>
            <button type="button" className="text-link" onClick={() => navigate('/slides')}>
              All decks
              <ArrowRight size={14} />
            </button>
          </div>
        </section>
      </div>

      <Modal
        open={linkKind !== null}
        onClose={() => setLinkKind(null)}
        title={linkTitle}
        description="Link work you already made. A linked item shows in the assignments you choose, so several assignments can share a course."
        size="md"
        footer={
          <button type="button" className="btn btn-secondary" onClick={() => setLinkKind(null)}>
            Done
          </button>
        }
      >
        <div className="assignment-link-modal">
          {noLinkables ? (
            <div className="assignment-empty">
              <strong>Nothing to link yet.</strong>
              <span>Create something in this section first, or check that it is not already linked here.</span>
            </div>
          ) : (
            <ul className="assignment-link-list">
              {linkKind === 'documents' &&
                linkable.documents.map((doc) => (
                  <li key={doc.id} className="assignment-link-row">
                    <span className="assignment-link-row-copy">
                      <strong>{doc.title || 'Untitled document'}</strong>
                      <span>
                        {kindLabel(doc.kind)} · {doc.course || 'No course'} · {formatRelativeTime(doc.updatedAt)}
                      </span>
                    </span>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => linkDoc(doc.id)}>
                      <Link2 size={14} />
                      Link
                    </button>
                  </li>
                ))}
              {linkKind === 'readings' && (
                <>
                  {linkable.savedReadings.map((reading) => (
                    <li key={reading.id} className="assignment-link-row">
                      <span className="assignment-link-row-copy">
                        <strong>{reading.title || 'Untitled reading'}</strong>
                        <span>
                          Saved reading · {reading.kind.toUpperCase()} · {reading.course || 'No course'} ·{' '}
                          {formatRelativeTime(reading.updatedAt)}
                        </span>
                      </span>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => linkSavedReading(reading.id)}>
                        <Link2 size={14} />
                        Link
                      </button>
                    </li>
                  ))}
                  {linkable.readingDocs.map((doc) => (
                    <li key={doc.id} className="assignment-link-row">
                      <span className="assignment-link-row-copy">
                        <strong>{doc.title || 'Untitled study notes'}</strong>
                        <span>
                          {kindLabel(doc.kind)} · {doc.course || 'No course'} · {formatRelativeTime(doc.updatedAt)}
                        </span>
                      </span>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => linkDoc(doc.id)}>
                        <Link2 size={14} />
                        Link
                      </button>
                    </li>
                  ))}
                </>
              )}
              {linkKind === 'decks' &&
                linkable.decks.map((deck) => (
                  <li key={deck.id} className="assignment-link-row">
                    <span className="assignment-link-row-copy">
                      <strong>{deck.title || 'Untitled presentation'}</strong>
                      <span>
                        {deck.slides.length} {pluralize(deck.slides.length, 'slide')} · {deck.course || 'No course'} ·{' '}
                        {formatRelativeTime(deck.updatedAt)}
                      </span>
                    </span>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => linkDeck(deck.id)}>
                      <Link2 size={14} />
                      Link
                    </button>
                  </li>
                ))}
            </ul>
          )}
        </div>
      </Modal>

      <Modal
        open={editOpen}
        onClose={closeEdit}
        title="Edit task"
        description="Keep the details current. Work linked to this assignment stays here, even when another assignment shares the course."
        size="md"
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={closeEdit}>
              Cancel
            </button>
            <button type="submit" form="assignment-task-form" className="btn btn-accent">
              Save changes
            </button>
          </>
        }
      >
        <form id="assignment-task-form" className="modal-form form-grid two" onSubmit={handleEditSubmit}>
          <Field label="Task" className="span-two">
            <input
              value={form.title}
              onChange={(event) => setForm({ ...form, title: event.target.value })}
              placeholder="e.g. Finish the PSYC 204 essay draft"
              autoFocus
            />
          </Field>
          <Field label="Course or area (optional)" hint="Items with the same course code appear together.">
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
              placeholder="Steps, questions, or a checklist for this assignment."
            />
          </Field>
          {formError && (
            <div className="inline-error span-two" role="alert">
              {formError}
            </div>
          )}
        </form>
      </Modal>
    </div>
  );
}
