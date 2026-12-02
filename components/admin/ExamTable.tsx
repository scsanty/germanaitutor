'use client';

import { Fragment, useState } from 'react';
import type { ExamSummary } from '@/lib/services/examContentService';
import type { ExamFile } from '@/lib/levelExam/examFiles';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { BTN, HINT, LINK, TABLE, TABLE_WRAP, TD, TH } from './adminStyles';
import { previewOf } from './ExamPracticeAdmin';

const REVIEW_VARIANT = { approved: 'default', unreviewed: 'outline', rejected: 'destructive' } as const;
const DANGER = `${BTN} text-destructive hover:text-destructive`;

export interface ExamTableProps {
  title: string;
  exams: ExamSummary[];
  empty: string;
  busy: boolean;
  // The warning shown when rejecting this exam would leave the format with no usable reserved exam, or null.
  lastReservedWarning: (exam: ExamSummary) => string | null;
  onReview: (id: string, status: 'approved' | 'rejected') => Promise<boolean>;
}

// One kind of exam (reserved or generated) of a format: view, download, approve and reject.
export function ExamTable({ title, exams, empty, busy, lastReservedWarning, onReview }: ExamTableProps) {
  const [confirming, setConfirming] = useState<string | null>(null);
  const [viewing, setViewing] = useState<{ id: string; file: ExamFile | null; failed: boolean } | null>(null);

  async function view(id: string) {
    if (viewing?.id === id) return setViewing(null);
    setViewing({ id, file: null, failed: false });
    const res = await fetch(`/api/admin/exams/${id}`).catch(() => null);
    const file = res?.ok ? ((await res.json()) as ExamFile) : null;
    setViewing((v) => (v?.id === id ? { id, file, failed: !file } : v));
  }

  async function reject(id: string) {
    if (await onReview(id, 'rejected')) setConfirming(null);
  }

  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lg leading-tight font-semibold">{`${title} (${exams.length})`}</h2>
      {exams.length === 0 ? (
        <p className="rounded-lg border bg-card p-4 text-text-muted">{empty}</p>
      ) : (
        <div className={TABLE_WRAP}>
          <table className={TABLE}>
            <thead>
              <tr>
                <th scope="col" className={TH}>Exam</th>
                <th scope="col" className={TH}>Review</th>
                <th scope="col" className={TH}>Version</th>
                <th scope="col" className={TH}>Source</th>
                <th scope="col" className={TH}>Sittings</th>
                <th scope="col" className={TH}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {exams.map((exam) => {
                const warning = confirming === exam.id ? lastReservedWarning(exam) : null;
                return (
                  <Fragment key={exam.id}>
                    <tr>
                      <td className={`${TD} font-mono text-xs break-all`}>{exam.id}</td>
                      <td className={TD}>
                        <Badge variant={REVIEW_VARIANT[exam.reviewStatus]}>{exam.reviewStatus}</Badge>
                      </td>
                      <td className={TD}>{exam.version}</td>
                      <td className={TD}>{exam.source}</td>
                      <td className={TD}>{exam.sittings}</td>
                      <td className={`${TD} min-w-72`}>
                        {confirming === exam.id ? (
                          <div className="flex flex-col gap-2">
                            <p className="max-w-prose">Reject {exam.id}? A rejected exam is never chosen for a sitting.</p>
                            {warning && <p className="max-w-prose font-medium text-destructive">{warning}</p>}
                            <div className="flex flex-wrap gap-2">
                              <Button type="button" variant="destructive" className={BTN} disabled={busy} onClick={() => reject(exam.id)}>
                                Confirm reject
                              </Button>
                              <Button type="button" variant="outline" className={BTN} onClick={() => setConfirming(null)}>
                                Cancel
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2">
                            <Button type="button" variant="outline" className={BTN} aria-expanded={viewing?.id === exam.id} onClick={() => view(exam.id)}>
                              {viewing?.id === exam.id ? 'Hide' : 'View'}
                            </Button>
                            <a href={`/api/admin/exams/${exam.id}/export?format=json`} aria-label={`Download ${exam.id} as JSON`} className={LINK}>
                              JSON
                            </a>
                            <a href={`/api/admin/exams/${exam.id}/export?format=yaml`} aria-label={`Download ${exam.id} as YAML`} className={LINK}>
                              YAML
                            </a>
                            <Button type="button" className={BTN} disabled={busy || exam.reviewStatus === 'approved'} onClick={() => onReview(exam.id, 'approved')}>
                              Approve
                            </Button>
                            <Button type="button" variant="ghost" className={DANGER} disabled={busy || exam.reviewStatus === 'rejected'} onClick={() => setConfirming(exam.id)}>
                              Reject
                            </Button>
                          </div>
                        )}
                      </td>
                    </tr>
                    {viewing?.id === exam.id && (
                      <tr>
                        <td colSpan={6} className={TD}>
                          <ExamParts file={viewing.file} failed={viewing.failed} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function ExamParts({ file, failed }: { file: ExamFile | null; failed: boolean }) {
  if (failed) return <p className="text-destructive">Could not load the exam</p>;
  if (!file) return <p className={HINT}>Loading...</p>;
  return (
    <ul className="flex flex-col gap-2">
      {Object.entries(file.parts).map(([partId, set]) => (
        <li key={partId} className="flex flex-col gap-0.5">
          <span>
            <span className="font-mono text-xs">{partId}</span> <span className={HINT}>{set.taskType}</span>
          </span>
          <span lang="de">{previewOf(set)}</span>
        </li>
      ))}
    </ul>
  );
}
