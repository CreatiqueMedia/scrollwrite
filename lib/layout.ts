export type TextAlignKey = 'left' | 'center' | 'right' | 'justified';
export type FontPresetKey = 'serif' | 'sans' | 'mono';
export type GuidePositionKey = 'top' | 'middle' | 'bottom' | 'one-third';

export type InlineTextRun = {
  text: string;
  font: string;
  bold: boolean;
  italic: boolean;
  color: string;
};

export type TextBlock = {
  text: string;
  font: string;
  size: number;
  lineHeight: number;
  x: number;
  y: number;
  color: string;
  align: CanvasTextAlign;
  runs?: InlineTextRun[];
};

export type ScrollLayout = {
  blocks: TextBlock[];
  totalHeight: number;
  contentWidth: number;
};

export type MeasureContext = {
  font: string;
  measureText: (text: string) => { width: number };
};

export type LayoutOptions = {
  fontPreset?: FontPresetKey;
  baseFontSize?: number;
  textAlign?: TextAlignKey;
  textColor?: string;
  bgColor?: string;
  autoCapitalize?: boolean;
};

type StyledToken = {
  text: string;
  font: string;
  bold: boolean;
  italic: boolean;
  color: string;
  width: number;
};

function isLightHex(hex: string): boolean {
  const clean = hex.replace('#', '').trim();
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if ([r, g, b].some((n) => Number.isNaN(n))) return false;
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6;
}

function fontFamilyForPreset(preset: FontPresetKey): string {
  switch (preset) {
    case 'sans':
      return 'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    case 'mono':
      return 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace';
    case 'serif':
    default:
      return 'Georgia, "Times New Roman", serif';
  }
}

export function computeReadableFontSize(
  width: number,
  height: number,
  markdown: string
): number {
  const minDim = Math.max(240, Math.min(width, height));
  const charCount = markdown.trim().length;
  const base = Math.round(minDim * 0.036);
  if (charCount > 4500) return Math.max(24, base - 4);
  if (charCount > 2200) return Math.max(26, base - 2);
  return Math.max(26, Math.min(54, base));
}

function hasExplicitMarkdown(text: string): boolean {
  return /(^|\n)\s*#{1,6}\s+|\*\*[^*\n]+\*\*|\*[^*\n]+\*/.test(text);
}

function capitalizeSentences(text: string): string {
  return text.replace(/(^\s*|[.!?]\s+)([a-z])/g, (_, prefix: string, ch: string) => {
    return `${prefix}${ch.toUpperCase()}`;
  });
}

function detectPlainTextHeading(
  line: string,
  index: number,
  totalLines: number,
  nextLine?: string
): number | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 140) return null;
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;

  const endsWithTerminalPunct = /[.!?]$/.test(trimmed);
  const endsWithColon = /:$/.test(trimmed);
  const isAllCaps =
    trimmed.length >= 3 &&
    /[A-Z]/.test(trimmed) &&
    trimmed === trimmed.toUpperCase();

  const nextTrimmed = nextLine ? nextLine.trim() : '';
  const nextWords = nextTrimmed ? nextTrimmed.split(/\s+/).filter(Boolean).length : 0;
  const nextIsSentence = /[.!?]$/.test(nextTrimmed) || nextWords >= 7;

  if (index === 0 && !endsWithTerminalPunct && words.length <= 18) {
    return totalLines === 1 && words.length > 10 ? 1.45 : 1.75;
  }
  if (isAllCaps && !endsWithTerminalPunct && words.length <= 10) {
    return index === 0 ? 1.75 : words.length <= 4 ? 1.45 : 1.25;
  }
  if (endsWithColon && words.length <= 12) {
    return words.length <= 4 ? 1.45 : 1.25;
  }
  if (!endsWithTerminalPunct && words.length <= 9 && nextIsSentence) {
    return words.length <= 3 ? 1.45 : words.length <= 6 ? 1.25 : 1.15;
  }
  if (!endsWithTerminalPunct && words.length <= 6 && nextWords >= 3) {
    return 1.25;
  }
  return null;
}

