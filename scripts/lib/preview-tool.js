// SOURCE — you own this file. Edit freely, by hand or by agent.
//
// scripts/lib/preview-tool.js
//
// The browser and the image library for the scripts that make pictures by hand
// (capture-featured.js, render-og-card.js). Nothing in CI runs them. They borrow Playwright and
// sharp from the auto-generate-preview-image tool, so this repo needs no browser of its own:
//   PREVIEW_TOOL — the tool's folder. Default: ../auto-generate-preview-image.

import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { ROOT } from './data.js';

export function previewTool() {
  const dir = resolve(process.env.PREVIEW_TOOL || join(ROOT, '..', 'auto-generate-preview-image'));
  if (!existsSync(join(dir, 'node_modules', 'playwright'))) {
    throw new Error(`auto-generate-preview-image is not installed at ${dir}. Clone github.com/yi-li-yang/auto-generate-preview-image there and run npm install, or set PREVIEW_TOOL to its folder.`);
  }
  const require = createRequire(join(dir, 'package.json'));
  return { chromium: require('playwright').chromium, sharp: require('sharp') };
}
