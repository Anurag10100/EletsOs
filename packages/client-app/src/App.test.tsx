import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { AuthProvider } from './auth/AuthContext';
import { LoginPage } from './pages/LoginPage';
import { paths } from './routes/paths';

describe('App', () => {
  it('renders the login page for unauthenticated sessions', async () => {
    const router = createMemoryRouter([{ path: paths.login, element: <LoginPage /> }], {
      initialEntries: [paths.login],
    });

    render(
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    );

    expect(await screen.findByRole('heading', { name: 'Sign in to EletsOS' })).toBeInTheDocument();
  });
});
