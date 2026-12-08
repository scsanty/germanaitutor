'use client';

import { useEffect, useRef, useState } from 'react';
import type { ExamSummary } from '@/lib/services/examContentService';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { NativeSelect } from '@/components/ui/native-select';
import { BTN, FIELD_LABEL, FOCUS, HINT } from './adminStyles';
import { ExamTable } from './ExamTable';
import { readText } from './readText';

export interface ExamsAdminFormat {
  id: string;
  name: string;
}

const JSON_HEADERS = { 'Content-Type': 'application/json' };

export async function errorOf(res: Response): Promise<string> {
  const data = await res.json().catch(() => ({}));
  return typeof data.error === 'string' ? data.error : `Request failed (${res.status})`;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// Admin-only, English (I12). Spec (Admin): per track+level, the reserved exams and the generated ones to review,
// with view, download and replace-by-upload.
export function ExamsAdmin({ formats }: { formats: ExamsAdminFormat[] }) {
  const [formatId, setFormatId] = useState(formats[0]?.id ?? '');
  const formatName = formats.find((f) => f.id === formatId)?.name ?? formatId;
  const [exams, setExams] = useState<ExamSummary[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadMessage, setUploadMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!formatId) return;
    let cancelled = false;
    fetch(`/api/admin/exams?formatId=${encodeURIComponent(formatId)}`)
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as ExamSummary[];
        if (!cancelled) {
          setExams(data);
          setLoadFailed(false);
        }
      })
      .catch(() => {
        if (!cancelled) setLoadFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [formatId, reload]);

  // One request at a time; a double click never sends a second one. Resolves true when it succeeded.
  async function run(task: () => Promise<string | null>, onError: (message: string) => void): Promise<boolean> {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    try {
      const error = await task();
      if (error) onError(error);
      else setReload((n) => n + 1);
      return !error;
    } catch (err) {
      onError((err as Error).message);
      return false;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  const review = (id: string, status: 'approved' | 'rejected') => {
    setActionError(null);
    return run(async () => {
      const res = await fetch(`/api/admin/exams/${id}`, { method: 'PATCH', headers: JSON_HEADERS, body: JSON.stringify({ status }) });
      return res.ok ? null : errorOf(res);
    }, setActionError);
  };

  const upload = () => {
    if (!file) return;
    setUploadError(null);
    setUploadMessage(null);
    return run(async () => {
      const format = /\.ya?ml$/i.test(file.name) ? 'yaml' : 'json';
      const res = await fetch('/api/admin/exams', { method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify({ format, text: await readText(file) }) });
      if (!res.ok) return errorOf(res);
      const data = (await res.json()) as { examId: string; created: boolean; sittings: number };
      const note = data.sittings > 0 ? ` ${plural(data.sittings, 'sitting', 'sittings')} used this exam; their reviews will show the new text.` : '';
      setUploadMessage(`${data.created ? 'Added' : 'Replaced'} ${data.examId}.${note}`);
      return null;
    }, setUploadError);
  };

  const all = exams ?? [];
  const reserved = all.filter((e) => e.kind === 'reserved');
  const usableReserved = reserved.filter((e) => e.reviewStatus !== 'rejected');
  // Rejecting the last usable reserved exam sends every sitting of the format to generated exams.
  const lastReservedWarning = (exam: ExamSummary) =>
    exam.kind === 'reserved' && usableReserved.length === 1 && usableReserved[0].id === exam.id
      ? `This leaves ${formatName} with no usable reserved exam: sittings will use generated exams.`
      : null;

  return (
    <div className="flex flex-col gap-4">
      <label className={`${FIELD_LABEL} sm:max-w-sm`}>
        Track and level
        <NativeSelect
          value={formatId}
          onChange={(e) => {
            setFormatId(e.target.value);
            setExams(null);
            setActionError(null);
          }}
        >
          {formats.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </NativeSelect>
      </label>
      <p className={`${HINT} max-w-prose`}>
        Sittings use the reserved exams first, then generated ones. A rejected exam is never chosen for a sitting.
      </p>

      {loadFailed && <p className="text-destructive">Could not load the exams</p>}
      {!loadFailed && exams === null && <p className="text-text-muted">Loading...</p>}
      {actionError && (
        <Alert variant="destructive">
          <AlertDescription>{actionError}</AlertDescription>
        </Alert>
      )}
      {exams && exams.length > 0 && usableReserved.length === 0 && (
        <p className="font-medium text-destructive">{formatName} has no usable reserved exam: sittings use generated exams.</p>
      )}
      {exams && (
        <>
          <ExamTable title="Reserved exams" exams={reserved} empty="No reserved exams for this track and level yet." busy={busy} lastReservedWarning={lastReservedWarning} onReview={review} />
          <ExamTable
            title="Generated exams"
            exams={all.filter((e) => e.kind === 'generated')}
            empty="No generated exams yet. One is made when a student has sat both reserved exams."
            busy={busy}
            lastReservedWarning={lastReservedWarning}
            onReview={review}
          />
        </>
      )}

      <Card className="min-w-0 gap-3">
        <CardHeader>
          <h2 className="text-lg leading-tight">Replace an exam</h2>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <p className={`${HINT} max-w-prose`}>
            Upload a JSON or YAML file in the download&apos;s format. The file names the exam it replaces, and its version moves
            forward. An upload can&apos;t add a reserved exam: each track and level keeps its two. A file with any problem is
            rejected and nothing changes. Replacing an exam that has sittings changes the text their reviews show.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="file"
              aria-label="Exam file"
              accept=".json,.yaml,.yml"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className={`min-h-11 max-w-full min-w-0 rounded-md border bg-transparent p-2 text-sm file:mr-3 file:rounded-sm file:border-0 file:bg-surface-raised file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-text ${FOCUS}`}
            />
            <Button type="button" className={BTN} onClick={upload} disabled={!file || busy}>
              Upload
            </Button>
          </div>
          {uploadMessage && <p role="status">{uploadMessage}</p>}
          {uploadError && (
            <Alert variant="destructive">
              <AlertDescription>The upload was rejected: {uploadError}</AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
