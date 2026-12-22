import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { seedDecks, seedDocs, seedTasks } from '../data/seed';
import type { AppConfig, Deck, Doc, DocFormat, DocKind, Reading, Slide, Task, ThemeId, ToastTone } from '../types';
import { autoDocFormatFor, cloneDefaultConfig, sanitizeConfig } from './config';
import { createDocFromTemplate, createImportedDoc } from './templates';
import type { ImportedTask } from './study';
import type { WorkspaceBackup } from './backup';
import { uid } from './utils';

// Keep the original cove.* keys so existing saved data still loads after the rename.
const KEYS = {
  docs: 'cove.docs.v1',
  decks: 'cove.decks.v1',
  tasks: 'cove.tasks.v1',
  readings: 'cove.readings.v1',
  ignores: 'cove.ignores.v1',
  config: 'cove.config.v1',
};

interface ToastItem {
  id: string;
  message: string;
  tone: ToastTone;
}

interface NewDeckInput {
  title: string;
  course?: string;
  themeId: ThemeId;
  slides: Slide[];
  taskIds?: string[];
  ai?: string;
}

type NewReadingInput = Omit<Reading, 'id' | 'createdAt' | 'updatedAt'>;

interface NewTaskInput {
  title: string;
  course: string;
  due: string;
  priority: Task['priority'];
  notes?: string;
}

interface AppContextValue {
  docs: Doc[];
  decks: Deck[];
  tasks: Task[];
  readings: Reading[];
  ignoredWords: string[];
  config: AppConfig;
  toasts: ToastItem[];
  notify: (message: string, tone?: ToastTone) => void;
  dismissToast: (id: string) => void;
  createDoc: (kind: DocKind) => Doc;
  addImportedDoc: (title: string, content: string, format?: DocFormat, patch?: Partial<Doc>) => Doc;
  updateDoc: (id: string, patch: Partial<Doc>) => void;
  deleteDoc: (id: string) => void;
  addDeck: (input: NewDeckInput) => Deck;
  updateDeck: (id: string, patch: Partial<Deck>) => void;
  deleteDeck: (id: string) => void;
  addReading: (input: NewReadingInput) => Reading;
  updateReading: (id: string, patch: Partial<Reading>) => void;
  deleteReading: (id: string) => void;
  ignoreWord: (word: string) => void;
  unignoreWord: (word: string) => void;
  addTask: (input: NewTaskInput) => Task;
  importTasks: (items: ImportedTask[]) => number;
  updateTask: (id: string, patch: Partial<Task>) => void;
  deleteTask: (id: string) => void;
  saveConfig: (next: AppConfig) => void;
  resetConfig: () => void;
  restoreBackup: (backup: WorkspaceBackup) => boolean;
}

const AppContext = createContext<AppContextValue | null>(null);

function readStorage<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: unknown): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    // Storage can be full or disabled (private mode). The app still works in memory.
    return false;
  }
}

