import { useState, type FormEvent } from 'react';
import { ArrowRight, LockKeyhole, UserRound } from 'lucide-react';
import { createAccount, resetAccount, startSession, verifyPasscode, type LocalAccount } from '../lib/auth';
import { useApp } from '../lib/store';
import { THEME_OPTIONS } from '../lib/themes';
import { Field, Logo } from './ui';
import { cx } from '../lib/utils';
import type { ColorTheme } from '../types';

interface SignInProps {
  account: LocalAccount | null;
  onAccountCreated: (account: LocalAccount) => void;
  onAccountReset: () => void;
  onSignedIn: (name: string) => void;
}

export function SignIn({ account, onAccountCreated, onAccountReset, onSignedIn }: SignInProps) {
  const { config, saveConfig } = useApp();
  const creating = account === null;
  const [name, setName] = useState(config.workspace.ownerName || '');
  const [passcode, setPasscode] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [justReset, setJustReset] = useState(false);

  const setTheme = (theme: ColorTheme) => {
    if (theme === config.workspace.theme) return;
    saveConfig({ ...config, workspace: { ...config.workspace, theme } });
  };

  const handleReset = () => {
    if (busy) return;
    if (!resetAccount()) {
      setError('This browser could not reset the passcode. Check that site storage is allowed.');
      return;
    }
    setPasscode('');
    setConfirm('');
    setError(null);
    setResetOpen(false);
    setJustReset(true);
    setName(config.workspace.ownerName || '');
    onAccountReset();
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError(null);

    if (creating) {
      if (passcode !== confirm) {
        setError('The two passcodes do not match.');
        return;
      }
      setBusy(true);
      const result = await createAccount(name, passcode);
      setBusy(false);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onAccountCreated(result.account);
      startSession();
      onSignedIn(result.account.name);
      return;
    }

    setBusy(true);
    const ok = await verifyPasscode(account, passcode);
    setBusy(false);
    if (!ok) {
      setError('That passcode does not match. Try again.');
      setPasscode('');
      return;
    }
    startSession();
    onSignedIn(account.name);
  };

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <div className="auth-brand">
          <Logo />
        </div>
        <div className="eyebrow">{creating ? (justReset ? 'Passcode reset' : 'First time here') : 'Welcome back'}</div>
        <h1 className="auth-title">{creating ? 'Set up your workspace' : `Hello, ${account.name}.`}</h1>
        <p className="auth-sub">
          {creating
            ? justReset
              ? 'Your saved work is still on this device. Choose a new passcode to open it again.'
              : 'Create a local account for this browser. Your writing, decks, readings, and planner stay on this device.'
            : 'Enter your passcode to open your workspace. The session ends when you log out or close this tab.'}
        </p>

        <form className="auth-form" onSubmit={(event) => void handleSubmit(event)}>
          {creating && (
            <Field label="Your name">
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="e.g. Maya Chen"
                autoComplete="name"
                maxLength={60}
                autoFocus
              />
            </Field>
          )}
          <Field
            label="Passcode"
            hint={
              creating
                ? 'At least 4 characters. You will need it to sign in again. If you forget it, you can reset it on this screen and keep your saved work.'
                : undefined
            }
          >
            <input
              type="password"
              value={passcode}
              onChange={(event) => setPasscode(event.target.value)}
              placeholder={creating ? 'Choose a passcode' : 'Enter your passcode'}
              autoComplete={creating ? 'new-password' : 'current-password'}
              autoFocus={!creating}
            />
          </Field>
          {creating && (
            <Field label="Confirm passcode">
              <input
                type="password"
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
                placeholder="Type the passcode again"
                autoComplete="new-password"
              />
            </Field>
          )}
          {error && (
            <div className="inline-error" role="alert">
              {error}
            </div>
          )}
          <button type="submit" className="btn btn-accent btn-lg btn-block" disabled={busy || !passcode}>
            {creating ? <UserRound size={18} /> : <LockKeyhole size={18} />}
            {busy ? 'Please wait…' : creating ? 'Create account and open' : 'Sign in'}
            {!busy && <ArrowRight size={17} />}
          </button>
        </form>

        {!creating && !resetOpen && (
          <button type="button" className="text-link auth-forgot" onClick={() => setResetOpen(true)}>
            Forgot passcode?
          </button>
        )}

        {!creating && resetOpen && (
          <div className="auth-reset" role="group" aria-label="Reset passcode">
            <strong>Reset passcode?</strong>
            <p>
              This removes the old passcode and keeps all your saved work. On the next step, choose a new passcode to open
              it again.
            </p>
            <div className="auth-reset-actions">
              <button type="button" className="btn btn-danger btn-sm" onClick={handleReset}>
                Reset passcode
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setResetOpen(false)}>
                Cancel
              </button>
            </div>
          </div>
        )}

        <div className="auth-note">
          <strong>Local account.</strong> Your passcode is stored as a hash in this browser only. It locks this workspace
          on this device. It is not a server account. If you forget your passcode, choose Forgot passcode? on this screen,
          then make a new one. Your saved work stays on this device and opens after you sign in.
        </div>

        <div className="auth-theme-row" role="group" aria-label="Color theme">
          {THEME_OPTIONS.map((option) => (
            <button
              key={option.id}
              type="button"
              className={cx('auth-theme-dot', config.workspace.theme === option.id && 'is-active')}
              style={{ background: `linear-gradient(135deg, ${option.swatches[0]} 0 50%, ${option.swatches[1]} 50% 100%)` }}
              title={`${option.name} — ${option.hint}`}
              aria-label={`Use ${option.name} theme`}
              aria-pressed={config.workspace.theme === option.id}
              onClick={() => setTheme(option.id)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
