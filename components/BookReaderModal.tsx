"use client";

import JSZip from "jszip";
import { marked } from "marked";
import DOMPurify from "dompurify";
import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
} from "react";

type ReaderMode = "pages" | "scroll";
type SpreadView = "single" | "double";

interface TocEntry {
  id: string;
  title: string;
  pageIndex: number;
  pageLabel?: string;
}

interface PersistedBookState {
  pageIndex: number;
  spreadView: SpreadView;
  mode: ReaderMode;
  readerBgColor: string;
  bookmarks: number[];
}

export interface BookReaderModalProps {
  isOpen: boolean;
  onClose: () => void;
  bookText?: string;
  initialText?: string;
  bookTitle?: string;
  onBookImported?: (text: string, title: string) => void;
  onSendToEditor?: (text: string, title?: string) => void;
  onSendToScrollEditor?: (text: string) => void;
  narrationRate?: number;
  readerBgColor: string;
  onChangeReaderBgColor?: (color: string) => void;
  onReaderBgColorChange?: (color: string) => void;
}

function getContrastingTextColor(hexColor: string): string {
  const cleaned = hexColor.replace("#", "").trim();
  if (!/^[0-9a-fA-F]{3}$|^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return "#f8fafc";
  }
  const full =
    cleaned.length === 3
      ? cleaned
          .split("")
          .map((c) => c + c)
          .join("")
      : cleaned;
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const toLinear = (v: number) =>
    v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  const luminance =
    0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  return luminance > 0.42 ? "#141210" : "#f8fafc";
}

