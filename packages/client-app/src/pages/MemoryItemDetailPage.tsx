import { FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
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

  async function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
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
      <section className="page-card">
        <header className="page-header">
          <div>
            <h1>Upload content</h1>
            <p className="page-header__subtitle">
              Add a title, content type, and date before saving. Processing runs asynchronously.
            </p>
          </div>
          <Link to={paths.library} className="button button--ghost">
            Back to library
          </Link>
        </header>

        <form className="stack-form" onSubmit={(event) => void handleUpload(event)}>
          <label>
            Title
            <input value={title} onChange={(event) => setTitle(event.target.value)} required />
          </label>
          <label>
            Content type
            <select
              value={contentType}
              onChange={(event) => setContentType(event.target.value as MemoryContentType)}
            >
              <option value="document">Document</option>
              <option value="note">Note</option>
              <option value="audio">Audio</option>
              <option value="video">Video</option>
            </select>
          </label>
          <label>
            Content date
            <input type="date" value={contentAt} onChange={(event) => setContentAt(event.target.value)} />
          </label>
          <label>
            File
            <input
              type="file"
              accept=".pdf,.doc,.docx,.txt,.md,.mp3,.wav,.m4a,.mp4,.mov,.webm"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
              required
            />
          </label>
          {error ? <p className="form-error">{error}</p> : null}
          <button type="submit" className="button button--primary" disabled={uploading}>
            {uploading ? 'Uploading…' : 'Save and process'}
          </button>
        </form>
      </section>
    );
  }

  if (loading) {
    return (
      <section className="page-card">
        <p>Loading memory item…</p>
      </section>
    );
  }

  if (error || !item) {
    return (
      <section className="page-card">
        <p className="form-error">{error ?? 'Memory item not found.'}</p>
        <Link to={paths.library} className="button">
          Back to library
        </Link>
      </section>
    );
  }

  const proposedLinks = item.links.filter((link) => !link.confirmed);
  const confirmedLinks = item.links.filter((link) => link.confirmed);
  const body = item.transcript ?? item.content;

  return (
    <section className="page-card">
      <header className="page-header">
        <div>
          <h1>{item.title}</h1>
          <p className="page-header__subtitle">
            {item.contentType} · {item.source} · {item.processingStatus}
          </p>
        </div>
        <div className="page-header__actions">
          {item.processingStatus === 'failed' ? (
            <button
              type="button"
              className="button"
              disabled={retrying}
              onClick={() => void handleRetryProcessing()}
            >
              {retrying ? 'Retrying…' : 'Retry processing'}
            </button>
          ) : null}
          <Link to={paths.library} className="button button--ghost">
            Back to library
          </Link>
        </div>
      </header>

      {message ? <p className="form-success">{message}</p> : null}

      <section className="detail-section">
        <h2>Summary</h2>
        <p>{item.summary ?? 'AI summary will appear once processing completes.'}</p>
      </section>

      <section className="detail-section">
        <h2>Content</h2>
        {body ? <pre className="content-block">{body}</pre> : <p>No extracted content yet.</p>}
      </section>

      <section className="detail-section">
        <h2>Entity links</h2>
        {confirmedLinks.length === 0 ? <p>No confirmed entity links.</p> : null}
        <ul className="link-list">
          {confirmedLinks.map((link) => (
            <li key={link.id}>
              <Link to={entityProfilePath(link.entityType, link.entityId)}>
                {link.entityName ?? link.entityId}
              </Link>
              <button type="button" className="button button--ghost" onClick={() => void handleRemoveLink(link.entityId)}>
                Remove
              </button>
            </li>
          ))}
        </ul>

        {proposedLinks.length > 0 ? (
          <>
            <h3>Proposed links</h3>
            <ul className="link-list">
              {proposedLinks.map((link) => (
                <li key={link.id}>
                  <span>{link.entityName ?? link.entityId}</span>
                  <button type="button" className="button" onClick={() => void handleConfirmLink(link.entityId)}>
                    Confirm
                  </button>
                  <button type="button" className="button button--ghost" onClick={() => void handleRemoveLink(link.entityId)}>
                    Dismiss
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </section>
    </section>
  );
}
