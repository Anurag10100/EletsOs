import { Button, Card, List, Space, Spin, Typography } from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  ErrorAlert,
  PageCard,
  PageContainer,
  PageHeaderBlock,
  SubtleText,
} from '../components/pageLayout';
import {
  generateBriefing,
  getBriefing,
  listBriefings,
  type BriefingRecord,
} from '../portfolio/api';
import { useBriefingLiveRefresh } from '../portfolio/useBriefingLiveRefresh';
import { paths } from '../routes/paths';

const { Title, Paragraph } = Typography;

function PortfolioNav() {
  return (
    <nav aria-label="Portfolio views">
      <Space wrap>
        <NavLink to={paths.portfolio}>
          {({ isActive }) => <Button type={isActive ? 'primary' : 'default'}>Dashboard</Button>}
        </NavLink>
        <NavLink to={paths.portfolioResources}>
          {({ isActive }) => <Button type={isActive ? 'primary' : 'default'}>Resource allocation</Button>}
        </NavLink>
        <NavLink to={paths.briefings}>
          {({ isActive }) => <Button type={isActive ? 'primary' : 'default'}>Briefings</Button>}
        </NavLink>
      </Space>
    </nav>
  );
}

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
    return <Spin tip="Loading executive briefings…" />;
  }

  return (
    <PageContainer>
      <PageHeaderBlock
        title="Executive briefings"
        subtitle="AI-generated portfolio summaries delivered daily and on demand."
        actions={
          <Button loading={generating} onClick={() => void handleGenerate()}>
            {generating ? 'Generating briefing…' : 'Generate briefing now'}
          </Button>
        }
      />
      <PortfolioNav />

      {error ? <ErrorAlert message={error} /> : null}

      {briefings.length === 0 ? (
        <PageCard>
          <Title level={4}>No briefings yet</Title>
          <SubtleText>
            The first executive briefing will be generated automatically on the daily schedule.
          </SubtleText>
        </PageCard>
      ) : (
        <>
          <List
            dataSource={briefings}
            renderItem={(briefing) => (
              <List.Item>
                <Button type="link" onClick={() => void handleSelectBriefing(briefing.id)}>
                  {new Date(briefing.generatedAt).toLocaleString()} · {briefing.type}
                </Button>
              </List.Item>
            )}
          />

          {selected ? (
            <PageCard title={new Date(selected.generatedAt).toLocaleString()}>
              <Paragraph style={{ whiteSpace: 'pre-wrap', fontFamily: 'monospace' }}>
                {selected.content}
              </Paragraph>
              {selected.actionItems.length > 0 ? (
                <div>
                  <Title level={5}>Action items</Title>
                  <List
                    dataSource={selected.actionItems}
                    renderItem={(item) => (
                      <List.Item>
                        <Link to={item.link}>{item.label}</Link>
                      </List.Item>
                    )}
                  />
                </div>
              ) : null}
            </PageCard>
          ) : null}
        </>
      )}
    </PageContainer>
  );
}
