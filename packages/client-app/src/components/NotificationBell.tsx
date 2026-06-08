import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useNotifications } from '../notifications/NotificationContext';
import { eventDraftPath, eventWorkspacePath, opportunityPath, paths } from '../routes/paths';

/** Header notification bell with unread badge and recent items. */
export function NotificationBell() {
  const navigate = useNavigate();
  const { notifications, unreadCount, isConnected, markRead } = useNotifications();
  const [open, setOpen] = useState(false);

  function openNotification(item: (typeof notifications)[number]) {
    if (item.type === 'opportunity_created' && typeof item.payload.opportunityId === 'string') {
      void markRead(item.id);
      setOpen(false);
      navigate(opportunityPath(item.payload.opportunityId));
      return;
    }
    if (
      (item.type === 'event_draft_ready' || item.type === 'event_draft_section_regenerated') &&
      typeof item.payload.eventDraftId === 'string'
    ) {
      void markRead(item.id);
      setOpen(false);
      navigate(eventDraftPath(item.payload.eventDraftId));
      return;
    }
    if (item.type === 'event_activated' && typeof item.payload.eventId === 'string') {
      void markRead(item.id);
      setOpen(false);
      navigate(eventWorkspacePath(item.payload.eventId));
      return;
    }
    if (item.type === 'briefing_ready') {
      void markRead(item.id);
      setOpen(false);
      navigate(paths.briefings);
      return;
    }
    if (
      item.type === 'recommendation_created' &&
      typeof item.payload.recommendationId === 'string'
    ) {
      void markRead(item.id);
      setOpen(false);
      navigate(paths.portfolio);
      return;
    }
  }

  return (
    <div className="notification-bell">
      <button
        type="button"
        className="notification-bell__trigger"
        aria-expanded={open}
        aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
        onClick={() => setOpen((value) => !value)}
      >
        Notifications
        {unreadCount > 0 ? <span className="notification-bell__badge">{unreadCount}</span> : null}
        <span
          className={`notification-bell__status ${isConnected ? 'is-online' : 'is-offline'}`}
          aria-hidden
        />
      </button>
      {open ? (
        <div className="notification-bell__panel" role="region" aria-label="Recent notifications">
          {notifications.length === 0 ? (
            <p className="notification-bell__empty">No notifications yet.</p>
          ) : (
            <ul className="notification-bell__list">
              {notifications.slice(0, 8).map((item) => (
                <li key={item.id} className="notification-bell__item">
                  <div className="notification-bell__item-head">
                    <button type="button" onClick={() => openNotification(item)}>
                      <strong>{String(item.payload.title ?? item.type)}</strong>
                    </button>
                    {item.status !== 'read' ? (
                      <button type="button" onClick={() => void markRead(item.id)}>
                        Mark read
                      </button>
                    ) : null}
                  </div>
                  <p>{String(item.payload.message ?? item.payload.title ?? 'New update')}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
