import { ConfigProvider } from 'antd';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { eletsTheme } from './theme/eletsTheme';
import './index.css';

const container = document.getElementById('root');
if (!container) {
  throw new Error('Root container #root not found');
}

createRoot(container).render(
  <StrictMode>
    <ConfigProvider theme={eletsTheme}>
      <App />
    </ConfigProvider>
  </StrictMode>
);
