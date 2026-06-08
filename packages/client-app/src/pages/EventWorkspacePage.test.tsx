import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { EventWorkspacePage } from './EventWorkspacePage';

vi.mock('../apm/api', () => ({
  getEventWorkspace: vi.fn(async () => ({
    event: {
      id: 'event-1',
      title: 'BFSI Forum',
      vertical: 'BFSI',
      eventDate: '2026-09-15',
      revenueTarget: '500000',
      status: 'active',
    },
    milestones: [
      {
        id: 'milestone-1',
        title: 'Commercial Execution',
        status: 'upcoming',
        dueDate: '2026-05-01',
        taskCount: 1,
        completedCount: 0,
      },
    ],
    tasks: [
      {
        id: 'task-1',
        eventId: 'event-1',
        title: 'Secure anchor sponsor',
        description: null,
        milestoneId: 'milestone-1',
        milestoneTitle: 'Commercial Execution',
        dueDate: '2026-01-01',
        status: 'todo',
        assigneeId: null,
        assigneeName: null,
        generatedBySystem: true,
        dependencyIds: [],
        blockedByIncomplete: false,
        overdue: true,
      },
    ],
    riskFlags: [
      {
        id: 'risk-1',
        eventId: 'event-1',
        taskId: 'task-1',
        milestoneId: null,
        severity: 'high',
        status: 'open',
        reason: 'Task is overdue',
        createdAt: '2026-06-08T00:00:00Z',
        acknowledgedAt: null,
        acknowledgedBy: null,
        acknowledgmentNote: null,
      },
    ],
    assignees: [{ id: 'user-1', displayName: 'Sales User' }],
    hasTasks: true,
  })),
  generateEventTasks: vi.fn(),
  createEventTask: vi.fn(),
  updateEventTask: vi.fn(),
  deleteEventTask: vi.fn(),
  acknowledgeRiskFlag: vi.fn(),
  listStatusReports: vi.fn(async () => []),
  requestStatusReport: vi.fn(),
}));

vi.mock('../apm/useWorkspaceLiveRefresh', () => ({
  useWorkspaceLiveRefresh: vi.fn(),
}));

describe('EventWorkspacePage', () => {
  it('renders milestone-grouped tasks and risk summary', async () => {
    render(
      <MemoryRouter initialEntries={['/events/event-1/workspace']}>
        <Routes>
          <Route path="/events/:id/workspace" element={<EventWorkspacePage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByRole('heading', { name: 'BFSI Forum' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Active risks' })).toBeInTheDocument();
    expect(screen.getByText('Secure anchor sponsor')).toBeInTheDocument();
    expect(screen.getByText(/System-generated/)).toBeInTheDocument();
    expect(screen.getByText(/Overdue/)).toBeInTheDocument();
  });
});
