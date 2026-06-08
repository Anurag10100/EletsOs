import {
  ApartmentOutlined,
  BellOutlined,
  BookOutlined,
  CalendarOutlined,
  DashboardOutlined,
  DollarOutlined,
  FundOutlined,
  HomeOutlined,
  LinkOutlined,
  LogoutOutlined,
  QuestionCircleOutlined,
  RadarChartOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { Avatar, Badge, Dropdown, Layout, Menu, Space, Typography, theme } from 'antd';
import type { MenuProps } from 'antd';
import type { ReactNode } from 'react';
import { useMemo } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { NotificationBell } from '../components/NotificationBell';
import { useAuth } from '../auth/AuthContext';
import { paths } from '../routes/paths';

const { Header, Sider, Content } = Layout;
const { Text } = Typography;

type NavItem = {
  key: string;
  label: string;
  icon: ReactNode;
  roles?: Array<'admin' | 'manager' | 'member'>;
};

const PRIMARY_NAV: NavItem[] = [
  { key: paths.home, label: 'Home', icon: <HomeOutlined /> },
  { key: paths.directory, label: 'Directory', icon: <TeamOutlined /> },
  { key: paths.library, label: 'Library', icon: <BookOutlined /> },
  { key: paths.ask, label: 'Ask', icon: <QuestionCircleOutlined /> },
  { key: paths.opportunities, label: 'Opportunities', icon: <RadarChartOutlined /> },
  { key: paths.eventDrafts, label: 'Events', icon: <CalendarOutlined /> },
  { key: paths.pipeline, label: 'Pipeline', icon: <FundOutlined /> },
  { key: paths.forecast, label: 'Forecast', icon: <DollarOutlined /> },
  { key: paths.portfolio, label: 'Portfolio', icon: <DashboardOutlined />, roles: ['admin', 'manager'] },
  { key: paths.briefings, label: 'Briefings', icon: <BellOutlined />, roles: ['admin', 'manager'] },
  { key: paths.duplicates, label: 'Duplicates', icon: <ApartmentOutlined />, roles: ['admin', 'manager'] },
  { key: paths.integrations, label: 'Integrations', icon: <LinkOutlined />, roles: ['admin'] },
  { key: paths.signalSources, label: 'Signals', icon: <RadarChartOutlined />, roles: ['admin'] },
];

function navItemsForRole(role: string | undefined): MenuProps['items'] {
  return PRIMARY_NAV.filter((item) => {
    if (!item.roles) {
      return true;
    }
    return role ? item.roles.includes(role as 'admin' | 'manager' | 'member') : false;
  }).map((item) => ({
    key: item.key,
    icon: item.icon,
    label: item.label,
  }));
}

function selectedNavKey(pathname: string): string {
  const match = PRIMARY_NAV.find(
    (item) => pathname === item.key || (item.key !== paths.home && pathname.startsWith(item.key))
  );
  return match?.key ?? paths.home;
}

/** Shared application chrome: sider navigation, header actions, and page outlet. */
export function AppLayout() {
  const { token } = theme.useToken();
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const menuItems = useMemo(() => navItemsForRole(user?.role), [user?.role]);
  const selectedKey = selectedNavKey(location.pathname);

  const userMenuItems: MenuProps['items'] = [
    {
      key: 'sign-out',
      icon: <LogoutOutlined />,
      label: 'Sign out',
      onClick: () => void logout(),
    },
  ];

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider
        width={220}
        theme="light"
        style={{ borderRight: `1px solid ${token.colorBorderSecondary}` }}
      >
        <div style={{ padding: '16px 20px' }}>
          <Link to={paths.home} style={{ color: 'inherit', textDecoration: 'none' }}>
            <Typography.Title level={4} style={{ margin: 0 }}>
              EletsOS
            </Typography.Title>
          </Link>
          <Text type="secondary" style={{ fontSize: 12 }}>
            The operating system for ecosystem businesses.
          </Text>
        </div>
        <Menu
          mode="inline"
          selectedKeys={[selectedKey]}
          items={menuItems}
          onClick={({ key }) => navigate(key)}
          style={{ borderInlineEnd: 'none' }}
        />
      </Sider>
      <Layout>
        <Header
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            gap: 16,
            paddingInline: 24,
            background: token.colorBgContainer,
            borderBottom: `1px solid ${token.colorBorderSecondary}`,
          }}
        >
          {user ? <NotificationBell /> : null}
          {user ? (
            <Dropdown menu={{ items: userMenuItems }} trigger={['click']}>
              <Space style={{ cursor: 'pointer' }}>
                <Avatar icon={<UserOutlined />} size="small" />
                <Text>{user.displayName}</Text>
              </Space>
            </Dropdown>
          ) : null}
        </Header>
        <Content style={{ padding: 24, background: token.colorBgLayout }}>
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  );
}
