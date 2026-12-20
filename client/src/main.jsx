import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import './index.css';

// Anonymous page-view counts on Vercel (no cookies, nothing personal). Production builds only, and only
// if Vercel is really serving the counter: before Analytics is switched on (or on another host) that
// address returns a web page, and loading it as a script would put a red error in the console.
if (import.meta.env.PROD) {
  fetch('/_vercel/insights/script.js', { method: 'HEAD' })
    .then((res) => {
      if (!res.ok || !/javascript/.test(res.headers.get('content-type') || '')) return;
      window.va = window.va || ((...args) => (window.vaq = window.vaq || []).push(args));
      const tag = document.createElement('script');
      tag.defer = true;
      tag.src = '/_vercel/insights/script.js';
      document.head.appendChild(tag);
    })
    .catch(() => {});
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
