import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import {
  dismissDuplicateCandidate,
  getDuplicateComparison,
  listDuplicateCandidates,
  mergeDuplicateCandidate,
} from '../graph/api';
import type { DuplicateCandidate, FieldSource } from '../graph/types';
import { entityProfilePath } from '../graph/types';
import { paths } from '../routes/paths';

const PERSON_FIELDS = ['name', 'email', 'title'] as const;
const ORG_FIELDS = ['name', 'website', 'sector'] as const;

function DuplicatesQueue() {
  const navigate = useNavigate();
  const [candidates, setCandidates] = useState<DuplicateCandidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void listDuplicateCandidates()
      .then(setCandidates)
      .catch(() => setError('Unable to load duplicate queue.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <p className="page__meta">Loading duplicates queue…</p>;
  }

  return (
    <section className="page duplicates-page">
      <h1>Duplicate Review Queue</h1>
      <p className="page__meta">Review potential duplicate records before merging.</p>
      {error ? <p className="directory-error">{error}</p> : null}
      {candidates.length === 0 ? (
        <p className="page__meta">No pending duplicates. The graph looks clean.</p>
      ) : (
        <ul className="directory-results__list">
          {candidates.map((candidate) => (
            <li key={candidate.id} className="directory-results__item">
              <strong>{candidate.entityType}</strong>
              <p>
                {candidate.nodeIdA} ↔ {candidate.nodeIdB}
              </p>
              {candidate.matchScore ? (
                <p className="page__meta">Match score: {candidate.matchScore.toFixed(2)}</p>
              ) : null}
              <button type="button" onClick={() => navigate(`/duplicates/${candidate.id}`)}>
                Review pair
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function DuplicateReview() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [comparison, setComparison] = useState<Awaited<ReturnType<typeof getDuplicateComparison>> | null>(
    null
  );
  const [survivingNodeId, setSurvivingNodeId] = useState('');
  const [fieldSources, setFieldSources] = useState<Record<string, FieldSource>>({});
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!id) {
      return;
    }
    void getDuplicateComparison(id)
      .then((data) => {
        setComparison(data);
        setSurvivingNodeId(data.candidate.nodeIdA);
        const fields =
          data.candidate.entityType === 'person' ? PERSON_FIELDS : ORG_FIELDS;
        const defaults: Record<string, FieldSource> = {};
        for (const field of fields) {
          defaults[field] = 'a';
        }
        setFieldSources(defaults);
      })
      .catch(() => setError('Unable to load duplicate comparison.'));
  }, [id]);

  if (!id) {
    return null;
  }

  if (!comparison) {
    return <p className="page__meta">{error ?? 'Loading comparison…'}</p>;
  }

  const fields =
    comparison.candidate.entityType === 'person' ? PERSON_FIELDS : ORG_FIELDS;

  async function handleMerge() {
    setError(null);
    try {
      const result = await mergeDuplicateCandidate(id!, {
        survivingNodeId,
        fieldSources,
      });
      setMessage('Records merged successfully.');
      navigate(entityProfilePath(result.node.entityType, result.survivingNodeId));
    } catch {
      setError('Merge failed.');
    }
  }

  async function handleDismiss() {
    setError(null);
    try {
      await dismissDuplicateCandidate(id!);
      navigate(paths.duplicates);
    } catch {
      setError('Dismiss failed.');
    }
  }

  return (
    <section className="page duplicates-page">
      <p className="page__meta">
        <Link to={paths.duplicates}>Duplicates</Link> / Review
      </p>
      <h1>Review duplicate pair</h1>
      <p className="page__meta">{comparison.candidate.entityType} records</p>

      <div className="duplicate-compare">
        <article className="directory-card">
          <h2>Record A</h2>
          <p>{comparison.comparison.nodeA.name}</p>
          {Object.entries(comparison.comparison.nodeA.properties).map(([key, value]) =>
            value ? (
              <p key={key}>
                {key}: {value}
              </p>
            ) : null
          )}
        </article>
        <article className="directory-card">
          <h2>Record B</h2>
          <p>{comparison.comparison.nodeB.name}</p>
          {Object.entries(comparison.comparison.nodeB.properties).map(([key, value]) =>
            value ? (
              <p key={key}>
                {key}: {value}
              </p>
            ) : null
          )}
        </article>
      </div>

      <section className="entity-profile__section">
        <h2>Merge options</h2>
        <label>
          Surviving record
          <select value={survivingNodeId} onChange={(event) => setSurvivingNodeId(event.target.value)}>
            <option value={comparison.candidate.nodeIdA}>Record A</option>
            <option value={comparison.candidate.nodeIdB}>Record B</option>
          </select>
        </label>
        {fields.map((field) => (
          <label key={field}>
            {field} from
            <select
              value={fieldSources[field] ?? 'a'}
              onChange={(event) =>
                setFieldSources((current) => ({
                  ...current,
                  [field]: event.target.value as FieldSource,
                }))
              }
            >
              <option value="a">Record A</option>
              <option value="b">Record B</option>
            </select>
          </label>
        ))}
        <button type="button" onClick={() => void handleMerge()}>
          Merge records
        </button>
        <button type="button" onClick={() => void handleDismiss()}>
          Dismiss suggestion
        </button>
      </section>

      {message ? <p className="directory-message">{message}</p> : null}
      {error ? <p className="directory-error">{error}</p> : null}
    </section>
  );
}

/** Duplicate detection review queue and merge workflow. */
export function DuplicatesPage() {
  const { user } = useAuth();
  const { id } = useParams();
  const canReview = user?.role === 'admin' || user?.role === 'manager';

  if (!canReview) {
    return (
      <section className="page">
        <h1>Access denied</h1>
        <p className="page__meta">Duplicate merge requires manager or admin permissions.</p>
      </section>
    );
  }

  return id ? <DuplicateReview /> : <DuplicatesQueue />;
}
