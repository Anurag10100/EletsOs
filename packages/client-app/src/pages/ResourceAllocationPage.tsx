import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  getMemberAssignedTasks,
  getResourceAllocation,
  type AssignedTaskView,
  type ResourceAllocationView,
  type ResourceMemberView,
} from '../portfolio/api';
import { usePortfolioLiveRefresh } from '../portfolio/usePortfolioLiveRefresh';
import { eventWorkspacePath, paths } from '../routes/paths';

function formatDate(value: string | null): string {
  if (!value) {
    return '—';
  }
  return new Date(`${value}T00:00:00`).toLocaleDateString();
}

/** Resource allocation — team load across active events. */
export function ResourceAllocationPage() {
  const [resources, setResources] = useState<ResourceAllocationView | null>(null);
  const [selectedMember, setSelectedMember] = useState<ResourceMemberView | null>(null);
  const [memberTasks, setMemberTasks] = useState<AssignedTaskView[]>([]);
  const [loading, setLoading] = useState(true);
  const [tasksLoading, setTasksLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadResources = useCallback(async () => {
    setError(null);
    try {
      const response = await getResourceAllocation();
      setResources(response);
    } catch {
      setError('Unable to load resource allocation.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadResources();
  }, [loadResources]);

  usePortfolioLiveRefresh(() => {
    void loadResources();
  });

  async function handleSelectMember(member: ResourceMemberView) {
    setSelectedMember(member);
    setTasksLoading(true);
    try {
      const tasks = await getMemberAssignedTasks(member.userId);
      setMemberTasks(tasks);
    } catch {
      setMemberTasks([]);
      setError('Unable to load assigned tasks for this team member.');
    } finally {
      setTasksLoading(false);
    }
  }

  if (loading) {
    return <p>Loading resource allocation…</p>;
  }

  if (!resources) {
    return (
      <section className="page-card">
        <p className="form-error">{error ?? 'Resource allocation unavailable.'}</p>
      </section>
    );
  }

  return (
    <section>
      <header className="page-header">
        <h1>Resource allocation</h1>
        <p className="page-header__subtitle">
          Last refreshed {new Date(resources.refreshedAt).toLocaleString()} · Over-commitment
          threshold: {resources.overCommitmentThreshold} open tasks
        </p>
        <nav className="app-nav" aria-label="Portfolio views">
          <NavLink to={paths.portfolio} className="app-nav__link">
            Dashboard
          </NavLink>
          <NavLink to={paths.portfolioResources} className="app-nav__link" end>
            Resource allocation
          </NavLink>
          <NavLink to={paths.briefings} className="app-nav__link">
            Briefings
          </NavLink>
        </nav>
      </header>

      {error ? <p className="form-error">{error}</p> : null}

      {resources.members.length === 0 ? (
        <section className="page-card">
          <h2>No assigned tasks</h2>
          <p className="page-header__subtitle">
            Assign tasks in event workspaces to see team load here.
          </p>
        </section>
      ) : (
        <ul className="directory-list">
          {resources.members.map((member) => (
            <li key={member.userId} className="directory-list__item page-card">
              <button type="button" onClick={() => void handleSelectMember(member)}>
                <strong>{member.displayName}</strong>
              </button>
              <p>
                {member.totalOpenTasks} open task{member.totalOpenTasks === 1 ? '' : 's'}
                {member.overCommitted ? (
                  <span className="form-error"> · Over-committed</span>
                ) : null}
              </p>
              <ul>
                {member.events.map((event) => (
                  <li key={`${member.userId}-${event.eventId}`}>
                    <Link to={eventWorkspacePath(event.eventId)}>{event.eventTitle}</Link> ·{' '}
                    {event.openTaskCount} open
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}

      {selectedMember ? (
        <section className="page-card">
          <h2>{selectedMember.displayName}&apos;s assigned tasks</h2>
          {tasksLoading ? (
            <p>Loading tasks…</p>
          ) : memberTasks.length === 0 ? (
            <p className="page-header__subtitle">No open assigned tasks.</p>
          ) : (
            <ul className="directory-list">
              {memberTasks.map((task) => (
                <li key={task.id} className="directory-list__item">
                  <Link to={eventWorkspacePath(task.eventId)}>
                    <strong>{task.title}</strong>
                  </Link>
                  <p className="page-header__subtitle">
                    {task.eventTitle} · {task.status.replaceAll('_', ' ')} · due{' '}
                    {formatDate(task.dueDate)}
                    {task.overdue ? ' · overdue' : ''}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </section>
  );
}
