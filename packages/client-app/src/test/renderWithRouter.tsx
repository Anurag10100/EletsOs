import { render, type RenderOptions } from '@testing-library/react';
import { createMemoryRouter, RouterProvider, type RouteObject } from 'react-router-dom';
import { AuthProvider } from '../auth/AuthContext';
import { NotificationProvider } from '../notifications/NotificationContext';

function withProviders(ui: React.ReactElement) {
  return (
    <AuthProvider>
      <NotificationProvider>{ui}</NotificationProvider>
    </AuthProvider>
  );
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
