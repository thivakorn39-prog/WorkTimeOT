import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'framer-motion';
import { Capacitor } from '@capacitor/core';
import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import './index.css';

// Tag root element when running inside Capacitor APK so CSS can skip heavy WebView blurs
if (Capacitor.isNativePlatform()) {
  document.documentElement.classList.add('is-native-app');
}

// Recover once if a newly deployed build invalidates old lazy-loaded chunks
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  window.location.reload();
});

// Register Service Worker for PWA installability & offline caching
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        reg.update().catch(() => {});
      })
      .catch(() => {
        // Service worker registration failed silently
      });
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <App />
      </MotionConfig>
    </ErrorBoundary>
  </StrictMode>
);
