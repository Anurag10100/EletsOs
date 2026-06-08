import {
  Button,
  Card,
  Col,
  Form,
  Input,
  List,
  Row,
  Select,
  Space,
  Spin,
  Typography,
} from 'antd';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ErrorAlert,
  PageCard,
  PageContainer,
  PageHeaderBlock,
  SubtleText,
  SuccessAlert,
} from '../components/pageLayout';
import {
  acknowledgeRiskFlag,
  createEventTask,
  deleteEventTask,
  generateEventTasks,
  getEventWorkspace,
  listStatusReports,
  requestStatusReport,
  updateEventTask,
  type EventWorkspaceResponse,
  type StatusReportRecord,
  type TaskStatus,
  type WorkspaceTask,
} from '../apm/api';
import { useWorkspaceLiveRefresh } from '../apm/useWorkspaceLiveRefresh';
import { ApiError } from '../api/client';
import { paths } from '../routes/paths';

const { Paragraph, Text, Title } = Typography;

const STATUS_LABELS: Record<TaskStatus, string> = {
  todo: 'To do',
  in_progress: 'In progress',
  blocked: 'Blocked',
  done: 'Done',
};

function formatDate(value: string | null): string {
  if (!value) {
    return '—';
  }
  return new Date(`${value}T00:00:00`).toLocaleDateString();
}

