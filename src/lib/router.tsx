import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export interface RouterValue {
  full: string;
  path: string;
  segments: string[];
  query: URLSearchParams;
  navigate: (to: string, options?: { replace?: boolean }) => void;
}

const RouterContext = createContext<RouterValue | null>(null);

function readHash(): string {
  const raw = window.location.hash.replace(/^#/, '') || '/';
  return raw.startsWith('/') ? raw : `/${raw}`;
}

export function RouterProvider({ children }: { children: ReactNode }) {
  const [full, setFull] = useState<string>(() => readHash());

  useEffect(() => {
    const onHashChange = () => {
      setFull(readHash());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigate = useCallback((to: string, options?: { replace?: boolean }) => {
    const next = to.startsWith('/') ? to : `/${to}`;
    if (options?.replace) {
      window.history.replaceState(null, '', `#${next}`);
      setFull(next);
    } else {
      window.location.hash = next;
    }
    window.scrollTo(0, 0);
  }, []);

  const value = useMemo<RouterValue>(() => {
    const [pathPart, queryPart = ''] = full.split('?');
    const path = pathPart || '/';
    return {
      full,
      path,
      segments: path.split('/').filter(Boolean),
      query: new URLSearchParams(queryPart),
      navigate,
    };
  }, [full, navigate]);

  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}

export function useRouter(): RouterValue {
  const ctx = useContext(RouterContext);
  if (!ctx) throw new Error('useRouter must be used inside RouterProvider');
  return ctx;
}
