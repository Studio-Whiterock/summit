import { db } from '../../lib/storage/db';
import { requestSync } from '../../lib/sync/queue';
import type { Application, Variant } from '../../lib/types';
import { Button } from '../components/Button';
import { longDate } from '../format';
import { saveBlob, useLive } from '../hooks';

function Download({ v, kind }: { v: Variant; kind: 'pdf' | 'md' }) {
  const blob = () => (kind === 'pdf' ? new Blob([v.pdf as BlobPart], { type: 'application/pdf' }) : new Blob([v.markdown], { type: 'text/markdown' }));
  return (
    <Button variant="link" onClick={() => saveBlob(blob(), `${v.fileBase}.${kind}`)}>
      {kind === 'pdf' ? 'PDF' : 'Markdown'}
    </Button>
  );
}

export function HistoryPage() {
  const { apps, variants } = useLive(
    async () => ({
      apps: (await db.applications.toArray()).sort((a, b) => b.preparedAt.localeCompare(a.preparedAt)),
      variants: new Map((await db.variants.toArray()).map((v) => [v.id, v])),
    }),
    { apps: [] as Application[], variants: new Map<string, Variant>() },
  );
  if (!apps.length) return <p className="text-[13px] text-muted">No applications yet. Approve a tailored resume and it shows up here.</p>;
  return (
    <table className="w-full border-collapse text-left text-[12.5px]">
      <thead>
        <tr className="border-b border-line text-[12px] text-muted">
          <th className="py-2 font-medium">Date</th>
          <th className="py-2 font-medium">Company</th>
          <th className="py-2 font-medium">Role</th>
          <th className="py-2 font-medium">Resume</th>
          <th className="py-2" />
        </tr>
      </thead>
      <tbody>
        {apps.map((a) => {
          const v = variants.get(a.variantId);
          return (
            <tr key={a.id} className="border-b border-line">
              <td className="py-2 pr-3 whitespace-nowrap text-muted">{longDate(a.preparedAt)}</td>
              <td className="py-2 pr-3">{a.company}</td>
              <td className="py-2 pr-3">
                <a className="underline-offset-2 hover:underline" href={a.postingUrl} target="_blank" rel="noreferrer">
                  {a.role}
                </a>
              </td>
              <td className="py-2 pr-3">
                {v ? (
                  <span className="flex gap-3">
                    {v.pdf && <Download v={v} kind="pdf" />}
                    <Download v={v} kind="md" />
                  </span>
                ) : (
                  <span className="text-muted">Not available</span>
                )}
              </td>
              <td className="py-2 text-right">
                <Button
                  variant="link"
                  className="text-muted"
                  onClick={async () => {
                    await db.applications.delete(a.id);
                    requestSync();
                  }}
                >
                  Delete record
                </Button>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
