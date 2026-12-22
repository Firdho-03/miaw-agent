import { useApp } from '../lib/store';
import { cx } from '../lib/utils';

interface AssignmentLinksProps {
  selected: string[];
  onChange: (taskIds: string[]) => void;
  emptyText?: string;
}

/** Checkbox list of assignments. Used to link saved work directly to a task. */
export function AssignmentLinks({ selected, onChange, emptyText }: AssignmentLinksProps) {
  const { tasks } = useApp();
  const ordered = [...tasks].sort(
    (a, b) => Number(a.done) - Number(b.done) || a.due.localeCompare(b.due) || a.title.localeCompare(b.title),
  );

  if (!ordered.length) {
    return <p className="assignment-links-empty">{emptyText ?? 'No assignments yet. Add one in the planner first.'}</p>;
  }

  return (
    <div className="assignment-links" role="group" aria-label="Linked assignments">
      {ordered.map((task) => {
        const checked = selected.includes(task.id);
        return (
          <label key={task.id} className={cx('assignment-link-option', checked && 'is-checked', task.done && 'is-done')}>
            <input
              type="checkbox"
              checked={checked}
              onChange={(event) => {
                onChange(event.target.checked ? [...selected, task.id] : selected.filter((id) => id !== task.id));
              }}
            />
            <span className="assignment-link-copy">
              <strong>{task.title}</strong>
              <span>
                {task.course || 'No course'}
                {task.done ? ' · Done' : ''}
              </span>
            </span>
          </label>
        );
      })}
    </div>
  );
}
