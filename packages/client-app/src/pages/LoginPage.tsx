import { LockOutlined, MailOutlined } from '@ant-design/icons';
import { Alert, Button, Card, Form, Input, Layout, Typography } from 'antd';
import { useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { paths } from '../routes/paths';

const { Content } = Layout;
const { Title, Paragraph } = Typography;

interface LoginFormValues {
  email: string;
  password: string;
}

/** Email/password sign-in page. */
export function LoginPage() {
  const { login, isAuthenticated } = useAuth();
  const location = useLocation();
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const redirectTo =
    (location.state as { from?: string } | null)?.from ?? paths.home;

  if (isAuthenticated) {
    return <Navigate to={redirectTo} replace />;
  }

  async function handleFinish(values: LoginFormValues) {
    setError(null);
    setIsSubmitting(true);
    try {
      await login(values.email, values.password);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Unable to sign in. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Content
        style={{
          display: 'grid',
          placeItems: 'center',
          padding: 24,
        }}
      >
        <Card style={{ width: 'min(100%, 384px)' }}>
          <Title level={3} style={{ marginTop: 0 }}>
            Sign in to EletsOS
          </Title>
          <Paragraph type="secondary">Use your Elets workspace credentials.</Paragraph>
          <Form
            layout="vertical"
            initialValues={{ email: 'admin@eletsos.local' }}
            onFinish={(values) => void handleFinish(values)}
          >
            <Form.Item
              name="email"
              label="Email"
              rules={[{ required: true, type: 'email', message: 'Enter your email' }]}
            >
              <Input prefix={<MailOutlined />} autoComplete="username" />
            </Form.Item>
            <Form.Item
              name="password"
              label="Password"
              rules={[{ required: true, message: 'Enter your password' }]}
            >
              <Input.Password prefix={<LockOutlined />} autoComplete="current-password" />
            </Form.Item>
            {error ? (
              <Form.Item>
                <Alert type="error" message={error} showIcon />
              </Form.Item>
            ) : null}
            <Form.Item style={{ marginBottom: 0 }}>
              <Button type="primary" htmlType="submit" block loading={isSubmitting}>
                Sign in
              </Button>
            </Form.Item>
          </Form>
        </Card>
      </Content>
    </Layout>
  );
}
