'use client';

import { cleanMarkdownInput } from '@/lib/cleanMarkdownInput';

export type LoadedDocument = { text: string; source: string; note: string };

export const ACCEPTED_FILES = '.md,.markdown,.txt,.text,.pdf,.html,.htm,text/markdown,text/plain,text/html,application/pdf';

type PdfTextItem = { str?: string; hasEOL?: boolean; transform?: number[] };

/** Text of a PDF, page by page, with paragraph breaks where the lines leave a gap. */
async function pdfText(
  data: ArrayBuffer,
  onProgress?: (f: number, s: string) => void
): Promise<{ text: string; pages: number; doc: import('pdfjs-dist').PDFDocumentProxy }> {
  const pdfjs = await import('pdfjs-dist');
  // The worker must be the same version as the library: scripts/copy-pdf-worker.mjs keeps public/ in step.
  pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
  const doc = await pdfjs.getDocument({ data }).promise;
  const pages: string[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    onProgress?.(p / doc.numPages, `Reading page ${p} of ${doc.numPages}...`);
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    let out = '';
    let lastY: number | null = null;
    for (const raw of content.items as PdfTextItem[]) {
      const str = raw.str ?? '';
      const y = raw.transform ? raw.transform[5] : null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 18) out += '\n\n';
      else if (lastY !== null && y !== null && Math.abs(y - lastY) > 2) out += '\n';
      out += str;
      if (raw.hasEOL) out += '\n';
      if (y !== null) lastY = y;
    }
    pages.push(out.trim());
  }
  return { text: pages.join('\n\n'), pages: doc.numPages, doc };
}

/** OCR for scanned PDFs (pages that are pictures of text). Downloads the English model on first use. */
async function ocrPdf(doc: import('pdfjs-dist').PDFDocumentProxy, onProgress?: (f: number, s: string) => void): Promise<string> {
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('eng');
  try {
    const out: string[] = [];
    for (let p = 1; p <= doc.numPages; p++) {
      onProgress?.((p - 1) / doc.numPages, `Recognising text on page ${p} of ${doc.numPages} (OCR)...`);
      const page = await doc.getPage(p);
      const viewport = page.getViewport({ scale: 2 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;
      await page.render({ canvasContext: ctx, viewport, canvas }).promise;
      const { data } = await worker.recognize(canvas);
      out.push((data.text || '').trim());
    }
    return out.join('\n\n');
  } finally {
    await worker.terminate();
  }
}

function htmlToText(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script,style,noscript').forEach((n) => n.remove());
  doc.querySelectorAll('h1,h2,h3,h4').forEach((h) => {
    h.textContent = `${'#'.repeat(Number(h.tagName[1]))} ${h.textContent ?? ''}\n\n`;
  });
  doc.querySelectorAll('p,li,br,div').forEach((n) => n.append('\n\n'));
  return (doc.body.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
}

export async function loadDocument(file: File, onProgress?: (f: number, s: string) => void): Promise<LoadedDocument> {
  const name = file.name.toLowerCase();
  if (name.endsWith('.pdf') || file.type === 'application/pdf') {
    const { text, pages, doc } = await pdfText(await file.arrayBuffer(), onProgress);
    const words = text.split(/\s+/).filter(Boolean).length;
    if (words >= Math.max(8, pages * 4)) {
      return { text: cleanMarkdownInput(text), source: file.name, note: `Read ${pages} page${pages === 1 ? '' : 's'} (${words} words) from ${file.name}.` };
    }
    // Little or no text layer: a scanned document.
    const ocr = await ocrPdf(doc, onProgress);
    const ocrWords = ocr.split(/\s+/).filter(Boolean).length;
    if (!ocrWords) throw new Error(`${file.name} has no readable text, even with OCR.`);
    return {
      text: cleanMarkdownInput(ocr),
      source: file.name,
      note: `${file.name} is scanned; recognised ${ocrWords} words with OCR. Check the text for recognition mistakes.`,
    };
  }
  const raw = await file.text();
  if (name.endsWith('.html') || name.endsWith('.htm') || file.type === 'text/html') {
    return { text: cleanMarkdownInput(htmlToText(raw)), source: file.name, note: `Loaded the text of ${file.name}.` };
  }
  return { text: cleanMarkdownInput(raw), source: file.name, note: `Loaded ${file.name}.` };
}
