import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ArrowRight, BookOpen, FileText, ListChecks, Presentation, Search as SearchIcon, X } from 'lucide-react';
import { PageHeader } from '../components/ui';
import { markdownToPlainText } from '../lib/markdown';
import { useRouter } from '../lib/router';
import { useApp } from '../lib/store';
import { formatRelativeTime, pluralize } from '../lib/utils';

interface SearchHit {
  id: string;
  title: string;
  meta: string;
  before: string;
  match: string;
  after: string;
  href: string;
  updatedAt: string;
}

interface SearchGroup {
  key: 'documents' | 'decks' | 'readings' | 'assignments';
  label: string;
  icon: typeof FileText;
  items: SearchHit[];
}

function cleanText(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function buildSnippet(text: string, query: string, radius = 46) {
  const lower = text.toLowerCase();
  const index = lower.indexOf(query.toLowerCase());
  if (index < 0) return null;
  const start = Math.max(0, index - radius);
  const end = Math.min(text.length, index + query.length + radius);
  return {
    before: `${start > 0 ? '…' : ''}${text.slice(start, index).trimStart()}`,
    match: text.slice(index, index + query.length),
    after: `${text.slice(index + query.length, end).trimEnd()}${end < text.length ? '…' : ''}`,
  };
}

export function Search() {
  const { docs, decks, readings, tasks } = useApp();
  const { query, navigate } = useRouter();
  const q = (query.get('q') ?? '').trim();
  const [term, setTerm] = useState(q);

  useEffect(() => {
    setTerm(q);
  }, [q]);

  const groups = useMemo<SearchGroup[]>(() => {
    if (!q) return [];
    const needle = q.toLowerCase();
    const matches = (text: string) => text.toLowerCase().includes(needle);

    const docHits: SearchHit[] = [];
    for (const doc of docs) {
      const body = cleanText(markdownToPlainText(doc.content));
      const title = doc.title || 'Untitled document';
      if (!matches(title) && !matches(body) && !matches(doc.course)) continue;
      const snippet = buildSnippet(body, q) ?? buildSnippet(title, q);
      docHits.push({
        id: doc.id,
        title,
        meta: `${doc.course || 'No course'} · ${formatRelativeTime(doc.updatedAt)}`,
        before: snippet?.before ?? '',
        match: snippet?.match ?? '',
        after: snippet?.after ?? '',
        href: `/documents/${doc.id}`,
        updatedAt: doc.updatedAt,
      });
    }

    const deckHits: SearchHit[] = [];
    for (const deck of decks) {
      const title = deck.title || 'Untitled presentation';
      const body = cleanText(
        deck.slides
          .map((slide) => [slide.eyebrow, slide.title, slide.subtitle, slide.stat, slide.body, slide.rightBody, slide.notes].join(' '))
          .join(' '),
      );
      if (!matches(title) && !matches(body) && !matches(deck.course)) continue;
      const snippet = buildSnippet(body, q) ?? buildSnippet(title, q);
      deckHits.push({
        id: deck.id,
        title,
        meta: `${deck.slides.length} ${pluralize(deck.slides.length, 'slide')} · ${deck.course || 'No course'} · ${formatRelativeTime(deck.updatedAt)}`,
        before: snippet?.before ?? '',
        match: snippet?.match ?? '',
        after: snippet?.after ?? '',
        href: `/slides/${deck.id}`,
        updatedAt: deck.updatedAt,
      });
    }

    const readingHits: SearchHit[] = [];
    for (const reading of readings) {
      const title = reading.title || 'Untitled reading';
      const body = cleanText(markdownToPlainText(reading.text) || reading.text);
      if (!matches(title) && !matches(body) && !matches(reading.course)) continue;
      const snippet = buildSnippet(body, q) ?? buildSnippet(title, q);
      readingHits.push({
        id: reading.id,
        title,
        meta: `Saved reading · ${reading.course || 'No course'} · ${formatRelativeTime(reading.updatedAt)}`,
        before: snippet?.before ?? '',
        match: snippet?.match ?? '',
        after: snippet?.after ?? '',
        href: `/reader?reading=${reading.id}`,
        updatedAt: reading.updatedAt,
      });
    }

    const taskHits: SearchHit[] = [];
    for (const task of tasks) {
      const title = task.title;
      const body = cleanText([task.course, task.notes, ...(task.steps ?? []).map((step) => step.text)].join(' '));
      if (!matches(title) && !matches(body)) continue;
      const snippet = buildSnippet(body, q) ?? buildSnippet(title, q);
      taskHits.push({
        id: task.id,
        title,
        meta: `${task.done ? 'Completed' : 'Open'} · ${task.course || 'No course'} · Due ${task.due}`,
        before: snippet?.before ?? '',
        match: snippet?.match ?? '',
        after: snippet?.after ?? '',
        href: `/assignments/${task.id}`,
        updatedAt: task.createdAt,
      });
    }

    return [
      { key: 'documents' as const, label: 'Documents', icon: FileText, items: docHits },
      { key: 'decks' as const, label: 'Decks', icon: Presentation, items: deckHits },
      { key: 'readings' as const, label: 'Saved readings', icon: BookOpen, items: readingHits },
      { key: 'assignments' as const, label: 'Assignments', icon: ListChecks, items: taskHits },
    ].filter((group) => group.items.length > 0);
  }, [q, docs, decks, readings, tasks]);

  const totalHits = groups.reduce((total, group) => total + group.items.length, 0);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const clean = term.trim();
    navigate(clean ? `/search?q=${encodeURIComponent(clean)}` : '/search');
  };

  return (
    <div className="page-enter search-page">
      <PageHeader
        eyebrow="Workspace search"
        title="Find anything on this device."
        subtitle="Search your documents, decks, readings, and assignments at the same time."
      />

      <form className="search-bar" onSubmit={handleSubmit} role="search">
        <SearchIcon size={19} aria-hidden="true" />
        <input
          value={term}
          onChange={(event) => setTerm(event.target.value)}
          placeholder="Search titles, notes, and text…"
          aria-label="Search your workspace"
          autoFocus
        />
        {term && (
          <button
            type="button"
            className="icon-btn"
            aria-label="Clear search"
            onClick={() => {
              setTerm('');
              navigate('/search', { replace: true });
            }}
          >
            <X size={17} />
          </button>
        )}
        <button type="submit" className="btn btn-accent btn-sm">
          Search
        </button>
      </form>

      {q ? (
        totalHits > 0 ? (
          <>
            <p className="search-summary">
              {totalHits} {pluralize(totalHits, 'result')} for “{q}”
            </p>
            <div className="search-groups">
              {groups.map((group) => {
                const Icon = group.icon;
                return (
                  <section key={group.key} className="card search-group" aria-label={`${group.label} results`}>
                    <div className="search-group-head">
                      <span className="search-group-title">
                        <Icon size={16} />
                        {group.label}
                      </span>
                      <span className="pill pill-soft">{group.items.length}</span>
                    </div>
                    <ul className="search-hit-list">
                      {group.items.map((hit) => (
                        <li key={hit.id}>
                          <button type="button" className="search-hit" onClick={() => navigate(hit.href)}>
                            <span className="search-hit-copy">
                              <strong>{hit.title}</strong>
                              {(hit.before || hit.match || hit.after) && (
                                <span className="search-hit-snippet">
                                  {hit.before}
                                  {hit.match && <mark>{hit.match}</mark>}
                                  {hit.after}
                                </span>
                              )}
                              <span className="search-hit-meta">{hit.meta}</span>
                            </span>
                            <ArrowRight size={15} className="search-hit-arrow" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}
            </div>
          </>
        ) : (
          <div className="empty-card">
            <div className="empty-art">
              <SearchIcon size={28} />
            </div>
            <h3>No matches for “{q}”.</h3>
            <p>Try a shorter word, a course code like “PSYC 204”, or check the spelling.</p>
          </div>
        )
      ) : (
        <div className="card search-tips">
          <strong>What you can search</strong>
          <ul>
            <li>Document titles, courses, and full text</li>
            <li>Deck titles, slide text, and speaker notes</li>
            <li>Saved readings and their text</li>
            <li>Assignment names, notes, and steps</li>
          </ul>
          <p>Search runs only in your browser. Nothing leaves this device.</p>
        </div>
      )}
    </div>
  );
}
