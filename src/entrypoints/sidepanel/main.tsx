import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { setup as setupItem } from '../../lib/storage/settings';
import '../../ui/theme.css';
import { useStorageItem } from '../../ui/hooks';
import { JobPage } from '../../ui/job/JobPage';
import { SetupWizard } from '../../ui/setup/SetupWizard';

function App() {
  const [setup] = useStorageItem(setupItem);
  if (!setup) return null;
  return setup.completed ? <JobPage /> : <SetupWizard />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
