import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  activateEventDraft,
  discardEventDraft,
  EVENT_DRAFT_SECTIONS,
  getEventDraft,
  regenerateEventDraftSection,
  SECTION_LABELS,
  updateEventDraftMetadata,
  updateEventDraftSection,
  type ActivationFieldError,
  type EventDraftDetail,
  type EventDraftSectionKey,
} from '../events/api';
import { ApiError } from '../api/client';
import { useNotifications } from '../notifications/NotificationContext';
import { eventWorkspacePath, paths } from '../routes/paths';

/** Collapsible section editor with auto-save and per-section regeneration. */
function parseRevenueTargets(context: Record<string, unknown>): string {
  const raw = context.revenueTargets;
  if (Array.isArray(raw) && raw.length > 0) {
    return String(raw[0]);
  }
  if (typeof context.revenueTarget === 'number' || typeof context.revenueTarget === 'string') {
    return String(context.revenueTarget);
  }
  return '';
}

export function EventDraftEditorPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { notifications } = useNotifications();
  const [draft, setDraft] = useState<EventDraftDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<ActivationFieldError[]>([]);
  const [targetDate, setTargetDate] = useState('');
  const [revenueTarget, setRevenueTarget] = useState('');
  const [savingMetadata, setSavingMetadata] = useState(false);
  const [activating, setActivating] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({});
  const [savingSection, setSavingSection] = useState<EventDraftSectionKey | null>(null);
  const [regeneratingSection, setRegeneratingSection] = useState<EventDraftSectionKey | null>(null);

  const loadDraft = useCallback(async () => {
    if (!id) {
      return;
    }
    const next = await getEventDraft(id);
    setDraft(next);
    setTargetDate(next.targetDate ?? '');
    setRevenueTarget(parseRevenueTargets(next.context));
  }, [id]);

  useEffect(() => {
    if (!id) {
      return;
    }
    void loadDraft()
      .catch(() => setError('Unable to load this event draft.'))
      .finally(() => setLoading(false));
  }, [id, loadDraft]);

  const readyNotification = useMemo(() => {
    if (!id) {
      return null;
    }
    return notifications.find(
      (item) =>
        (item.type === 'event_draft_ready' || item.type === 'event_draft_section_regenerated') &&
        item.payload.eventDraftId === id
    );
  }, [notifications, id]);

  useEffect(() => {
    if (!readyNotification) {
      return;
    }
    void loadDraft().catch(() => undefined);
    setRegeneratingSection(null);
  }, [readyNotification, loadDraft]);

  async function handleSectionBlur(section: EventDraftSectionKey, content: string) {
    if (!id || !draft) {
      return;
    }
    const existing = draft.sections[section];
    if (existing?.content === content) {
      return;
    }

    setSavingSection(section);
    try {
      const updated = await updateEventDraftSection(id, section, content);
      setDraft(updated);
    } catch {
      setError(`Unable to save ${SECTION_LABELS[section]}.`);
    } finally {
      setSavingSection(null);
    }
  }

  function fieldError(field: ActivationFieldError['field']): string | undefined {
    return fieldErrors.find((item) => item.field === field)?.message;
  }

  async function saveMetadata(): Promise<void> {
    if (!id || !draft || savingMetadata) {
      return;
    }

    const nextRevenue = revenueTarget.trim();
    const parsedRevenue = nextRevenue ? Number(nextRevenue) : NaN;
    const revenueTargets =
      Number.isFinite(parsedRevenue) && parsedRevenue > 0 ? [parsedRevenue] : undefined;

    setSavingMetadata(true);
    try {
      const updated = await updateEventDraftMetadata(id, {
        targetDate: targetDate || undefined,
        revenueTargets,
      });
      setDraft(updated);
      setFieldErrors((current) =>
        current.filter((item) => item.field !== 'targetDate' && item.field !== 'revenueTargets')
      );
    } catch {
      setError('Unable to save activation requirements.');
    } finally {
      setSavingMetadata(false);
    }
  }

  async function handleActivate() {
    if (!id || activating || draft?.status !== 'ready') {
      return;
    }

    setActivating(true);
    setError(null);
    setFieldErrors([]);
    try {
      await saveMetadata();
      const result = await activateEventDraft(id);
      navigate(eventWorkspacePath(result.event.id), {
        state: { taskSummary: result.tasksGenerated },
      });
    } catch (activationError) {
      if (activationError instanceof ApiError) {
        const nested = activationError.details as {
          error?: { details?: { fields?: ActivationFieldError[] } };
        };
        const fields = nested?.error?.details?.fields;
        if (fields?.length) {
          setFieldErrors(fields);
          setActivating(false);
          return;
        }
      }
      setError('Unable to activate this event draft.');
      setActivating(false);
    }
  }

  async function handleDiscard() {
    if (!id || discarding) {
      return;
    }

    const confirmed = window.confirm(
      'Discard this draft permanently? All AI-generated sections will be removed.'
    );
    if (!confirmed) {
      return;
    }

    setDiscarding(true);
    setError(null);
    try {
      await discardEventDraft(id);
      navigate(paths.eventDrafts);
    } catch {
      setError('Unable to discard this event draft.');
      setDiscarding(false);
    }
  }

  async function handleRegenerate(section: EventDraftSectionKey) {
    if (!id || regeneratingSection) {
      return;
    }
    setRegeneratingSection(section);
    setError(null);
    try {
      await regenerateEventDraftSection(id, section);
    } catch {
      setError(`Unable to regenerate ${SECTION_LABELS[section]}.`);
      setRegeneratingSection(null);
    }
  }

  if (loading) {
    return <p>Loading event draft…</p>;
  }

  if (!draft) {
    return (
      <section className="page-card">
        <p className="form-error">{error ?? 'Event draft not found.'}</p>
        <Link to={paths.eventDrafts}>Back to drafts</Link>
      </section>
    );
  }

  return (
    <section className="page-card">
      <header className="page-header">
        <div>
          <p className="page-header__subtitle">
            <Link to={paths.eventDrafts}>Event drafts</Link>
          </p>
          <h1>{draft.title}</h1>
          <p className="page-header__subtitle">
            {draft.vertical} · {draft.status}
            {draft.status === 'pending' ? ' — generating sections…' : ''}
          </p>
          {draft.status === 'ready' ? (
            <div className="page-header__actions">
              <button
                type="button"
                className="button button--primary"
                disabled={activating}
                onClick={() => void handleActivate()}
              >
                {activating ? 'Activating…' : 'Activate event'}
              </button>
              <button
                type="button"
                className="button button--ghost"
                disabled={discarding}
                onClick={() => void handleDiscard()}
              >
                {discarding ? 'Discarding…' : 'Discard draft'}
              </button>
            </div>
          ) : null}
        </div>
      </header>

      {draft.status === 'ready' ? (
        <section className="knowledge-query-form">
          <h2>Activation requirements</h2>
          <label htmlFor="draft-target-date">Target date</label>
          <input
            id="draft-target-date"
            type="date"
            value={targetDate}
            className={fieldError('targetDate') ? 'input--error' : undefined}
            onChange={(event) => setTargetDate(event.target.value)}
            onBlur={() => void saveMetadata()}
          />
          {fieldError('targetDate') ? <p className="form-error">{fieldError('targetDate')}</p> : null}

          <label htmlFor="draft-revenue-target">Revenue target (INR)</label>
          <input
            id="draft-revenue-target"
            type="number"
            min="1"
            value={revenueTarget}
            className={fieldError('revenueTargets') ? 'input--error' : undefined}
            onChange={(event) => setRevenueTarget(event.target.value)}
            onBlur={() => void saveMetadata()}
          />
          {fieldError('revenueTargets') ? (
            <p className="form-error">{fieldError('revenueTargets')}</p>
          ) : null}
          {savingMetadata ? <p className="page-header__subtitle">Saving requirements…</p> : null}
        </section>
      ) : null}

      {draft.generationError ? <p className="form-error">{draft.generationError}</p> : null}
      {error ? <p className="form-error">{error}</p> : null}

      <div className="knowledge-thread">
        {EVENT_DRAFT_SECTIONS.map((section) => {
          const data = draft.sections[section];
          const isOpen = openSections[section] ?? true;
          return (
            <article key={section} className="knowledge-exchange">
              <header className="knowledge-exchange__query">
                <button
                  type="button"
                  className="button button--ghost"
                  onClick={() =>
                    setOpenSections((current) => ({ ...current, [section]: !isOpen }))
                  }
                >
                  {isOpen ? '▼' : '▶'} {SECTION_LABELS[section]}
                </button>
                {data?.manuallyEdited ? (
                  <span className="knowledge-citations__score">Edited</span>
                ) : (
                  <span className="knowledge-citations__score">AI-generated</span>
                )}
                {savingSection === section ? <span>Saving…</span> : null}
              </header>

              {isOpen ? (
                <div className="knowledge-exchange__answer">
                  <textarea
                    rows={8}
                    defaultValue={data?.content ?? ''}
                    placeholder={
                      draft.status === 'pending'
                        ? 'Waiting for AI generation…'
                        : 'Section content will appear here.'
                    }
                    onBlur={(event) => void handleSectionBlur(section, event.target.value)}
                  />
                  {data?.sources?.length ? (
                    <p className="knowledge-exchange__note">
                      Sources: {data.sources.join(', ')}
                    </p>
                  ) : null}
                  <button
                    type="button"
                    className="button button--ghost"
                    disabled={Boolean(data?.manuallyEdited) || regeneratingSection === section}
                    onClick={() => void handleRegenerate(section)}
                  >
                    {regeneratingSection === section ? 'Regenerating…' : 'Regenerate section'}
                  </button>
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
    </section>
  );
}
