import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  createOrganization,
  createPerson,
  listOrganizationsDirectory,
  listPeopleDirectory,
  listTopics,
  searchDirectory,
} from '../graph/api';
import type { DirectoryRecord, DirectorySearchResult, TopicNode } from '../graph/types';
import { entityProfilePath, GraphApiError } from '../graph/types';
import { accountIntelligencePath } from '../routes/paths';

type DirectoryTab = 'people' | 'organizations';

/** Ecosystem Graph directory — tabs, search, filters, and create forms. */
export function DirectoryPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<DirectoryTab>('people');
  const [query, setQuery] = useState('');
  const [topicId, setTopicId] = useState('');
  const [sector, setSector] = useState('');
  const [results, setResults] = useState<DirectorySearchResult[]>([]);
  const [records, setRecords] = useState<DirectoryRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [topics, setTopics] = useState<TopicNode[]>([]);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [personName, setPersonName] = useState('');
  const [personEmail, setPersonEmail] = useState('');
  const [orgName, setOrgName] = useState('');
  const [orgSector, setOrgSector] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [duplicatePrompt, setDuplicatePrompt] = useState<string | null>(null);
  const [orgSortBy, setOrgSortBy] = useState<'recent' | 'sponsorScore'>('recent');
  const [minSponsorScore, setMinSponsorScore] = useState('');

  const pageSize = 20;
  const isFiltering = Boolean(query.trim() || topicId || sector);

  const loadDirectory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response =
        tab === 'people'
          ? await listPeopleDirectory(page, pageSize)
          : await listOrganizationsDirectory(page, pageSize, {
              sortBy: orgSortBy,
              minSponsorScore: minSponsorScore ? Number(minSponsorScore) : undefined,
            });
      setRecords(response.items);
      setTotal(response.total);
    } catch {
      setError('Unable to load directory.');
    } finally {
      setLoading(false);
    }
  }, [minSponsorScore, orgSortBy, page, tab]);

  useEffect(() => {
    void listTopics()
      .then(setTopics)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (isFiltering) {
      return;
    }
    void loadDirectory();
  }, [isFiltering, loadDirectory]);

  async function runSearch(nextQuery: string, nextTopicId = topicId, nextSector = sector) {
    setQuery(nextQuery);
    if (!nextQuery.trim() && !nextTopicId && !nextSector) {
      setResults([]);
      setSearching(false);
      void loadDirectory();
      return;
    }
    setSearching(true);
    setError(null);
    try {
      const items = await searchDirectory({
        q: nextQuery.trim() || undefined,
        topicId: nextTopicId || undefined,
        sector: nextSector || undefined,
      });
      setResults(items);
    } catch {
      setError('Search failed.');
    } finally {
      setSearching(false);
    }
  }

  async function handleCreatePerson(event: FormEvent<HTMLFormElement>, confirmDuplicate = false) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    setDuplicatePrompt(null);
    try {
      const person = await createPerson({
        name: personName,
        email: personEmail || undefined,
        confirmDuplicate,
      });
      setPersonName('');
      setPersonEmail('');
      setMessage(`Added ${person.name} to the graph.`);
      navigate(entityProfilePath('person', person.id));
    } catch (err) {
      if (err instanceof GraphApiError && err.code === 'POTENTIAL_DUPLICATE') {
        setDuplicatePrompt('A similar person already exists. Create anyway?');
        return;
      }
      setError('Failed to create person.');
    }
  }

  async function handleCreateOrganization(event: FormEvent<HTMLFormElement>, confirmDuplicate = false) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    setDuplicatePrompt(null);
    try {
      const organization = await createOrganization({
        name: orgName,
        sector: orgSector || undefined,
        confirmDuplicate,
      });
      setOrgName('');
      setOrgSector('');
      setMessage(`Added ${organization.name} to the graph.`);
      navigate(entityProfilePath('organization', organization.id));
    } catch (err) {
      if (err instanceof GraphApiError && err.code === 'POTENTIAL_DUPLICATE') {
        setDuplicatePrompt('A similar organization already exists. Create anyway?');
        return;
      }
      setError('Failed to create organization.');
    }
  }

  function clearFilters() {
    setQuery('');
    setTopicId('');
    setSector('');
    setResults([]);
    setPage(1);
  }

  const visibleItems: Array<{
    id: string;
    name: string;
    subtitle: string | null;
    updatedAt: string;
    entityType: 'person' | 'organization';
    sponsorScoreConfidence?: 'high' | 'low' | null;
  }> = isFiltering
    ? results
        .filter((item) => item.entityType === (tab === 'people' ? 'person' : 'organization'))
        .map((item) => ({
          id: item.id,
          name: item.name,
          subtitle: item.primaryOrganization ?? item.subtitle,
          updatedAt: item.updatedAt,
          entityType: item.entityType,
        }))
    : records.map((item) => ({
        id: item.id,
        name: item.name,
        subtitle:
          tab === 'organizations' && item.sponsorScoreLikelihood !== null && item.sponsorScoreLikelihood !== undefined
            ? `Sponsor score ${Math.round(item.sponsorScoreLikelihood * 100)}%${
                item.sponsorScoreConfidence === 'low' ? ' · low confidence' : ''
              }`
            : item.primaryOrganization ?? item.email ?? item.sector ?? null,
        updatedAt: item.updatedAt,
        entityType: tab === 'people' ? 'person' : 'organization',
        sponsorScoreConfidence: item.sponsorScoreConfidence ?? null,
      }));

  const showEmpty = !loading && !searching && visibleItems.length === 0;

  return (
    <section className="page directory-page">
      <h1>Ecosystem Directory</h1>
      <p className="page__meta">
        {isFiltering ? `${results.length} search results` : `${total} ${tab} records`}
      </p>

      <div className="directory-tabs">
        <button
          type="button"
          className={tab === 'people' ? 'directory-tabs__active' : undefined}
          onClick={() => {
            setTab('people');
            setPage(1);
            clearFilters();
          }}
        >
          People
        </button>
        <button
          type="button"
          className={tab === 'organizations' ? 'directory-tabs__active' : undefined}
          onClick={() => {
            setTab('organizations');
            setPage(1);
            clearFilters();
          }}
        >
          Organizations
        </button>
      </div>

      <div className="directory-filters">
        <label className="directory-search">
          <span>Search</span>
          <input
            type="search"
            value={query}
            placeholder="Name, email, title, organization…"
            onChange={(event) => void runSearch(event.target.value)}
          />
        </label>
        <label>
          <span>Topic tag</span>
          <select
            value={topicId}
            onChange={(event) => {
              const value = event.target.value;
              setTopicId(value);
              void runSearch(query, value, sector);
            }}
          >
            <option value="">All topics</option>
            {topics.map((topic) => (
              <option key={topic.id} value={topic.id}>
                {topic.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Sector</span>
          <input
            value={sector}
            placeholder="e.g. Events"
            onChange={(event) => {
              const value = event.target.value;
              setSector(value);
              void runSearch(query, topicId, value);
            }}
          />
        </label>
        {isFiltering ? (
          <button type="button" onClick={clearFilters}>
            Clear filters
          </button>
        ) : null}
        {tab === 'organizations' && !isFiltering ? (
          <>
            <label>
              <span>Sort by</span>
              <select
                value={orgSortBy}
                onChange={(event) => {
                  setOrgSortBy(event.target.value as 'recent' | 'sponsorScore');
                  setPage(1);
                }}
              >
                <option value="recent">Recently updated</option>
                <option value="sponsorScore">Sponsor score</option>
              </select>
            </label>
            <label>
              <span>Min sponsor score</span>
              <input
                type="number"
                min={0}
                max={1}
                step={0.1}
                value={minSponsorScore}
                placeholder="0.0 – 1.0"
                onChange={(event) => {
                  setMinSponsorScore(event.target.value);
                  setPage(1);
                }}
              />
            </label>
          </>
        ) : null}
      </div>

      {loading || searching ? <p className="page__meta">Loading…</p> : null}
      {message ? <p className="directory-message">{message}</p> : null}
      {error ? <p className="directory-error">{error}</p> : null}
      {duplicatePrompt ? (
        <p className="directory-error">
          {duplicatePrompt}{' '}
          <button
            type="button"
            onClick={() => {
              if (tab === 'people') {
                void createPerson({
                  name: personName,
                  email: personEmail || undefined,
                  confirmDuplicate: true,
                })
                  .then((person) => {
                    setPersonName('');
                    setPersonEmail('');
                    setDuplicatePrompt(null);
                    navigate(entityProfilePath('person', person.id));
                  })
                  .catch(() => setError('Failed to create person.'));
              } else {
                void createOrganization({
                  name: orgName,
                  sector: orgSector || undefined,
                  confirmDuplicate: true,
                })
                  .then((organization) => {
                    setOrgName('');
                    setOrgSector('');
                    setDuplicatePrompt(null);
                    navigate(entityProfilePath('organization', organization.id));
                  })
                  .catch(() => setError('Failed to create organization.'));
              }
            }}
          >
            Create anyway
          </button>
        </p>
      ) : null}

      <div className="directory-grid">
        <form
          className="directory-card"
          onSubmit={(event) => void handleCreatePerson(event)}
        >
          <h2>Add person</h2>
          <input
            value={personName}
            onChange={(event) => setPersonName(event.target.value)}
            placeholder="Full name"
            required
          />
          <input
            value={personEmail}
            onChange={(event) => setPersonEmail(event.target.value)}
            placeholder="Email"
            type="email"
          />
          <button type="submit">Create person</button>
        </form>

        <form
          className="directory-card"
          onSubmit={(event) => void handleCreateOrganization(event)}
        >
          <h2>Add organization</h2>
          <input
            value={orgName}
            onChange={(event) => setOrgName(event.target.value)}
            placeholder="Organization name"
            required
          />
          <input
            value={orgSector}
            onChange={(event) => setOrgSector(event.target.value)}
            placeholder="Sector"
          />
          <button type="submit">Create organization</button>
        </form>
      </div>

      <section className="directory-results">
        <h2>{isFiltering ? 'Search results' : tab === 'people' ? 'People' : 'Organizations'}</h2>
        {showEmpty ? (
          <p className="page__meta">
            No records yet. Add the first {tab === 'people' ? 'person' : 'organization'} or connect an
            integration.
          </p>
        ) : (
          <ul className="directory-results__list">
            {visibleItems.map((item) => (
              <li key={item.id} className="directory-results__item">
                <Link to={entityProfilePath(item.entityType, item.id)}>
                  <strong>{item.name}</strong>
                </Link>
                {item.entityType === 'organization' ? (
                  <p className="page__meta">
                    <Link to={accountIntelligencePath(item.id)}>Account intelligence</Link>
                  </p>
                ) : null}
                {item.subtitle ? <p>{item.subtitle}</p> : null}
                {item.sponsorScoreConfidence === 'low' ? (
                  <p className="directory-error">Low-confidence sponsor score</p>
                ) : null}
                <p className="page__meta">Updated {item.updatedAt}</p>
              </li>
            ))}
          </ul>
        )}
        {!isFiltering && total > pageSize ? (
          <div className="directory-pagination">
            <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Previous
            </button>
            <span>
              Page {page} of {Math.ceil(total / pageSize)}
            </span>
            <button
              type="button"
              disabled={page >= Math.ceil(total / pageSize)}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </button>
          </div>
        ) : null}
        {isFiltering && !searching && results.length === 0 ? (
          <p className="page__meta">No matches. Try broadening your search or clearing filters.</p>
        ) : null}
      </section>
    </section>
  );
}