/** Event Workspace — milestone-grouped tasks, risk summary, and live updates. */
export function EventWorkspacePage() {
  const { id } = useParams();
  const [workspace, setWorkspace] = useState<EventWorkspaceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [newDueDate, setNewDueDate] = useState('');
  const [newMilestoneId, setNewMilestoneId] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [reportGenerating, setReportGenerating] = useState(false);
  const [reports, setReports] = useState<StatusReportRecord[]>([]);
  const [selectedReport, setSelectedReport] = useState<StatusReportRecord | null>(null);
  const [ackNotes, setAckNotes] = useState<Record<string, string>>({});

  const loadWorkspace = useCallback(async () => {
    if (!id) {
      return;
    }
    setError(null);
    try {
      const [response, reportList] = await Promise.all([
        getEventWorkspace(id),
        listStatusReports(id),
      ]);
      setWorkspace(response);
      setReports(reportList);
      setSelectedReport((current) => current ?? reportList[0] ?? null);
    } catch {
      setError('Unable to load this event workspace.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    setLoading(true);
    void loadWorkspace();
  }, [loadWorkspace]);

  useWorkspaceLiveRefresh(id, () => {
    void loadWorkspace();
  });

  const groupedTasks = useMemo(() => {
    if (!workspace) {
      return [];
    }
    const groups = new Map<string, { title: string; tasks: WorkspaceTask[] }>();
    for (const milestone of workspace.milestones) {
      groups.set(milestone.id, { title: milestone.title, tasks: [] });
    }
    groups.set('unassigned', { title: 'Unassigned', tasks: [] });

    for (const task of workspace.tasks) {
      const key = task.milestoneId ?? 'unassigned';
      const group = groups.get(key) ?? groups.get('unassigned')!;
      group.tasks.push(task);
    }

    return [...groups.entries()]
      .filter(([, group]) => group.tasks.length > 0 || group.title !== 'Unassigned')
      .map(([key, group]) => ({ key, ...group }));
  }, [workspace]);

  async function handleGenerateStatusReport() {
    if (!id) {
      return;
    }
    setReportGenerating(true);
    setError(null);
    try {
      const { jobId } = await requestStatusReport(id);
      setMessage(`Generating status report (job ${jobId})…`);
      const poll = async (attempts = 0): Promise<void> => {
        const reportList = await listStatusReports(id);
        const match = reportList.find((report) => report.jobId === jobId);
        if (match) {
          setReports(reportList);
          setSelectedReport(match);
          setMessage('Status report ready.');
          setReportGenerating(false);
          return;
        }
        if (attempts < 30) {
          window.setTimeout(() => void poll(attempts + 1), 2000);
          return;
        }
        setReportGenerating(false);
        setError('Status report is still generating. Check back shortly.');
      };
      void poll();
    } catch {
      setReportGenerating(false);
      setError('Failed to request status report generation.');
    }
  }

  function handleDownloadReport(report: StatusReportRecord) {
    const blob = new Blob([report.content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `status-report-${report.eventId}-${report.generatedAt.slice(0, 10)}.md`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  async function handleGenerateTasks() {
    if (!id) {
      return;
    }
    setGenerating(true);
    setError(null);
    try {
      await generateEventTasks(id);
      setMessage('Tasks generated from the event plan.');
      await loadWorkspace();
    } catch {
      setError('Unable to generate tasks from the plan.');
    } finally {
      setGenerating(false);
    }
  }

  async function handleCreateTask() {
    if (!id || !newTitle.trim()) {
      return;
    }
    setError(null);
    try {
      await createEventTask(id, {
        title: newTitle.trim(),
        dueDate: newDueDate || null,
        milestoneId: newMilestoneId || null,
      });
      setNewTitle('');
      setNewDueDate('');
      setMessage('Task added.');
      await loadWorkspace();
    } catch {
      setError('Failed to create task.');
    }
  }

  async function handleStatusChange(taskId: string, status: TaskStatus) {
    if (!id) {
      return;
    }
    await updateEventTask(id, taskId, { status });
    await loadWorkspace();
  }

  async function handleAssign(taskId: string, assigneeId: string) {
    if (!id) {
      return;
    }
    await updateEventTask(id, taskId, { assigneeId: assigneeId || null });
    await loadWorkspace();
  }

  async function handleAcknowledgeRisk(flagId: string) {
    if (!id) {
      return;
    }
    setError(null);
    try {
      await acknowledgeRiskFlag(id, flagId, ackNotes[flagId] || undefined);
      setMessage('Risk flag acknowledged.');
      await loadWorkspace();
    } catch {
      setError('Failed to acknowledge risk flag.');
    }
  }

  async function handleDelete(taskId: string, confirm = false) {
    if (!id) {
      return;
    }
    try {
      await deleteEventTask(id, taskId, confirm);
      setDeleteConfirm(null);
      await loadWorkspace();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'DEPENDENTS_EXIST') {
        const dependents = (err.details as { dependents?: Array<{ title: string }> } | undefined)
          ?.dependents;
        setDeleteConfirm(taskId);
        setError(
          `Other tasks depend on this one: ${dependents?.map((d) => d.title).join(', ') ?? 'see dependents'}. Confirm to delete anyway.`
        );
        return;
      }
      setError('Failed to delete task.');
    }
  }

  if (loading) {
    return <Spin tip="Loading event workspace…" />;
  }

  if (!workspace) {
    return (
      <PageContainer>
        <PageCard>
          <ErrorAlert message={error ?? 'Event workspace not found.'} />
        </PageCard>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <PageCard>
        <PageHeaderBlock
          title={workspace.event.title}
          subtitle={
            <>
              <SubtleText>
                <Link to={paths.eventDrafts}>Events</Link>
              </SubtleText>
              <br />
              {workspace.event.vertical ?? 'Event'} · {workspace.tasks.length} tasks
              {workspace.event.eventDate ? ` · ${formatDate(workspace.event.eventDate)}` : ''}
            </>
          }
        />

        {error ? <ErrorAlert message={error} /> : null}
        {message ? <SuccessAlert message={message} /> : null}

        <Card title="Status reports" size="small" style={{ marginTop: 24 }}>
          <Button loading={reportGenerating} onClick={() => void handleGenerateStatusReport()}>
            {reportGenerating ? 'Generating report…' : 'Generate status report'}
          </Button>
          {selectedReport ? (
            <div style={{ marginTop: 16 }}>
              <SubtleText>
                Captured {new Date(selectedReport.generatedAt).toLocaleString()} ·{' '}
                {selectedReport.summary.completionPercent}% complete ·{' '}
                {selectedReport.summary.tasksOverdue} overdue ·{' '}
                {selectedReport.summary.activeRiskFlags} active risks
              </SubtleText>
              <Paragraph
                style={{
                  whiteSpace: 'pre-wrap',
                  fontFamily: 'monospace',
                  marginTop: 8,
                  padding: 12,
                  background: '#fafafa',
                  borderRadius: 4,
                }}
              >
                {selectedReport.content}
              </Paragraph>
              <Button onClick={() => handleDownloadReport(selectedReport)}>Download report</Button>
            </div>
          ) : (
            <SubtleText>No status reports yet.</SubtleText>
          )}
          {reports.length > 1 ? (
            <List
              size="small"
              style={{ marginTop: 12 }}
              dataSource={reports}
              renderItem={(report) => (
                <List.Item>
                  <Button type="link" onClick={() => setSelectedReport(report)}>
                    {new Date(report.generatedAt).toLocaleString()}
                  </Button>
                </List.Item>
              )}
            />
          ) : null}
        </Card>

        {workspace.riskFlags.length > 0 ? (
          <Card size="small" style={{ marginTop: 16 }}>
            <Title level={2} style={{ marginTop: 0 }}>
              Active risks
            </Title>
            <List
              dataSource={workspace.riskFlags}
              renderItem={(flag) => (
                <List.Item>
                  <Space direction="vertical" align="start">
                    <Text>
                      <Text strong>{flag.severity}</Text> — {flag.reason}
                    </Text>
                    {flag.acknowledgedAt ? (
                      <SubtleText>
                        Acknowledged {new Date(flag.acknowledgedAt).toLocaleString()}
                        {flag.acknowledgmentNote ? ` — ${flag.acknowledgmentNote}` : ''}
                      </SubtleText>
                    ) : (
                      <Space>
                        <Input
                          value={ackNotes[flag.id] ?? ''}
                          placeholder="Optional note"
                          onChange={(event) =>
                            setAckNotes((current) => ({ ...current, [flag.id]: event.target.value }))
                          }
                        />
                        <Button onClick={() => void handleAcknowledgeRisk(flag.id)}>Acknowledge</Button>
                      </Space>
                    )}
                  </Space>
                </List.Item>
              )}
            />
          </Card>
        ) : null}

        {!workspace.hasTasks ? (
          <Card title="No tasks yet" size="small" style={{ marginTop: 16 }}>
            <SubtleText>Generate tasks from the activated event plan or add tasks manually.</SubtleText>
            <Button loading={generating} onClick={() => void handleGenerateTasks()} style={{ marginTop: 12 }}>
              {generating ? 'Generating…' : 'Generate from plan'}
            </Button>
          </Card>
        ) : null}

        <Card title="Add task" size="small" style={{ marginTop: 16 }}>
          <Form layout="vertical" onFinish={() => void handleCreateTask()}>
            <Row gutter={16}>
              <Col xs={24} md={8}>
                <Form.Item label="Task title" required>
                  <Input
                    value={newTitle}
                    onChange={(event) => setNewTitle(event.target.value)}
                    placeholder="Task title"
                  />
                </Form.Item>
              </Col>
              <Col xs={24} md={8}>
                <Form.Item label="Due date">
                  <Input type="date" value={newDueDate} onChange={(event) => setNewDueDate(event.target.value)} />
                </Form.Item>
              </Col>
              <Col xs={24} md={8}>
                <Form.Item label="Milestone">
                  <Select
                    value={newMilestoneId || undefined}
                    placeholder="Unassigned milestone"
                    onChange={(value) => setNewMilestoneId(value ?? '')}
                    allowClear
                    options={workspace.milestones.map((milestone) => ({
                      value: milestone.id,
                      label: milestone.title,
                    }))}
                  />
                </Form.Item>
              </Col>
            </Row>
            <Button type="primary" htmlType="submit">
              Add task
            </Button>
          </Form>
        </Card>

        {groupedTasks.map((group) => (
          <Card key={group.key} title={group.title} size="small" style={{ marginTop: 16 }}>
            {group.tasks.length === 0 ? (
              <SubtleText>No tasks in this milestone.</SubtleText>
            ) : (
              <List
                dataSource={group.tasks}
                renderItem={(task) => (
                  <List.Item>
                    <Space direction="vertical" align="start" style={{ width: '100%' }}>
                      <Text strong={task.overdue}>{task.title}</Text>
                      {task.generatedBySystem ? <SubtleText>System-generated</SubtleText> : null}
                      <SubtleText>
                        Due {formatDate(task.dueDate)}
                        {task.overdue ? ' · Overdue' : ''}
                        {task.blockedByIncomplete ? ' · Blocked by dependencies' : ''}
                      </SubtleText>
                      <Space wrap>
                        <Form.Item label="Status" style={{ marginBottom: 0 }}>
                          <Select
                            value={task.status}
                            onChange={(value) => void handleStatusChange(task.id, value as TaskStatus)}
                            style={{ minWidth: 140 }}
                            options={(Object.keys(STATUS_LABELS) as TaskStatus[]).map((status) => ({
                              value: status,
                              label: STATUS_LABELS[status],
                            }))}
                          />
                        </Form.Item>
                        <Form.Item label="Owner" style={{ marginBottom: 0 }}>
                          <Select
                            value={task.assigneeId ?? undefined}
                            placeholder="Unassigned"
                            onChange={(value) => void handleAssign(task.id, value ?? '')}
                            allowClear
                            style={{ minWidth: 160 }}
                            options={workspace.assignees.map((assignee) => ({
                              value: assignee.id,
                              label: assignee.displayName,
                            }))}
                          />
                        </Form.Item>
                        {deleteConfirm === task.id ? (
                          <Button danger onClick={() => void handleDelete(task.id, true)}>
                            Confirm delete
                          </Button>
                        ) : (
                          <Button danger onClick={() => void handleDelete(task.id)}>
                            Delete
                          </Button>
                        )}
                      </Space>
                    </Space>
                  </List.Item>
                )}
              />
            )}
          </Card>
        ))}
      </PageCard>
    </PageContainer>
  );
}
