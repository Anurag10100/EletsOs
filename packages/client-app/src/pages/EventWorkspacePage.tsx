import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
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

  async function handleCreateTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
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
    return <p>Loading event workspace…</p>;
  }

  if (!workspace) {
    return (
      <section className="page-card">
        <p className="form-error">{error ?? 'Event workspace not found.'}</p>
      </section>
    );
  }

  return (
    <section className="page-card">
      <header className="page-header">
        <div>
          <p className="page-header__subtitle">
            <Link to={paths.eventDrafts}>Events</Link>
          </p>
          <h1>{workspace.event.title}</h1>
          <p className="page-header__subtitle">
            {workspace.event.vertical ?? 'Event'} · {workspace.tasks.length} tasks
            {workspace.event.eventDate ? ` · ${formatDate(workspace.event.eventDate)}` : ''}
          </p>
        </div>
      </header>

      {error ? <p className="form-error">{error}</p> : null}
      {message ? <p className="directory-message">{message}</p> : null}

      <section className="knowledge-exchange">
        <h2>Status reports</h2>
        <button
          type="button"
          disabled={reportGenerating}
          onClick={() => void handleGenerateStatusReport()}
        >
          {reportGenerating ? 'Generating report…' : 'Generate status report'}
        </button>
        {selectedReport ? (
          <div>
            <p className="page-header__subtitle">
              Captured {new Date(selectedReport.generatedAt).toLocaleString()} ·{' '}
              {selectedReport.summary.completionPercent}% complete ·{' '}
              {selectedReport.summary.tasksOverdue} overdue ·{' '}
              {selectedReport.summary.activeRiskFlags} active risks
            </p>
            <pre className="page-card">{selectedReport.content}</pre>
            <button type="button" onClick={() => handleDownloadReport(selectedReport)}>
              Download report
            </button>
          </div>
        ) : (
          <p className="page-header__subtitle">No status reports yet.</p>
        )}
        {reports.length > 1 ? (
          <ul className="directory-list">
            {reports.map((report) => (
              <li key={report.id} className="directory-list__item">
                <button type="button" onClick={() => setSelectedReport(report)}>
                  {new Date(report.generatedAt).toLocaleString()}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      {workspace.riskFlags.length > 0 ? (
        <section className="knowledge-exchange directory-error">
          <h2>Active risks</h2>
          <ul>
            {workspace.riskFlags.map((flag) => (
              <li key={flag.id}>
                <strong>{flag.severity}</strong> — {flag.reason}
                {flag.acknowledgedAt ? (
                  <p className="page-header__subtitle">
                    Acknowledged {new Date(flag.acknowledgedAt).toLocaleString()}
                    {flag.acknowledgmentNote ? ` — ${flag.acknowledgmentNote}` : ''}
                  </p>
                ) : (
                  <div>
                    <input
                      value={ackNotes[flag.id] ?? ''}
                      placeholder="Optional note"
                      onChange={(event) =>
                        setAckNotes((current) => ({ ...current, [flag.id]: event.target.value }))
                      }
                    />
                    <button type="button" onClick={() => void handleAcknowledgeRisk(flag.id)}>
                      Acknowledge
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {!workspace.hasTasks ? (
        <section className="knowledge-exchange">
          <h2>No tasks yet</h2>
          <p className="page-header__subtitle">
            Generate tasks from the activated event plan or add tasks manually.
          </p>
          <button type="button" disabled={generating} onClick={() => void handleGenerateTasks()}>
            {generating ? 'Generating…' : 'Generate from plan'}
          </button>
        </section>
      ) : null}

      <form className="directory-card" onSubmit={(event) => void handleCreateTask(event)}>
        <h2>Add task</h2>
        <input
          value={newTitle}
          onChange={(event) => setNewTitle(event.target.value)}
          placeholder="Task title"
          required
        />
        <input
          type="date"
          value={newDueDate}
          onChange={(event) => setNewDueDate(event.target.value)}
        />
        <select value={newMilestoneId} onChange={(event) => setNewMilestoneId(event.target.value)}>
          <option value="">Unassigned milestone</option>
          {workspace.milestones.map((milestone) => (
            <option key={milestone.id} value={milestone.id}>
              {milestone.title}
            </option>
          ))}
        </select>
        <button type="submit">Add task</button>
      </form>

      {groupedTasks.map((group) => (
        <section key={group.key} className="knowledge-exchange">
          <h2>{group.title}</h2>
          {group.tasks.length === 0 ? (
            <p className="page-header__subtitle">No tasks in this milestone.</p>
          ) : (
            <ul className="directory-list">
              {group.tasks.map((task) => (
                <li
                  key={task.id}
                  className={`directory-list__item${task.overdue ? ' directory-error' : ''}`}
                >
                  <strong>{task.title}</strong>
                  {task.generatedBySystem ? (
                    <span className="page-header__subtitle"> · System-generated</span>
                  ) : null}
                  <p className="page-header__subtitle">
                    Due {formatDate(task.dueDate)}
                    {task.overdue ? ' · Overdue' : ''}
                    {task.blockedByIncomplete ? ' · Blocked by dependencies' : ''}
                  </p>
                  <label>
                    Status{' '}
                    <select
                      value={task.status}
                      onChange={(event) =>
                        void handleStatusChange(task.id, event.target.value as TaskStatus)
                      }
                    >
                      {(Object.keys(STATUS_LABELS) as TaskStatus[]).map((status) => (
                        <option key={status} value={status}>
                          {STATUS_LABELS[status]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Owner{' '}
                    <select
                      value={task.assigneeId ?? ''}
                      onChange={(event) => void handleAssign(task.id, event.target.value)}
                    >
                      <option value="">Unassigned</option>
                      {workspace.assignees.map((assignee) => (
                        <option key={assignee.id} value={assignee.id}>
                          {assignee.displayName}
                        </option>
                      ))}
                    </select>
                  </label>
                  {deleteConfirm === task.id ? (
                    <button type="button" onClick={() => void handleDelete(task.id, true)}>
                      Confirm delete
                    </button>
                  ) : (
                    <button type="button" onClick={() => void handleDelete(task.id)}>
                      Delete
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </section>
  );
}
