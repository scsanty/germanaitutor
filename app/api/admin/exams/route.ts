import { parse as parseYaml } from 'yaml';
import { getDb } from '@/lib/db/client';
import { FORMAT_ID, readFormat } from '@/lib/exam/formats';
import type { ExamFile } from '@/lib/levelExam/examFiles';
import { createExamContentService } from '@/lib/services/examContentService';
import { adminError, readJsonObject } from '../adminResponses';
import { respond } from './respond';
import { adminGuard } from '@/lib/auth/routeGuard';

export const dynamic = 'force-dynamic';

// GET ?formatId → ExamSummary[]: the format's reserved exams, then its generated ones.
export async function GET(request: Request) {
  const admin = await adminGuard('content_admin');
  if (admin instanceof Response) return admin;
  const formatId = new URL(request.url).searchParams.get('formatId');
  if (!formatId) return adminError('formatId is required', 400);
  if (!FORMAT_ID.test(formatId) || !readFormat(formatId)) return adminError(`Unknown exam format: ${formatId}`, 404);
  return respond(() => createExamContentService(getDb(), { userId: admin.id }).list(formatId));
}

// PUT { format: 'json' | 'yaml', text } → { examId, created, sittings }. The file names its exam; every part is
// checked first and any problem rejects the whole upload (spec: validated per part). S2: `sittings` is how
// many sittings used the replaced exam, so the admin is told their reviews now show the new text.
export async function PUT(request: Request) {
  const admin = await adminGuard('content_admin');
  if (admin instanceof Response) return admin;
  const body = await readJsonObject(request);
  const { format, text } = body ?? {};
  if (typeof text !== 'string') return adminError('Send { format, text }', 400);
  if (format !== 'json' && format !== 'yaml') return adminError('format must be json or yaml', 400);
  let file: ExamFile;
  try {
    file = (format === 'json' ? JSON.parse(text) : parseYaml(text)) as ExamFile;
  } catch (err) {
    return adminError(`The file is not valid ${format.toUpperCase()}: ${(err as Error).message}`, 400);
  }
  return respond(() => {
    const service = createExamContentService(getDb(), { userId: admin.id });
    const result = service.uploadExam(file);
    const sittings = service.list(file.formatId).find((e) => e.id === result.examId)?.sittings ?? 0;
    return { ...result, sittings };
  });
}
