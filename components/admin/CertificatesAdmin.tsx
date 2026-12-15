'use client';

import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { LINK, TABLE, TABLE_WRAP, TD, TH } from './adminStyles';

interface CertificateEntry {
  id: string;
  level: string;
  holderName: string;
  email: string | null;
  issuedAt: string;
  writtenPercent: number;
  oralPercent: number;
  pdfUrl: string;
  verifyUrl: string;
}

// Spec (Admin): the certificate list, with each certificate's PDF and public verify page.
export function CertificatesAdmin() {
  const [rows, setRows] = useState<CertificateEntry[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/admin/exams/certificates')
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as CertificateEntry[];
        if (!cancelled) setRows(data);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Card className="min-w-0 gap-3">
      <CardHeader>
        <h2 className="text-lg leading-tight">Certificates</h2>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {failed && <p className="text-destructive">Could not load the certificates</p>}
        {!failed && rows === null && <p className="text-text-muted">Loading...</p>}
        {rows && rows.length === 0 && <p className="text-text-muted">No certificates yet.</p>}
        {rows && rows.length > 0 && (
          <div className={TABLE_WRAP}>
            <table className={TABLE}>
              <thead>
                <tr>
                  <th scope="col" className={TH}>Level</th>
                  <th scope="col" className={TH}>Holder</th>
                  <th scope="col" className={TH}>Issued</th>
                  <th scope="col" className={TH}>Written</th>
                  <th scope="col" className={TH}>Oral</th>
                  <th scope="col" className={TH}>Links</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id}>
                    <td className={TD}>{c.level}</td>
                    <td className={TD}>
                      {c.holderName}
                      {c.email && <span className="block text-text-muted">{c.email}</span>}
                    </td>
                    <td className={`${TD} whitespace-nowrap`}>{c.issuedAt.slice(0, 10)}</td>
                    <td className={TD}>{Math.round(c.writtenPercent)}%</td>
                    <td className={TD}>{Math.round(c.oralPercent)}%</td>
                    <td className={TD}>
                      <span className="flex flex-wrap gap-x-3">
                        <a href={c.pdfUrl} aria-label={`PDF for ${c.id}`} className={LINK}>
                          PDF
                        </a>
                        <a href={c.verifyUrl} aria-label={`Verify page for ${c.id}`} className={LINK} target="_blank" rel="noreferrer">
                          Verify page
                        </a>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
