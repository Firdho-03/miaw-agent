import { Sparkles } from 'lucide-react';
import type { ThemeId } from '../types';
import { THEME_LIST, type SlideTheme } from '../lib/slides';
import { cx } from '../lib/utils';

function Swatch({ theme }: { theme: SlideTheme }) {
  return (
    <span className="theme-swatch" style={{ background: theme.bg }}>
      <span className="swatch-bar" style={{ background: theme.accent }} />
      <span
        className="swatch-title"
        style={{
          background: theme.text,
          height: theme.titleFont === 'serif' ? 7 : 6,
          width: '62%',
          borderRadius: theme.titleFont === 'serif' ? 4 : 2,
        }}
      />
      <span className="swatch-line" style={{ background: theme.muted, opacity: 0.55, width: '44%' }} />
      <span className="swatch-card" style={{ background: theme.surface }} />
      <span className="swatch-dot" style={{ background: theme.accent2 }} />
    </span>
  );
}

interface ThemePickerProps {
  value: ThemeId | 'auto';
  onChange: (value: ThemeId | 'auto') => void;
  includeAuto?: boolean;
  compact?: boolean;
  autoLabel?: string;
}

export function ThemePicker({
  value,
  onChange,
  includeAuto = true,
  compact = false,
  autoLabel = 'Auto-pick from the topic',
}: ThemePickerProps) {
  return (
    <div className={cx('theme-picker', compact && 'is-compact')} role="group" aria-label="Slide theme">
      {includeAuto && (
        <button
          type="button"
          className={cx('theme-option theme-option-auto', value === 'auto' && 'is-active')}
          aria-pressed={value === 'auto'}
          onClick={() => onChange('auto')}
        >
          <span className="theme-swatch theme-swatch-auto">
            <span className="auto-spark">
              <Sparkles size={compact ? 16 : 20} />
            </span>
            <span className="auto-bars" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          </span>
          <span className="theme-option-copy">
            <strong>Auto</strong>
            <span>{autoLabel}</span>
          </span>
        </button>
      )}
      {THEME_LIST.map((theme) => (
        <button
          key={theme.id}
          type="button"
          className={cx('theme-option', value === theme.id && 'is-active')}
          aria-pressed={value === theme.id}
          onClick={() => onChange(theme.id)}
        >
          <Swatch theme={theme} />
          <span className="theme-option-copy">
            <strong>{theme.name}</strong>
            {!compact && <span>{theme.vibe}</span>}
          </span>
        </button>
      ))}
    </div>
  );
}