function formatBookText(raw: string): string {
  const normalized = raw
    .replace(/\r\n/g, "\n")
    .replace(/\u00a0/g, " ")
    .replace(/\t+/g, " ")
    .replace(/\s+—\s+p\.\s*(\d{1,4})\b/gi, " — p. $1")
    .replace(/\.{4,}/g, " ... ")
    .replace(/\n{3,}/g, "\n\n");

  const lines = normalized.split("\n");
  const out: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (!trimmed) {
      out.push("");
      continue;
    }

    const isHeading =
      /^#{1,4}\s+/.test(trimmed) ||
      /^(chapter\s+(?:\d+|[ivxlcdm]+|one|two|three|four|five|six|seven|eight|nine|ten)\b.*)/i.test(
        trimmed
      ) ||
      (trimmed.length >= 6 &&
        trimmed.length <= 80 &&
        trimmed === trimmed.toUpperCase() &&
        /[A-Z]{4,}/.test(trimmed) &&
        !/^https?:\/\//i.test(trimmed));

    if (isHeading && !/^#{1,4}\s+/.test(trimmed)) {
      out.push(`## ${trimmed}`);
    } else {
      out.push(trimmed);
    }
  }

  return out
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function splitIntoPages(text: string, charsPerPage = 650): string[] {
  const normalized = text.replace(/\r\n/g, "\n").replace(/\u00a0/g, " ").trim();
  if (!normalized) return [];

  const paragraphs = normalized
    .split(/\n\n+/)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  const chunks: string[] = [];
  for (const para of paragraphs) {
    if (para.length <= charsPerPage) {
      chunks.push(para);
      continue;
    }
    const sentences = para.match(/[^.!?]+[.!?]+(?:\s+|$)|[^.!?]+$/g) || [para];
    let current = "";
    for (const s of sentences) {
      const piece = s.trim();
      if (!piece) continue;
      if ((current + " " + piece).trim().length <= charsPerPage) {
        current = current ? `${current} ${piece}` : piece;
      } else {
        if (current) chunks.push(current);
        if (piece.length > charsPerPage) {
          for (let i = 0; i < piece.length; i += charsPerPage) {
            chunks.push(piece.slice(i, i + charsPerPage).trim());
          }
          current = "";
        } else {
          current = piece;
        }
      }
    }
    if (current) chunks.push(current);
  }

  const pages: string[] = [];
  let pageAcc = "";
  for (const c of chunks) {
    const joined = pageAcc ? `${pageAcc}\n\n${c}` : c;
    if (joined.length <= charsPerPage || !pageAcc) {
      pageAcc = joined;
    } else {
      pages.push(pageAcc.trim());
      pageAcc = c;
    }
  }
  if (pageAcc.trim()) pages.push(pageAcc.trim());
  return pages.length > 0 ? pages : [normalized];
}

function buildTocEntries(pages: string[]): TocEntry[] {
  const entries: TocEntry[] = [];
  const seen = new Set<string>();

  pages.forEach((pageContent, pIdx) => {
    const lines = pageContent.split("\n");
    lines.forEach((rawLine, lIdx) => {
      const line = rawLine.trim();
      if (!line) return;

      const tocMatch = line.match(/^(.{4,90}?)\s+—\s+p\.\s*(\d{1,4})$/i);
      const mdHeading = line.match(/^#{1,4}\s+(.{2,90})$/);
      const chapterHeading = line.match(
        /^(chapter\s+(?:\d+|[ivxlcdm]+|one|two|three|four|five|six|seven|eight|nine|ten)[^\n]{0,80})$/i
      );

      if (tocMatch || mdHeading || chapterHeading) {
        const title = (tocMatch ? tocMatch[1] : mdHeading ? mdHeading[1] : line)
          .replace(/^#+\s*/, "")
          .trim();
        const key = `${title.toLowerCase()}::${pIdx}`;
        if (!seen.has(key)) {
          seen.add(key);
          entries.push({
            id: `toc-${pIdx}-${lIdx}-${entries.length}`,
            title,
            pageIndex: pIdx,
            pageLabel: tocMatch ? `p. ${tocMatch[2]}` : `Page ${pIdx + 1}`,
          });
        }
      }
    });
  });

  return entries.slice(0, 120);
}

function renderInlineEmphasis(text: string, prefixKey: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return parts.map((part, idx) => {
    if (!part) return null;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={`${prefixKey}-b-${idx}`} className="font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <em key={`${prefixKey}-i-${idx}`} className="italic">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <Fragment key={`${prefixKey}-t-${idx}`}>{part}</Fragment>;
  });
}

function renderFormattedBookBlocks(text: string, scopeKey: string): ReactNode[] {
  const formatted = formatBookText(text);
  const blocks = formatted.split(/\n\n+/);

  return blocks.map((block, bIdx) => {
    const trimmed = block.trim();
    if (!trimmed) return null;

    const h4Match = trimmed.match(/^####\s+(.+)$/);
    if (h4Match) {
      return (
        <h4
          key={`${scopeKey}-h4-${bIdx}`}
          className="mt-4 mb-2 text-sm font-bold uppercase tracking-wider opacity-90"
        >
          {renderInlineEmphasis(h4Match[1], `${scopeKey}-h4t-${bIdx}`)}
        </h4>
      );
    }

    const h3Match = trimmed.match(/^###\s+(.+)$/);
    if (h3Match) {
      return (
        <h3
          key={`${scopeKey}-h3-${bIdx}`}
          className="mt-4 mb-2 text-base font-bold tracking-tight"
        >
          {renderInlineEmphasis(h3Match[1], `${scopeKey}-h3t-${bIdx}`)}
        </h3>
      );
    }

    const h2Match = trimmed.match(/^##\s+(.+)$/);
    if (h2Match) {
      return (
        <h2
          key={`${scopeKey}-h2-${bIdx}`}
          className="mt-3 mb-2.5 border-b border-current/15 pb-1 text-lg font-bold tracking-tight"
        >
          {renderInlineEmphasis(h2Match[1], `${scopeKey}-h2t-${bIdx}`)}
        </h2>
      );
    }

    const h1Match = trimmed.match(/^#\s+(.+)$/);
    if (h1Match) {
      return (
        <h1
          key={`${scopeKey}-h1-${bIdx}`}
          className="mt-2 mb-3 text-xl font-bold tracking-tight"
        >
          {renderInlineEmphasis(h1Match[1], `${scopeKey}-h1t-${bIdx}`)}
        </h1>
      );
    }

    return (
      <p
        key={`${scopeKey}-p-${bIdx}`}
        className="mb-3.5 text-[15.5px] leading-[1.68]"
      >
        {renderInlineEmphasis(trimmed, `${scopeKey}-pt-${bIdx}`)}
      </p>
    );
  });
}

function htmlFragmentToText(html: string): string {
  const rendered = marked.parse(html, { async: false }) as string;
  const sanitized =
    typeof window !== "undefined"
      ? DOMPurify.sanitize(rendered, { ALLOWED_TAGS: [], ALLOWED_ATTR: [] })
      : rendered.replace(/<[^>]+>/g, " ");
  return sanitized.replace(/\s+/g, " ").trim();
}

async function extractEpubSpineText(file: File): Promise<string> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const readText = async (path: string): Promise<string> => {
    const entry = zip.file(path) || zip.file(new RegExp(`${path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i"))[0];
    return entry ? entry.async("string") : "";
  };

  const containerXml = await readText("META-INF/container.xml");
  const opfMatch = containerXml.match(/full-path="([^"]+)"/i);
  const opfPath = opfMatch ? opfMatch[1] : "";
  const opfDir = opfPath.includes("/")
    ? opfPath.slice(0, opfPath.lastIndexOf("/") + 1)
    : "";

  const resolveHref = (href: string): string => {
    const clean = href.split("#")[0].replace(/^\/+/, "");
    if (zip.file(clean)) return clean;
    const joined = `${opfDir}${clean}`.replace(/\/+/g, "/");
    if (zip.file(joined)) return joined;
    return clean;
  };

  const opfXml = opfPath ? await readText(opfPath) : "";
  const manifest = new Map<string, string>();
  if (opfXml) {
    const itemRegex = /<item\b[^>]*>/gi;
    let m: RegExpExecArray | null;
    while ((m = itemRegex.exec(opfXml)) !== null) {
      const idM = m[0].match(/\bid="([^"]+)"/i);
      const hrefM = m[0].match(/\bhref="([^"]+)"/i);
      if (idM && hrefM) {
        manifest.set(idM[1], resolveHref(hrefM[1]));
      }
    }
  }

  const spinePaths: string[] = [];
  if (opfXml) {
    const refRegex = /<itemref\b[^>]*\bidref="([^"]+)"[^>]*>/gi;
    let r: RegExpExecArray | null;
    while ((r = refRegex.exec(opfXml)) !== null) {
      const target = manifest.get(r[1]);
      if (target && !spinePaths.includes(target)) {
        spinePaths.push(target);
      }
    }
  }

  const targets =
    spinePaths.length > 0
      ? spinePaths
      : zip
          .file(/\.(xhtml|html|htm)$/i)
          .map((f) => f.name)
          .filter((name) => !/nav|toc/i.test(name))
          .sort((a, b) => a.localeCompare(b));

  const sections: string[] = [];
  for (const target of targets) {
    const xmlOrHtml = await readText(target);
    if (!xmlOrHtml) continue;
    const withoutTags = xmlOrHtml
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<\/(p|div|h1|h2|h3|h4|li|blockquote|section|article|tr)>/gi, "\n\n")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<[^>]+>/g, " ");
    const cleanText = formatBookText(htmlFragmentToText(withoutTags));
    if (cleanText) {
      sections.push(cleanText);
    }
  }

  return sections.join("\n\n---\n\n").trim();
}

function formatSrtTimestamp(sec: number): string {
  const safe = Math.max(0, sec);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = Math.floor(safe % 60);
  const ms = Math.floor((safe - Math.floor(safe)) * 1000);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

function buildCaptions(text: string, rate: number, fmt: "srt" | "vtt"): string {
  const lines = formatBookText(text)
    .replace(/^#{1,4}\s+/gm, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

  const wps = Math.max(1.5, 2.5 * Math.max(0.5, rate));
  let cursor = 0;
  const cues: string[] = [];

  lines.forEach((line, idx) => {
    const wordCount = line.split(/\s+/).filter(Boolean).length;
    const dur = Math.max(1.8, Math.min(8.5, wordCount / wps));
    const start = cursor;
    const end = cursor + dur;
    cursor = end + 0.25;

    if (fmt === "srt") {
      cues.push(
        `${idx + 1}\n${formatSrtTimestamp(start)} --> ${formatSrtTimestamp(end)}\n${line}`
      );
    } else {
      cues.push(
        `${formatSrtTimestamp(start).replace(",", ".")} --> ${formatSrtTimestamp(end).replace(",", ".")}\n${line}`
      );
    }
  });

  return fmt === "vtt" ? `WEBVTT\n\n${cues.join("\n\n")}\n` : `${cues.join("\n\n")}\n`;
}

function downloadTextFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function BookReaderModal({
  isOpen,
  onClose,
  bookText: rawBookText,
  initialText = "",
  bookTitle = "Untitled Book",
  onBookImported,
  onSendToEditor,
  onSendToScrollEditor,
  narrationRate = 1,
  readerBgColor,
  onChangeReaderBgColor,
  onReaderBgColorChange,
}: BookReaderModalProps) {
  const bookText = rawBookText ?? initialText;
  const [importedBookText, setImportedBookText] = useState<string | null>(null);
  const [importedBookTitle, setImportedBookTitle] = useState<string | null>(null);
  const effectiveBookText = importedBookText ?? bookText;
  const effectiveBookTitle = importedBookTitle ?? bookTitle;
  const handleBgChange = useCallback(
    (color: string) => {
      onChangeReaderBgColor?.(color);
      onReaderBgColorChange?.(color);
    },
    [onChangeReaderBgColor, onReaderBgColorChange]
  );
  const handleSendEditor = useCallback(
    (text: string, title: string) => {
      onSendToEditor?.(text, title);
      onSendToScrollEditor?.(text);
    },
    [onSendToEditor, onSendToScrollEditor]
  );
  const [mode, setMode] = useState<ReaderMode>("pages");
  const [spreadView, setSpreadView] = useState<SpreadView>("single");
  const [pageIndex, setPageIndex] = useState<number>(0);
  const [selectedFileName, setSelectedFileName] = useState<string>("");
  const [importStatus, setImportStatus] = useState<string>("");
  const [importError, setImportError] = useState<string>("");
  const [isImporting, setIsImporting] = useState<boolean>(false);
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [showToc, setShowToc] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [bookmarks, setBookmarks] = useState<number[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopNarration = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      queueMicrotask(() => stopNarration());
    }
  }, [isOpen, stopNarration]);

  const pages = useMemo(() => splitIntoPages(effectiveBookText, spreadView === "double" ? 1550 : 2200), [effectiveBookText, spreadView]);
  const safePageIndex = Math.min(
    Math.max(0, pageIndex),
    Math.max(0, pages.length - 1)
  );
  const activePageText = pages[safePageIndex] ?? "";
  const secondPageText =
    spreadView === "double" && pages[safePageIndex + 1]
      ? pages[safePageIndex + 1]
      : "";

  const tocEntries = useMemo(() => buildTocEntries(pages), [pages]);

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const hits: number[] = [];
    pages.forEach((pg, idx) => {
      if (pg.toLowerCase().includes(q)) hits.push(idx);
    });
    return hits;
  }, [pages, searchQuery]);

  const storageKey = useMemo(() => {
    const slug = (effectiveBookTitle || "book")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .slice(0, 40);
    return `scrollwrite:bookstate:${slug}:${effectiveBookText.length}`;
  }, [effectiveBookTitle, effectiveBookText.length]);

  useEffect(() => {
    if (!effectiveBookText.trim()) return;
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<PersistedBookState>;
      if (typeof parsed.pageIndex === "number") {
        const nextPage = Math.min(Math.max(0, parsed.pageIndex), Math.max(0, pages.length - 1));
        queueMicrotask(() => setPageIndex(nextPage));
      }
      if (parsed.spreadView === "single" || parsed.spreadView === "double") {
        queueMicrotask(() => setSpreadView(parsed.spreadView!));
      }
      if (parsed.mode === "pages" || parsed.mode === "scroll") {
        const nextMode = parsed.mode;
        queueMicrotask(() => setMode(nextMode));
      }
      if (typeof parsed.readerBgColor === "string" && parsed.readerBgColor) {
        handleBgChange(parsed.readerBgColor);
      }
      if (Array.isArray(parsed.bookmarks)) {
        const nextBookmarks = parsed.bookmarks.filter((n): n is number => typeof n === "number");
        queueMicrotask(() => setBookmarks(nextBookmarks));
      }
    } catch {
      // Ignore storage errors
    }
  }, [storageKey, effectiveBookText.length, pages.length, onChangeReaderBgColor]);

  useEffect(() => {
    if (!effectiveBookText.trim()) return;
    try {
      const payload: PersistedBookState = {
        pageIndex: safePageIndex,
        spreadView,
        mode,
        readerBgColor,
        bookmarks,
      };
      window.localStorage.setItem(storageKey, JSON.stringify(payload));
    } catch {
      // Ignore storage errors
    }
  }, [storageKey, effectiveBookText.length, safePageIndex, spreadView, mode, readerBgColor, bookmarks]);

  const handleToggleNarration = () => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setImportError("Browser speech synthesis is not available in this environment.");
      return;
    }
    if (isSpeaking) {
      stopNarration();
      return;
    }
    const textToRead =
      mode === "pages"
        ? [activePageText, spreadView === "double" ? secondPageText : ""]
            .filter(Boolean)
            .join("\n\n")
        : bookText;
    if (!textToRead.trim()) return;

    stopNarration();
    const utterance = new SpeechSynthesisUtterance(
      textToRead.replace(/[#*]+/g, "").slice(0, 6000)
    );
    utterance.rate = narrationRate;
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFileName(file.name);
    setImportError("");
    setImportStatus("Importing book...");
    setIsImporting(true);
    stopNarration();

    try {
      const lower = file.name.toLowerCase();
      let extracted = "";

      if (lower.endsWith(".epub")) {
        extracted = await extractEpubSpineText(file);
      } else if (lower.endsWith(".pdf")) {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
        const arrayBuf = await file.arrayBuffer();
        const bytes = new Uint8Array(arrayBuf);
        const doc = await pdfjs.getDocument({
          data: bytes,
          useSystemFonts: true,
          verbosity: 0,
        }).promise;

        const pageChunks: string[] = [];
        for (let p = 1; p <= doc.numPages; p++) {
          if (p === 1 || p % 5 === 0 || p === doc.numPages) {
            setImportStatus(`Reading PDF page ${p} of ${doc.numPages}...`);
          }
          try {
            const page = await doc.getPage(p);
            const content = await page.getTextContent();
            const lineText = content.items
              .map((item) => ("str" in item ? item.str : ""))
              .join(" ")
              .replace(/\s+/g, " ")
              .trim();
            if (lineText) {
              pageChunks.push(`## Page ${p}\n\n${lineText}`);
            }
          } catch {
            // Skip unreadable page and continue extracting remaining pages
          }
        }

        extracted = formatBookText(pageChunks.join("\n\n"));

        if (extracted.replace(/## Page \d+/g, "").trim().length < 80 && doc.numPages > 0) {
          setImportStatus("No text layer found — running OCR on PDF pages...");
          const { recognize } = await import("tesseract.js");
          const ocrChunks: string[] = [];
          const maxOcrPages = Math.min(doc.numPages, 30);

          for (let p = 1; p <= maxOcrPages; p++) {
            setImportStatus(`OCR scanning page ${p} of ${maxOcrPages}...`);
            const page = await doc.getPage(p);
            const viewport = page.getViewport({ scale: 1.5 });
            const canvas = document.createElement("canvas");
            canvas.width = Math.ceil(viewport.width);
            canvas.height = Math.ceil(viewport.height);
            const ctx = canvas.getContext("2d");
            if (ctx) {
              await page.render({ canvas, canvasContext: ctx, viewport }).promise;
              const { data } = await recognize(canvas, "eng");
              const ocrText = (data?.text || "").replace(/\s+/g, " ").trim();
              if (ocrText) {
                ocrChunks.push(`## Page ${p}\n\n${ocrText}`);
              }
            }
          }

          if (ocrChunks.length > 0) {
            extracted = formatBookText(ocrChunks.join("\n\n"));
          }
        }
      } else {
        const rawText = await file.text();
        extracted = formatBookText(rawText);
      }

      if (!extracted.trim()) {
        throw new Error("No readable text could be extracted from the selected file.");
      }

      setPageIndex(0);
      setImportStatus(`Loaded ${file.name}`);
      const cleanTitle = file.name.replace(/\.[^.]+$/, "");
      setImportedBookText(extracted);
      setImportedBookTitle(cleanTitle);
      onBookImported?.(extracted, cleanTitle);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to import book.";
      setImportError(message);
      setImportStatus("");
    } finally {
      setIsImporting(false);
      e.target.value = "";
    }
  };

  if (!isOpen) return null;

  const computedTextColor = getContrastingTextColor(readerBgColor);
  const stepSize = spreadView === "double" ? 2 : 1;

  return (
    <div className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-slate-950/95 p-4 text-white backdrop-blur-md sm:p-6">
      {/* Top Toolbar */}
      <div className="mx-auto mb-3 flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/15 bg-white/[0.04] px-4 py-3">
        <div className="min-w-0">
          <h2 className="truncate text-sm font-semibold tracking-tight text-white sm:text-base">
            Book Reading Mode
          </h2>
          <p className="truncate text-xs text-white/65">{effectiveBookTitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,.md,.markdown,.epub,.pdf"
            onChange={handleFileChange}
            className="text-xs text-white/80 file:mr-2 file:rounded-lg file:border-0 file:bg-white/10 file:px-2.5 file:py-1 file:text-xs file:font-medium file:text-white hover:file:bg-white/20"
          />
          {selectedFileName && (
            <span className="max-w-[160px] truncate text-xs text-amber-300">
              {selectedFileName}
            </span>
          )}
          <button
            type="button"
            disabled={isImporting}
            onClick={() => fileInputRef.current?.click()}
            className="rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/20 disabled:opacity-50"
          >
            {isImporting ? "Importing..." : "Import Book"}
          </button>

          {/* Reader Mode: Page Turning vs Scroll */}
          <div className="inline-flex rounded-lg border border-white/15 bg-black/30 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setMode("pages")}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                mode === "pages"
                  ? "bg-amber-400 text-slate-950"
                  : "text-white/75 hover:text-white"
              }`}
            >
              Page Turning
            </button>
            <button
              type="button"
              onClick={() => setMode("scroll")}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                mode === "scroll"
                  ? "bg-amber-400 text-slate-950"
                  : "text-white/75 hover:text-white"
              }`}
            >
              Scroll
            </button>
          </div>

          {/* Single Page vs Double Page Spread Toggle */}
          <div
            role="group"
            aria-label="Single or Double Page layout"
            className="inline-flex rounded-lg border border-white/15 bg-black/30 p-0.5 text-xs"
          >
            <button
              type="button"
              onClick={() => {
                stopNarration();
                setSpreadView("single");
              }}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                spreadView === "single"
                  ? "bg-sky-400 text-slate-950"
                  : "text-white/75 hover:text-white"
              }`}
            >
              Single Page
            </button>
            <button
              type="button"
              onClick={() => {
                stopNarration();
                setSpreadView("double");
                setPageIndex((p) => (p % 2 === 0 ? p : Math.max(0, p - 1)));
              }}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                spreadView === "double"
                  ? "bg-sky-400 text-slate-950"
                  : "text-white/75 hover:text-white"
              }`}
            >
              Double Page
            </button>
          </div>

          <label className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-xs text-white/80">
            <span>BG</span>
            <input
              type="color"
              aria-label="Reader background color"
              value={readerBgColor}
              onChange={(e) => handleBgChange(e.target.value)}
              className="h-5 w-7 cursor-pointer rounded border-0 bg-transparent p-0"
            />
          </label>

          {(onSendToEditor || onSendToScrollEditor) && (
            <button
              type="button"
              disabled={!effectiveBookText.trim()}
              onClick={() => {
                stopNarration();
                handleSendEditor(effectiveBookText, effectiveBookTitle);
              }}
              className="rounded-lg border border-emerald-400/40 bg-emerald-500/20 px-3 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/30 disabled:opacity-40"
            >
              Send to Editor
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              stopNarration();
              onClose();
            }}
            className="rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/20"
          >
            Close
          </button>
        </div>
      </div>

      {/* Secondary Studio Bar: TOC, Bookmarks, Search, Dark/Parchment/Light Themes, SRT/VTT & Paging */}
      <div className="mx-auto mb-3 flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleToggleNarration}
            className="rounded-lg border border-white/15 bg-white/10 px-2.5 py-1 font-medium text-white hover:bg-white/15"
          >
            {isSpeaking ? "Stop Narration" : "Narrate"}
          </button>
          <span className="text-white/60">Speed: {narrationRate.toFixed(1)}x</span>

          <button
            type="button"
            onClick={() => setShowToc((v) => !v)}
            className="rounded-lg border border-white/15 bg-white/10 px-2.5 py-1 font-medium text-white hover:bg-white/15"
          >
            {showToc ? "Hide Contents" : `Contents (${tocEntries.length})`}
          </button>

          <button
            type="button"
            onClick={() =>
              setBookmarks((prev) =>
                prev.includes(safePageIndex)
                  ? prev.filter((p) => p !== safePageIndex)
                  : [...prev, safePageIndex].sort((a, b) => a - b)
              )
            }
            className={`rounded-lg border px-2.5 py-1 font-medium transition ${
              bookmarks.includes(safePageIndex)
                ? "border-amber-300/60 bg-amber-400/20 text-amber-200"
                : "border-white/15 bg-white/5 text-white/80 hover:bg-white/10"
            }`}
          >
            {bookmarks.includes(safePageIndex) ? "Bookmarked" : "Bookmark"}
          </button>

          {bookmarks.length > 0 && (
            <select
              aria-label="Jump to saved bookmark"
              value={bookmarks.includes(safePageIndex) ? safePageIndex : ""}
              onChange={(e) => {
                const idx = Number(e.target.value);
                if (!Number.isNaN(idx)) {
                  stopNarration();
                  setPageIndex(idx);
                }
              }}
              className="rounded-lg border border-white/15 bg-slate-900 px-2 py-1 text-xs text-white"
            >
              <option value="" disabled>
                Saved ({bookmarks.length})
              </option>
              {bookmarks.map((b) => (
                <option key={b} value={b}>
                  Page {b + 1}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => {
              const q = e.target.value;
              setSearchQuery(q);
              const needle = q.trim().toLowerCase();
              if (needle) {
                const matchIdx = pages.findIndex((pg) => pg.toLowerCase().includes(needle));
                if (matchIdx >= 0) {
                  stopNarration();
                  setPageIndex(matchIdx);
                }
              }
            }}
            placeholder="Search book..."
            className="w-36 rounded-lg border border-white/15 bg-black/30 px-2.5 py-1 text-xs text-white placeholder:text-white/40 focus:border-amber-400/60 focus:outline-none sm:w-44"
          />
          {searchQuery.trim() && (
            <span className="text-[11px] text-amber-300">
              {searchMatches.length} {searchMatches.length === 1 ? "page" : "pages"}
            </span>
          )}

          {/* Theme Presets synced to readerBgColor & auto ink contrast */}
          <div className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-black/25 p-0.5">
            <button
              type="button"
              onClick={() => handleBgChange("#141210")}
              className="rounded-md px-2 py-0.5 text-[11px] text-white/85 hover:bg-white/10"
            >
              Dark
            </button>
            <button
              type="button"
              onClick={() => handleBgChange("#f4efe6")}
              className="rounded-md px-2 py-0.5 text-[11px] text-amber-200 hover:bg-white/10"
            >
              Parchment
            </button>
            <button
              type="button"
              onClick={() => handleBgChange("#ffffff")}
              className="rounded-md px-2 py-0.5 text-[11px] text-sky-200 hover:bg-white/10"
            >
              Light
            </button>
          </div>

          <button
            type="button"
            disabled={!activePageText.trim()}
            onClick={() =>
              downloadTextFile(
                `${bookTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "book"}-p${safePageIndex + 1}.srt`,
                buildCaptions(activePageText, narrationRate, "srt"),
                "application/x-subrip;charset=utf-8"
              )
            }
            className="rounded-lg border border-white/15 bg-white/5 px-2 py-1 text-[11px] font-medium text-white/85 hover:bg-white/15 disabled:opacity-40"
          >
            .SRT
          </button>
          <button
            type="button"
            disabled={!activePageText.trim()}
            onClick={() =>
              downloadTextFile(
                `${bookTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "book"}-p${safePageIndex + 1}.vtt`,
                buildCaptions(activePageText, narrationRate, "vtt"),
                "text/vtt;charset=utf-8"
              )
            }
            className="rounded-lg border border-white/15 bg-white/5 px-2 py-1 text-[11px] font-medium text-white/85 hover:bg-white/15 disabled:opacity-40"
          >
            .VTT
          </button>

          {mode === "pages" && pages.length > 0 && (
            <div className="ml-1 flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePageIndex <= 0}
                onClick={() => {
                  stopNarration();
                  setPageIndex((p) => Math.max(0, p - stepSize));
                }}
                className="rounded-lg border border-white/15 bg-white/10 px-2.5 py-1 font-medium text-white hover:bg-white/20 disabled:opacity-40"
              >
                Prev Page
              </button>
              <span className="px-1.5 text-white/80">
                {spreadView === "double" && safePageIndex + 1 < pages.length
                  ? `Pages ${safePageIndex + 1}-${safePageIndex + 2} / ${pages.length}`
                  : `Page ${safePageIndex + 1} / ${pages.length}`}
              </span>
              <button
                type="button"
                disabled={safePageIndex >= pages.length - 1}
                onClick={() => {
                  stopNarration();
                  setPageIndex((p) => Math.min(pages.length - 1, p + stepSize));
                }}
                className="rounded-lg border border-white/15 bg-white/10 px-2.5 py-1 font-medium text-white hover:bg-white/20 disabled:opacity-40"
              >
                Next Page
              </button>
            </div>
          )}
        </div>
      </div>

      {importStatus && !importError && (
        <div className="mx-auto mb-3 w-full max-w-6xl rounded-lg border border-emerald-500/30 bg-emerald-950/40 px-3 py-1.5 text-xs text-emerald-200">
          {importStatus}
        </div>
      )}

      {importError && (
        <div className="mx-auto mb-3 w-full max-w-6xl rounded-lg border border-rose-500/40 bg-rose-950/50 px-3 py-2 text-xs text-rose-200">
          {importError}
        </div>
      )}

      {showToc && (
        <div className="mx-auto mb-3 max-h-44 w-full max-w-6xl overflow-y-auto rounded-xl border border-white/15 bg-black/45 p-3 text-xs">
          <div className="mb-2 flex items-center justify-between font-semibold uppercase tracking-wider text-white/60">
            <span>Table of Contents</span>
            <span>{tocEntries.length} sections</span>
          </div>
          {tocEntries.length === 0 ? (
            <p className="text-white/60">No chapter headings or TOC lines detected.</p>
          ) : (
            <ul className="space-y-1">
              {tocEntries.map((entry) => (
                <li key={entry.id}>
                  <button
                    type="button"
                    onClick={() => {
                      stopNarration();
                      setPageIndex(entry.pageIndex);
                      setShowToc(false);
                    }}
                    className="flex w-full items-center justify-between rounded-lg px-2 py-1 text-left text-white/90 hover:bg-white/10"
                  >
                    <span className="truncate pr-3 font-serif">{entry.title}</span>
                    <span className="min-w-0 text-[11px] text-amber-300">
                      {entry.pageLabel || `Page ${entry.pageIndex + 1}`}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Hardset 9in x 6in Physical Reading Stage */}
      <div className="flex w-full justify-center overflow-x-auto py-3">
        <div
          className={spreadView === "double" ? "grid w-full max-w-6xl grid-cols-1 gap-4 md:grid-cols-2" : "mx-auto grid w-full max-w-4xl grid-cols-1"}
        >
          <div
            data-reader-aspect="9x6"
            style={{
              backgroundColor: readerBgColor,
              color: computedTextColor,
              overflowWrap: "anywhere",
              boxSizing: "border-box",
            }}
            className="flex min-h-[75vh] w-full min-w-0 flex-col justify-between rounded-xl border border-black/15 p-6 shadow-2xl ring-1 ring-white/15 sm:p-8"
          >
            <div className="mb-3 flex items-center justify-between border-b border-current/15 pb-2 text-[11px] uppercase tracking-widest opacity-65">
              <span className="truncate pr-4">{effectiveBookTitle}</span>
              <span className="min-w-0">Page {safePageIndex + 1}</span>
            </div>

            {!effectiveBookText.trim() ? (
              <div className="flex h-full min-h-[260px] flex-col items-center justify-center gap-3 text-center opacity-80">
                <p className="text-sm font-medium">No book loaded yet.</p>
                <p className="max-w-md text-xs">
                  Click <strong>Import Book</strong> above to load a{" "}
                  <strong>.txt</strong>, <strong>.md</strong>, text-based{" "}
                  <strong>.pdf</strong>, or <strong>.epub</strong> file.
                </p>
              </div>
            ) : mode === "pages" ? (
              <div className="flex flex-1 flex-col justify-between font-serif text-[15px] leading-7">
                {renderFormattedBookBlocks(activePageText, `page-${safePageIndex}`)}
              </div>
            ) : (
              <div className="flex flex-1 flex-col justify-between font-serif text-[15px] leading-7">
                {renderFormattedBookBlocks(bookText, "scroll-book")}
              </div>
            )}
          </div>

          {spreadView === "double" && mode === "pages" && pages.length > 1 && (
            <div
              data-reader-aspect="9x6"
              style={{
                backgroundColor: readerBgColor,
                color: computedTextColor,
                overflowWrap: "anywhere",
                boxSizing: "border-box",
              }}
              className="flex min-h-[75vh] w-full min-w-0 flex-col justify-between rounded-xl border border-black/15 p-6 shadow-2xl ring-1 ring-white/15 sm:p-8"
            >
              <div className="mb-3 flex items-center justify-between border-b border-current/15 pb-2 text-[11px] uppercase tracking-widest opacity-65">
                <span className="truncate pr-4">{effectiveBookTitle}</span>
                <span className="min-w-0">Page {safePageIndex + 2}</span>
              </div>

              <div className="flex flex-1 flex-col justify-between font-serif text-[15px] leading-7">
                {renderFormattedBookBlocks(secondPageText || "End of book reached.", `page-${safePageIndex + 1}`)}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
