import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../../ui/theme.css';
import { AppShell } from '../../ui/app/AppShell';

const tab = new URLSearchParams(location.search).get('tab');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppShell initialTab={tab === 'history' || tab === 'settings' ? tab : 'memory'} />
  </StrictMode>,
);
