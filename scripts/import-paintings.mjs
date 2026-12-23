// Write the header paintings of the site as AVIF in three widths, and one WebP for old browsers.
//
//   node scripts/import-paintings.mjs <folder with the PNG files>
//
// The paintings are AI-generated (GPT Image, December 2026). Each file says so in its XMP data, and
// the about page says so to readers. src/lib/paintings.ts lists the names.
import { mkdirSync, readdirSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const OUT = "public/images/paintings";
const WIDTHS = [800, 1400, 2100];
const FALLBACK_WIDTH = 1400;
const XMP = `<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:Iptc4xmpExt="http://iptc.org/std/Iptc4xmpExt/2008-02-29/" Iptc4xmpExt:DigitalSourceType="http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia"/></rdf:RDF></x:xmpmeta><?xpacket end="w"?>`;

const folder = process.argv[2];
if (!folder)
  throw new Error("usage: node scripts/import-paintings.mjs <folder with the PNG files>");
mkdirSync(OUT, { recursive: true });

const files = readdirSync(folder).filter((file) => file.endsWith(".png"));
if (files.length === 0) throw new Error(`${folder} has no PNG file`);
for (const file of files) {
  const { name } = path.parse(file);
  const source = sharp(path.join(folder, file));
  for (const width of WIDTHS) {
    await source
      .clone()
      .resize(width)
      .avif({ quality: 45, effort: 6 })
      .withXmp(XMP)
      .toFile(path.join(OUT, `${name}-${width}.avif`));
  }
  await source
    .clone()
    .resize(FALLBACK_WIDTH)
    .webp({ quality: 60, effort: 6 })
    .withXmp(XMP)
    .toFile(path.join(OUT, `${name}-${FALLBACK_WIDTH}.webp`));
}
console.log(`${files.length} paintings → ${OUT}`);
