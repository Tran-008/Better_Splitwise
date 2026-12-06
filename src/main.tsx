import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import { App } from './App.tsx';
import { isNativeApp } from './utils/platform.ts';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Register lightweight app-shell Service Worker ONLY on Web/PWA (never inside Capacitor native WKWebView/WebView)
if ('serviceWorker' in navigator && !isNativeApp() && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Service worker registration is non-blocking
    });
  });
}
