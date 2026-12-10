// frontend/src/utils/productionAssets.js
// Third-party resources (web fonts, analytics) are useful in production but
// make local dev and loopback e2e runs depend on external TLS/network health.
// Load them only on a real production host.
const LOOPBACK = /^(localhost|127\.0\.0\.1|\[::1\]|::1)$/i;

const FONT_HREF = 'https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&family=Noto+Sans+Khmer:wght@400;500;600;700&display=swap';

function loadStylesheet(href) {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  document.head.appendChild(link);
}

function loadAnalytics(measurementId) {
  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() { window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  window.gtag('config', measurementId);

  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
  document.head.appendChild(script);
}

export function loadProductionAssets() {
  if (!import.meta.env.PROD) return;
  if (typeof window !== 'undefined' && LOOPBACK.test(window.location.hostname)) return;

  loadStylesheet(FONT_HREF);
  // Existing production measurement ID; VITE_GA_ID can override it.
  const measurementId = import.meta.env.VITE_GA_ID || 'G-PZXWMG4FWT';
  if (measurementId) loadAnalytics(measurementId);
}
