import { Typography } from 'antd';
import { loadEnv } from '../config/env';
import { useAuth } from '../auth/AuthContext';

const { Title, Paragraph, Text } = Typography;

/** Landing page shown at `/`. Feature modules add dedicated routes in later work orders. */
export function HomePage() {
  const env = loadEnv();
  const { user } = useAuth();

  return (
    <div>
      <Title level={2}>Welcome to EletsOS{user ? `, ${user.displayName}` : ''}</Title>
      <Paragraph>
        Your intelligence platform for events, relationships, and commercial growth across the Elets
        ecosystem.
      </Paragraph>
      <Paragraph type="secondary">
        Signed in as <Text strong>{user?.email}</Text> ({user?.role})
      </Paragraph>
      <Paragraph type="secondary">
        API: <Text code>{env.apiBaseUrl}</Text>
      </Paragraph>
    </div>
  );
}
