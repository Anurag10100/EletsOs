import { Button, Typography } from 'antd';
import { Link } from 'react-router-dom';
import { paths } from '../routes/paths';

const { Title, Paragraph } = Typography;

/** Fallback for unknown client-side routes (nginx serves index.html for all paths). */
export function NotFoundPage() {
  return (
    <div>
      <Title level={2}>Page not found</Title>
      <Paragraph>The page you requested does not exist.</Paragraph>
      <Link to={paths.home}>
        <Button type="link">Return home</Button>
      </Link>
    </div>
  );
}
