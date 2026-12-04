/**
 * Icon generation script for PWA
 * Run with: node scripts/generate-icons.js
 * Requires: npm install canvas
 */

import { createCanvas } from 'canvas';
import { writeFileSync, mkdirSync, existsSync } from 'fs';
import { dirname } from 'path';

const sizes = [72, 96, 128, 144, 152, 192, 384, 512];
const outputDir = './public/icons';

if (!existsSync(outputDir)) {
  mkdirSync(outputDir, { recursive: true });
}

function drawIcon(ctx, size) {
  const scale = size / 72;

  // Background gradient
  const bgGrad = ctx.createLinearGradient(0, 0, size, size);
  bgGrad.addColorStop(0, '#0a0a1a');
  bgGrad.addColorStop(1, '#1a1a3a');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, size, size);

  // Device body
  ctx.fillStyle = '#1a1a2e';
  ctx.strokeStyle = '#2a2a4e';
  ctx.lineWidth = 1 * scale;
  roundRect(ctx, 6 * scale, 6 * scale, 60 * scale, 60 * scale, 8 * scale);
  ctx.fill();
  ctx.stroke();

  // Screen
  const screenGrad = ctx.createLinearGradient(0, 12 * scale, 0, 48 * scale);
  screenGrad.addColorStop(0, '#8fc44c');
  screenGrad.addColorStop(1, '#4a6b2a');
  ctx.fillStyle = screenGrad;
  roundRect(ctx, 12 * scale, 12 * scale, 48 * scale, 36 * scale, 4 * scale);
  ctx.fill();

  // Scanlines
  ctx.strokeStyle = '#2a4a1a';
  ctx.lineWidth = 0.5 * scale;
  ctx.globalAlpha = 0.3;
  for (let y = 14; y <= 42; y += 4) {
    ctx.beginPath();
    ctx.moveTo(12 * scale, y * scale);
    ctx.lineTo(60 * scale, y * scale);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // D-pad
  const dpadX = 18 * scale;
  const dpadY = 54 * scale;
  const dpadR = 8 * scale;

  ctx.fillStyle = '#2a2a4e';
  ctx.strokeStyle = '#3a3a5e';
  ctx.lineWidth = 1 * scale;
  ctx.beginPath();
  ctx.arc(dpadX, dpadY, dpadR, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // D-pad cross
  ctx.fillStyle = '#3a3a5e';
  roundRect(ctx, (dpadX - 3 * scale), (dpadY - 8 * scale), 6 * scale, 16 * scale, 2 * scale);
  ctx.fill();
  roundRect(ctx, (dpadX - 8 * scale), (dpadY - 3 * scale), 16 * scale, 6 * scale, 2 * scale);
  ctx.fill();

  // A button
  const aX = 54 * scale;
  const aY = 54 * scale;
  const aR = 6 * scale;

  ctx.fillStyle = '#c0392b';
  ctx.strokeStyle = '#a0291b';
  ctx.lineWidth = 1 * scale;
  ctx.beginPath();
  ctx.arc(aX, aY, aR, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = 'white';
  ctx.font = `bold ${6 * scale}px monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('A', aX, aY + 1 * scale);

  // B button
  const bX = 54 * scale;
  const bY = 42 * scale;
  const bR = 5 * scale;

  ctx.fillStyle = '#27ae60';
  ctx.strokeStyle = '#1e8a49';
  ctx.lineWidth = 1 * scale;
  ctx.beginPath();
  ctx.arc(bX, bY, bR, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = 'white';
  ctx.font = `bold ${5 * scale}px monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('B', bX, bY + 1 * scale);

  // Speaker
  ctx.fillStyle = '#2a2a4e';
  roundRect(ctx, 30 * scale, 50 * scale, 12 * scale, 2 * scale, 1 * scale);
  ctx.fill();
  ctx.fillStyle = '#3a3a5e';
  roundRect(ctx, 32 * scale, 50 * scale, 8 * scale, 2 * scale, 1 * scale);
  ctx.fill();
}

function roundRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

for (const size of sizes) {
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');

  drawIcon(ctx, size);

  const buffer = canvas.toBuffer('image/png');
  const outputPath = `${outputDir}/icon-${size}.png`;
  writeFileSync(outputPath, buffer);
  console.log(`Generated ${outputPath} (${size}x${size})`);
}

// Also generate favicon.ico (16x16, 32x32, 48x48)
const faviconCanvas = createCanvas(48, 48);
const faviconCtx = faviconCanvas.getContext('2d');
drawIcon(faviconCtx, 48);
const faviconBuffer = faviconCanvas.toBuffer('image/png');
writeFileSync('./public/favicon.png', faviconBuffer);
console.log('Generated public/favicon.png (48x48)');

// Apple touch icon (180x180)
const appleCanvas = createCanvas(180, 180);
const appleCtx = appleCanvas.getContext('2d');
drawIcon(appleCtx, 180);
const appleBuffer = appleCanvas.toBuffer('image/png');
writeFileSync('./public/apple-touch-icon.png', appleBuffer);
console.log('Generated public/apple-touch-icon.png (180x180)');

console.log('\nAll icons generated successfully!');