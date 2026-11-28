export type FontPresetKey = 'serif' | 'sans' | 'mono';
export type TextAlignKey = 'left' | 'center' | 'right' | 'justified';
export type GuidePositionKey = 'top' | 'one-third' | 'middle';

export type LayoutOptions = {
  fontPreset?: FontPresetKey;
  baseFontSize?: number;
  textAlign?: TextAlignKey;
  textColor?: string;
  bgColor?: string;
  autoCapitalize?: boolean;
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

export function computeReadableFontSize(
  width: number,
  height: number,
  markdown = ''
): number {
  const safeW = Math.max(320, width || 1080);
  const safeH = Math.max(320, height || 1920);
  const minDim = Math.min(safeW, safeH);
  const scale = minDim / 1080;

  const trimmed = markdown.trim();
  if (!trimmed) {
    return Math.max(48, Math.min(160, Math.round(96 * scale)));
  }

  const words = trimmed.split(/\s+/).filter(Boolean).length;
  let basePx = 112;
  if (words <= 25) basePx = 136;
  else if (words <= 80) basePx = 112;
  else if (words <= 250) basePx = 92;
  else if (words <= 700) basePx = 76;
  else basePx = 68;

  return Math.max(52, Math.min(160, Math.round(basePx * scale)));
}

function fontFamilyForPreset(preset: FontPresetKey): string {
  switch (preset) {
    case 'sans':
      return 'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    case 'mono':
      return 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
    case 'serif':
    default:
      return 'ui-serif, Georgia, Cambria, "Times New Roman", Times, serif';
  }
}

function isLightHex(hex: string): boolean {
  const cleaned = hex.replace('#', '').trim();
  if (cleaned.length !== 6) return false;
  const r = parseInt(cleaned.slice(0, 2), 16);
  const g = parseInt(cleaned.slice(2, 4), 16);
  const b = parseInt(cleaned.slice(4, 6), 16);
  if ([r, g, b].some(Number.isNaN)) return false;
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 140;
}

function capitalizeSentences(input: string): string {
  return input.replace(/(^\s*[a-z]|[.!?]\s+[a-z])/g, (match) =>
    match.toUpperCase()
  );
}

function hasExplicitMarkdown(text: string): boolean {
  return /(^|\n)\s*#{1,6}\s+|\*\*[^*\n]+\*\*|\*[^*\n]+\*/.test(text);
}

function detectPlainTextHeading(
  line: string,
  index: number,
  totalLines: number,
  nextLine?: string
): 'h1' | 'h2' | 'h3' | 'h4' | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 160) return null;

  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;

  const endsWithTerminal = /[.!?]$/.test(trimmed);
  const endsWithColon = /:$/.test(trimmed);
  const isAllCaps =
    trimmed.length >= 3 &&
    /[A-Z]/.test(trimmed) &&
    trimmed === trimmed.toUpperCase();

  const nextTrimmed = (nextLine ?? '').trim();
  const nextWords = nextTrimmed ? nextTrimmed.split(/\s+/).filter(Boolean).length : 0;
  const nextLooksLikeBody = /[.!?]$/.test(nextTrimmed) || nextWords >= 7;

  if (index === 0 && !endsWithTerminal && words.length <= 22) {
    return totalLines === 1 && words.length > 12 ? 'h2' : 'h1';
  }
  if (isAllCaps && !endsWithTerminal && words.length <= 10) {
    return index === 0 ? 'h1' : words.length <= 4 ? 'h2' : 'h3';
  }
  if (endsWithColon && words.length <= 12) {
    return words.length <= 4 ? 'h2' : 'h3';
  }
  if (!endsWithTerminal && words.length <= 9 && nextLooksLikeBody) {
    return words.length <= 3 ? 'h2' : words.length <= 6 ? 'h3' : 'h4';
  }
  if (!endsWithTerminal && words.length <= 6 && nextWords >= 3) {
    return 'h3';
  }
  return null;
}

function fitHeadingSizeToWidth(
  ctx: MeasureContext,
  text: string,
  desiredSize: number,
  style: string,
  weight: string,
  family: string,
  maxWidth: number
): number {
  let sz = desiredSize;
  const minSz = 20;
  const words = text.trim().split(/\s+/).filter(Boolean);
  const safeLimit = Math.max(120, maxWidth);

  while (sz > minSz) {
    ctx.font = `${style} ${weight} ${sz}px ${family}`;
    const widestWord = words.reduce(
      (maxW, w) => Math.max(maxW, ctx.measureText(w).width),
      0
    );
    if (widestWord <= safeLimit) {
      break;
    }
    sz -= 2;
  }

  return sz;
}

