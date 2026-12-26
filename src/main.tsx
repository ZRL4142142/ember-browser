import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/manrope';
import '@fontsource-variable/jetbrains-mono';
import './index.css';
import { App } from './App';
import { isAndroidPlatform } from '@/lib/platform';

document.documentElement.dataset.platform = isAndroidPlatform() ? 'android' : 'desktop';

const container = document.getElementById('root');
if (!container) throw new Error('未找到根节点 #root');

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
