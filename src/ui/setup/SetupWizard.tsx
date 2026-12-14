import { setup as setupItem } from '../../lib/storage/settings';
import type { SetupState } from '../../lib/types';
import { Button } from '../components/Button';
import { useStorageItem } from '../hooks';
import { SyncSettings } from '../sync/SyncSettings';
import { ProfileStep } from './ProfileStep';
import { ProviderStep } from './ProviderStep';
import { ResumeStep } from './ResumeStep';
import { StepFrame, STEPS } from './StepFrame';

export function SetupWizard() {
  const [state, setState] = useStorageItem(setupItem);
  if (!state) return null;

  const go = (step: SetupState['step']) => void setState({ ...state, step });
  const next = () => go(STEPS[STEPS.indexOf(state.step) + 1] ?? 'sync');
  const back = () => go(STEPS[Math.max(0, STEPS.indexOf(state.step) - 1)]!);
  const finish = () => void setState({ completed: true, step: 'sync' });

  switch (state.step) {
    case 'provider':
      return <ProviderStep onNext={next} />;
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
    default:
      // Setup saved by an older version can point at a step that no longer exists.
      return <ProviderStep onNext={next} />;
  }
}
