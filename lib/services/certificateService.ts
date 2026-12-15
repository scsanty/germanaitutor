// Server-only. NaDoch! certificates (spec: Certificate and Open Badge): issued once per level when both blocks of
// a NaDoch-track level exam are passed, each with its signed Open Badge credential. A signing failure stores no
// row (credential_jwt is NOT NULL); Profile then offers to issue it (S14). The PDF is rendered per request.
import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';
import { formatId } from '../exam/formats';
import { ExamError } from '../levelExam/examError';
import { holderNameOf, type Certificate } from '../certificates/certificateText';
import { LEVELS } from '../tutoring/levels';
import type { CefrLevel, Track } from '../types';
import { getSetting } from './appSettings';
import { createProfileService } from './profileService';
import { buildCredential, signCredential } from '../badges/credential';

export type { Certificate } from '../certificates/certificateText';

// What the Open Badge credential is built from (Task 8's buildCredential input).
export interface CredentialInput {
  id: string;
  level: CefrLevel;
  holderName: string;
  issuedAt: string;
  baseUrl: string;
  writtenPercent: number;
  oralPercent: number;
}

export interface CertificateDeps {
  // Task 5: the signed-in user; their profile, AI key and (Tasks 6–7) rows.
  userId: string;
  // Signs the credential and returns the compact JWT; defaults to the Open Badge signer (lib/badges).
  sign?: (input: CredentialInput) => Promise<string>;
  keyFilePath?: string; // the master key for the default signer (S22: tests use a temp path)
  now?: () => Date;
  newId?: () => string;
}

export const DEFAULT_BASE_URL = 'http://localhost:3000';

// The admin's public base URL (the Funnel URL), without a trailing slash; the local address until it is set.
export function publicBaseUrl(db: Database.Database): string {
  const url = getSetting(db, 'public_base_url')?.trim();
  return (url || DEFAULT_BASE_URL).replace(/\/+$/, '');
}

interface Row {
  id: string;
  level: CefrLevel;
  holder_name: string;
  issued_at: string;
  written_percent: number;
  oral_percent: number;
  credential_jwt: string;
}

const toCertificate = (r: Row): Certificate => ({
  id: r.id,
  level: r.level,
  holderName: r.holder_name,
  issuedAt: r.issued_at,
  writtenPercent: r.written_percent,
  oralPercent: r.oral_percent,
  credentialJwt: r.credential_jwt,
});

