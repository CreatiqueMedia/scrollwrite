// Copies the pdf.js worker that matches the installed pdfjs-dist into public/, so the two versions never drift apart.
import { copyFileSync, existsSync } from 'node:fs';
const src = 'node_modules/pdfjs-dist/build/pdf.worker.min.mjs';
if (existsSync(src)) {
  copyFileSync(src, 'public/pdf.worker.min.mjs');
  console.log('pdf.worker.min.mjs synced from pdfjs-dist');
}
