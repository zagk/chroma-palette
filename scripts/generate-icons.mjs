import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const outDir = path.resolve('public/icons');
await mkdir(outDir, { recursive: true });

function iconSvg(size, { cluster, radius, bg = '#121214', rounded = 0 }) {
  const center = size / 2;
  const off = size * cluster;
  const r = size * radius;
  const c = (x) => (x * 1).toFixed(2);
  const dot = (fill, cx, cy) =>
    `<circle cx="${c(cx)}" cy="${c(cy)}" r="${c(r)}" fill="${fill}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    <rect width="${size}" height="${size}" rx="${rounded}" fill="${bg}"/>
    ${dot('#FF4D6D', center - off, center - off)}
    ${dot('#FFB703', center + off, center - off)}
    ${dot('#00D4B8', center - off, center + off)}
    ${dot('#8B6CFF', center + off, center + off)}
  </svg>`;
}

const jobs = [
  { file: 'icon-192.png', size: 192, options: { cluster: 0.145, radius: 0.155 } },
  { file: 'icon-512.png', size: 512, options: { cluster: 0.145, radius: 0.155 } },
  { file: 'icon-maskable-512.png', size: 512, options: { cluster: 0.125, radius: 0.13 } },
  { file: 'apple-touch-icon.png', size: 180, options: { cluster: 0.145, radius: 0.155 } },
];

for (const job of jobs) {
  const svg = iconSvg(job.size, job.options);
  await sharp(Buffer.from(svg)).png().toFile(path.join(outDir, job.file));
  console.log('generated', job.file);
}
