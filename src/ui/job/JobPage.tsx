import { Banner } from '../components/Banner';
import { Button } from '../components/Button';
import { Panel } from '../Panel';
import { JobView } from './JobView';
import { useJob } from './useJob';

function Empty({ title, children, onSettings }: { title: string; children?: React.ReactNode; onSettings: () => void }) {
  return (
    <Panel
      header={
        <Button variant="link" className="text-[12px]" onClick={onSettings}>
          Settings
        </Button>
      }
    >
      <div className="flex flex-col gap-2 px-1 pt-6">
        <h1 className="font-serif text-[20px] leading-tight font-semibold">{title}</h1>
        {children}
      </div>
    </Panel>
  );
}

export function JobPage() {
  const j = useJob();
  const p = j.page;
  if (j.view) return <JobView {...j.view} />;
  const err = j.error && <Banner tone="error">{j.error}</Banner>;
  switch (p.kind) {
    case 'loading':
    case 'job':
      return (
        <Empty title="Reading this page…" onSettings={j.openSettings}>
          {err}
        </Empty>
      );
    case 'notAPage':
      return (
        <Empty title="Open a job posting" onSettings={j.openSettings}>
          <p className="text-[13px] text-muted">Switch to a tab with a job posting. summit reads it and shows how your experience matches.</p>
        </Empty>
      );
    case 'needsPermission': {
      const host = new URL(p.origin).host;
      return (
        <Empty title="Allow summit to read this site" onSettings={j.openSettings}>
          <p className="text-[13px] text-muted">summit reads job pages only on sites you allow. It reads this page when you ask and never changes it.</p>
          <Button variant="accent" onClick={() => void j.allowSite(p.origin)}>
            Allow summit to read {host}
          </Button>
          {err}
        </Empty>
      );
    }
    case 'carry':
      return (
        <Empty title={`Continue with ${p.from.posting?.title ?? 'this job'}?`} onSettings={j.openSettings}>
          <p className="text-[13px] text-muted">
            You opened this from {p.from.posting?.company ? `the ${p.from.posting.company} posting` : 'a posting summit already worked on'}. summit can carry over what it already did, including your resume, and fill this application.
          </p>
          <div className="flex gap-2">
            <Button variant="accent" onClick={() => void j.acceptCarry(p.tab, p.from)}>
              Continue with this job
            </Button>
            <Button onClick={() => j.declineCarry(p.tab)}>Start fresh</Button>
          </div>
        </Empty>
      );
    case 'closed':
      return (
        <Empty title="Job closed" onSettings={j.openSettings}>
          <p className="text-[13px] text-muted">The resume is saved in History. Open another posting to start again.</p>
          <Button onClick={() => void j.reload()}>Open this page again</Button>
        </Empty>
      );
  }
}
