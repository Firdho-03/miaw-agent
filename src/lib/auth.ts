// Local-only account gate. The passcode is hashed and kept in this browser.
// It locks this device workspace; it is not a server account.

const ACCOUNT_KEY = 'cove.account.v1';
const SESSION_KEY = 'cove.session.v1';

export interface LocalAccount {
  name: string;
  salt: string;
  hash: string;
  createdAt: string;
}

export type CreateAccountResult =
  | { ok: true; account: LocalAccount }
  | { ok: false; error: string };

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

function fallbackHash(value: string): string {
  // Small non-cryptographic fallback for browsers without Web Crypto on this origin.
  let h1 = 0xdeadbeef ^ value.length;
  let h2 = 0x41c6ce57 ^ value.length;
  for (let i = 0; i < value.length; i++) {
    const ch = value.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `fb_${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

export async function hashPasscode(passcode: string, salt: string): Promise<string> {
  const value = `${salt}:${passcode}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    try {
      const data = new TextEncoder().encode(value);
      const digest = await crypto.subtle.digest('SHA-256', data);
      return bytesToHex(new Uint8Array(digest));
    } catch {
      // Fall back to the simple hash below.
    }
  }
  return fallbackHash(value);
}

function makeSalt(): string {
  if (typeof crypto !== 'undefined' && 'getRandomValues' in crypto) {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return bytesToHex(bytes);
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
}

export function readAccount(): LocalAccount | null {
  try {
    const raw = window.localStorage.getItem(ACCOUNT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalAccount>;
    if (typeof parsed.name !== 'string' || typeof parsed.hash !== 'string' || typeof parsed.salt !== 'string') {
      return null;
    }
    return {
      name: parsed.name,
      salt: parsed.salt,
      hash: parsed.hash,
      createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

function writeAccount(account: LocalAccount): boolean {
  try {
    window.localStorage.setItem(ACCOUNT_KEY, JSON.stringify(account));
    return true;
  } catch {
    return false;
  }
}

export async function createAccount(name: string, passcode: string): Promise<CreateAccountResult> {
  const cleanName = name.trim().slice(0, 60);
  if (!cleanName) return { ok: false, error: 'Enter your name to create the workspace account.' };
  if (passcode.length < 4) return { ok: false, error: 'Use a passcode with at least 4 characters.' };
  const salt = makeSalt();
  const hash = await hashPasscode(passcode, salt);
  const account: LocalAccount = {
    name: cleanName,
    salt,
    hash,
    createdAt: new Date().toISOString(),
  };
  if (!writeAccount(account)) {
    return { ok: false, error: 'This browser could not save the account. Check that site storage is allowed.' };
  }
  return { ok: true, account };
}

export async function verifyPasscode(account: LocalAccount, passcode: string): Promise<boolean> {
  const hash = await hashPasscode(passcode, account.salt);
  return hash === account.hash;
}

/** Remove the passcode lock only. Saved workspace data stays on this device. */
export function resetAccount(): boolean {
  try {
    window.localStorage.removeItem(ACCOUNT_KEY);
    endSession();
    return true;
  } catch {
    return false;
  }
}

/** The session lasts while this browser tab or window is open. */
export function hasSession(): boolean {
  try {
    return window.sessionStorage.getItem(SESSION_KEY) === 'active';
  } catch {
    return false;
  }
}

export function startSession(): void {
  try {
    window.sessionStorage.setItem(SESSION_KEY, 'active');
  } catch {
    // Session storage can be disabled. The app still works for this page view.
  }
}

export function endSession(): void {
  try {
    window.sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Nothing else to clear.
  }
}
