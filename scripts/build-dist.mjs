// Собирает статическую выдачу для Vercel в ./dist (только то, что нужно сайту).
import { cpSync, rmSync, mkdirSync, readdirSync } from 'node:fs';

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist');

for (const f of readdirSync('.')) {
  if (f.endsWith('.html') || f === 'robots.txt') cpSync(f, `dist/${f}`);
}
cpSync('assets', 'dist/assets', {
  recursive: true,
  filter: (src) => !src.endsWith('.gitkeep'),
});

console.log('dist/ готов');
