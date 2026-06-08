import { Alert, Button, Card, Empty, Input, List, Space, Spin, Typography } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { submitKnowledgeQuery, type KnowledgeQueryCitation } from '../memory/api';
import { useNotifications } from '../notifications/NotificationContext';
import { memoryItemPath, paths } from '../routes/paths';

const { Title, Paragraph, Text } = Typography;
const { TextArea } = Input;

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

  async function handleSubmit() {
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
    <Card>
      <Space direction="vertical" size="large" style={{ width: '100%' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
          <div>
            <Title level={2} style={{ marginTop: 0 }}>
              Ask Organizational Memory
            </Title>
            <Paragraph type="secondary" style={{ marginBottom: 0 }}>
              Ask plain-language questions and get synthesized answers with citations from the library.
            </Paragraph>
          </div>
          <Space>
            <Link to={paths.library}>
              <Button>Browse library</Button>
            </Link>
            {exchanges.length > 0 ? (
              <Button onClick={startNewSession}>New session</Button>
            ) : null}
          </Space>
        </div>

        {exchanges.length > 0 ? (
          <Space direction="vertical" size="middle" style={{ width: '100%' }}>
            {exchanges.map((exchange, index) => (
              <Card key={`${exchange.query}-${index}`} size="small">
                <Paragraph>
                  <Text strong>You:</Text> {exchange.query}
                </Paragraph>
                <Paragraph>
                  <Text strong>Answer:</Text>
                </Paragraph>
                <Paragraph style={{ whiteSpace: 'pre-wrap' }}>{exchange.answer}</Paragraph>
                {exchange.empty ? (
                  <Text type="secondary">No matching records were found.</Text>
                ) : null}
                {exchange.ambiguous ? (
                  <Text type="secondary">Results may be broad — try refining your question.</Text>
                ) : null}
                {exchange.citations.length > 0 ? (
                  <List
                    size="small"
                    dataSource={exchange.citations}
                    renderItem={(citation) => (
                      <List.Item>
                        <Link to={memoryItemPath(citation.memoryItemId)}>{citation.title}</Link>
                        <Text type="secondary" style={{ marginLeft: 8 }}>
                          {(citation.score * 100).toFixed(0)}% match
                        </Text>
                      </List.Item>
                    )}
                  />
                ) : null}
              </Card>
            ))}
          </Space>
        ) : (
          <Empty
            description={
              <>
                <Title level={4}>Ask anything about Elets history and relationships</Title>
                <Paragraph type="secondary">
                  Questions are answered from processed library items. Follow-up questions stay in the same
                  session for continuity.
                </Paragraph>
              </>
            }
          />
        )}

        <Space direction="vertical" style={{ width: '100%' }}>
          <label htmlFor="knowledge-query-input">
            <Text strong>Your question</Text>
          </label>
          <TextArea
            id="knowledge-query-input"
            rows={3}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="What was discussed at the last BFSI summit?"
            disabled={loading}
          />
          <Space align="center">
            <Button type="primary" onClick={() => void handleSubmit()} disabled={loading || !query.trim()} loading={loading}>
              {loading ? 'Searching memory…' : 'Ask'}
            </Button>
            {pendingJobId ? (
              <Spin size="small" />
            ) : null}
            {pendingJobId ? (
              <Text type="secondary">
                Processing in the background — the answer will appear here when ready.
              </Text>
            ) : null}
          </Space>
        </Space>

        {error ? <Alert type="error" message={error} showIcon /> : null}
      </Space>
    </Card>
  );
}
