import { Alert, Card, Space, Typography } from 'antd';
import type { CardProps } from 'antd';
import type { TextProps } from 'antd/es/typography/Text';
import type { ReactNode } from 'react';

const { Title, Paragraph } = Typography;

export function PageContainer({ children }: { children: ReactNode }) {
  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      {children}
    </Space>
  );
}

export function PageCard({ children, ...props }: CardProps) {
  return <Card {...props}>{children}</Card>;
}

export function PageHeaderBlock({
  title,
  subtitle,
  actions,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        flexWrap: 'wrap',
        gap: 16,
      }}
    >
      <div>
        {typeof title === 'string' ? (
          <Title level={2} style={{ marginTop: 0 }}>
            {title}
          </Title>
        ) : (
          title
        )}
        {subtitle ? (
          typeof subtitle === 'string' ? (
            <Paragraph type="secondary" style={{ marginBottom: 0 }}>
              {subtitle}
            </Paragraph>
          ) : (
            subtitle
          )
        ) : null}
      </div>
      {actions ? <Space wrap>{actions}</Space> : null}
    </div>
  );
}

export function ErrorAlert({ message }: { message: string }) {
  return <Alert type="error" message={message} showIcon />;
}

export function SuccessAlert({ message }: { message: string }) {
  return <Alert type="success" message={message} showIcon />;
}

export function SubtleText({ children, ...props }: TextProps) {
  return (
    <Typography.Text type="secondary" {...props}>
      {children}
    </Typography.Text>
  );
}
