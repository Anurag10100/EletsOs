import { loadEnv } from '../config/env';
import { useAuth } from '../auth/AuthContext';

/** Landing page shown at `/`. Feature modules add dedicated routes in later work orders. */
export function HomePage() {
  const env = loadEnv();
  const { user } = useAuth();

  return (
    <section className="page">
      <h1>Welcome to EletsOS{user ? `, ${user.displayName}` : ''}</h1>
      <p>
        Your intelligence platform for events, relationships, and commercial growth across the
        Elets ecosystem.
      </p>
      <p className="page__meta">
        Signed in as <strong>{user?.email}</strong> ({user?.role})
      </p>
      <p className="page__meta">
        API: <code>{env.apiBaseUrl}</code>
      </p>
    </section>
  );
}
