import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { installNetworkInstrumentation } from './lib/networkCounter';
import { initPwaSupport } from './lib/pwaInstall';
import App from './App';
import './index.css';

installNetworkInstrumentation();
initPwaSupport();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
