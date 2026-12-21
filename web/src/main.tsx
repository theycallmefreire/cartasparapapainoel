import '@fontsource/young-serif/400.css';
import '@fontsource-variable/figtree/index.css';
import '@fontsource/caveat/500.css';
import '@fontsource/caveat/700.css';
// letras que a pessoa escolhe para a carta (lib/fonts.ts)
import '@fontsource/kalam/400.css';
import '@fontsource/kalam/700.css';
import '@fontsource/dancing-script/500.css';
import '@fontsource/dancing-script/700.css';
import '@fontsource/special-elite/400.css';
import '@fontsource/patrick-hand/400.css';
import '@fontsource/mountains-of-christmas/400.css';
import '@fontsource/mountains-of-christmas/700.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
