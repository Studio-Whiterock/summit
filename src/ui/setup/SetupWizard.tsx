import { setup as setupItem } from '../../lib/storage/settings';
import type { SetupState } from '../../lib/types';
import { Button } from '../components/Button';
import { useStorageItem } from '../hooks';
import { SyncSettings } from '../sync/SyncSettings';
import { LicenseStep } from './LicenseStep';
import { ProfileStep } from './ProfileStep';
import { ProviderStep } from './ProviderStep';
import { ResumeStep } from './ResumeStep';
import { StepFrame, STEPS } from './StepFrame';

export function SetupWizard({ onDone }: { onDone: () => void }) {
  const [state, setState] = useStorageItem(setupItem);
  if (!state) return null;

  const go = (step: SetupState['step']) => void setState({ ...state, step });
  const next = () => go(STEPS[STEPS.indexOf(state.step) + 1] ?? 'sync');
  const back = () => go(STEPS[Math.max(0, STEPS.indexOf(state.step) - 1)]!);
  const finish = async () => {
    await setState({ completed: true, step: 'sync' });
    onDone();
  };

  switch (state.step) {
    case 'license':
      return <LicenseStep onNext={next} />;
    case 'provider':
      return <ProviderStep onNext={next} onBack={back} />;
    case 'profile':
      return <ProfileStep onNext={next} onBack={back} />;
    case 'resume':
      return <ResumeStep onNext={next} onBack={back} />;
    case 'sync':
      return (
        <StepFrame
          step="sync"
          title="Keep a copy where you want it"
          intro="Optional. You can connect these later in Settings."
          footer={
            <>
              <Button onClick={back}>Back</Button>
              <Button className="flex-1" onClick={finish}>
                Skip for now
              </Button>
              <Button variant="primary" className="flex-1" onClick={finish}>
                Finish
              </Button>
            </>
          }
        >
          <SyncSettings />
        </StepFrame>
      );
  }
}
