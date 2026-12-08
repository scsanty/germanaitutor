// Server-only. Nunito for the certificate PDF (B7), embedded through @pdf-lib/fontkit so any display name prints.
// The @fontsource WOFF subsets are copied to lib/certificates/fonts/ by scripts/build-icons.ts (they are a dev
// dependency). A text is split into runs, each drawn with the first subset that has its characters: latin, then
// latin-ext, cyrillic, cyrillic-ext and vietnamese. A character no subset has first loses its combining marks
// (NFD), and is then replaced by "?", so drawText never throws.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import fontkit from '@pdf-lib/fontkit';
import type { PDFDocument, PDFFont } from 'pdf-lib';

export type Weight = 600 | 800;
export const SUBSETS = ['latin', 'latin-ext', 'cyrillic', 'cyrillic-ext', 'vietnamese'] as const;
type Subset = (typeof SUBSETS)[number];

export const fontFile = (subset: Subset, weight: Weight) => `nunito-${subset}-${weight}-normal.woff`;
const FONT_DIR = join(/*turbopackIgnore: true*/ process.cwd(), 'lib', 'certificates', 'fonts');

interface Face {
  bytes: Buffer;
  has: (cp: number) => boolean;
}
const faces = new Map<string, Face>();

function face(subset: Subset, weight: Weight): Face {
  const name = fontFile(subset, weight);
  let f = faces.get(name);
  if (!f) {
    const bytes = readFileSync(join(FONT_DIR, name));
    const parsed = fontkit.create(bytes);
    f = { bytes, has: (cp: number) => parsed.hasGlyphForCodePoint(cp) };
    faces.set(name, f);
  }
  return f;
}

export interface Run {
  text: string;
  font: PDFFont;
}

// Embeds each subset at most once per document, and only when a text needs it.
export function createFontSet(doc: PDFDocument) {
  doc.registerFontkit(fontkit);
  const embedded = new Map<string, Promise<PDFFont>>();
  const embed = (subset: Subset, weight: Weight) => {
    const key = fontFile(subset, weight);
    let font = embedded.get(key);
    if (!font) {
      // subset: true writes a TrueType subset; the WOFF itself would not be a valid PDF font file.
      font = doc.embedFont(face(subset, weight).bytes, { subset: true });
      embedded.set(key, font);
    }
    return font;
  };

  const subsetFor = (cp: number, weight: Weight): Subset | null => SUBSETS.find((s) => face(s, weight).has(cp)) ?? null;

  async function runs(text: string, weight: Weight): Promise<Run[]> {
    const parts: { text: string; subset: Subset }[] = [];
    for (const ch of text.normalize('NFC')) {
      const cp = ch.codePointAt(0)!;
      let subset = subsetFor(cp, weight);
      let out = ch;
      if (!subset) {
        if (/\p{M}/u.test(ch)) continue;
        const base = ch.normalize('NFD').codePointAt(0)!;
        subset = subsetFor(base, weight);
        out = subset ? String.fromCodePoint(base) : '?';
        subset ??= 'latin';
      }
      const last = parts[parts.length - 1];
      if (last && last.subset === subset) last.text += out;
      else parts.push({ text: out, subset });
    }
    return Promise.all(parts.map(async (p) => ({ text: p.text, font: await embed(p.subset, weight) })));
  }

  return { runs };
}

export function widthOf(runs: Run[], size: number): number {
  return runs.reduce((sum, r) => sum + r.font.widthOfTextAtSize(r.text, size), 0);
}
