import '@fontsource/young-serif/400.css';
import '@fontsource-variable/figtree/index.css';
import '@fontsource/caveat/500.css';
import '@fontsource/caveat/700.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
