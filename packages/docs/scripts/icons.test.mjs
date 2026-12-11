import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import {
  ICON_LINKS,
  ICO_SIZES,
  buildIcons,
  docsRoot,
  iconVersion,
  masterPath,
  repoRoot,
  sharp,
  versionLinks,
} from './generate-icons.mjs';

const master = await readFile(masterPath);
const built = await buildIcons(master);
const REGENERATE = 'run `bun packages/docs/scripts/generate-icons.mjs`';

const pixels = async (image) =>
  sharp(image).ensureAlpha().raw().toBuffer({ resolveWithObject: true });

// Encoders may differ by a few levels across platforms; a stale icon changes
// thousands of bytes, so allow 0.1% of bytes to differ by more than 16.
async function assertSameImage(actual, expected, name) {
  const a = await pixels(actual);
  const b = await pixels(expected);
  assert.deepEqual(
    [a.info.width, a.info.height],
    [b.info.width, b.info.height],
    `${name} size changed; ${REGENERATE}`
  );
  let changed = 0;
  for (let i = 0; i < a.data.length; i++) {
    if (Math.abs(a.data[i] - b.data[i]) > 16) changed++;
  }
  assert.ok(
    changed <= a.data.length / 1000,
    `${name} no longer matches the master; ${REGENERATE}`
  );
}

function icoImages(ico) {
  return Array.from({ length: ico.readUInt16LE(4) }, (_, i) => {
    const entry = 6 + 16 * i;
    const offset = ico.readUInt32LE(entry + 12);
    return {
      size: ico.readUInt8(entry) || 256,
      data: ico.subarray(offset, offset + ico.readUInt32LE(entry + 8)),
    };
  });
}

test('the master logo has a clean transparent edge', async () => {
  const { data, info } = await pixels(master);
  let fringe = 0;
  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3];
    const light = (data[i] + data[i + 1] + data[i + 2]) / 3 > 150;
    // A light, partly transparent pixel is leftover background, not artwork.
    if (alpha > 0 && alpha < 255 && light) fringe++;
  }
  assert.equal(fringe, 0, 'logo.webp has a light fringe around the artwork');
  const corner = data[3] + data[(info.width - 1) * 4 + 3];
  assert.equal(corner, 0, 'logo.webp must have a transparent background');
});

test('committed icons match the master', async () => {
  for (const [path, expected] of Object.entries(built)) {
    const actual = await readFile(join(repoRoot, path)).catch(() => null);
    assert.ok(actual, `${path} is missing; ${REGENERATE}`);
    if (path === 'logo.webp' || path.endsWith('.webmanifest')) {
      assert.ok(actual.equals(expected), `${path} drifted; ${REGENERATE}`);
    } else if (path.endsWith('.ico')) {
      const images = icoImages(actual);
      assert.deepEqual(
        images.map(({ size }) => size),
        ICO_SIZES
      );
      const fresh = icoImages(expected);
      for (const [i, { size, data }] of images.entries()) {
        await assertSameImage(data, fresh[i].data, `favicon.ico ${size}px`);
      }
    } else {
      await assertSameImage(actual, expected, path);
    }
  }
});

test('index.html icon links carry the master version', async () => {
  const html = await readFile(join(docsRoot, 'index.html'), 'utf8');
  const version = await iconVersion(master);
  for (const file of ICON_LINKS) {
    assert.ok(
      html.includes(`href="/${file}?v=${version}"`),
      `index.html link to /${file} is missing or stale; ${REGENERATE}`
    );
  }
  assert.equal(html, versionLinks(html, version));
});
