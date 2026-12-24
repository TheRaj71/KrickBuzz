import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { SmoothScrollProvider } from '@/lib/lenis';
import './index.css';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SmoothScrollProvider>
      <App />
    </SmoothScrollProvider>
  </StrictMode>,
);
