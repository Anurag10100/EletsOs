import {
  Button,
  Card,
  Form,
  Input,
  List,
  Select,
  Space,
  Spin,
  Typography,
} from 'antd';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ErrorAlert,
  PageCard,
  PageContainer,
  PageHeaderBlock,
  SuccessAlert,
  SubtleText,
} from '../components/pageLayout';
import {
  confirmMemoryLink,
  getMemoryItem,
  removeMemoryLink,
  retryMemoryItemProcessing,
  uploadMemoryItem,
} from '../memory/api';
import type { MemoryContentType, MemoryItemDetail } from '../memory/api';
import { entityProfilePath } from '../graph/types';
import { memoryItemPath, paths } from '../routes/paths';

const { Title, Paragraph, Text } = Typography;

/** Memory item detail and upload flow. */
export function MemoryItemDetailPage() {
  const navigate = useNavigate();
  const { id } = useParams();
  const isUpload = id === 'upload';
  const [item, setItem] = useState<MemoryItemDetail | null>(null);
  const [loading, setLoading] = useState(!isUpload);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [contentType, setContentType] = useState<MemoryContentType>('document');
  const [contentAt, setContentAt] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    if (isUpload || !id) {
      return;
    }
    void getMemoryItem(id)
      .then(setItem)
      .catch(() => setError('Unable to load memory item.'))
      .finally(() => setLoading(false));
  }, [id, isUpload]);

  async function handleUpload() {
    if (!file || !title.trim()) {
      setError('Title and file are required.');
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const created = await uploadMemoryItem({
        file,
        title: title.trim(),
        contentType,
        contentAt: contentAt || undefined,
      });
      navigate(memoryItemPath(created.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  }

  async function handleConfirmLink(entityId: string) {
    if (!item) {
      return;
    }
    const updated = await confirmMemoryLink(item.id, entityId);
    setItem(updated);
    setMessage('Entity link confirmed.');
  }

  async function handleRemoveLink(entityId: string) {
    if (!item) {
      return;
    }
    const updated = await removeMemoryLink(item.id, entityId);
    setItem(updated);
    setMessage('Entity link removed.');
  }

  async function handleRetryProcessing() {
    if (!item) {
      return;
    }
    setRetrying(true);
    setError(null);
    try {
      const refreshed = await retryMemoryItemProcessing(item.id);
      setItem(refreshed);
      setMessage('Processing restarted.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Retry failed.');
    } finally {
      setRetrying(false);
    }
  }

  if (isUpload) {
    return (
      <PageContainer>
        <PageCard>
          <PageHeaderBlock
            title="Upload content"
            subtitle="Add a title, content type, and date before saving. Processing runs asynchronously."
            actions={
              <Link to={paths.library}>
                <Button>Back to library</Button>
              </Link>
            }
          />

          <Form layout="vertical" onFinish={() => void handleUpload()} style={{ marginTop: 24, maxWidth: 480 }}>
            <Form.Item label="Title" required>
              <Input value={title} onChange={(event) => setTitle(event.target.value)} />
            </Form.Item>
            <Form.Item label="Content type">
              <Select
                value={contentType}
                onChange={(value) => setContentType(value as MemoryContentType)}
                options={[
                  { value: 'document', label: 'Document' },
                  { value: 'note', label: 'Note' },
                  { value: 'audio', label: 'Audio' },
                  { value: 'video', label: 'Video' },
                ]}
              />
            </Form.Item>
            <Form.Item label="Content date">
              <Input type="date" value={contentAt} onChange={(event) => setContentAt(event.target.value)} />
            </Form.Item>
            <Form.Item label="File" required>
              <Input
                type="file"
                accept=".pdf,.doc,.docx,.txt,.md,.mp3,.wav,.m4a,.mp4,.mov,.webm"
                onChange={(event) => setFile(event.target.files?.[0] ?? null)}
              />
            </Form.Item>
            {error ? <ErrorAlert message={error} /> : null}
            <Button type="primary" htmlType="submit" loading={uploading}>
              {uploading ? 'Uploading…' : 'Save and process'}
            </Button>
          </Form>
        </PageCard>
      </PageContainer>
    );
  }

  if (loading) {
    return (
      <PageContainer>
        <PageCard>
          <Spin tip="Loading memory item…" />
        </PageCard>
      </PageContainer>
    );
  }

  if (error || !item) {
    return (
      <PageContainer>
        <PageCard>
          <ErrorAlert message={error ?? 'Memory item not found.'} />
          <Link to={paths.library}>
            <Button style={{ marginTop: 16 }}>Back to library</Button>
          </Link>
        </PageCard>
      </PageContainer>
    );
  }

  const proposedLinks = item.links.filter((link) => !link.confirmed);
  const confirmedLinks = item.links.filter((link) => link.confirmed);
  const body = item.transcript ?? item.content;

  return (
    <PageContainer>
      <PageCard>
        <PageHeaderBlock
          title={item.title}
          subtitle={`${item.contentType} · ${item.source} · ${item.processingStatus}`}
          actions={
            <Space>
              {item.processingStatus === 'failed' ? (
                <Button loading={retrying} onClick={() => void handleRetryProcessing()}>
                  {retrying ? 'Retrying…' : 'Retry processing'}
                </Button>
              ) : null}
              <Link to={paths.library}>
                <Button>Back to library</Button>
              </Link>
            </Space>
          }
        />

        {message ? <SuccessAlert message={message} /> : null}

        <Card title="Summary" size="small" style={{ marginTop: 24 }}>
          <Paragraph>{item.summary ?? 'AI summary will appear once processing completes.'}</Paragraph>
        </Card>

        <Card title="Content" size="small" style={{ marginTop: 16 }}>
          {body ? (
            <Paragraph style={{ whiteSpace: 'pre-wrap', fontFamily: 'monospace', marginBottom: 0 }}>
              {body}
            </Paragraph>
          ) : (
            <SubtleText>No extracted content yet.</SubtleText>
          )}
        </Card>

        <Card title="Entity links" size="small" style={{ marginTop: 16 }}>
          {confirmedLinks.length === 0 ? <SubtleText>No confirmed entity links.</SubtleText> : null}
          <List
            dataSource={confirmedLinks}
            renderItem={(link) => (
              <List.Item
                actions={[
                  <Button key="remove" type="link" onClick={() => void handleRemoveLink(link.entityId)}>
                    Remove
                  </Button>,
                ]}
              >
                <Link to={entityProfilePath(link.entityType, link.entityId)}>
                  {link.entityName ?? link.entityId}
                </Link>
              </List.Item>
            )}
          />

          {proposedLinks.length > 0 ? (
            <>
              <Title level={5}>Proposed links</Title>
              <List
                dataSource={proposedLinks}
                renderItem={(link) => (
                  <List.Item
                    actions={[
                      <Button key="confirm" type="link" onClick={() => void handleConfirmLink(link.entityId)}>
                        Confirm
                      </Button>,
                      <Button key="dismiss" type="link" danger onClick={() => void handleRemoveLink(link.entityId)}>
                        Dismiss
                      </Button>,
                    ]}
                  >
                    <Text>{link.entityName ?? link.entityId}</Text>
                  </List.Item>
                )}
              />
            </>
          ) : null}
        </Card>
      </PageCard>
    </PageContainer>
  );
}
