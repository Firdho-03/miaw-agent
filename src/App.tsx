import { useEffect, useState, type ReactNode } from 'react';
import { Menu, PanelLeftOpen, Search } from 'lucide-react';
import { Sidebar } from './components/Sidebar';
import { SignIn } from './components/SignIn';
import { Logo, NotFound, Toasts } from './components/ui';
import { endSession, hasSession, readAccount, type LocalAccount } from './lib/auth';
import { RouterProvider, useRouter } from './lib/router';
import { AppProvider, useApp } from './lib/store';
import { applyTheme } from './lib/themes';
import { cx } from './lib/utils';
import { AssignmentView } from './pages/Assignments';
import { Chat } from './pages/Chat';
import { Dashboard } from './pages/Dashboard';
import { DeckEditor } from './pages/DeckEditor';
import { DevSettings } from './pages/DevSettings';
import { DocEditor } from './pages/DocEditor';
import { Planner } from './pages/Planner';
import { Reader } from './pages/Reader';
import { Search as SearchPage } from './pages/Search';
import { Studio } from './pages/Studio';

const SIDEBAR_KEY = 'cove.sidebar.hidden';

function readSidebarHidden(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_KEY) === '1';
  } catch {
    return false;
  }
}

function AppShell({ onLogout }: { onLogout: () => void }) {
  const { path, segments, navigate } = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarHidden, setSidebarHidden] = useState(readSidebarHidden);

  useEffect(() => {
    setMobileOpen(false);
  }, [path]);

  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_KEY, sidebarHidden ? '1' : '0');
    } catch {
      // The menu still hides for this visit when storage is not available.
    }
  }, [sidebarHidden]);

  const first = segments[0];
  let page: ReactNode;

  if (!first) {
    page = <Dashboard />;
  } else if (first === 'assignments') {
    const id = segments[1];
    page = id ? <AssignmentView key={id} taskId={id} /> : <Planner />;
  } else if (first === 'planner') {
    page = <Planner />;
  } else if (first === 'documents') {
    const id = segments[1];
    page = id ? <DocEditor key={id} docId={id} /> : <Studio />;
  } else if (first === 'slides') {
    const id = segments[1];
    page = id ? <DeckEditor key={id} deckId={id} /> : <Studio />;
  } else if (first === 'reader') {
    page = <Reader />;
  } else if (first === 'search') {
    page = <SearchPage />;
  } else if (first === 'chat') {
    page = <Chat />;
  } else if (first === 'settings') {
    page = <DevSettings />;
  } else {
    page = <NotFound onBack={() => navigate('/')} />;
  }

  return (
    <div className={cx('app-shell', sidebarHidden && 'sidebar-hidden')}>
      <Sidebar
        mobileOpen={mobileOpen}
        onClose={() => setMobileOpen(false)}
        onHide={() => setSidebarHidden(true)}
        onLogout={onLogout}
      />
      <header className="mobile-topbar">
        <button type="button" className="sidebar-brand" onClick={() => navigate('/')} aria-label="MIAW agent home">
          <Logo />
        </button>
        <div className="mobile-topbar-actions">
          <button
            type="button"
            className="icon-btn"
            onClick={() => navigate('/search')}
            aria-label="Search your workspace"
          >
            <Search size={19} />
          </button>
          <button type="button" className="icon-btn" onClick={() => setMobileOpen(true)} aria-label="Open navigation">
            <Menu size={20} />
          </button>
        </div>
      </header>
      <button
        type="button"
        className="sidebar-reveal"
        onClick={() => setSidebarHidden(false)}
        aria-label="Show menu"
        title="Show menu"
      >
        <PanelLeftOpen size={15} />
      </button>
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
