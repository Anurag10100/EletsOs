import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { LoginPage } from './pages/LoginPage';
import { paths } from './routes/paths';
import { renderWithProviders } from './test/renderWithRouter';

describe('App', () => {
  it('renders the login page for unauthenticated sessions', async () => {
    const router = createMemoryRouter([{ path: paths.login, element: <LoginPage /> }], {
      initialEntries: [paths.login],
    });

    renderWithProviders(<RouterProvider router={router} />);

    expect(await screen.findByRole('heading', { name: 'Sign in to EletsOS' })).toBeInTheDocument();
  });
});
