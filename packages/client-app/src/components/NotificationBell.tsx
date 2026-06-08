import { BellOutlined } from '@ant-design/icons';
import { Badge, Button, Dropdown, Empty, List, Space, Typography } from 'antd';
import { useNavigate } from 'react-router-dom';
import { useNotifications } from '../notifications/NotificationContext';
import { eventDraftPath, eventWorkspacePath, opportunityPath, paths } from '../routes/paths';

/** Header notification bell with unread badge and recent items. */
export function NotificationBell() {
  const navigate = useNavigate();
  const { notifications, unreadCount, isConnected, markRead } = useNotifications();

  function openNotification(item: (typeof notifications)[number]) {
    if (item.type === 'opportunity_created' && typeof item.payload.opportunityId === 'string') {
      void markRead(item.id);
      navigate(opportunityPath(item.payload.opportunityId));
      return;
    }
    if (
      (item.type === 'event_draft_ready' || item.type === 'event_draft_section_regenerated') &&
      typeof item.payload.eventDraftId === 'string'
    ) {
      void markRead(item.id);
      navigate(eventDraftPath(item.payload.eventDraftId));
      return;
    }
    if (item.type === 'event_activated' && typeof item.payload.eventId === 'string') {
      void markRead(item.id);
      navigate(eventWorkspacePath(item.payload.eventId));
      return;
    }
    if (item.type === 'briefing_ready') {
      void markRead(item.id);
      navigate(paths.briefings);
      return;
    }
    if (
      item.type === 'recommendation_created' &&
      typeof item.payload.recommendationId === 'string'
    ) {
      void markRead(item.id);
      navigate(paths.portfolio);
      return;
    }
  }

  const dropdownContent = (
    <div style={{ width: 320 }}>
      {notifications.length === 0 ? (
        <Empty description="No notifications yet." image={Empty.PRESENTED_IMAGE_SIMPLE} />
      ) : (
        <List
          size="small"
          dataSource={notifications.slice(0, 8)}
          renderItem={(item) => (
            <List.Item
              actions={
                item.status !== 'read'
                  ? [
                      <Button key="read" type="link" size="small" onClick={() => void markRead(item.id)}>
                        Mark read
                      </Button>,
                    ]
                  : undefined
              }
            >
              <List.Item.Meta
                title={
                  <Button type="link" style={{ padding: 0, height: 'auto' }} onClick={() => openNotification(item)}>
                    {String(item.payload.title ?? item.type)}
                  </Button>
                }
                description={String(item.payload.message ?? item.payload.title ?? 'New update')}
              />
            </List.Item>
          )}
        />
      )}
    </div>
  );

  return (
    <Dropdown dropdownRender={() => dropdownContent} trigger={['click']} placement="bottomRight">
      <Badge count={unreadCount} size="small">
        <Button
          type="text"
          icon={<BellOutlined />}
          aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
        >
          <Space size={4}>
            Notifications
            <span
              aria-hidden
              style={{
                display: 'inline-block',
                width: 8,
                height: 8,
                borderRadius: '50%',
                background: isConnected ? '#16a34a' : '#9ca3af',
              }}
            />
          </Space>
        </Button>
      </Badge>
    </Dropdown>
  );
}
