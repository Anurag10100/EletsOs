import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  generateBriefing,
  getBriefing,
  listBriefings,
  type BriefingRecord,
} from '../portfolio/api';
import { useBriefingLiveRefresh } from '../portfolio/useBriefingLiveRefresh';
import { paths } from '../routes/paths';

/** Executive briefings feed — reverse-chronological AI-generated portfolio summaries. */
export function ExecutiveBriefingsPage() {
  const [briefings, setBriefings] = useState<BriefingRecord[]>([]);
  const [selected, setSelected] = useState<BriefingRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadBriefings = useCallback(async () => {
    setError(null);
    try {
      const items = await listBriefings();
      setBriefings(items);
      setSelected((current) => {
        if (!current) {
          return items[0] ?? null;
        }
        return items.find((item) => item.id === current.id) ?? items[0] ?? null;
      });
    } catch {
      setError('Unable to load executive briefings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBriefings();
  }, [loadBriefings]);

  useBriefingLiveRefresh(() => {
    void loadBriefings();
  });

  async function handleSelectBriefing(id: string) {
    try {
      const briefing = await getBriefing(id);
      setSelected(briefing);
    } catch {
      setError('Unable to load briefing detail.');
    }
  }

  async function handleGenerate() {
    setGenerating(true);
    setError(null);
    try {
      const { jobId } = await generateBriefing();
      const poll = async (attempts = 0): Promise<void> => {
        const items = await listBriefings();
        const match = items.find((item) => item.type === 'on_demand');
        if (match && attempts > 0) {
          setBriefings(items);
          setSelected(match);
          setGenerating(false);
          return;
        }
        if (attempts < 30) {
          window.setTimeout(() => void poll(attempts + 1), 2000);
          return;
        }
        setGenerating(false);
        setError(`Briefing job ${jobId} is still running. Check back shortly.`);
      };
      void poll();
    } catch {
      setGenerating(false);
      setError('Failed to request briefing generation.');
    }
  }

  if (loading) {
    return <p>Loading executive briefings…</p>;
  }

  return (
    <section>
      <header className="page-header">
        <h1>Executive briefings</h1>
        <p className="page-header__subtitle">
          AI-generated portfolio summaries delivered daily and on demand.
        </p>
        <nav className="app-nav" aria-label="Portfolio views">
          <NavLink to={paths.portfolio} className="app-nav__link">
            Dashboard
          </NavLink>
          <NavLink to={paths.portfolioResources} className="app-nav__link">
            Resource allocation
          </NavLink>
          <NavLink to={paths.briefings} className="app-nav__link" end>
            Briefings
          </NavLink>
        </nav>
        <button type="button" disabled={generating} onClick={() => void handleGenerate()}>
          {generating ? 'Generating briefing…' : 'Generate briefing now'}
        </button>
      </header>

      {error ? <p className="form-error">{error}</p> : null}

      {briefings.length === 0 ? (
        <section className="page-card">
          <h2>No briefings yet</h2>
          <p className="page-header__subtitle">
            The first executive briefing will be generated automatically on the daily schedule.
          </p>
        </section>
      ) : (
        <div>
          <ul className="directory-list">
            {briefings.map((briefing) => (
              <li key={briefing.id} className="directory-list__item">
                <button type="button" onClick={() => void handleSelectBriefing(briefing.id)}>
                  {new Date(briefing.generatedAt).toLocaleString()} · {briefing.type}
                </button>
              </li>
            ))}
          </ul>

          {selected ? (
            <section className="page-card">
              <h2>{new Date(selected.generatedAt).toLocaleString()}</h2>
              <pre>{selected.content}</pre>
              {selected.actionItems.length > 0 ? (
                <div>
                  <h3>Action items</h3>
                  <ul>
                    {selected.actionItems.map((item) => (
                      <li key={`${item.entityType}-${item.entityId}`}>
                        <Link to={item.link}>{item.label}</Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </section>
          ) : null}
        </div>
      )}
    </section>
  );
}
