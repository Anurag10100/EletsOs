import { createBrowserRouter } from 'react-router-dom';
import { AppLayout } from '../layouts/AppLayout';
import { ContentLibraryPage } from '../pages/ContentLibraryPage';
import { EventBriefPage } from '../pages/EventBriefPage';
import { EventDraftEditorPage } from '../pages/EventDraftEditorPage';
import { EventDraftListPage } from '../pages/EventDraftListPage';
import { EventWorkspacePage } from '../pages/EventWorkspacePage';
import { PipelinePage } from '../pages/PipelinePage';
import { ForecastPage } from '../pages/ForecastPage';
import { PortfolioDashboardPage } from '../pages/PortfolioDashboardPage';
import { ResourceAllocationPage } from '../pages/ResourceAllocationPage';
import { ExecutiveBriefingsPage } from '../pages/ExecutiveBriefingsPage';
import { AccountIntelligencePage } from '../pages/AccountIntelligencePage';
import { DirectoryPage } from '../pages/DirectoryPage';
import { DuplicatesPage } from '../pages/DuplicatesPage';
import { EntityProfilePage } from '../pages/EntityProfilePage';
import { HomePage } from '../pages/HomePage';
import { LoginPage } from '../pages/LoginPage';
import { IntegrationsSettingsPage } from '../pages/IntegrationsSettingsPage';
import { KnowledgeQueryPage } from '../pages/KnowledgeQueryPage';
import { MemoryItemDetailPage } from '../pages/MemoryItemDetailPage';
import { NotFoundPage } from '../pages/NotFoundPage';
import { OpportunityDetailPage } from '../pages/OpportunityDetailPage';
import { OpportunityFeedPage } from '../pages/OpportunityFeedPage';
import { SignalSourcesSettingsPage } from '../pages/SignalSourcesSettingsPage';
import { ProtectedRoute } from './ProtectedRoute';
import { paths } from './paths';

export const router = createBrowserRouter([
  {
    path: paths.login,
    element: <LoginPage />,
  },
  {
    path: paths.home,
    element: (
      <ProtectedRoute>
        <AppLayout />
      </ProtectedRoute>
    ),
    children: [
      { index: true, element: <HomePage /> },
      { path: paths.directory, element: <DirectoryPage /> },
      { path: paths.library, element: <ContentLibraryPage /> },
      { path: paths.ask, element: <KnowledgeQueryPage /> },
      { path: paths.eventDrafts, element: <EventDraftListPage /> },
      { path: 'events/drafts/:id', element: <EventDraftEditorPage /> },
      { path: paths.eventBrief, element: <EventBriefPage /> },
      { path: 'events/:id/workspace', element: <EventWorkspacePage /> },
      { path: paths.pipeline, element: <PipelinePage /> },
      { path: paths.forecast, element: <ForecastPage /> },
      { path: paths.portfolio, element: <PortfolioDashboardPage /> },
      { path: paths.portfolioResources, element: <ResourceAllocationPage /> },
      { path: paths.briefings, element: <ExecutiveBriefingsPage /> },
      { path: 'accounts/:orgId', element: <AccountIntelligencePage /> },
      { path: paths.opportunities, element: <OpportunityFeedPage /> },
      { path: 'opportunities/:id', element: <OpportunityDetailPage /> },
      { path: 'library/:id', element: <MemoryItemDetailPage /> },
      { path: 'directory/:entityType/:id', element: <EntityProfilePage /> },
      { path: paths.duplicates, element: <DuplicatesPage /> },
      { path: 'duplicates/:id', element: <DuplicatesPage /> },
      { path: paths.integrations, element: <IntegrationsSettingsPage /> },
      { path: paths.signalSources, element: <SignalSourcesSettingsPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
