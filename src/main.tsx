import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

// Register PWA service worker with automatic update prompt handling
registerSW({
  immediate: true,
  onNeedRefresh() {
    // Auto-update strategy configured in vite.config.ts activates seamlessly
  },
});

createRoot(document.getElementById('root')!).render(<App />);
