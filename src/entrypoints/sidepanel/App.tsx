import { setup as setupItem } from '../../lib/storage/settings';
import { useStorageItem } from '../../ui/hooks';
import { JobPage } from '../../ui/job/JobPage';
import { SetupWizard } from '../../ui/setup/SetupWizard';

export default function App() {
  const [setup] = useStorageItem(setupItem);
  if (!setup) return null;
  if (!setup.completed) return <SetupWizard onDone={() => {}} />;
  return <JobPage />;
}
