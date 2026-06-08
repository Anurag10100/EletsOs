import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { submitKnowledgeQuery, type KnowledgeQueryCitation } from '../memory/api';
import { useNotifications } from '../notifications/NotificationContext';
import { memoryItemPath, paths } from '../routes/paths';

const SESSION_STORAGE_KEY = 'eletsos.knowledge.sessionId';

interface Exchange {
  query: string;
  answer: string;
  citations: KnowledgeQueryCitation[];
  empty: boolean;
  ambiguous: boolean;
}

function loadStoredSessionId(): string | undefined {
  try {
    return sessionStorage.getItem(SESSION_STORAGE_KEY) ?? undefined;
  } catch {
    return undefined;
  }
}

function storeSessionId(sessionId: string): void {
  try {
    sessionStorage.setItem(SESSION_STORAGE_KEY, sessionId);
  } catch {
    // Ignore storage failures in private browsing.
  }
}

/** Natural-language knowledge query with citations and follow-up session context. */
export function KnowledgeQueryPage() {
  const { notifications } = useNotifications();
  const [sessionId, setSessionId] = useState<string | undefined>(() => loadStoredSessionId());
  const [query, setQuery] = useState('');
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const [loading, setLoading] = useState(false);
  const [pendingJobId, setPendingJobId] = useState<string | null>(null);
  const [pendingQuery, setPendingQuery] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pendingNotification = useMemo(() => {
    if (!pendingJobId) {
      return null;
    }
    return notifications.find(
      (notification) =>
        (notification.type === 'knowledge_query_ready' ||
          notification.type === 'knowledge_query_failed') &&
        notification.payload.jobId === pendingJobId
    );
  }, [notifications, pendingJobId]);

  useEffect(() => {
    if (!pendingNotification) {
      return;
    }

    const payload = pendingNotification.payload;
    const answer = typeof payload.answer === 'string' ? payload.answer : 'Knowledge query failed.';
    const citations = Array.isArray(payload.citations)
      ? (payload.citations as KnowledgeQueryCitation[])
      : [];

    setExchanges((current) => [
      ...current,
      {
        query: pendingQuery ?? query.trim(),
        answer,
        citations,
        empty: payload.empty === true,
        ambiguous: payload.ambiguous === true,
      },
    ]);

    if (typeof payload.sessionId === 'string') {
      setSessionId(payload.sessionId);
      storeSessionId(payload.sessionId);
    }

    setPendingJobId(null);
    setPendingQuery(null);
    setLoading(false);
    setQuery('');
  }, [pendingNotification, pendingQuery, query]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = query.trim();
    if (!trimmed || loading) {
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const result = await submitKnowledgeQuery({
        query: trimmed,
        sessionId,
      });

      setSessionId(result.sessionId);
      storeSessionId(result.sessionId);

      if (result.mode === 'async' && result.jobId) {
        setPendingJobId(result.jobId);
        setPendingQuery(trimmed);
        return;
      }

      setExchanges((current) => [
        ...current,
        {
          query: trimmed,
          answer: result.answer ?? '',
          citations: result.citations,
          empty: result.empty,
          ambiguous: result.ambiguous,
        },
      ]);
      setQuery('');
      setLoading(false);
    } catch {
      setError('Unable to run the knowledge query.');
      setLoading(false);
    }
  }

  function startNewSession() {
    setSessionId(undefined);
    setExchanges([]);
    setPendingJobId(null);
    setPendingQuery(null);
    setQuery('');
    setError(null);
    try {
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // Ignore storage failures.
    }
  }

  return (
    <section className="page-card">
      <header className="page-header">
        <div>
          <h1>Ask Organizational Memory</h1>
          <p className="page-header__subtitle">
            Ask plain-language questions and get synthesized answers with citations from the library.
          </p>
        </div>
        <div className="page-header__actions">
          <Link to={paths.library} className="button">
            Browse library
          </Link>
          {exchanges.length > 0 ? (
            <button type="button" className="button button--ghost" onClick={startNewSession}>
              New session
            </button>
          ) : null}
        </div>
      </header>

      {exchanges.length > 0 ? (
        <div className="knowledge-thread">
          {exchanges.map((exchange, index) => (
            <article key={`${exchange.query}-${index}`} className="knowledge-exchange">
              <p className="knowledge-exchange__query">
                <strong>You:</strong> {exchange.query}
              </p>
              <div className="knowledge-exchange__answer">
                <strong>Answer:</strong>
                <p>{exchange.answer}</p>
                {exchange.empty ? <p className="knowledge-exchange__note">No matching records were found.</p> : null}
                {exchange.ambiguous ? (
                  <p className="knowledge-exchange__note">
                    Results may be broad — try refining your question.
                  </p>
                ) : null}
                {exchange.citations.length > 0 ? (
                  <ul className="knowledge-citations">
                    {exchange.citations.map((citation) => (
                      <li key={`${citation.memoryItemId}-${citation.score}`}>
                        <Link to={memoryItemPath(citation.memoryItemId)}>
                          {citation.title}
                        </Link>
                        <span className="knowledge-citations__score">
                          {(citation.score * 100).toFixed(0)}% match
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <h2>Ask anything about Elets history and relationships</h2>
          <p>
            Questions are answered from processed library items. Follow-up questions stay in the same
            session for continuity.
          </p>
        </div>
      )}

      <form className="knowledge-query-form" onSubmit={(event) => void handleSubmit(event)}>
        <label htmlFor="knowledge-query-input">Your question</label>
        <textarea
          id="knowledge-query-input"
          rows={3}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="What was discussed at the last BFSI summit?"
          disabled={loading}
        />
        <div className="knowledge-query-form__actions">
          <button type="submit" className="button button--primary" disabled={loading || !query.trim()}>
            {loading ? 'Searching memory…' : 'Ask'}
          </button>
          {pendingJobId ? (
            <p className="knowledge-query-form__pending">
              Processing in the background — the answer will appear here when ready.
            </p>
          ) : null}
        </div>
      </form>

      {error ? <p className="form-error">{error}</p> : null}
    </section>
  );
}
