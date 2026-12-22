import { useEffect, useState, type ReactNode } from 'react';
import { Menu } from 'lucide-react';
import { Sidebar } from './components/Sidebar';
import { SignIn } from './components/SignIn';
import { Logo, NotFound, Toasts } from './components/ui';
import { endSession, hasSession, readAccount, type LocalAccount } from './lib/auth';
import { RouterProvider, useRouter } from './lib/router';
import { AppProvider, useApp } from './lib/store';
import { applyTheme } from './lib/themes';
import { AssignmentView, Assignments } from './pages/Assignments';
import { Dashboard } from './pages/Dashboard';
import { DeckEditor } from './pages/DeckEditor';
import { DevSettings } from './pages/DevSettings';
import { DocEditor } from './pages/DocEditor';
import { Documents } from './pages/Documents';
import { Planner } from './pages/Planner';
import { Reader } from './pages/Reader';
import { Search } from './pages/Search';
import { Slides } from './pages/Slides';

function AppShell({ onLogout }: { onLogout: () => void }) {
  const { path, segments, navigate } = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [path]);

  const first = segments[0];
  let page: ReactNode;

  if (!first) {
    page = <Dashboard />;
  } else if (first === 'assignments') {
    const id = segments[1];
    page = id ? <AssignmentView key={id} taskId={id} /> : <Assignments />;
  } else if (first === 'documents') {
    const id = segments[1];
    page = id ? <DocEditor key={id} docId={id} /> : <Documents />;
  } else if (first === 'reader') {
    page = <Reader />;
  } else if (first === 'slides') {
    const id = segments[1];
    page = id ? <DeckEditor key={id} deckId={id} /> : <Slides />;
  } else if (first === 'planner') {
    page = <Planner />;
  } else if (first === 'search') {
    page = <Search />;
  } else if (first === 'settings') {
    page = <DevSettings />;
  } else {
    page = <NotFound onBack={() => navigate('/')} />;
  }

  return (
    <div className="app-shell">
      <Sidebar mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} onLogout={onLogout} />
      <header className="mobile-topbar">
        <button type="button" className="sidebar-brand" onClick={() => navigate('/')} aria-label="MIAW agent home">
          <Logo />
        </button>
        <button type="button" className="icon-btn" onClick={() => setMobileOpen(true)} aria-label="Open navigation">
          <Menu size={20} />
        </button>
      </header>
      <main className="app-main">
        <div className="app-content" key={path}>
          {page}
        </div>
      </main>
      <Toasts />
    </div>
  );
}

function AuthGate() {
  const { config, saveConfig } = useApp();
  const [account, setAccount] = useState<LocalAccount | null>(() => readAccount());
  const [signedIn, setSignedIn] = useState<boolean>(() => Boolean(readAccount()) && hasSession());

  useEffect(() => {
    applyTheme(config.workspace.theme);
  }, [config.workspace.theme]);

  const handleSignedIn = (name: string) => {
    if (name && name !== config.workspace.ownerName) {
      saveConfig({ ...config, workspace: { ...config.workspace, ownerName: name } });
    }
    setSignedIn(true);
  };

  if (!signedIn) {
    return (
      <SignIn
        account={account}
        onAccountCreated={setAccount}
        onAccountReset={() => setAccount(null)}
        onSignedIn={handleSignedIn}
      />
    );
  }

  return (
    <AppShell
      onLogout={() => {
        endSession();
        setSignedIn(false);
      }}
    />
  );
}

export default function App() {
  return (
    <AppProvider>
      <RouterProvider>
        <AuthGate />
      </RouterProvider>
    </AppProvider>
  );
}
