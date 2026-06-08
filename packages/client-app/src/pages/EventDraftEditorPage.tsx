import { Button, Card, Form, Input, Space, Spin, Tag } from 'antd';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ErrorAlert,
  PageCard,
  PageContainer,
  PageHeaderBlock,
  SubtleText,
} from '../components/pageLayout';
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

const { TextArea } = Input;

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
    return <Spin tip="Loading event draft…" />;
  }

  if (!draft) {
    return (
      <PageContainer>
        <PageCard>
          <ErrorAlert message={error ?? 'Event draft not found.'} />
          <Link to={paths.eventDrafts}>Back to drafts</Link>
        </PageCard>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <PageCard>
        <PageHeaderBlock
          title={draft.title}
          subtitle={
            <>
              <SubtleText>
                <Link to={paths.eventDrafts}>Event drafts</Link>
              </SubtleText>
              <br />
              {draft.vertical} · {draft.status}
              {draft.status === 'pending' ? ' — generating sections…' : ''}
            </>
          }
          actions={
            draft.status === 'ready' ? (
              <Space>
                <Button type="primary" loading={activating} onClick={() => void handleActivate()}>
                  {activating ? 'Activating…' : 'Activate event'}
                </Button>
                <Button loading={discarding} onClick={() => void handleDiscard()}>
                  {discarding ? 'Discarding…' : 'Discard draft'}
                </Button>
              </Space>
            ) : undefined
          }
        />

        {draft.status === 'ready' ? (
          <Card title="Activation requirements" size="small" style={{ marginTop: 24 }}>
            <Form layout="vertical" style={{ maxWidth: 480 }}>
              <Form.Item
                label="Target date"
                htmlFor="draft-target-date"
                validateStatus={fieldError('targetDate') ? 'error' : undefined}
                help={fieldError('targetDate')}
              >
                <Input
                  id="draft-target-date"
                  type="date"
                  value={targetDate}
                  onChange={(event) => setTargetDate(event.target.value)}
                  onBlur={() => void saveMetadata()}
                />
              </Form.Item>

              <Form.Item
                label="Revenue target (INR)"
                htmlFor="draft-revenue-target"
                validateStatus={fieldError('revenueTargets') ? 'error' : undefined}
                help={fieldError('revenueTargets')}
              >
                <Input
                  id="draft-revenue-target"
                  type="number"
                  min={1}
                  value={revenueTarget}
                  onChange={(event) => setRevenueTarget(event.target.value)}
                  onBlur={() => void saveMetadata()}
                />
              </Form.Item>

              {savingMetadata ? <SubtleText>Saving requirements…</SubtleText> : null}
            </Form>
          </Card>
        ) : null}

        {draft.generationError ? <ErrorAlert message={draft.generationError} /> : null}
        {error ? <ErrorAlert message={error} /> : null}

        <Space direction="vertical" size="middle" style={{ width: '100%', marginTop: 16 }}>
          {EVENT_DRAFT_SECTIONS.map((section) => {
            const data = draft.sections[section];
            const isOpen = openSections[section] ?? true;
            return (
              <Card key={section} size="small">
                <Space style={{ width: '100%', justifyContent: 'space-between' }}>
                  <Button type="link" onClick={() => setOpenSections((current) => ({ ...current, [section]: !isOpen }))}>
                    {isOpen ? '▼' : '▶'} {SECTION_LABELS[section]}
                  </Button>
                  <Space>
                    {data?.manuallyEdited ? <Tag>Edited</Tag> : <Tag color="blue">AI-generated</Tag>}
                    {savingSection === section ? <SubtleText>Saving…</SubtleText> : null}
                  </Space>
                </Space>

                {isOpen ? (
                  <div style={{ marginTop: 12 }}>
                    <TextArea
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
                      <SubtleText>Sources: {data.sources.join(', ')}</SubtleText>
                    ) : null}
                    <Button
                      style={{ marginTop: 8 }}
                      disabled={Boolean(data?.manuallyEdited) || regeneratingSection === section}
                      onClick={() => void handleRegenerate(section)}
                    >
                      {regeneratingSection === section ? 'Regenerating…' : 'Regenerate section'}
                    </Button>
                  </div>
                ) : null}
              </Card>
            );
          })}
        </Space>
      </PageCard>
    </PageContainer>
  );
}
