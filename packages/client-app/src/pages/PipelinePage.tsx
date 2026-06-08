import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  createDeal,
  getDeal,
  listActiveEvents,
  listPipelineDeals,
  listSponsorOrganizations,
  PIPELINE_STAGES,
  resolveDealConflict,
  STAGE_LABELS,
  updateDealStage,
  type DealStage,
  type DealSummary,
  type DealSyncConflict,
} from '../deals/api';
import { useAuth } from '../auth/AuthContext';

function formatAmount(value: string | null): string {
  if (!value) {
    return '—';
  }
  return `₹${Number(value).toLocaleString('en-IN')}`;
}

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString();
}

/** Revenue pipeline — deals by stage with filters, detail panel, and conflict resolution. */
export function PipelinePage() {
  const { user } = useAuth();
  const [deals, setDeals] = useState<DealSummary[]>([]);
  const [stages, setStages] = useState<DealStage[]>(PIPELINE_STAGES);
  const [staleDays, setStaleDays] = useState(14);
  const [selectedDealId, setSelectedDealId] = useState<string | null>(null);
  const [selectedDeal, setSelectedDeal] = useState<DealSummary | null>(null);
  const [conflicts, setConflicts] = useState<DealSyncConflict[]>([]);
  const [events, setEvents] = useState<Array<{ id: string; title: string }>>([]);
  const [organizations, setOrganizations] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);

  const [eventId, setEventId] = useState('');
  const [ownerId, setOwnerId] = useState('');
  const [stageFilter, setStageFilter] = useState<DealStage | ''>('');
  const [amountMin, setAmountMin] = useState('');
  const [amountMax, setAmountMax] = useState('');

  const [newName, setNewName] = useState('');
  const [newEventId, setNewEventId] = useState('');
  const [newOrganizationId, setNewOrganizationId] = useState('');
  const [newStage, setNewStage] = useState<DealStage>('prospecting');
  const [newAmount, setNewAmount] = useState('');

  const dealsByStage = useMemo(() => {
    const grouped = new Map<DealStage, DealSummary[]>();
    for (const stage of stages) {
      grouped.set(stage, []);
    }
    for (const deal of deals) {
      const bucket = grouped.get(deal.stage);
      if (bucket) {
        bucket.push(deal);
      }
    }
    return grouped;
  }, [deals, stages]);

  const loadPipeline = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await listPipelineDeals({
        eventId: eventId || undefined,
        ownerId: ownerId || undefined,
        stage: stageFilter || undefined,
        amountMin: amountMin ? Number(amountMin) : undefined,
        amountMax: amountMax ? Number(amountMax) : undefined,
      });
      setDeals(response.deals);
      setStages(response.stages);
      setStaleDays(response.staleDays);
    } catch {
      setError('Unable to load the pipeline.');
    } finally {
      setLoading(false);
    }
  }, [amountMax, amountMin, eventId, ownerId, stageFilter]);

  useEffect(() => {
    void loadPipeline();
  }, [loadPipeline]);

  useEffect(() => {
    void Promise.all([listActiveEvents(), listSponsorOrganizations()])
      .then(([eventList, orgList]) => {
        setEvents(eventList.map((event) => ({ id: event.id, title: event.title })));
        setOrganizations(orgList.map((org) => ({ id: org.id, name: org.name })));
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!selectedDealId) {
      setSelectedDeal(null);
      setConflicts([]);
      return;
    }
    void getDeal(selectedDealId)
      .then((response) => {
        setSelectedDeal(response.deal);
        setConflicts(response.conflicts);
      })
      .catch(() => setError('Unable to load deal details.'));
  }, [selectedDealId]);

  function handleFilterSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void loadPipeline();
  }

  async function handleCreateDeal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!newName.trim() || !newEventId || !newOrganizationId || creating) {
      return;
    }

    setCreating(true);
    setError(null);
    try {
      const result = await createDeal({
        name: newName.trim(),
        eventId: newEventId,
        organizationId: newOrganizationId,
        stage: newStage,
        amount: newAmount ? Number(newAmount) : null,
        ownerId: user?.id,
      });
      setShowCreate(false);
      setNewName('');
      setNewAmount('');
      setSelectedDealId(result.deal.id);
      await loadPipeline();
    } catch {
      setError('Unable to create this deal.');
    } finally {
      setCreating(false);
    }
  }

  async function handleStageAction(stage: 'won' | 'lost') {
    if (!selectedDeal) {
      return;
    }
    try {
      const result = await updateDealStage(selectedDeal.id, stage);
      setSelectedDeal(result.deal);
      await loadPipeline();
    } catch {
      setError(`Unable to mark deal as ${stage}.`);
    }
  }

  async function handleResolveConflict(conflictId: string, choice: 'local' | 'remote') {
    if (!selectedDeal) {
      return;
    }
    try {
      const result = await resolveDealConflict(selectedDeal.id, conflictId, choice);
      setSelectedDeal(result.deal);
      setConflicts((current) => current.filter((item) => item.id !== conflictId));
      await loadPipeline();
    } catch {
      setError('Unable to resolve the sync conflict.');
    }
  }

  return (
    <section className="page-card">
      <header className="page-header">
        <div>
          <h1>Revenue Pipeline</h1>
          <p className="page-header__subtitle">
            Active deals by stage — stale after {staleDays} days without activity.
          </p>
        </div>
        <button type="button" className="button button--primary" onClick={() => setShowCreate(true)}>
          New deal
        </button>
      </header>

      <form className="knowledge-query-form" onSubmit={(event) => void handleFilterSubmit(event)}>
        <label htmlFor="pipeline-event">Event</label>
        <select id="pipeline-event" value={eventId} onChange={(event) => setEventId(event.target.value)}>
          <option value="">All events</option>
          {events.map((event) => (
            <option key={event.id} value={event.id}>
              {event.title}
            </option>
          ))}
        </select>

        <label htmlFor="pipeline-owner">Owner ID</label>
        <input
          id="pipeline-owner"
          value={ownerId}
          onChange={(event) => setOwnerId(event.target.value)}
          placeholder={user?.id ?? 'Owner user id'}
        />

        <label htmlFor="pipeline-stage">Stage</label>
        <select
          id="pipeline-stage"
          value={stageFilter}
          onChange={(event) => setStageFilter(event.target.value as DealStage | '')}
        >
          <option value="">All stages</option>
          {PIPELINE_STAGES.map((stage) => (
            <option key={stage} value={stage}>
              {STAGE_LABELS[stage]}
            </option>
          ))}
        </select>

        <label htmlFor="pipeline-min">Min value</label>
        <input
          id="pipeline-min"
          type="number"
          value={amountMin}
          onChange={(event) => setAmountMin(event.target.value)}
        />

        <label htmlFor="pipeline-max">Max value</label>
        <input
          id="pipeline-max"
          type="number"
          value={amountMax}
          onChange={(event) => setAmountMax(event.target.value)}
        />

        <button type="submit" className="button button--ghost">
          Apply filters
        </button>
      </form>

      {error ? <p className="form-error">{error}</p> : null}
      {loading ? <p>Loading pipeline…</p> : null}

      {!loading && deals.length === 0 ? (
        <p className="page-header__subtitle">
          No deals yet. Create your first deal to start building the pipeline.
        </p>
      ) : null}

      <div className="knowledge-thread">
        {stages.map((stage) => (
          <section key={stage} className="knowledge-exchange">
            <header className="knowledge-exchange__query">
              <strong>{STAGE_LABELS[stage]}</strong>
              <span className="knowledge-citations__score">
                {(dealsByStage.get(stage) ?? []).length} deals
              </span>
            </header>
            <ul className="directory-list">
              {(dealsByStage.get(stage) ?? []).map((deal) => (
                <li key={deal.id} className="directory-list__item">
                  <button type="button" onClick={() => setSelectedDealId(deal.id)}>
                    <strong>{deal.name}</strong>
                  </button>
                  <span className="page-header__subtitle">
                    {formatAmount(deal.amount)} · {deal.eventTitle ?? 'No event'} ·{' '}
                    {deal.ownerName ?? 'Unassigned'} · {formatDate(deal.lastActivityAt)}
                  </span>
                  {deal.stale ? <span className="form-error">Stale</span> : null}
                  {deal.hasOpenConflict ? <span className="form-error">Sync conflict</span> : null}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      {selectedDeal ? (
        <aside className="page-card">
          <h2>{selectedDeal.name}</h2>
          <p className="page-header__subtitle">
            {STAGE_LABELS[selectedDeal.stage]} · {formatAmount(selectedDeal.amount)} ·{' '}
            {selectedDeal.eventTitle ?? 'No event'}
          </p>
          <p className="page-header__subtitle">
            Owner: {selectedDeal.ownerName ?? 'Unassigned'} · Last activity:{' '}
            {formatDate(selectedDeal.lastActivityAt)}
          </p>

          <div className="page-header__actions">
            <button type="button" className="button button--primary" onClick={() => void handleStageAction('won')}>
              Mark won
            </button>
            <button type="button" className="button button--ghost" onClick={() => void handleStageAction('lost')}>
              Mark lost
            </button>
            <button type="button" className="button button--ghost" onClick={() => setSelectedDealId(null)}>
              Close
            </button>
          </div>

          {conflicts.length > 0 ? (
            <section>
              <h3>HubSpot sync conflicts</h3>
              {conflicts.map((conflict) => (
                <article key={conflict.id} className="knowledge-exchange">
                  <p>
                    <strong>{conflict.fieldName}</strong>
                  </p>
                  <p>EletsOS: {String(conflict.localValue)}</p>
                  <p>HubSpot: {String(conflict.remoteValue)}</p>
                  <div className="page-header__actions">
                    <button
                      type="button"
                      className="button button--ghost"
                      onClick={() => void handleResolveConflict(conflict.id, 'local')}
                    >
                      Keep EletsOS
                    </button>
                    <button
                      type="button"
                      className="button button--ghost"
                      onClick={() => void handleResolveConflict(conflict.id, 'remote')}
                    >
                      Keep HubSpot
                    </button>
                  </div>
                </article>
              ))}
            </section>
          ) : null}
        </aside>
      ) : null}

      {showCreate ? (
        <form className="knowledge-query-form" onSubmit={(event) => void handleCreateDeal(event)}>
          <h2>Create deal</h2>
          <label htmlFor="deal-name">Deal name</label>
          <input
            id="deal-name"
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            required
          />

          <label htmlFor="deal-event">Event</label>
          <select
            id="deal-event"
            value={newEventId}
            onChange={(event) => setNewEventId(event.target.value)}
            required
          >
            <option value="">Select event</option>
            {events.map((event) => (
              <option key={event.id} value={event.id}>
                {event.title}
              </option>
            ))}
          </select>

          <label htmlFor="deal-org">Sponsor organization</label>
          <select
            id="deal-org"
            value={newOrganizationId}
            onChange={(event) => setNewOrganizationId(event.target.value)}
            required
          >
            <option value="">Select organization</option>
            {organizations.map((org) => (
              <option key={org.id} value={org.id}>
                {org.name}
              </option>
            ))}
          </select>

          <label htmlFor="deal-stage">Stage</label>
          <select
            id="deal-stage"
            value={newStage}
            onChange={(event) => setNewStage(event.target.value as DealStage)}
          >
            {PIPELINE_STAGES.map((stage) => (
              <option key={stage} value={stage}>
                {STAGE_LABELS[stage]}
              </option>
            ))}
          </select>

          <label htmlFor="deal-amount">Value (INR)</label>
          <input
            id="deal-amount"
            type="number"
            value={newAmount}
            onChange={(event) => setNewAmount(event.target.value)}
          />

          <button type="submit" className="button button--primary" disabled={creating}>
            {creating ? 'Creating…' : 'Create deal'}
          </button>
          <button type="button" className="button button--ghost" onClick={() => setShowCreate(false)}>
            Cancel
          </button>
        </form>
      ) : null}
    </section>
  );
}
