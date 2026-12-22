import type { Deck, Doc, Reading, Task } from '../types';

export interface AssignmentResources {
  documents: Doc[];
  readings: Doc[];
  savedReadings: Reading[];
  decks: Deck[];
}

/** Clean a course value for comparisons. */
export function normalizeCourse(value: string): string {
  return value.toLowerCase().replace(/\s+/g, ' ').trim();
}

/** Use the course code before a separator, e.g. "PSYC 204" from "PSYC 204 · Cognitive Psychology". */
export function courseCodeLabel(value: string): string {
  const head = value.split(/\s*[·•|]\s*|\s+[-–—]\s+/)[0] ?? '';
  return head.replace(/\s+/g, ' ').trim();
}

export function courseCode(value: string): string {
  return normalizeCourse(courseCodeLabel(value));
}

export function coursesMatch(a: string, b: string): boolean {
  const ac = courseCode(a);
  const bc = courseCode(b);
  if (!ac || !bc) return false;
  if (ac === bc) return true;
  const [short, long] = ac.length <= bc.length ? [ac, bc] : [bc, ac];
  return long.startsWith(`${short} `);
}

/**
 * Return the course that links a task to materials. If the task has no course,
 * look for a known course code in its title, e.g. "Finish PSYC 204 essay draft".
 */
export function effectiveCourseForTask(task: Task, docs: Doc[], decks: Deck[], readings: Reading[] = []): string {
  const own = task.course.trim();
  if (own) return own;
  const haystack = normalizeCourse(task.title);
  if (!haystack) return '';
  const candidates = [...docs, ...decks, ...readings].map((item) => item.course.trim()).filter(Boolean);
  return candidates.find((course) => {
    const code = courseCode(course);
    return code.length >= 3 && haystack.includes(code);
  }) ?? '';
}

/** Explicit assignment links win over the older course-code link. */
export function isLinkedToTask(
  item: { course: string; taskIds?: string[] },
  task: Task,
  docs: Doc[],
  decks: Deck[],
  readings: Reading[] = [],
): boolean {
  if (Array.isArray(item.taskIds) && item.taskIds.length > 0) {
    return item.taskIds.includes(task.id);
  }
  const course = effectiveCourseForTask(task, docs, decks, readings);
  return Boolean(course) && coursesMatch(course, item.course);
}

export function getAssignmentResources(
  task: Task,
  docs: Doc[],
  decks: Deck[],
  readings: Reading[] = [],
): AssignmentResources {
  const matchedDocs = docs
    .filter((doc) => isLinkedToTask(doc, task, docs, decks, readings))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return {
    documents: matchedDocs.filter((doc) => doc.kind !== 'notes'),
    readings: matchedDocs.filter((doc) => doc.kind === 'notes'),
    savedReadings: readings
      .filter((reading) => isLinkedToTask(reading, task, docs, decks, readings))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    decks: decks
      .filter((deck) => isLinkedToTask(deck, task, docs, decks, readings))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
  };
}