export function createCertificateService(db: Database.Database, deps: CertificateDeps) {
  const sign = deps.sign ?? ((input: CredentialInput) => signCredential(db, buildCredential(input), { keyFilePath: deps.keyFilePath }));
  const clock = deps.now ?? (() => new Date());
  const newId = deps.newId ?? randomUUID;

  // Task 5 (plan-7 carry, B3): the user's own certificates only. Another user's id reads as missing, so the PDF and
  // regenerate routes answer 404. The public /badges lookups don't use this service (app/badges/badgeRoutes.ts).
  function get(id: string): Certificate | null {
    const row = db.prepare('SELECT * FROM certificates WHERE id = ? AND user_id = ?').get(id, deps.userId) as Row | undefined;
    return row ? toCertificate(row) : null;
  }

  // The user's own certificates, newest first (Profile → Exams).
  function mine(): Certificate[] {
    return (db.prepare('SELECT * FROM certificates WHERE user_id = ? ORDER BY issued_at DESC, id').all(deps.userId) as Row[]).map(toCertificate);
  }

  function byLevel(level: CefrLevel): Certificate | null {
    const row = db.prepare('SELECT * FROM certificates WHERE level = ? AND user_id = ? ORDER BY issued_at LIMIT 1').get(level, deps.userId) as Row | undefined;
    return row ? toCertificate(row) : null;
  }

  // The best passed percentage of each block of the NaDoch exam of a level, or null unless both are passed.
  function passedPercents(level: CefrLevel): { written: number; oral: number } | null {
    const rows = db
      .prepare(
        `SELECT block, MAX(score * 100.0 / max_score) AS percent FROM exam_sittings
         WHERE format_id = ? AND user_id = ? AND status = 'passed' AND max_score > 0 GROUP BY block`
      )
      .all(formatId('generic', level), deps.userId) as { block: 'written' | 'oral'; percent: number }[];
    const of = (block: string) => rows.find((r) => r.block === block)?.percent;
    const written = of('written');
    const oral = of('oral');
    return written === undefined || oral === undefined ? null : { written: Math.round(written), oral: Math.round(oral) };
  }

  const holderName = () => holderNameOf(createProfileService(db, { userId: deps.userId }).getProfile().displayName);

  async function signed(input: CredentialInput): Promise<string> {
    try {
      return await sign(input);
    } catch (err) {
      console.error('Signing the certificate credential failed:', err);
      throw new ExamError('The certificate could not be signed', 'ai_failed', 'certificate_failed');
    }
  }

  // Only the NaDoch (generic) track, only with both blocks passed, and only once per level.
  async function issueIfEligible(track: Track, level: CefrLevel): Promise<Certificate | null> {
    if (track !== 'generic') return null;
    const existing = byLevel(level);
    if (existing) return existing;
    const percents = passedPercents(level);
    if (!percents) return null;
    const input: CredentialInput = {
      id: newId(),
      level,
      holderName: holderName(),
      issuedAt: clock().toISOString(),
      baseUrl: publicBaseUrl(db),
      writtenPercent: percents.written,
      oralPercent: percents.oral,
    };
    const jwt = await signed(input);
    // Signing is async: a concurrent issue may have stored one meanwhile, and the first one stays.
    return db.transaction(() => {
      const raced = byLevel(level);
      if (raced) return raced;
      db.prepare(
        'INSERT INTO certificates (id, user_id, level, holder_name, issued_at, written_percent, oral_percent, credential_jwt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(input.id, deps.userId, level, input.holderName, input.issuedAt, input.writtenPercent, input.oralPercent, jwt);
      return get(input.id)!;
    })();
  }

  // NaDoch levels with both blocks passed but no certificate (a signing failure): Profile offers "Issue".
  function issuable(): CefrLevel[] {
    return LEVELS.filter((level) => !byLevel(level) && passedPercents(level) !== null);
  }

  // S14: the current display name, re-signed with the same id (the name is inside the signed credential).
  async function regenerate(id: string): Promise<Certificate> {
    const cert = get(id);
    if (!cert) throw new ExamError('Certificate not found', 'not_found');
    const name = holderName();
    const jwt = await signed({
      id,
      level: cert.level,
      holderName: name,
      issuedAt: cert.issuedAt,
      baseUrl: publicBaseUrl(db),
      writtenPercent: cert.writtenPercent,
      oralPercent: cert.oralPercent,
    });
    db.prepare('UPDATE certificates SET holder_name = ?, credential_jwt = ? WHERE id = ? AND user_id = ?').run(name, jwt, id, deps.userId);
    return get(id)!;
  }

  const verifyUrl = (id: string) => `${publicBaseUrl(db)}/badges/verify/${id}`;

  return { get, mine, issueIfEligible, issuable, regenerate, verifyUrl };
}

export type CertificateService = ReturnType<typeof createCertificateService>;

export type AdminCertificate = Certificate & { userId: string; email: string | null };

// Task 7: the Owner's admin view across every user, kept apart from the per-user service so a student route can't
// reach it. Callers must hold the owner role (app/api/admin/exams/certificates).
export function createCertificateAdmin(db: Database.Database) {
  // Every certificate of every user, newest first, with its holder's account email.
  function listAll(): AdminCertificate[] {
    const rows = db
      .prepare('SELECT c.*, u.email AS email FROM certificates c LEFT JOIN "user" u ON u.id = c.user_id ORDER BY c.issued_at DESC, c.id')
      .all() as (Row & { user_id: string; email: string | null })[];
    return rows.map((r) => ({ ...toCertificate(r), userId: r.user_id, email: r.email }));
  }

  // Any user's certificate by id, for the Owner's PDF link.
  function getAny(id: string): Certificate | null {
    const row = db.prepare('SELECT * FROM certificates WHERE id = ?').get(id) as Row | undefined;
    return row ? toCertificate(row) : null;
  }

  const verifyUrl = (id: string) => `${publicBaseUrl(db)}/badges/verify/${id}`;

  return { listAll, getAny, verifyUrl };
}
