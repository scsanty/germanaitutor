// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { createDbClient } from '../db/client';
import { setSetting } from './appSettings';
import { createProfileService } from './profileService';
import { certificateText, FALLBACK_HOLDER, MOCK_NOTICE, type Certificate } from '../certificates/certificateText';
import { renderCertificatePdf } from '../certificates/certificatePdf';
import { createCertificateService, type CredentialInput } from './certificateService';
import { passLevelExam } from '@/test/tutoringFixtures';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { verifyCredentialJwt } from '../badges/credential';
import { testUser } from '@/test/users';

const CERT: Certificate = {
  id: '6f1c2a9e-0000-4000-8000-000000000001',
  level: 'B1',
  holderName: 'Anna Schmidt',
  issuedAt: '2026-12-02T09:30:00.000Z',
  writtenPercent: 72,
  oralPercent: 80,
  credentialJwt: 'jwt',
};
const URL = `https://nadoch.example.ts.net/badges/verify/${CERT.id}`;

describe('certificateText', () => {
  it('has the level, the name, the mock exam notice and the verify URL', () => {
    const text = certificateText(CERT, URL);
    expect(text.title.de).toBe('NaDoch! Sprachnachweis B1');
    expect(text.holder).toBe('Anna Schmidt');
    expect(text.level.de).toContain('B1');
    expect(text.date.de).toContain('2. Dezember 2026');
    expect(text.scores.de).toContain('72 %');
    expect(text.scores.de).toContain('80 %');
    expect(text.notice.en).toBe('NaDoch! mock exam — not an official telc or Goethe certificate');
    expect(MOCK_NOTICE).toBe(text.notice.en);
    expect(text.verifyLine.de).toContain(CERT.id);
    expect(text.verifyUrl).toBe(URL);
  });
});

async function pdfOf(cert: Certificate): Promise<Buffer> {
  return renderCertificatePdf(cert, { logoPng: null, verifyUrl: URL });
}

describe('renderCertificatePdf', () => {
  it('renders one A4 landscape page with the title and the verification id', async () => {
    const pdf = await pdfOf(CERT);
    expect(pdf.subarray(0, 4).toString('latin1')).toBe('%PDF');
    const doc = await PDFDocument.load(pdf);
    expect(doc.getPageCount()).toBe(1);
    const { width, height } = doc.getPage(0).getSize();
    expect(width).toBeCloseTo(841.89, 0);
    expect(height).toBeCloseTo(595.28, 0);
    expect(doc.getTitle()).toBe('NaDoch! Sprachnachweis B1');
    expect(doc.getSubject()).toContain(CERT.id);
  });

  it('prints any name: Polish, Cyrillic, Vietnamese, and a placeholder for what Nunito lacks', async () => {
    for (const holderName of ['Łukasz Żółć', 'Анна Петрова', 'Nguyễn Thị Ánh', '李小龍 José']) {
      const doc = await PDFDocument.load(await pdfOf({ ...CERT, holderName }));
      expect(doc.getPageCount()).toBe(1);
    }
  });

  it('embeds the logo PNG when given', async () => {
    const { readFileSync } = await import('node:fs');
    const logoPng = readFileSync('public/brand/logo-certificate.png');
    const pdf = await renderCertificatePdf(CERT, { logoPng, verifyUrl: URL });
    expect((await PDFDocument.load(pdf)).getPageCount()).toBe(1);
  });
});

function setup(name = 'Anna Schmidt') {
  const db = createDbClient(':memory:');
  createProfileService(db, { userId: testUser(db) }).updateProfile({ displayName: name });
  setSetting(db, 'public_base_url', 'https://nadoch.example.ts.net/');
  const sign = vi.fn(async (input: CredentialInput) => `signed:${input.id}:${input.holderName}`);
  let n = 0;
  const service = createCertificateService(db, { userId: testUser(db), sign, now: () => new Date('2026-12-02T09:30:00.000Z'), newId: () => `cert-${++n}` });
  const rows = () => db.prepare('SELECT * FROM certificates').all() as Record<string, unknown>[];
  return { db, service, sign, rows };
}

