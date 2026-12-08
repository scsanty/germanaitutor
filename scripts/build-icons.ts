// Builds the favicon and app icons (spec: Brand): a white "D" and an orange "!" on the
// gradient speech bubble. The "D" is converted to a path from Nunito 900, so the icons don't
// depend on any font. Also writes the level exam images: the certificate logo (S15), rendered from
// public/brand/nadoch-logo.svg with its text outlined, and the Open Badge image (S16).
// Run: npx tsx scripts/build-icons.ts
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import opentype from 'opentype.js';
import sharp from 'sharp';
import { fontFile, SUBSETS } from '../lib/certificates/certificateFonts';

const root = process.cwd();
function nunito(weight: 600 | 800 | 900): opentype.Font {
  const bytes = readFileSync(join(root, 'node_modules', '@fontsource', 'nunito', 'files', `nunito-latin-${weight}-normal.woff`));
  return opentype.parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
}
const font = nunito(900);
const d = font.getPath('D', 128, 318, 250).toPathData(2);

function iconSvg(padding: number): string {
  // A 512 canvas; `padding` shrinks the bubble for the maskable safe zone.
  const s = (512 - padding * 2) / 512;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0284c7"/><stop offset=".48" stop-color="#06b6d4"/><stop offset="1" stop-color="#0d9488"/></linearGradient>
    <linearGradient id="a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fb923c"/><stop offset="1" stop-color="#ea580c"/></linearGradient>
  </defs>
  ${padding > 0 ? '<rect width="512" height="512" fill="#121212"/>' : ''}
  <g transform="translate(${padding} ${padding}) scale(${s})">
    <path d="M96 40h320c44 0 80 36 80 80v200c0 44-36 80-80 80H224l-104 84c-12 10-28 0-24-14l14-70h-14c-44 0-80-36-80-80V120c0-44 36-80 80-80z" fill="url(#b)"/>
    <path d="${d}" fill="#ffffff"/>
    <g transform="rotate(11 382 215)">
      <path d="M368 110c0-18 30-18 30 0l-8 150c0 8-7 12-7 12s-7-4-7-12z" fill="url(#a)" stroke="#fff" stroke-width="8" stroke-linejoin="round"/>
      <circle cx="383" cy="310" r="20" fill="url(#a)" stroke="#fff" stroke-width="8"/>
    </g>
  </g>
</svg>`;
}

// S15: the logo's <text> elements as paths. sharp can't fetch the SVG's Google Fonts @import, so each text is
// drawn from the @fontsource Nunito files: runs of [text, weight, fill], centred on their summed advance width,
// with kerning and the SVG's letter-spacing applied per glyph. Glyphs are laid out one at a time because
// opentype.js 2.0 throws on Nunito's ccmp lookup for multi-character strings. The SVG file stays unchanged.
type Run = [text: string, weight: 600 | 800 | 900, fill: string];
// opentype.js 2.0's toPathData sometimes writes "NaN" for a coordinate (seen on Nunito's "c"), so the logo's
// paths are serialised from the commands directly.
function pathData(path: opentype.Path): string {
  const n = (v: number) => String(Math.round(v * 100) / 100);
  return path.commands
    .map((c) => {
      if (c.type === 'M' || c.type === 'L') return `${c.type}${n(c.x)} ${n(c.y)}`;
      if (c.type === 'Q') return `Q${n(c.x1)} ${n(c.y1)} ${n(c.x)} ${n(c.y)}`;
      if (c.type === 'C') return `C${n(c.x1)} ${n(c.y1)} ${n(c.x2)} ${n(c.y2)} ${n(c.x)} ${n(c.y)}`;
      return 'Z';
    })
    .join('');
}
function outline(runs: Run[], x: number, y: number, size: number, spacing: number): string {
  const fonts = { 600: nunito(600), 800: nunito(800), 900: nunito(900) };
  const glyphs = runs.flatMap(([text, weight, fill]) => [...text].map((ch) => ({ ch, font: fonts[weight], fill })));
  const advances = glyphs.map((g, i) => {
    const next = glyphs[i + 1];
    const scale = size / g.font.unitsPerEm;
    const kern = next && next.font === g.font ? g.font.getKerningValue(g.font.charToGlyph(g.ch), g.font.charToGlyph(next.ch)) * scale : 0;
    return g.font.charToGlyph(g.ch).advanceWidth! * scale + kern + spacing;
  });
  let at = x - advances.reduce((a, b) => a + b, 0) / 2;
  return glyphs
    .map((g, i) => {
      const path = `<path d="${pathData(g.font.getPath(g.ch, at, y, size))}" fill="${g.fill}"/>`;
      at += advances[i];
      return path;
    })
    .join('');
}

function outlinedLogoSvg(svg: string): string {
  // The subtitle's tspans, after SVG whitespace collapsing: "Von „Na?“ über „Ach so!“ zu „Doch!“".
  const blue = '#bae6fd';
  const white = '#ffffff';
  const subtitle: Run[] = [
    ['Von ', 600, blue],
    ['„Na?“', 800, white],
    [' über ', 600, blue],
    ['„Ach so!“', 800, white],
    [' zu ', 600, blue],
    ['„Doch!“', 800, white],
  ];
  const texts = [...svg.matchAll(/<text\b[\s\S]*?<\/text>/g)].map((m) => m[0]);
  if (texts.length !== 3) throw new Error(`Expected 3 <text> elements in the logo, found ${texts.length}`);
  return svg
    .replace(texts[0], outline([['Na', 900, white]], 255, 186, 88, -1))
    .replace(texts[1], outline([['Doch', 900, white]], 435, 188, 96, -1.5))
    .replace(texts[2], outline(subtitle, 417, 253, 19, 0.2))
    .replace(/@import url\([^)]*\);/, '')
    .replace('width="100%" height="100%"', 'width="860" height="460"');
}

async function main() {
  mkdirSync(join(root, 'public', 'icons'), { recursive: true });
  const plain = iconSvg(0);
  writeFileSync(join(root, 'app', 'icon.svg'), plain);
  await sharp(Buffer.from(plain)).resize(180, 180).png().toFile(join(root, 'app', 'apple-icon.png'));
  await sharp(Buffer.from(plain)).resize(192, 192).png().toFile(join(root, 'public', 'icons', 'icon-192.png'));
  await sharp(Buffer.from(plain)).resize(512, 512).png().toFile(join(root, 'public', 'icons', 'icon-512.png'));
  await sharp(Buffer.from(iconSvg(64))).resize(512, 512).png().toFile(join(root, 'public', 'icons', 'icon-maskable-512.png'));
  // S16 / N5: one badge image for every level, the icon bubble.
  await sharp(Buffer.from(plain)).resize(512, 512).png().toFile(join(root, 'public', 'brand', 'badge.png'));
  const logo = outlinedLogoSvg(readFileSync(join(root, 'public', 'brand', 'nadoch-logo.svg'), 'utf8'));
  await sharp(Buffer.from(logo), { density: 144 }).resize({ width: 1200 }).png().toFile(join(root, 'public', 'brand', 'logo-certificate.png'));
  // B7: the certificate PDF's Nunito subsets, copied next to their reader (@fontsource is a dev dependency).
  const fontDir = join(root, 'lib', 'certificates', 'fonts');
  mkdirSync(fontDir, { recursive: true });
  for (const subset of SUBSETS) {
    for (const weight of [600, 800] as const) {
      copyFileSync(join(root, 'node_modules', '@fontsource', 'nunito', 'files', fontFile(subset, weight)), join(fontDir, fontFile(subset, weight)));
    }
  }
  copyFileSync(join(root, 'node_modules', '@fontsource', 'nunito', 'LICENSE'), join(fontDir, 'OFL.txt'));
  console.log('icons written');
}

main();
