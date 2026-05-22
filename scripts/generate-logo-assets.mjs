#!/usr/bin/env node
/**
 * Generates all required app assets from assets/logo.svg.
 *
 * source: assets/logo.svg
 *   -> assets/icon.png          (1024×1024)  app icon for iOS + Android launcher
 *   -> assets/adaptive-icon.png (1024×1024)  Android adaptive icon foreground
 *   -> assets/splash.png        (1242×2436)  splash screen (mark centered on #F8F7F4)
 *   -> assets/favicon.png       (48×48)      web favicon
 *   -> assets/logo-mark.png     (256×256)    in-app branded header symbol
 *
 * Run: node scripts/generate-logo-assets.mjs
 */

import sharp from 'sharp';
import { readFileSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');

const svgBuffer = readFileSync(resolve(root, 'assets/logo.svg'));

mkdirSync(resolve(root, 'assets'), { recursive: true });

async function generate() {
  // 1. App icon (iOS + launcher)
  await sharp(svgBuffer)
    .resize(1024, 1024)
    .png()
    .toFile(resolve(root, 'assets/icon.png'));
  console.log('✓ assets/icon.png');

  // 2. Android adaptive icon foreground
  await sharp(svgBuffer)
    .resize(1024, 1024)
    .png()
    .toFile(resolve(root, 'assets/adaptive-icon.png'));
  console.log('✓ assets/adaptive-icon.png');

  // 3. Splash screen: 400px mark centered on 1242×2436 #F8F7F4 background
  const markSize = 400;
  const splashW = 1242;
  const splashH = 2436;
  const markLeft = Math.floor((splashW - markSize) / 2);
  const markTop = Math.floor((splashH - markSize) / 2);
  const markBuffer = await sharp(svgBuffer).resize(markSize, markSize).png().toBuffer();
  await sharp({
    create: {
      width: splashW,
      height: splashH,
      channels: 4,
      background: { r: 248, g: 247, b: 244, alpha: 1 },
    },
  })
    .composite([{ input: markBuffer, top: markTop, left: markLeft }])
    .png()
    .toFile(resolve(root, 'assets/splash.png'));
  console.log('✓ assets/splash.png');

  // 4. Favicon
  await sharp(svgBuffer)
    .resize(48, 48)
    .png()
    .toFile(resolve(root, 'assets/favicon.png'));
  console.log('✓ assets/favicon.png');

  // 5. In-app logo mark (settings header, welcome screen)
  await sharp(svgBuffer)
    .resize(256, 256)
    .png()
    .toFile(resolve(root, 'assets/logo-mark.png'));
  console.log('✓ assets/logo-mark.png');

  console.log('\nAll assets generated successfully.');
}

generate().catch((err) => {
  console.error(err);
  process.exit(1);
});