describe('certificate service', () => {
  it('issues nothing for a telc pass, or for one NaDoch block', async () => {
    const { db, service, rows } = setup();
    passLevelExam(db, 'telc', 'B1', undefined, undefined, testUser(db));
    expect(await service.issueIfEligible('telc', 'B1')).toBeNull();
    passLevelExam(db, 'generic', 'B1', ['written'], undefined, testUser(db));
    expect(await service.issueIfEligible('generic', 'B1')).toBeNull();
    expect(rows()).toEqual([]);
  });

  it('issues a NaDoch certificate once, with the signed credential', async () => {
    const { db, service, sign, rows } = setup();
    passLevelExam(db, 'generic', 'B1', undefined, undefined, testUser(db));
    const cert = await service.issueIfEligible('generic', 'B1');
    expect(cert).toEqual({
      id: 'cert-1',
      level: 'B1',
      holderName: 'Anna Schmidt',
      issuedAt: '2026-12-02T09:30:00.000Z',
      writtenPercent: 80,
      oralPercent: 80,
      credentialJwt: 'signed:cert-1:Anna Schmidt',
    });
    expect(sign).toHaveBeenCalledWith(expect.objectContaining({ id: 'cert-1', level: 'B1', baseUrl: 'https://nadoch.example.ts.net' }));
    expect(await service.issueIfEligible('generic', 'B1')).toEqual(cert);
    expect(sign).toHaveBeenCalledTimes(1);
    expect(rows()).toHaveLength(1);
    expect(service.verifyUrl('cert-1')).toBe('https://nadoch.example.ts.net/badges/verify/cert-1');
  });

  it('names an empty display name "NaDoch! learner"', async () => {
    const { db, service } = setup('   ');
    passLevelExam(db, 'generic', 'A2', undefined, undefined, testUser(db));
    expect((await service.issueIfEligible('generic', 'A2'))?.holderName).toBe(FALLBACK_HOLDER);
    expect(FALLBACK_HOLDER).toBe('NaDoch! learner');
  });

  it('stores nothing when signing fails, and lists the level as issuable', async () => {
    const { db, service, sign, rows } = setup();
    passLevelExam(db, 'generic', 'B1', undefined, undefined, testUser(db));
    passLevelExam(db, 'generic', 'A1', ['oral'], undefined, testUser(db));
    sign.mockRejectedValueOnce(new Error('no key'));
    await expect(service.issueIfEligible('generic', 'B1')).rejects.toMatchObject({ code: 'certificate_failed' });
    expect(rows()).toEqual([]);
    expect(service.issuable()).toEqual(['B1']);
    await service.issueIfEligible('generic', 'B1');
    expect(service.issuable()).toEqual([]);
  });

  it('regenerates with the current display name, keeping the id, and re-signs', async () => {
    const { db, service, sign } = setup('');
    passLevelExam(db, 'generic', 'B1', undefined, undefined, testUser(db));
    const cert = (await service.issueIfEligible('generic', 'B1'))!;
    createProfileService(db, { userId: testUser(db) }).updateProfile({ displayName: 'Łukasz' });
    const again = await service.regenerate(cert.id);
    expect(again).toMatchObject({ id: cert.id, holderName: 'Łukasz', issuedAt: cert.issuedAt, credentialJwt: `signed:${cert.id}:Łukasz` });
    expect(service.get(cert.id)).toEqual(again);
    expect(sign).toHaveBeenCalledTimes(2);
    await expect(service.regenerate('nope')).rejects.toMatchObject({ kind: 'not_found' });
  });

  it('defaults the verify URL to the local address without a public base URL', () => {
    const db = createDbClient(':memory:');
    expect(createCertificateService(db, { userId: testUser(db) }).verifyUrl('x')).toBe('http://localhost:3000/badges/verify/x');
  });

  it('signs with the real Open Badge signer by default, storing the certificate end to end', async () => {
    const db = createDbClient(':memory:');
    const keyFilePath = join(mkdtempSync(join(tmpdir(), 'cert-keys-')), 'master.key');
    setSetting(db, 'public_base_url', 'https://nadoch.example.ts.net');
    createProfileService(db, { userId: testUser(db) }).updateProfile({ displayName: 'Anna Schmidt' });
    passLevelExam(db, 'generic', 'B1', undefined, undefined, testUser(db));
    const cert = await createCertificateService(db, { userId: testUser(db), keyFilePath }).issueIfEligible('generic', 'B1');
    expect(cert).not.toBeNull();
    expect(db.prepare('SELECT COUNT(*) AS n FROM certificates').get()).toEqual({ n: 1 });
    const result = await verifyCredentialJwt(db, cert!.credentialJwt);
    expect(result.valid).toBe(true);
    if (!result.valid) return;
    expect(result.credential.id).toBe(`https://nadoch.example.ts.net/badges/credentials/${cert!.id}`);
    expect(result.credential.credentialSubject.name).toBe('Anna Schmidt');
  });
});
