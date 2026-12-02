// Server-only. The NaDoch! certificate as a one-page A4 landscape PDF (spec: Certificate and Open Badge):
// the logo, the title, the holder, the level, the date, the block percentages, the mock exam notice, and the
// verification id and URL with a QR code. Rendered per request from the stored row (S14).
import { PDFDocument, rgb, type PDFPage, type RGB } from 'pdf-lib';
import QRCode from 'qrcode';
import { createFontSet, widthOf, type Run, type Weight } from './certificateFonts';
import { certificateText, MOCK_NOTICE, type Certificate } from './certificateText';

export const A4_LANDSCAPE: [number, number] = [841.89, 595.28];
const [W, H] = A4_LANDSCAPE;
const INK = rgb(0.06, 0.09, 0.16); // #0f172a
const MUTED = rgb(0.39, 0.45, 0.55); // #64748b
const SKY = rgb(0.008, 0.518, 0.78); // #0284c7
const TEAL = rgb(0.051, 0.58, 0.533); // #0d9488
const LIGHT = rgb(0.729, 0.902, 0.992); // #bae6fd
const ORANGE = rgb(0.918, 0.345, 0.047); // #ea580c

export interface CertificatePdfOptions {
  logoPng: Buffer | null;
  verifyUrl: string;
}

export async function renderCertificatePdf(cert: Certificate, opts: CertificatePdfOptions): Promise<Buffer> {
  const text = certificateText(cert, opts.verifyUrl);
  const doc = await PDFDocument.create();
  const fonts = createFontSet(doc);
  const page = doc.addPage(A4_LANDSCAPE);

  doc.setTitle(text.title.de);
  doc.setSubject(`${MOCK_NOTICE}. Verification ID ${cert.id}`);
  doc.setAuthor('NaDoch!');
  doc.setCreator('NaDoch!');
  doc.setProducer('NaDoch!');
  doc.setLanguage('de-DE');
  doc.setCreationDate(new Date(cert.issuedAt));
  doc.setModificationDate(new Date());

  page.drawRectangle({ x: 22, y: 22, width: W - 44, height: H - 44, borderColor: TEAL, borderWidth: 2 });
  page.drawRectangle({ x: 30, y: 30, width: W - 60, height: H - 60, borderColor: LIGHT, borderWidth: 0.75 });

  let y = H - 46;
  if (opts.logoPng) {
    const logo = await doc.embedPng(opts.logoPng);
    const width = 200;
    const height = (logo.height / logo.width) * width;
    y -= height;
    page.drawImage(logo, { x: (W - width) / 2, y, width, height });
  }

  const line = async (s: string, weight: Weight, size: number, color: RGB, maxWidth = W - 120) => {
    const runs = await fonts.runs(s, weight);
    const fitted = Math.min(size, (size * maxWidth) / Math.max(widthOf(runs, size), 1));
    y -= fitted;
    drawRuns(page, runs, (W - widthOf(runs, fitted)) / 2, y, fitted, color);
  };
  const gap = (n: number) => (y -= n);

  gap(14);
  await line(text.title.de, 800, 30, INK);
  gap(4);
  await line(text.title.en, 600, 10, MUTED);
  gap(26);
  await line(text.holder, 800, 32, SKY);
  gap(14);
  await line(text.level.de, 600, 13, INK);
  gap(3);
  await line(text.level.en, 600, 9, MUTED);
  gap(14);
  await line(text.scores.de, 600, 13, INK);
  gap(3);
  await line(text.scores.en, 600, 9, MUTED);
  gap(14);
  await line(text.date.de, 600, 12, INK);
  gap(3);
  await line(text.date.en, 600, 9, MUTED);
  gap(20);
  await line(text.notice.de, 800, 12, ORANGE);
  gap(3);
  await line(text.notice.en, 600, 9, ORANGE);

  // The verification block: the id and URL bottom left, the QR code bottom right.
  const qrSize = 84;
  const qr = await doc.embedPng(await QRCode.toBuffer(opts.verifyUrl, { type: 'png', margin: 1, width: 336, errorCorrectionLevel: 'M' }));
  page.drawImage(qr, { x: W - 48 - qrSize, y: 46, width: qrSize, height: qrSize });
  const left = async (s: string, weight: Weight, size: number, color: RGB, at: number) => {
    const runs = await fonts.runs(s, weight);
    const maxWidth = W - 48 - qrSize - 24 - 56;
    drawRuns(page, runs, 56, at, Math.min(size, (size * maxWidth) / Math.max(widthOf(runs, size), 1)), color);
  };
  await left(text.verifyLine.de, 800, 10, INK, 98);
  await left(text.verifyLine.en, 600, 8, MUTED, 86);
  await left(text.verifyUrl, 600, 9, TEAL, 64);
  await left('Online prüfen: QR-Code scannen oder Adresse öffnen · Verify online: scan the QR code or open the address', 600, 7.5, MUTED, 50);

  return Buffer.from(await doc.save());
}

function drawRuns(page: PDFPage, runs: Run[], x: number, y: number, size: number, color: RGB): void {
  let at = x;
  for (const r of runs) {
    page.drawText(r.text, { x: at, y, size, font: r.font, color });
    at += r.font.widthOfTextAtSize(r.text, size);
  }
}
