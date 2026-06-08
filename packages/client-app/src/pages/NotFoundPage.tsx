import { Link } from 'react-router-dom';
import { paths } from '../routes/paths';

/** Fallback for unknown client-side routes (nginx serves index.html for all paths). */
export function NotFoundPage() {
  return (
    <section className="page">
      <h1>Page not found</h1>
      <p>The page you requested does not exist.</p>
      <Link to={paths.home}>Return home</Link>
    </section>
  );
}