function splitLongToken(
  ctx: MeasureContext,
  token: string,
  maxWidth: number
): string[] {
  if (ctx.measureText(token).width <= maxWidth) {
    return [token];
  }
  const parts: string[] = [];
  let current = '';
  for (const ch of token) {
    const next = `${current}${ch}`;
    if (ctx.measureText(next).width > maxWidth && current) {
      parts.push(current);
      current = ch;
    } else {
      current = next;
    }
  }
  if (current) parts.push(current);
  return parts;
}

function mergeRunsOnLine(runs: InlineTextRun[]): InlineTextRun[] {
  const merged: InlineTextRun[] = [];
  for (const r of runs) {
    if (!r.text) continue;
    const prev = merged[merged.length - 1];
    if (
      prev &&
      prev.font === r.font &&
      prev.bold === r.bold &&
      prev.italic === r.italic &&
      prev.color === r.color
    ) {
      prev.text += r.text;
    } else {
      merged.push({ ...r });
    }
  }
  return merged;
}

function wrapStyledTokens(
  ctx: MeasureContext,
  tokens: StyledToken[],
  maxWidth: number
): Array<{ text: string; runs: InlineTextRun[] }> {
  const limit = Math.max(120, maxWidth);
  const lines: Array<{ text: string; runs: InlineTextRun[] }> = [];
  let currentRuns: InlineTextRun[] = [];
  let currentWidth = 0;

  const measureRuns = (runs: InlineTextRun[]): number => {
    let total = 0;
    for (const r of runs) {
      if (!r.text) continue;
      ctx.font = r.font;
      total += ctx.measureText(r.text).width;
    }
    return total;
  };

  const pushLine = () => {
    const trimmedRuns = mergeRunsOnLine(currentRuns);
    while (trimmedRuns.length > 0 && /^\s+$/.test(trimmedRuns[0].text)) {
      trimmedRuns.shift();
    }
    while (trimmedRuns.length > 0 && /^\s+$/.test(trimmedRuns[trimmedRuns.length - 1].text)) {
      trimmedRuns.pop();
    }
    if (trimmedRuns.length > 0) {
      trimmedRuns[0].text = trimmedRuns[0].text.replace(/^ +/, '');
      const last = trimmedRuns[trimmedRuns.length - 1];
      if (last) {
        last.text = last.text.replace(/ +$/, '');
      }
      const nonEmpty = trimmedRuns.filter((r) => r.text.length > 0);
      if (nonEmpty.length > 0) {
        lines.push({
          text: nonEmpty.map((r) => r.text).join(''),
          runs: nonEmpty,
        });
      }
    }
    currentRuns = [];
    currentWidth = 0;
  };

  for (let idx = 0; idx < tokens.length; idx++) {
    const tok = tokens[idx];
    const isSpace = /^\s+$/.test(tok.text);

    if (isSpace) {
      if (currentRuns.length === 0) continue;
      const nextWordTok = tokens.slice(idx + 1).find((t) => !/^\s+$/.test(t.text));
      if (nextWordTok) {
        ctx.font = tok.font;
        const spaceW = ctx.measureText(' ').width;
        ctx.font = nextWordTok.font;
        const firstChar = splitLongToken(ctx, nextWordTok.text, limit)[0] ?? nextWordTok.text;
        const nextW = ctx.measureText(firstChar).width;
        if (currentWidth + spaceW + nextW > limit) {
          pushLine();
          continue;
        }
      }
      ctx.font = tok.font;
      ctx.measureText(' ');
      currentRuns.push({
        text: ' ',
        font: tok.font,
        bold: tok.bold,
        italic: tok.italic,
        color: tok.color,
      });
      currentWidth = measureRuns(currentRuns);
      continue;
    }

    const pieces = splitLongToken(ctx, tok.text, limit);
    for (const piece of pieces) {
      ctx.font = tok.font;
      const candidateRuns = [
        ...currentRuns,
        {
          text: piece,
          font: tok.font,
          bold: tok.bold,
          italic: tok.italic,
          color: tok.color,
        },
      ];
      const candidateWidth = measureRuns(candidateRuns);
      if (candidateWidth > limit && currentRuns.length > 0) {
        pushLine();
      }
      currentRuns.push({
        text: piece,
        font: tok.font,
        bold: tok.bold,
        italic: tok.italic,
        color: tok.color,
      });
      currentWidth = measureRuns(currentRuns);
    }
  }

  pushLine();
  return lines;
}

