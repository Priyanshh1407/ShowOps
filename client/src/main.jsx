import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import './index.css';

// Anonymous page-view counts on Vercel (no cookies, nothing personal). Only in the production build:
// the script does not exist on a local dev server, and on other hosts it simply fails to load.
if (import.meta.env.PROD) {
  window.va = window.va || ((...args) => (window.vaq = window.vaq || []).push(args));
  const tag = document.createElement('script');
  tag.defer = true;
  tag.src = '/_vercel/insights/script.js';
  document.head.appendChild(tag);
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
