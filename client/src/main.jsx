import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { Analytics } from '@vercel/analytics/react';
import App from './App.jsx';
import './index.css';

// <Analytics /> is Vercel's anonymous page-view counter: no cookies, nothing personal. It is rendered
// only in the production build, so local development never calls Vercel and the console stays clean.
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
    {import.meta.env.PROD && <Analytics />}
  </StrictMode>,
);
