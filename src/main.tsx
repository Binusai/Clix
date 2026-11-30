import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { installNetworkInstrumentation } from './lib/networkCounter';
import App from './App';
import './index.css';

installNetworkInstrumentation();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
