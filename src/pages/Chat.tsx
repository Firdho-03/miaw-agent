import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Info, MessageCircle, Plus, Send, Sparkles, Square, Trash2 } from 'lucide-react';
import { ConfirmDialog, PageHeader } from '../components/ui';
import {
  AiError,
  chatWithAi,
  getChain,
  isAbortError,
  useAiSettings,
  type AiChatTurn,
  type AiProviderId,
} from '../lib/ai';
import {
  chatTitleFrom,
  createMessage,
  createThread,
  loadChats,
  saveChats,
  type ChatMessage,
  type ChatThread,
} from '../lib/chat';
import { markdownToHtml } from '../lib/markdown';
import { useRouter } from '../lib/router';
import { cx, formatRelativeTime } from '../lib/utils';

const SUGGESTIONS = [
  'Explain a hard topic in simple words.',
  'Build a 7-day study plan for my exam.',
  'Quiz me with 5 questions on a topic.',
  'Help me outline an essay.',
  'Summarize this text and list the key terms.',
];

interface ChatErrorState {
  title: string;
  lines: string[];
}

export function Chat() {
  const { navigate } = useRouter();
  const [aiSettings] = useAiSettings();
  const [threads, setThreads] = useState<ChatThread[]>(() => loadChats());
  const [activeId, setActiveId] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [providerId, setProviderId] = useState<'auto' | AiProviderId>('auto');
  const [running, setRunning] = useState(false);
  const [attempt, setAttempt] = useState<string | null>(null);
  const [streamText, setStreamText] = useState('');
  const [error, setError] = useState<ChatErrorState | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const streamRef = useRef('');
  const listRef = useRef<HTMLDivElement | null>(null);

  const chain = getChain(aiSettings);
  const activeThread = activeId ? threads.find((thread) => thread.id === activeId) ?? null : null;
  const messages = activeThread?.messages ?? [];
  const safeProvider: 'auto' | AiProviderId =
    providerId !== 'auto' && chain.some((item) => item.id === providerId) ? providerId : 'auto';

  const sortedThreads = useMemo(
    () => [...threads].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [threads],
  );

  // Save chats on every change. The data stays in this browser only.
  useEffect(() => {
    saveChats(threads);
  }, [threads]);

  // Stop a reply when the page closes.
  useEffect(() => () => abortRef.current?.abort(), []);

  // Keep the newest message in view.
  useEffect(() => {
    const node = listRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages, streamText, running, activeId]);

  const startNew = () => {
    if (running) return;
    setActiveId(null);
    setInput('');
    setError(null);
    setStreamText('');
    setAttempt(null);
  };

  const selectThread = (id: string) => {
    if (running) return;
    setActiveId(id);
    setError(null);
    setStreamText('');
    setAttempt(null);
  };

  const stop = () => {
    abortRef.current?.abort();
  };

  const appendToThread = (id: string, message: ChatMessage) => {
    setThreads((prev) =>
      prev.map((thread) =>
        thread.id === id
          ? { ...thread, messages: [...thread.messages, message].slice(-200), updatedAt: new Date().toISOString() }
          : thread,
      ),
    );
  };

  const send = async () => {
    const text = input.trim();
    if (!text || running || chain.length === 0) return;

    let targetId = activeId;
    let prior: ChatMessage[] = activeThread?.messages ?? [];
    if (!targetId || !activeThread) {
      const thread = createThread();
      targetId = thread.id;
      prior = [];
      setThreads((prev) => [thread, ...prev]);
      setActiveId(thread.id);
    }
    const id = targetId;
    const userMessage = createMessage('user', text);
    const history: AiChatTurn[] = [...prior, userMessage]
      .filter((item) => item.role === 'user' || item.role === 'assistant')
      .map((item) => ({ role: item.role, content: item.content }));

    setInput('');
    setError(null);
    setAttempt(null);
    setStreamText('');
    streamRef.current = '';
    setRunning(true);
    setThreads((prev) =>
      prev.map((thread) =>
        thread.id === id
          ? {
              ...thread,
              title: thread.messages.length === 0 ? chatTitleFrom(text) : thread.title,
              messages: [...thread.messages, userMessage].slice(-200),
              updatedAt: new Date().toISOString(),
            }
          : thread,
      ),
    );

    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const result = await chatWithAi(aiSettings, {
        messages: history,
        onlyProviders: safeProvider !== 'auto' ? [safeProvider] : undefined,
        signal: controller.signal,
        onAttempt: (item) => {
          setAttempt(item.name);
          setStreamText('');
          streamRef.current = '';
        },
        onText: (partial) => {
          streamRef.current = partial;
          setStreamText(partial);
        },
      });
      appendToThread(id, createMessage('assistant', result.text.trim(), result.providerName, result.model));
    } catch (err) {
      if (isAbortError(err)) {
        // Keep the part that arrived before the student pressed Stop.
        const partialText = streamRef.current.trim();
        if (partialText) {
          appendToThread(id, createMessage('assistant', `${partialText}\n\n_Stopped early._`));
        }
      } else {
        // Take the failed question back out and put it in the box, so it is easy to send again.
        setThreads((prev) =>
          prev.map((thread) =>
            thread.id === id
              ? { ...thread, messages: thread.messages.filter((item) => item.id !== userMessage.id) }
              : thread,
          ),
        );
        setInput((current) => current || text);
        if (err instanceof AiError) {
          setError({
            title: 'AI could not answer.',
            lines: err.attempts.length
              ? err.attempts.map((item) => `${item.providerName}: ${item.message}`)
              : [err.message],
          });
        } else {
          setError({
            title: 'AI could not answer.',
            lines: [err instanceof Error && err.message ? err.message : 'Please try again.'],
          });
        }
      }
    } finally {
      setRunning(false);
      setAttempt(null);
      setStreamText('');
      streamRef.current = '';
      if (abortRef.current === controller) abortRef.current = null;
    }
  };

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    void send();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void send();
    }
  };

  const confirmDelete = () => {
    if (!deleteId) return;
    setThreads((prev) => prev.filter((thread) => thread.id !== deleteId));
    if (activeId === deleteId) setActiveId(null);
    setDeleteId(null);
  };

  return (
    <div className="page-enter chat-page">
      <PageHeader
        eyebrow="AI Chat"
        title="Talk to your study assistant."
        subtitle="Ask questions and work through a topic step by step with Gemini, GPT, or another AI provider you set up. Your chats stay on this device."
        actions={
          <>
            {chain.length > 0 && (
              <select
                className="chat-provider"
                aria-label="AI provider for chat"
                value={safeProvider}
                onChange={(event) => setProviderId(event.target.value as 'auto' | AiProviderId)}
                disabled={running}
              >
                <option value="auto">Automatic (try in order)</option>
                {chain.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} ({item.keySource === 'own' ? 'your key' : 'shared key'})
                  </option>
                ))}
              </select>
            )}
            <button type="button" className="btn btn-accent btn-sm" onClick={startNew} disabled={running}>
              <Plus size={15} />
              New chat
            </button>
          </>
        }
      />

      <div className="chat-layout">
        {sortedThreads.length > 0 && (
          <aside className="chat-threads" aria-label="Your chats">
            <div className="chat-threads-label">Your chats</div>
            <div className="chat-thread-list">
              {sortedThreads.map((thread) => (
                <div key={thread.id} className={cx('chat-thread', thread.id === activeId && 'is-active')}>
                  <button
                    type="button"
                    className="chat-thread-open"
                    onClick={() => selectThread(thread.id)}
                    disabled={running}
                    aria-current={thread.id === activeId ? 'true' : undefined}
                  >
                    <span className="chat-thread-title">{thread.title}</span>
                    <span className="chat-thread-meta">
                      {thread.messages.length} {thread.messages.length === 1 ? 'message' : 'messages'} ·{' '}
                      {formatRelativeTime(thread.updatedAt)}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="icon-btn chat-thread-del"
                    onClick={() => setDeleteId(thread.id)}
                    disabled={running}
                    aria-label={`Delete chat: ${thread.title}`}
                    title="Delete chat"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          </aside>
        )}

        <section className="card chat-panel" aria-label="Chat">
          <div className="chat-messages" ref={listRef} aria-live="polite">
            {messages.length === 0 && !running ? (
              <div className="chat-empty">
                <div className="chat-empty-art" aria-hidden="true">
                  <MessageCircle size={26} />
                </div>
                <h3>What can I help you study?</h3>
                <p>Ask about a topic, a reading, or a plan. Each chat keeps its context, so you can ask follow-up questions.</p>
                <div className="chat-suggestions">
                  {SUGGESTIONS.map((text) => (
                    <button
                      key={text}
                      type="button"
                      className="chat-suggestion"
                      onClick={() => setInput(text)}
                      disabled={chain.length === 0}
                    >
                      <Sparkles size={14} />
                      {text}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {messages.map((message) => (
                  <div key={message.id} className={cx('chat-msg', message.role === 'user' ? 'is-user' : 'is-ai')}>
                    <div className="chat-bubble">
                      {message.role === 'assistant' ? (
                        <div
                          className="chat-md"
                          dangerouslySetInnerHTML={{ __html: markdownToHtml(message.content) }}
                        />
                      ) : (
                        <span className="chat-plain">{message.content}</span>
                      )}
                    </div>
                    {message.role === 'assistant' && message.provider && (
                      <span className="chat-msg-meta">
                        {message.provider}
                        {message.model ? ` · ${message.model}` : ''}
                      </span>
                    )}
                  </div>
                ))}
                {running && (
                  <div className="chat-msg is-ai">
                    <div className="chat-bubble">
                      {streamText.trim() ? (
                        <div className="chat-md" dangerouslySetInnerHTML={{ __html: markdownToHtml(streamText) }} />
                      ) : (
                        <span className="chat-typing" role="status">
                          <span className="ai-stream-dot" />
                          {attempt ? `${attempt} is thinking…` : 'Starting AI…'}
                        </span>
                      )}
                    </div>
                    {streamText.trim() && (
                      <span className="chat-msg-meta">{attempt ? `${attempt} is writing…` : 'AI is writing…'}</span>
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          {error && (
            <div className="inline-error ai-error chat-error" role="alert">
              <Info size={17} />
              <div>
                <strong>{error.title}</strong>
                <ul>
                  {error.lines.map((line, index) => (
                    <li key={index}>{line}</li>
                  ))}
                </ul>
                <span>Check your keys in Developer controls, or try again.</span>
              </div>
            </div>
          )}

          {chain.length === 0 ? (
            <div className="ai-setup-note chat-setup" role="status">
              <Info size={17} />
              <div>
                <strong>No AI key is set yet.</strong>
                <span>
                  Add a key in Developer controls → AI assistant. You can use your own key, or the site owner can add
                  shared keys for everyone.
                </span>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => navigate('/settings')}>
                  Open AI settings
                </button>
              </div>
            </div>
          ) : (
            <>
              <form className="chat-composer" onSubmit={submit}>
                <textarea
                  rows={2}
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  onKeyDown={onKeyDown}
                  placeholder="Ask anything about your studies…"
                  aria-label="Message for AI chat"
                  disabled={running}
                />
                {running ? (
                  <button type="button" className="btn btn-secondary" onClick={stop}>
                    <Square size={13} />
                    Stop
                  </button>
                ) : (
                  <button type="submit" className="btn btn-accent" disabled={!input.trim()}>
                    <Send size={15} />
                    Send
                  </button>
                )}
              </form>
              <div className="ai-privacy chat-privacy">
                <Info size={14} />
                <span>
                  Enter sends, Shift+Enter makes a new line. Your message goes to the AI provider only when you click
                  Send. AI can be wrong, so check facts and numbers.
                </span>
              </div>
            </>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={deleteId !== null}
        title="Delete this chat?"
        message="This removes the whole chat from this device. You cannot undo it."
        onConfirm={confirmDelete}
        onClose={() => setDeleteId(null)}
      />
    </div>
  );
}
