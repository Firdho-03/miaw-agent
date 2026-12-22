import { BookOpen, Check, ClipboardList, FileText, Home, ListChecks, LogOut, Palette, Presentation, Search, SlidersHorizontal, X } from 'lucide-react';
import { useState, type ComponentType } from 'react';
import { useApp } from '../lib/store';
import { useRouter } from '../lib/router';
import { THEME_OPTIONS, themeOption } from '../lib/themes';
import { cx, firstName, initials } from '../lib/utils';
import { Logo } from './ui';

interface NavItem {
  key: string;
  label: string;
  to: string;
  icon: ComponentType<{ size?: number; strokeWidth?: number }>;
}

const MAIN_NAV: NavItem[] = [
  { key: 'home', label: 'Home', to: '/', icon: Home },
  { key: 'assignments', label: 'Assignments', to: '/assignments', icon: ClipboardList },
  { key: 'documents', label: 'Documents', to: '/documents', icon: FileText },
  { key: 'search', label: 'Search', to: '/search', icon: Search },
  { key: 'reader', label: 'Reader & Convert', to: '/reader', icon: BookOpen },
  { key: 'slides', label: 'Slide Studio', to: '/slides', icon: Presentation },
  { key: 'planner', label: 'Study Planner', to: '/planner', icon: ListChecks },
];

export function Sidebar({ mobileOpen, onClose, onLogout }: { mobileOpen: boolean; onClose: () => void; onLogout: () => void }) {
  const { path, navigate } = useRouter();
  const { docs, decks, tasks, config, saveConfig } = useApp();
  const [themeOpen, setThemeOpen] = useState(false);
  const currentTheme = themeOption(config.workspace.theme);
  const segment = path === '/' ? 'home' : path.split('/').filter(Boolean)[0] ?? 'home';

  const badges: Record<string, number | undefined> = {
    assignments: tasks.filter((task) => !task.done).length,
    documents: docs.length,
    slides: decks.length,
    planner: tasks.filter((task) => !task.done).length,
  };

  const go = (to: string) => {
    navigate(to);
    onClose();
  };

  return (
    <>
      <div className={cx('sidebar-overlay', mobileOpen && 'is-open')} onClick={onClose} aria-hidden="true" />
      <aside className={cx('sidebar', mobileOpen && 'is-open')} aria-label="Main navigation">
        <div className="sidebar-top">
          <button type="button" className="sidebar-brand" onClick={() => go('/')} aria-label="MIAW agent home">
            <Logo />
          </button>
          <button type="button" className="icon-btn sidebar-close" onClick={onClose} aria-label="Close navigation">
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar-nav" aria-label="Workspace">
          <div className="sidebar-label">Workspace</div>
          {MAIN_NAV.map((item) => {
            const Icon = item.icon;
            const active = segment === item.key;
            const badge = badges[item.key];
            return (
              <button
                key={item.key}
                type="button"
                className={cx('nav-item', active && 'is-active')}
                onClick={() => go(item.to)}
                aria-current={active ? 'page' : undefined}
              >
                <span className="nav-icon">
                  <Icon size={19} strokeWidth={1.9} />
                </span>
                <span className="nav-text">{item.label}</span>
                {typeof badge === 'number' && badge > 0 && <span className="nav-badge">{badge}</span>}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-spacer" />

        <div className="sidebar-tip">
          <div className="sidebar-tip-mark" aria-hidden="true">
            ✦
          </div>
          <div>
            <strong>One calm place.</strong>
            <span>Write, read, present, and plan without jumping between tabs.</span>
          </div>
        </div>

        <div className="theme-switcher">
          <button
            type="button"
            className="theme-toggle"
            aria-expanded={themeOpen}
            aria-haspopup="listbox"
            onClick={() => setThemeOpen((open) => !open)}
          >
            <span className="theme-toggle-copy">
              <Palette size={16} />
              <span>Theme · {currentTheme.name}</span>
            </span>
            <span
              className="theme-toggle-swatch"
              style={{ background: `linear-gradient(135deg, ${currentTheme.swatches[0]} 0 50%, ${currentTheme.swatches[1]} 50% 100%)` }}
              aria-hidden="true"
            />
          </button>
          {themeOpen && (
            <div className="theme-menu" role="listbox" aria-label="Color theme">
              {THEME_OPTIONS.map((option) => {
                const active = option.id === config.workspace.theme;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="option"
                    aria-selected={active}
                    className={cx('theme-option-row', active && 'is-active')}
                    onClick={() => {
                      saveConfig({ ...config, workspace: { ...config.workspace, theme: option.id } });
                      setThemeOpen(false);
                    }}
                  >
                    <span className="theme-option-dots" aria-hidden="true">
                      {option.swatches.map((color) => (
                        <span key={color} style={{ background: color }} />
                      ))}
                    </span>
                    {option.name}
                    {active ? <Check size={14} /> : <small>{option.id === 'midnight' || option.id === 'ember' ? 'Dark' : 'Light'}</small>}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <nav className="sidebar-nav sidebar-nav-bottom" aria-label="Settings">
          <button
            type="button"
            className={cx('nav-item', segment === 'settings' && 'is-active')}
            onClick={() => go('/settings')}
          >
            <span className="nav-icon">
              <SlidersHorizontal size={19} strokeWidth={1.9} />
            </span>
            <span className="nav-text">Developer controls</span>
            <span className={cx('nav-mode-dot', config.slides.mode === 'custom' && 'is-custom')} />
          </button>
        </nav>

        <div className="sidebar-profile-row">
          <button type="button" className="sidebar-profile" onClick={() => go('/settings')}>
            <span className="avatar">{initials(config.workspace.ownerName)}</span>
            <span className="profile-copy">
              <strong>{firstName(config.workspace.ownerName)}</strong>
              <span>Student workspace</span>
            </span>
          </button>
          <button type="button" className="icon-btn sidebar-logout" onClick={onLogout} title="Log out" aria-label="Log out">
            <LogOut size={17} />
          </button>
        </div>
      </aside>
    </>
  );
}