function wrapLine(
  ctx: MeasureContext,
  text: string,
  maxWidth: number
): string[] {
  const safeMaxWidth = Math.max(120, maxWidth);
  const rawTokens = text.trim().split(/\s+/).filter(Boolean);
  if (rawTokens.length === 0) return [];

  const tokens: string[] = [];
  for (const raw of rawTokens) {
    if (ctx.measureText(raw).width <= safeMaxWidth) {
      tokens.push(raw);
      continue;
    }
    let chunk = "";
    for (const ch of Array.from(raw)) {
      const next = chunk + ch;
      if (chunk && ctx.measureText(next).width > safeMaxWidth) {
        tokens.push(chunk);
        chunk = ch;
      } else {
        chunk = next;
      }
    }
    if (chunk) tokens.push(chunk);
  }

  const lines: string[] = [];
  let currentLine = "";

  for (const token of tokens) {
    const candidate = currentLine ? `${currentLine} ${token}` : token;
    if (ctx.measureText(candidate).width <= safeMaxWidth || !currentLine) {
      currentLine = candidate;
    } else {
      lines.push(currentLine);
      currentLine = token;
    }
  }

  if (currentLine) {
    lines.push(currentLine);
  }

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
  const autoSize = computeReadableFontSize(
    width,
    width > 1200 ? 1080 : 1920,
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
    let baseStyle = 'normal';
    let content = trimmed;

    const hMatch = trimmed.match(/^(#{1,6})\s+(.*)$/);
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
        if (detected === 'h1') size = Math.round(baseSize * 1.75);
        else if (detected === 'h2') size = Math.round(baseSize * 1.45);
        else if (detected === 'h3') size = Math.round(baseSize * 1.25);
        else size = Math.round(baseSize * 1.15);
      }
    }

      const segments = content.split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g).filter(Boolean);
  if (size > baseSize) {
    size = fitHeadingSizeToWidth(ctx, content, size, baseStyle, baseWeight, family, contentWidth);
  }
  const lineHeight = Math.round(size * 1.42);
  const rightEdge = width - safePadding;
  let cursorX = anchorX;
  let maxLineY = y;

  for (let segIdx = 0; segIdx < segments.length; segIdx++) {
    const seg = segments[segIdx];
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

    if (
      canvasAlign === 'left' &&
      segments.length > 1 &&
      segIdx > 0 &&
      !/^\*{2}[^*\n]+\*{2}$|^\*[^*\n]+\*$/.test(seg) &&
      !/^\s/.test(cleanText)
    ) {
      cleanText = ' ' + cleanText;
    }

    if (autoCapitalize) {
      cleanText = capitalizeSentences(cleanText);
    }

    if (!cleanText.trim()) continue;

    const font = `${segStyle} ${segWeight} ${size}px ${family}`;
    ctx.font = font;

    const isLeftInline = canvasAlign === 'left' && segments.length > 1;
    const spaceLeft = rightEdge - cursorX;

    if (isLeftInline && segIdx > 0 && spaceLeft < Math.max(36, size * 0.8)) {
      y += lineHeight;
      cursorX = anchorX;
    }

    const minInlineWidth = Math.max(180, Math.round(contentWidth * 0.45));
    const availableInlineWidth = rightEdge - cursorX;
    const canStayInline = isLeftInline && segIdx > 0 && availableInlineWidth >= minInlineWidth;
    if (isLeftInline && segIdx > 0 && !canStayInline) {
      y += lineHeight;
      cursorX = anchorX;
    }
    const firstWidth =
      isLeftInline && segIdx > 0 && rightEdge - cursorX >= Math.max(220, contentWidth * 0.55)
        ? Math.min(contentWidth, rightEdge - cursorX)
        : contentWidth;

    let wrapped = wrapLine(ctx, cleanText, firstWidth);
    if (wrapped.length === 0) continue;

    if (isLeftInline && segIdx > 0 && wrapped.length > 1) {
      const firstFits = ctx.measureText(wrapped[0]).width <= Math.max(0, rightEdge - cursorX);
      if (!firstFits) {
        y += lineHeight;
        cursorX = anchorX;
        wrapped = wrapLine(ctx, cleanText.trimStart(), contentWidth);
      }
    }

    for (let lineIdx = 0; lineIdx < wrapped.length; lineIdx++) {
      const wLine = wrapped[lineIdx];
      const drawX =
        isLeftInline && lineIdx === 0 && segIdx > 0
          ? Math.max(anchorX, Math.min(cursorX, rightEdge - 1))
          : anchorX;

      blocks.push({
        text: wLine,
        font,
        size,
        lineHeight,
        x: drawX,
        y,
        color: defaultColor,
        align: canvasAlign,
      });

      if (y > maxLineY) {
        maxLineY = y;
      }

      if (lineIdx < wrapped.length - 1) {
        y += lineHeight;
        cursorX = anchorX;
      } else if (isLeftInline) {
        const nextCursor = drawX + ctx.measureText(wLine).width;
        if (nextCursor >= rightEdge - 4) {
          y += lineHeight;
          cursorX = anchorX;
        } else {
          cursorX = nextCursor;
        }
      }
    }
  }

  y = Math.max(y, maxLineY) + lineHeight + Math.round(baseSize * 0.35);
}

  return {
    blocks,
    totalHeight: Math.max(y, baseSize * 2),
    contentWidth,
  };
}
