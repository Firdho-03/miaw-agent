import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, CircleAlert, Info, X } from 'lucide-react';
import { useApp } from '../lib/store';
import { cx } from '../lib/utils';

/* ---------------------------------- Logo ---------------------------------- */

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className={cx('logo', compact && 'logo-compact')}>
      <span className="logo-mark" aria-hidden="true">
        <svg viewBox="2 3.8 32 24.2" width="35" height="26.5" fill="none">
          <path
            d="M28.7 19.2c3.2-.4 5-2.2 4.8-4.8-.15-1.9-1.3-3.3-3.1-3.8"
            stroke="#ffffff"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="M13.6 18c2.5-2.3 6-3.7 9.8-3.7 5.2 0 8.8 2.2 8.8 5.7v1.4c0 3-3.2 4.9-8.6 4.9h-6.8c-3.6 0-5.8-1.5-5.8-4 0-1.6 1-3.3 2.6-4.3Z"
            fill="#ffffff"
          />
          <ellipse cx="26.8" cy="24.5" rx="2.2" ry="1.25" fill="#ffffff" stroke="#33449c" strokeOpacity=".3" strokeWidth=".55" />
          <path d="M16.8 23.1c2 1 4.6 1.2 7 .6" stroke="#33449c" strokeOpacity=".22" strokeWidth=".7" strokeLinecap="round" />
          <g transform="rotate(-4 9.4 20.5)">
            <ellipse cx="9.4" cy="20.5" rx="3.4" ry="1.85" fill="#ffffff" stroke="#33449c" strokeOpacity=".35" strokeWidth=".65" />
            <path d="M8.3 21.7v1.2M9.9 21.9v1.2" stroke="#33449c" strokeOpacity=".35" strokeWidth=".55" strokeLinecap="round" />
          </g>
          <g transform="rotate(-2 14.1 21)">
            <ellipse cx="14.1" cy="21" rx="3.25" ry="1.8" fill="#ffffff" stroke="#33449c" strokeOpacity=".35" strokeWidth=".65" />
            <path d="M13.1 22.1v1.2M14.8 22.3v1.15" stroke="#33449c" strokeOpacity=".35" strokeWidth=".55" strokeLinecap="round" />
          </g>
          <g transform="translate(10.6 12.5) rotate(-5) scale(0.7) translate(-16 -16)">
            <path
              d="M5.3 18.9c0-2 .7-3.9 2-5.3L6 7.3c-.2-.9.8-1.5 1.6-1L12.4 9c1.2-.4 2.4-.6 3.6-.6s2.5.2 3.6.6l4.8-2.7c.8-.5 1.8.1 1.6 1l-1.3 6.3c1.3 1.4 2 3.3 2 5.3 0 4.2-3.6 6.8-10.7 6.8S5.3 23.1 5.3 18.9Z"
              fill="#ffffff"
            />
            <path d="M8.6 9.6 9.1 12.5l2.2-1.4-2.7-1.5ZM23.4 9.6 22.9 12.5l-2.2-1.4 2.7-1.5Z" fill="#ffb3d1" />
            <ellipse cx="12.2" cy="17.3" rx="1.8" ry="2.2" fill="#13235a" />
            <ellipse cx="19.8" cy="17.3" rx="1.8" ry="2.2" fill="#13235a" />
            <circle cx="12.95" cy="16.55" r=".68" fill="#ffffff" />
            <circle cx="20.55" cy="16.55" r=".68" fill="#ffffff" />
            <circle cx="11.55" cy="18.35" r=".28" fill="#ffffff" opacity=".85" />
            <circle cx="19.15" cy="18.35" r=".28" fill="#ffffff" opacity=".85" />
            <ellipse cx="9" cy="20.5" rx="1.65" ry=".9" fill="#ffb3d1" opacity=".85" />
            <ellipse cx="23" cy="20.5" rx="1.65" ry=".9" fill="#ffb3d1" opacity=".85" />
            <path d="M14.55 19.7c.9-.55 2-.55 2.9 0L16 21.1l-1.45-1.4Z" fill="#ff7eb3" />
            <path d="M16 21.1v1.05c0 .8-.7 1.3-1.45 1.22M16 22.15c0 .8.7 1.3 1.45 1.22" stroke="#13235a" strokeWidth="1.5" strokeLinecap="round" />
          </g>
        </svg>
      </span>
      {!compact && (
        <span className="logo-text">
          <span className="logo-word">
            MIAW <span className="logo-word-agent">agent</span>
          </span>
          <span className="logo-tag">student workspace</span>
        </span>
      )}
    </span>
  );
}

