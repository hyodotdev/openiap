// Builds every OpenIAP icon from public/logo.webp. After replacing it, run
//   bun packages/docs/scripts/generate-icons.mjs
// sharp lives in packages/kit.
import { createHash } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const docsRoot = join(here, '..');
export const repoRoot = join(docsRoot, '../..');
export const masterPath = join(docsRoot, 'public', 'logo.webp');
export const sharp = createRequire(join(docsRoot, '../kit/package.json'))(
  'sharp'
);

export const ICO_SIZES = [16, 32, 48];
const MARGIN = 4;
const CREAM = '#fff4d6';
const clear = { r: 0, g: 0, b: 0, alpha: 0 };

const scriptPath = fileURLToPath(import.meta.url);

// Changes with the master or this script, so browsers drop a cached favicon.
export const iconVersion = async (master) =>
  createHash('sha256')
    .update(master)
    .update(await readFile(scriptPath))
    .digest('hex')
    .slice(0, 8);

// The master sits on a padded canvas; crop to the artwork and re-centre it.
async function cropToArtwork(master) {
  const { data, info } = await sharp(master)
    .trim()
    .toBuffer({ resolveWithObject: true });
  const side = Math.max(info.width, info.height) + MARGIN * 2;
  const left = Math.floor((side - info.width) / 2);
  const top = Math.floor((side - info.height) / 2);
  return sharp(data)
    .extend({
      left,
      right: side - info.width - left,
      top,
      bottom: side - info.height - top,
      background: clear,
    })
    .png()
    .toBuffer();
}

// PNG-in-ICO: a 6-byte header, a 16-byte entry per image, then the PNGs.
export function encodeIco(pngs) {
  const header = Buffer.alloc(6 + 16 * pngs.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngs.length, 4);
  let offset = header.length;
  pngs.forEach(({ size, data }, i) => {
    const entry = 6 + 16 * i;
    header.writeUInt8(size % 256, entry);
    header.writeUInt8(size % 256, entry + 1);
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(data.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += data.length;
  });
  return Buffer.concat([header, ...pngs.map(({ data }) => data)]);
}

// Returns every generated file as { path relative to the repo: Buffer }.
export async function buildIcons(master) {
  const symbol = await cropToArtwork(master);
  const icon = (size) => {
    const image = sharp(symbol).resize(size, size, { kernel: 'lanczos3' });
    // Below 64px the downscale softens the outline; sharpen it back.
    return size < 64 ? image.sharpen({ sigma: 0.5 }) : image;
  };
  const version = await iconVersion(master);

  const touch = await sharp({
    create: { width: 180, height: 180, channels: 4, background: CREAM },
  })
    .composite([{ input: await icon(156).png().toBuffer(), left: 12, top: 12 }])
    .webp({ lossless: true })
    .toBuffer();

  const manifest = {
    name: 'OpenIAP',
    short_name: 'OpenIAP',
    icons: [192, 512].map((size) => ({
      src: `/icon-${size}.webp?v=${version}`,
      sizes: `${size}x${size}`,
      type: 'image/webp',
    })),
    theme_color: CREAM,
    background_color: CREAM,
    display: 'browser',
  };

  return {
    'logo.webp': master,
    'logo.png': await sharp(master)
      .resize(512, 512, { kernel: 'lanczos3' })
      .png()
      .toBuffer(),
    'packages/docs/public/symbol.webp': await icon(256)
      .webp({ lossless: true })
      .toBuffer(),
    'packages/docs/public/favicon.ico': encodeIco(
      await Promise.all(
        ICO_SIZES.map(async (size) => ({
          size,
          data: await icon(size).png().toBuffer(),
        }))
      )
    ),
    'packages/docs/public/icon-192.webp': await icon(192)
      .webp({ lossless: true })
      .toBuffer(),
    'packages/docs/public/icon-512.webp': await icon(512)
      .webp({ lossless: true })
      .toBuffer(),
    'packages/docs/public/apple-touch-icon.webp': touch,
    'packages/docs/public/site.webmanifest': Buffer.from(
      `${JSON.stringify(manifest, null, 2)}\n`
    ),
  };
}

// index.html links carry ?v=<version> so a new master busts browser caches.
export const ICON_LINKS = [
  'favicon.ico',
  'icon-192.webp',
  'apple-touch-icon.webp',
  'site.webmanifest',
];
const linkPattern = new RegExp(
  `(href="/(?:${ICON_LINKS.map((f) => f.replace('.', '\\.')).join('|')}))(?:\\?v=[^"]*)?"`,
  'g'
);
export const versionLinks = (html, version) =>
  html.replace(linkPattern, `$1?v=${version}"`);

const isMain =
  import.meta.main ??
  (process.argv[1] && realpathSync(process.argv[1]) === scriptPath);
if (isMain) {
  const master = await readFile(masterPath);
  for (const [path, data] of Object.entries(await buildIcons(master))) {
    await writeFile(join(repoRoot, path), data);
  }
  const indexPath = join(docsRoot, 'index.html');
  const html = await readFile(indexPath, 'utf8');
  await writeFile(indexPath, versionLinks(html, await iconVersion(master)));
}
