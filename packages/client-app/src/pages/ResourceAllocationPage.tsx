import { Button, Card, List, Space, Spin, Tag, Typography } from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  ErrorAlert,
  PageCard,
  PageContainer,
  PageHeaderBlock,
  SubtleText,
} from '../components/pageLayout';
import {
  getMemberAssignedTasks,
  getResourceAllocation,
  type AssignedTaskView,
  type ResourceAllocationView,
  type ResourceMemberView,
} from '../portfolio/api';
import { usePortfolioLiveRefresh } from '../portfolio/usePortfolioLiveRefresh';
import { eventWorkspacePath, paths } from '../routes/paths';

const { Text, Title } = Typography;

function formatDate(value: string | null): string {
  if (!value) {
    return '—';
  }
  return new Date(`${value}T00:00:00`).toLocaleDateString();
}

function PortfolioNav() {
  return (
    <nav aria-label="Portfolio views">
      <Space wrap>
        <NavLink to={paths.portfolio}>
          {({ isActive }) => <Button type={isActive ? 'primary' : 'default'}>Dashboard</Button>}
        </NavLink>
        <NavLink to={paths.portfolioResources}>
          {({ isActive }) => <Button type={isActive ? 'primary' : 'default'}>Resource allocation</Button>}
        </NavLink>
        <NavLink to={paths.briefings}>
          {({ isActive }) => <Button type={isActive ? 'primary' : 'default'}>Briefings</Button>}
        </NavLink>
      </Space>
    </nav>
  );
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
    return <Spin tip="Loading resource allocation…" />;
  }

  if (!resources) {
    return (
      <PageContainer>
        <PageCard>
          <ErrorAlert message={error ?? 'Resource allocation unavailable.'} />
        </PageCard>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <PageHeaderBlock
        title="Resource allocation"
        subtitle={`Last refreshed ${new Date(resources.refreshedAt).toLocaleString()} · Over-commitment threshold: ${resources.overCommitmentThreshold} open tasks`}
      />
      <PortfolioNav />

      {error ? <ErrorAlert message={error} /> : null}

      {resources.members.length === 0 ? (
        <PageCard>
          <Title level={4}>No assigned tasks</Title>
          <SubtleText>Assign tasks in event workspaces to see team load here.</SubtleText>
        </PageCard>
      ) : (
        <List
          grid={{ gutter: 16, xs: 1, sm: 1, md: 2, lg: 2 }}
          dataSource={resources.members}
          renderItem={(member) => (
            <List.Item>
              <Card>
                <Button type="link" style={{ padding: 0, height: 'auto' }} onClick={() => void handleSelectMember(member)}>
                  <Text strong>{member.displayName}</Text>
                </Button>
                <p>
                  {member.totalOpenTasks} open task{member.totalOpenTasks === 1 ? '' : 's'}
                  {member.overCommitted ? <Tag color="error">Over-committed</Tag> : null}
                </p>
                <List
                  size="small"
                  dataSource={member.events}
                  renderItem={(event) => (
                    <List.Item>
                      <Link to={eventWorkspacePath(event.eventId)}>{event.eventTitle}</Link> ·{' '}
                      {event.openTaskCount} open
                    </List.Item>
                  )}
                />
              </Card>
            </List.Item>
          )}
        />
      )}

      {selectedMember ? (
        <PageCard title={`${selectedMember.displayName}'s assigned tasks`}>
          {tasksLoading ? (
            <Spin tip="Loading tasks…" />
          ) : memberTasks.length === 0 ? (
            <SubtleText>No open assigned tasks.</SubtleText>
          ) : (
            <List
              dataSource={memberTasks}
              renderItem={(task) => (
                <List.Item>
                  <Space direction="vertical" size={0}>
                    <Link to={eventWorkspacePath(task.eventId)}>
                      <Text strong>{task.title}</Text>
                    </Link>
                    <SubtleText>
                      {task.eventTitle} · {task.status.replaceAll('_', ' ')} · due{' '}
                      {formatDate(task.dueDate)}
                      {task.overdue ? ' · overdue' : ''}
                    </SubtleText>
                  </Space>
                </List.Item>
              )}
            />
          )}
        </PageCard>
      ) : null}
    </PageContainer>
  );
}
