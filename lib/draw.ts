import type { GuidePositionKey, ScrollLayout } from './layout';

export type DrawScrollOptions = {
  fadeSize?: number;
  fadeEnabled?: boolean;
  mirrorHorizontal?: boolean;
  mirrorVertical?: boolean;
  guideEnabled?: boolean;
  guidePosition?: GuidePositionKey;
};

export function drawScroll(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  layout: ScrollLayout,
  progress: number,
  width: number,
  height: number,
  bgColor: string,
  options: DrawScrollOptions = {}
): void {
  const p = Math.max(0, Math.min(1, progress));
  const fadeEnabled = options.fadeEnabled ?? true;
  const fadeSize = fadeEnabled ? Math.max(0, options.fadeSize ?? 72) : 0;
  const mirrorX = options.mirrorHorizontal ? -1 : 1;
  const mirrorY = options.mirrorVertical ? -1 : 1;

  ctx.save();
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  if (options.mirrorHorizontal || options.mirrorVertical) {
    ctx.translate(
      options.mirrorHorizontal ? width : 0,
      options.mirrorVertical ? height : 0
    );
    ctx.scale(mirrorX, mirrorY);
  }

  const travelDistance = height + layout.totalHeight;
  const scrollOffset = height - p * travelDistance;

  ctx.textBaseline = 'top';
  ctx.beginPath();
  ctx.rect(0, 0, width, height);
  ctx.clip();

  for (const block of layout.blocks) {
    const drawY = block.y + scrollOffset;
    if (drawY + block.lineHeight < -60 || drawY > height + 60) {
      continue;
    }
    ctx.font = block.font;
    ctx.fillStyle = block.color;
    ctx.textAlign = block.align;
    const blockRuns = (block as { runs?: Array<{ text: string; font: string; bold: boolean; italic: boolean; color: string }> }).runs;
          if (Array.isArray(blockRuns) && blockRuns.length > 0 && block.align === 'left') {
        ctx.textAlign = 'left';
        let runX = block.x;
        for (const r of blockRuns) {
          ctx.font = r.font;
          ctx.fillStyle = r.color || block.color;
          ctx.fillText(r.text, runX, drawY);
          runX += ctx.measureText(r.text).width;
        }
      } else {
        ctx.fillText(block.text, block.x, drawY);
      }
  }

  if (fadeSize > 0) {
    const topGrad = ctx.createLinearGradient(0, 0, 0, fadeSize);
    topGrad.addColorStop(0, bgColor);
    topGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, width, fadeSize);

    const botGrad = ctx.createLinearGradient(0, height - fadeSize, 0, height);
    botGrad.addColorStop(0, 'rgba(0,0,0,0)');
    botGrad.addColorStop(1, bgColor);
    ctx.fillStyle = botGrad;
    ctx.fillRect(0, height - fadeSize, width, fadeSize);
  }

  ctx.restore();

  if (options.guideEnabled) {
    const guideRatio =
      options.guidePosition === 'top'
        ? 0.22
        : options.guidePosition === 'middle'
        ? 0.5
        : 0.36;
    const guideY = Math.round(height * guideRatio);
    const bandHeight = Math.max(44, Math.round(height * 0.045));

    ctx.fillStyle = 'rgba(125, 211, 252, 0.08)';
    ctx.fillRect(0, guideY - bandHeight / 2, width, bandHeight);

    ctx.strokeStyle = 'rgba(125, 211, 252, 0.45)';
    ctx.lineWidth = Math.max(2, Math.round(width * 0.002));
    ctx.beginPath();
    ctx.moveTo(0, guideY - bandHeight / 2);
    ctx.lineTo(width, guideY - bandHeight / 2);
    ctx.moveTo(0, guideY + bandHeight / 2);
    ctx.lineTo(width, guideY + bandHeight / 2);
    ctx.stroke();
  }

  ctx.restore();
}
