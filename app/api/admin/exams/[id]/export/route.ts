import { stringify as stringifyYaml } from 'yaml';
import { getDb } from '@/lib/db/client';
import { createExamContentService, ExamContentError } from '@/lib/services/examContentService';
import { adminError, notAdmin, unauthorized } from '../../../adminResponses';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

// GET ?format=json|yaml → one file per exam with every part's set; it uploads back unchanged.
export async function GET(request: Request, { params }: Ctx) {
  if (await notAdmin()) return unauthorized();
  const { id } = await params;
  const format = new URL(request.url).searchParams.get('format') ?? 'json';
  if (format !== 'json' && format !== 'yaml') return adminError('format must be json or yaml', 400);
  let file;
  try {
    file = createExamContentService(getDb()).exportExam(id);
  } catch (err) {
    if (err instanceof ExamContentError) return adminError(err.message, 404);
    throw err;
  }
  // The id comes from the exams table (format id + letters and digits), so it is safe in a file name.
  const text = format === 'json' ? `${JSON.stringify(file, null, 2)}\n` : stringifyYaml(file);
  return new Response(text, {
    headers: {
      'Content-Type': format === 'json' ? 'application/json' : 'application/yaml',
      'Content-Disposition': `attachment; filename="${file.examId}.${format}"`,
    },
  });
}