export function layoutScrollText(
  markdown: string,
  ctx: MeasureContext,
  width: number,
  padding: number,
  options: LayoutOptions = {}
): ScrollLayout {
  const fontPreset = options.fontPreset ?? 'serif';
  const viewportHeight = width > 1200 ? 1080 : 1920;
  const autoSize = computeReadableFontSize(
    width,
    viewportHeight,
    markdown
  );
  const baseSize = Math.max(
    24,
    Math.min(200, options.baseFontSize ?? autoSize)
  );
  const textAlign = options.textAlign ?? 'left';
  const bgColor = options.bgColor ?? '#0b0b0f';
  const autoCapitalize = options.autoCapitalize ?? false;
  const defaultColor =
    options.textColor && options.textColor.trim().length > 0
      ? options.textColor
      : isLightHex(bgColor)
      ? '#0f172a'
      : '#f8fafc';

  const family = fontFamilyForPreset(fontPreset);
  const safePadding = Math.max(24, Math.min(padding, Math.floor(width * 0.35)));
  const contentWidth = Math.max(240, width - safePadding * 2);

  const canvasAlign: CanvasTextAlign =
    textAlign === 'center' ? 'center' : textAlign === 'right' ? 'right' : 'left';
  const anchorX =
    textAlign === 'center'
      ? width / 2
      : textAlign === 'right'
      ? width - safePadding
      : safePadding;

  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const usesMarkdown = hasExplicitMarkdown(markdown);
  const blocks: TextBlock[] = [];
  let y = 0;

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();

    if (!trimmed) {
      y += Math.round(baseSize * 0.65);
      continue;
    }

    let size = baseSize;
    let baseWeight = '400';
    const baseStyle = 'normal';
    let content = trimmed;

    const hMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (hMatch) {
      const level = hMatch[1].length;
      content = hMatch[2].trim();
      baseWeight = '700';
      if (level === 1) size = Math.round(baseSize * 1.75);
      else if (level === 2) size = Math.round(baseSize * 1.45);
      else if (level === 3) size = Math.round(baseSize * 1.25);
      else size = Math.round(baseSize * 1.15);
    } else if (!usesMarkdown) {
      const nextNonEmpty = lines.slice(i + 1).find((l) => l.trim().length > 0);
      const detected = detectPlainTextHeading(trimmed, i, lines.length, nextNonEmpty);
      if (detected) {
        baseWeight = '700';
        size = Math.round(baseSize * detected);
      }
    }

    const segments = content.split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g).filter(Boolean);
    const lineHeight = Math.round(size * 1.42);
    const tokens: StyledToken[] = [];

    for (const seg of segments) {
      let segWeight = baseWeight;
      let segStyle = baseStyle;
      let cleanText = seg;

      if (/^\*\*[^*\n]+\*\*$/.test(seg)) {
        segWeight = '700';
        cleanText = seg.slice(2, -2);
      } else if (/^\*[^*\n]+\*$/.test(seg)) {
        segStyle = 'italic';
        cleanText = seg.slice(1, -1);
      }

      if (autoCapitalize) {
        cleanText = capitalizeSentences(cleanText);
      }

      if (!cleanText) continue;

      const font = `${segStyle} ${segWeight} ${size}px ${family}`;
      ctx.font = font;
      const isBold = segWeight === '700' || segWeight === 'bold';
      const isItalic = segStyle === 'italic';

      const parts = cleanText.split(/(\s+)/).filter(Boolean);
      for (const part of parts) {
        tokens.push({
          text: part,
          font,
          bold: isBold,
          italic: isItalic,
          color: defaultColor,
          width: ctx.measureText(part).width,
        });
      }
    }

    const wrappedLines = wrapStyledTokens(ctx, tokens, contentWidth);
    const baseFont = `${baseStyle} ${baseWeight} ${size}px ${family}`;

    for (const line of wrappedLines) {
      blocks.push({
        text: line.text,
        font: baseFont,
        size,
        lineHeight,
        x: anchorX,
        y,
        color: defaultColor,
        align: canvasAlign,
        runs: line.runs,
      });
      y += lineHeight;
    }

    y += Math.round(size * 0.35);
  }

  return {
    blocks,
    totalHeight: Math.max(y, viewportHeight),
    contentWidth,
  };
}