function usePersist(key: string, value: unknown): void {
  useEffect(() => {
    const timer = window.setTimeout(() => writeStorage(key, value), 120);
    return () => window.clearTimeout(timer);
  }, [key, value]);
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [docs, setDocs] = useState<Doc[]>(() => {
    const stored = readStorage<Doc[]>(KEYS.docs);
    return Array.isArray(stored) ? stored : seedDocs();
  });
  const [decks, setDecks] = useState<Deck[]>(() => {
    const stored = readStorage<Deck[]>(KEYS.decks);
    return Array.isArray(stored) ? stored : seedDecks();
  });
  const [tasks, setTasks] = useState<Task[]>(() => {
    const stored = readStorage<Task[]>(KEYS.tasks);
    return Array.isArray(stored) ? stored : seedTasks();
  });
  const [readings, setReadings] = useState<Reading[]>(() => {
    const stored = readStorage<Reading[]>(KEYS.readings);
    return Array.isArray(stored) ? stored : [];
  });
  const [ignoredWords, setIgnoredWords] = useState<string[]>(() => {
    const stored = readStorage<string[]>(KEYS.ignores);
    return Array.isArray(stored) ? stored.filter((word): word is string => typeof word === 'string') : [];
  });
  const [config, setConfig] = useState<AppConfig>(() => {
    const stored = readStorage<unknown>(KEYS.config);
    return stored ? sanitizeConfig(stored) : cloneDefaultConfig();
  });
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timers = useRef<number[]>([]);

  usePersist(KEYS.docs, docs);
  usePersist(KEYS.decks, decks);
  usePersist(KEYS.tasks, tasks);
  usePersist(KEYS.readings, readings);
  usePersist(KEYS.ignores, ignoredWords);
  usePersist(KEYS.config, config);

  useEffect(
    () => () => {
      timers.current.forEach((timer) => window.clearTimeout(timer));
    },
    [],
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  const notify = useCallback(
    (message: string, tone: ToastTone = 'success') => {
      const id = uid('toast');
      setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
      const timer = window.setTimeout(() => {
        setToasts((prev) => prev.filter((toast) => toast.id !== id));
      }, 3800);
      timers.current.push(timer);
    },
    [],
  );

  const createDoc = useCallback(
    (kind: DocKind): Doc => {
      const doc = createDocFromTemplate(kind, config.workspace.ownerName);
      setDocs((prev) => [doc, ...prev]);
      return doc;
    },
    [config.workspace.ownerName],
  );

  const addImportedDoc = useCallback(
    (title: string, content: string, format?: DocFormat, patch?: Partial<Doc>): Doc => {
      const doc = { ...createImportedDoc(title, content, config.workspace.ownerName, format ?? autoDocFormatFor('blank')), ...patch };
      setDocs((prev) => [doc, ...prev]);
      return doc;
    },
    [config.workspace.ownerName],
  );

  const updateDoc = useCallback((id: string, patch: Partial<Doc>) => {
    setDocs((prev) =>
      prev.map((doc) => (doc.id === id ? { ...doc, ...patch, updatedAt: new Date().toISOString() } : doc)),
    );
  }, []);

  const deleteDoc = useCallback(
    (id: string) => {
      setDocs((prev) => prev.filter((doc) => doc.id !== id));
      notify('Document deleted.', 'info');
    },
    [notify],
  );

  const addDeck = useCallback((input: NewDeckInput): Deck => {
    const stamp = new Date().toISOString();
    const deck: Deck = {
      id: uid('deck'),
      title: input.title.trim() || 'Untitled presentation',
      course: input.course?.trim() ?? '',
      themeId: input.themeId,
      slides: input.slides,
      taskIds: input.taskIds ?? [],
      ai: input.ai?.trim() || undefined,
      createdAt: stamp,
      updatedAt: stamp,
    };
    setDecks((prev) => [deck, ...prev]);
    return deck;
  }, []);

  const updateDeck = useCallback((id: string, patch: Partial<Deck>) => {
    setDecks((prev) =>
      prev.map((deck) => (deck.id === id ? { ...deck, ...patch, updatedAt: new Date().toISOString() } : deck)),
    );
  }, []);

  const deleteDeck = useCallback(
    (id: string) => {
      setDecks((prev) => prev.filter((deck) => deck.id !== id));
      notify('Presentation deleted.', 'info');
    },
    [notify],
  );

  const addReading = useCallback((input: NewReadingInput): Reading => {
    const stampValue = new Date().toISOString();
    const reading: Reading = {
      ...input,
      id: uid('reading'),
      taskIds: Array.from(new Set(input.taskIds.filter(Boolean))),
      createdAt: stampValue,
      updatedAt: stampValue,
    };
    setReadings((prev) => [reading, ...prev]);
    return reading;
  }, []);

  const updateReading = useCallback((id: string, patch: Partial<Reading>) => {
    setReadings((prev) =>
      prev.map((reading) => (reading.id === id ? { ...reading, ...patch, updatedAt: new Date().toISOString() } : reading)),
    );
  }, []);

  const deleteReading = useCallback(
    (id: string) => {
      setReadings((prev) => prev.filter((reading) => reading.id !== id));
      notify('Reading removed from your library.', 'info');
    },
    [notify],
  );

  const ignoreWord = useCallback((word: string) => {
    const clean = word.trim().toLowerCase();
    if (!clean) return;
    setIgnoredWords((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
  }, []);

  const unignoreWord = useCallback((word: string) => {
    const clean = word.trim().toLowerCase();
    setIgnoredWords((prev) => prev.filter((item) => item !== clean));
  }, []);

  const addTask = useCallback((input: NewTaskInput): Task => {
    const task: Task = {
      id: uid('task'),
      title: input.title.trim(),
      course: input.course.trim(),
      due: input.due,
      priority: input.priority,
      done: false,
      notes: (input.notes ?? '').trim(),
      steps: [],
      focusSeconds: 0,
      createdAt: new Date().toISOString(),
    };
    setTasks((prev) => [task, ...prev]);
    return task;
  }, []);

  const importTasks = useCallback((items: ImportedTask[]): number => {
    const stamp = Date.now();
    const created: Task[] = items.map((item, index) => ({
      id: uid('task'),
      title: item.title,
      course: item.course,
      due: item.due,
      priority: item.priority,
      done: item.done,
      notes: item.notes,
      createdAt: new Date(stamp + index).toISOString(),
    }));
    setTasks((prev) => [...created, ...prev]);
    return created.length;
  }, []);

  const updateTask = useCallback((id: string, patch: Partial<Task>) => {
    setTasks((prev) => prev.map((task) => (task.id === id ? { ...task, ...patch } : task)));
  }, []);

  const deleteTask = useCallback((id: string) => {
    setTasks((prev) => prev.filter((task) => task.id !== id));
    const dropLink = (taskIds?: string[]) => (taskIds ?? []).filter((taskId) => taskId !== id);
    setDocs((prev) => prev.map((doc) => (doc.taskIds?.includes(id) ? { ...doc, taskIds: dropLink(doc.taskIds) } : doc)));
    setDecks((prev) => prev.map((deck) => (deck.taskIds?.includes(id) ? { ...deck, taskIds: dropLink(deck.taskIds) } : deck)));
    setReadings((prev) =>
      prev.map((reading) => (reading.taskIds.includes(id) ? { ...reading, taskIds: dropLink(reading.taskIds) } : reading)),
    );
  }, []);

  const saveConfig = useCallback((next: AppConfig) => {
    setConfig(sanitizeConfig(next));
  }, []);

  const resetConfig = useCallback(() => {
    // Keep the profile name and color theme. Reset only the developer defaults.
    setConfig((prev) => ({ ...cloneDefaultConfig(), workspace: prev.workspace }));
    notify('Settings restored to the recommended defaults.', 'info');
  }, [notify]);

  const restoreBackup = useCallback((backup: WorkspaceBackup): boolean => {
    const nextConfig = sanitizeConfig(backup.data.config);
    const nextReadings = backup.data.readings ?? [];
    const nextIgnores = backup.data.ignoredWords ?? [];
    setDocs(backup.data.docs);
    setDecks(backup.data.decks);
    setTasks(backup.data.tasks);
    setReadings(nextReadings);
    setIgnoredWords(nextIgnores);
    setConfig(nextConfig);
    return [
      writeStorage(KEYS.docs, backup.data.docs),
      writeStorage(KEYS.decks, backup.data.decks),
      writeStorage(KEYS.tasks, backup.data.tasks),
      writeStorage(KEYS.readings, nextReadings),
      writeStorage(KEYS.ignores, nextIgnores),
      writeStorage(KEYS.config, nextConfig),
    ].every(Boolean);
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      docs,
      decks,
      tasks,
      readings,
      ignoredWords,
      config,
      toasts,
      notify,
      dismissToast,
      createDoc,
      addImportedDoc,
      updateDoc,
      deleteDoc,
      addDeck,
      updateDeck,
      deleteDeck,
      addReading,
      updateReading,
      deleteReading,
      ignoreWord,
      unignoreWord,
      addTask,
      importTasks,
      updateTask,
      deleteTask,
      saveConfig,
      resetConfig,
      restoreBackup,
    }),
    [
      docs,
      decks,
      tasks,
      readings,
      ignoredWords,
      config,
      toasts,
      notify,
      dismissToast,
      createDoc,
      addImportedDoc,
      updateDoc,
      deleteDoc,
      addDeck,
      updateDeck,
      deleteDeck,
      addReading,
      updateReading,
      deleteReading,
      ignoreWord,
      unignoreWord,
      addTask,
      importTasks,
      updateTask,
      deleteTask,
      saveConfig,
      resetConfig,
      restoreBackup,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
