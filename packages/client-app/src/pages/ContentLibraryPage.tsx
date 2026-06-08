import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { listMemoryContentTypes, listMemoryItems } from '../memory/api';
import type { MemoryContentType, MemoryItemSummary, MemorySortBy } from '../memory/api';
import { memoryItemPath } from '../routes/paths';

function formatDate(value: string | null): string {
  if (!value) {
    return '—';
  }
  return new Date(value).toLocaleDateString();
}

/** Organizational Memory content library — browse, filter, and upload entry point. */
export function ContentLibraryPage() {
  const [items, setItems] = useState<MemoryItemSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [contentTypes, setContentTypes] = useState<MemoryContentType[]>([]);
  const [query, setQuery] = useState('');
  const [contentType, setContentType] = useState('');
  const [source, setSource] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState<MemorySortBy>('recent');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const pageSize = 20;
  const hasFilters = Boolean(query.trim() || contentType || source || dateFrom || dateTo);

  const loadItems = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await listMemoryItems({
        q: query.trim() || undefined,
        contentType: contentType ? (contentType as MemoryContentType) : undefined,
        source: source.trim() || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        sortBy,
        page,
        pageSize,
      });
      setItems(response.items);
      setTotal(response.total);
    } catch {
      setError('Unable to load the content library.');
    } finally {
      setLoading(false);
    }
  }, [contentType, dateFrom, dateTo, page, query, sortBy, source]);

  useEffect(() => {
    void listMemoryContentTypes()
      .then(setContentTypes)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    void loadItems();
  }, [loadItems]);

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    void loadItems();
  }

  function clearFilters() {
    setQuery('');
    setContentType('');
    setSource('');
    setDateFrom('');
    setDateTo('');
    setSortBy('recent');
    setPage(1);
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <section className="page-card">
      <header className="page-header">
        <div>
          <h1>Content Library</h1>
          <p className="page-header__subtitle">
            Browse captured knowledge from uploads and connected integrations.
          </p>
        </div>
        <Link to={memoryItemPath('upload')} className="button button--primary">
          Upload content
        </Link>
      </header>

      <form className="filter-bar" onSubmit={handleSearchSubmit}>
        <input
          type="search"
          placeholder="Search title or content"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <select value={contentType} onChange={(event) => setContentType(event.target.value)}>
          <option value="">All types</option>
          {contentTypes.map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </select>
        <input
          type="text"
          placeholder="Source (upload, gmail…)"
          value={source}
          onChange={(event) => setSource(event.target.value)}
        />
        <input type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} />
        <input type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} />
        <select value={sortBy} onChange={(event) => setSortBy(event.target.value as MemorySortBy)}>
          <option value="recent">Most recent</option>
          <option value="content_type">Content type</option>
          <option value="content_date">Content date</option>
        </select>
        <button type="submit" className="button">
          Apply
        </button>
        {hasFilters ? (
          <button type="button" className="button button--ghost" onClick={clearFilters}>
            Clear filters
          </button>
        ) : null}
      </form>

      {loading ? <p>Loading library…</p> : null}
      {error ? <p className="form-error">{error}</p> : null}

      {!loading && !error && items.length === 0 ? (
        <div className="empty-state">
          <h2>No memory items yet</h2>
          <p>Upload a document or connect an integration to start building your library.</p>
          <Link to={memoryItemPath('upload')} className="button button--primary">
            Upload content
          </Link>
        </div>
      ) : null}

      {!loading && items.length > 0 ? (
        <>
          <p className="results-meta">
            {total} item{total === 1 ? '' : 's'}
            {hasFilters ? ' matching your filters' : ''}
          </p>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Type</th>
                  <th>Source</th>
                  <th>Date</th>
                  <th>Links</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <Link to={memoryItemPath(item.id)}>{item.title}</Link>
                    </td>
                    <td>{item.contentType}</td>
                    <td>{item.source}</td>
                    <td>{formatDate(item.contentAt ?? item.createdAt)}</td>
                    <td>{item.links.filter((link) => link.confirmed).length}</td>
                    <td>{item.processingStatus}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="pagination">
            <button
              type="button"
              className="button button--ghost"
              disabled={page <= 1}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
            >
              Previous
            </button>
            <span>
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              className="button button--ghost"
              disabled={page >= totalPages}
              onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
            >
              Next
            </button>
          </div>
        </>
      ) : null}
    </section>
  );
}
