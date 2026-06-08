import type { ThemeConfig } from 'antd';

/** EletsOS Ant Design theme tokens — distinct but professional internal-tool identity. */
export const eletsTheme: ThemeConfig = {
  token: {
    colorPrimary: '#1d4ed8',
    colorInfo: '#1d4ed8',
    colorSuccess: '#16a34a',
    colorWarning: '#b45309',
    colorError: '#b91c1c',
    fontFamily:
      "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    borderRadius: 8,
    fontSize: 14,
    sizeUnit: 4,
    sizeStep: 4,
    wireframe: false,
  },
  components: {
    Layout: {
      headerBg: '#ffffff',
      siderBg: '#ffffff',
      bodyBg: '#f9fafb',
    },
    Menu: {
      itemBorderRadius: 6,
    },
  },
};
