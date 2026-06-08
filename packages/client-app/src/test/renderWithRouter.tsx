import { ConfigProvider } from 'antd';
import { render, type RenderOptions } from '@testing-library/react';
import { createMemoryRouter, RouterProvider, type RouteObject } from 'react-router-dom';
import { AuthProvider } from '../auth/AuthContext';
import { NotificationProvider } from '../notifications/NotificationContext';
import { eletsTheme } from '../theme/eletsTheme';

function withProviders(ui: React.ReactElement) {
  return (
    <ConfigProvider theme={eletsTheme}>
      <AuthProvider>
        <NotificationProvider>{ui}</NotificationProvider>
      </AuthProvider>
    </ConfigProvider>
  );
}

/** Wraps a component tree with Ant Design and app providers for unit tests. */
export function renderWithProviders(ui: React.ReactElement, options?: RenderOptions) {
  return render(withProviders(ui), options);
}

/** Ant Design only — use when auth/notification modules are partially mocked. */
export function renderWithAntd(ui: React.ReactElement, options?: RenderOptions) {
  return render(<ConfigProvider theme={eletsTheme}>{ui}</ConfigProvider>, options);
}

/** Renders a route tree in memory for unit tests. */
export function renderWithRouter(routes: RouteObject[], initialEntry = '/') {
  const router = createMemoryRouter(routes, { initialEntries: [initialEntry] });
  return render(withProviders(<RouterProvider router={router} />));
}

export function renderAppRouter(
  router: ReturnType<typeof createMemoryRouter>,
  options?: RenderOptions
) {
  return render(withProviders(<RouterProvider router={router} />), options);
}
