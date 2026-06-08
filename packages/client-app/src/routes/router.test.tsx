import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { createMemoryRouter } from 'react-router-dom';
import { AppLayout } from '../layouts/AppLayout';
import { HomePage } from '../pages/HomePage';
import { LoginPage } from '../pages/LoginPage';
import { NotFoundPage } from '../pages/NotFoundPage';
import { renderAppRouter } from '../test/renderWithRouter';
import { paths } from './paths';

describe('client-app routing', () => {
  it('renders the login page at /login', () => {
    const router = createMemoryRouter([{ path: paths.login, element: <LoginPage /> }], {
      initialEntries: [paths.login],
    });
    renderAppRouter(router);
    expect(screen.getByRole('heading', { name: 'Sign in to EletsOS' })).toBeInTheDocument();
  });

  it('renders not found for unknown paths under the app shell', async () => {
    const router = createMemoryRouter(
      [
        {
          path: paths.home,
          element: <AppLayout />,
          children: [
            { index: true, element: <HomePage /> },
            { path: '*', element: <NotFoundPage /> },
          ],
        },
      ],
      { initialEntries: ['/unknown-route'] }
    );
    renderAppRouter(router);
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
  });
});