/* ---------------------------------- Modal --------------------------------- */

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

export function Modal({ open, onClose, title, description, children, footer, size = 'md', className }: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className={cx('modal', `modal-${size}`, className)} role="dialog" aria-modal="true">
        <div className="modal-head">
          <div>
            <h2 className="modal-title">{title}</h2>
            {description && <p className="modal-desc">{description}</p>}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close dialog">
            <X size={18} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

/* ------------------------------ Confirm dialog ----------------------------- */

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Delete',
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={message}
      size="sm"
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => {
              onConfirm();
              onClose();
            }}
          >
            {confirmLabel}
          </button>
        </>
      }
    >
      <div />
    </Modal>
  );
}

/* -------------------------------- Segmented ------------------------------- */

interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: ReactNode;
}

interface SegmentedProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: SegmentedOption<T>[];
  ariaLabel?: string;
  className?: string;
  size?: 'sm' | 'md';
  disabled?: boolean;
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
  className,
  size = 'md',
  disabled = false,
}: SegmentedProps<T>) {
  return (
    <div className={cx('segmented', `segmented-${size}`, className)} role="group" aria-label={ariaLabel}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={cx('segmented-item', value === option.value && 'is-active')}
          aria-pressed={value === option.value}
          disabled={disabled}
          onClick={() => onChange(option.value)}
        >
          {option.icon}
          {option.label}
        </button>
      ))}
    </div>
  );
}

/* --------------------------------- Toggle --------------------------------- */

interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}

export function Toggle({ checked, onChange, label, description, disabled = false }: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className={cx('toggle-row', disabled && 'is-disabled')}
      onClick={() => !disabled && onChange(!checked)}
      disabled={disabled}
    >
      <span className="toggle-copy">
        <span className="toggle-label">{label}</span>
        {description && <span className="toggle-desc">{description}</span>}
      </span>
      <span className={cx('toggle-switch', checked && 'is-on')} aria-hidden="true">
        <span className="toggle-knob" />
      </span>
    </button>
  );
}

/* --------------------------------- Toasts --------------------------------- */

export function Toasts() {
  const { toasts, dismissToast } = useApp();
  if (!toasts.length) return null;
  return createPortal(
    <div className="toast-viewport" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className={cx('toast', `toast-${toast.tone}`)} role="status">
          <span className="toast-icon">
            {toast.tone === 'success' ? <CheckCircle2 size={18} /> : toast.tone === 'error' ? <CircleAlert size={18} /> : <Info size={18} />}
          </span>
          <span className="toast-message">{toast.message}</span>
          <button type="button" className="toast-close" onClick={() => dismissToast(toast.id)} aria-label="Dismiss">
            <X size={15} />
          </button>
        </div>
      ))}
    </div>,
    document.body,
  );
}

/* ------------------------------ Field helpers ----------------------------- */

export function Field({
  label,
  hint,
  children,
  className,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cx('field', className)}>
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="page-header">
      <div className="page-header-copy">
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1 className="page-title">{title}</h1>
        {subtitle && <p className="page-subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="page-header-actions">{actions}</div>}
    </header>
  );
}

export function NotFound({ onBack }: { onBack: () => void }) {
  return (
    <div className="empty-card page-enter">
      <div className="empty-art" aria-hidden="true">
        404
      </div>
      <h2>We could not find that page.</h2>
      <p>It may have been moved or deleted. Head back to your workspace and try again.</p>
      <button type="button" className="btn btn-accent" onClick={onBack}>
        Back to home
      </button>
    </div>
  );
}
