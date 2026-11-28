import {
  layoutScrollText,
  type FontPresetKey,
  type TextAlignKey,
} from '@/lib/layout';
import { bitrateMbpsForPreset } from '@/lib/hardwareProfile';
import type { CompressionPreset, ExportFormat } from '@/lib/export';

export interface SegmentationInput {
  markdown: string;
  width: number;
  height: number;
  fps: number;
  scrollSpeedPxPerSec: number;
  durationSec: number;
  padding: number;
  fontPreset: FontPresetKey;
  baseFontSize: number;
  textAlign: TextAlignKey;
  textColor: string;
  autoCapitalize: boolean;
  fadeSize?: number;
  keyFrameIntervalSec: number;
  exportFormat: ExportFormat;
  compressionPreset: CompressionPreset;
  desiredSegments: number;
  paceMode: 'duration' | 'speed';
}

export interface ComputedSegment {
  index: number;
  startSec: number;
  endSec: number;
  durationSec: number;
  startScrollPx: number;
  endScrollPx: number;
  scrollDistancePx: number;
  frameCount: number;
  estimatedSizeMb: number;
  keyframeAlignedSec: number;
  previewExcerpt: string;
}

export interface SegmentationPlan {
  layoutHeightPx: number;
  scrollDistancePx: number;
  totalDurationSec: number;
  effectiveSpeedPxPerSec: number;
  totalFrames: number;
  totalEstimatedMb: number;
  maxSegmentDurationSec: number;
  minSegmentDurationSec: number;
  segments: ComputedSegment[];
}

function measureScrollGeometry(input: SegmentationInput): {
  layoutHeightPx: number;
  scrollDistancePx: number;
  lines: string[];
} {
  const width = Math.max(240, input.width);
  const height = Math.max(240, input.height);
  const lines = input.markdown
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  let layoutHeightPx = Math.max(
    lines.length * Math.round(input.baseFontSize * 1.5)
  );

  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const layout = layoutScrollText(input.markdown, ctx, width, input.padding, {
        fontPreset: input.fontPreset,
        baseFontSize: input.baseFontSize,
        textAlign: input.textAlign,
        textColor: input.textColor,
        autoCapitalize: input.autoCapitalize,
      });
      if (layout && Number.isFinite(layout.totalHeight) && layout.totalHeight > 0) {
        layoutHeightPx = layout.totalHeight;
      }
    }
  }

  const scrollDistancePx = Math.max(height, layoutHeightPx + height * 0.35);
  return { layoutHeightPx, scrollDistancePx, lines };
}

export function buildSegmentationPlan(input: SegmentationInput): SegmentationPlan {
  const fps = Math.max(12, Math.min(120, Number(input.fps) || 30));
  const configuredSpeed = Math.max(15, Number(input.scrollSpeedPxPerSec) || 80);
  const configuredDuration = Math.max(2, Number(input.durationSec) || 20);
  const kfInterval = Math.max(0.5, Number(input.keyFrameIntervalSec) || 2);

  const { layoutHeightPx, scrollDistancePx, lines } = measureScrollGeometry(input);

  const totalDurationSec =
    input.paceMode === 'speed'
      ? Math.max(2, Number((scrollDistancePx / configuredSpeed).toFixed(2)))
      : configuredDuration;

  const effectiveSpeedPxPerSec = Number(
    (scrollDistancePx / totalDurationSec).toFixed(2)
  );

  const maxReasonableSegments = Math.max(
    1,
    Math.min(24, Math.floor(totalDurationSec / 2) || 1)
  );
  const segmentCount = Math.max(
    1,
    Math.min(maxReasonableSegments, Math.round(input.desiredSegments) || 1)
  );

  const mbps = bitrateMbpsForPreset(
    input.width,
    input.height,
    fps,
    input.compressionPreset
  );

  const segments: ComputedSegment[] = [];
  let cursorSec = 0;
  let cursorPx = 0;

  for (let i = 0; i < segmentCount; i++) {
    const normalizedWeight = 1 / segmentCount;
    const isLast = i === segmentCount - 1;

    const segDuration = isLast
      ? Number(Math.max(0.5, totalDurationSec - cursorSec).toFixed(2))
      : Number((totalDurationSec * normalizedWeight).toFixed(2));

    const startSec = Number(cursorSec.toFixed(2));
    const endSec = isLast
      ? Number(totalDurationSec.toFixed(2))
      : Number((cursorSec + segDuration).toFixed(2));

    const startScrollPx = Math.round(cursorPx);
    const rawEndPx = isLast
      ? scrollDistancePx
      : Math.min(scrollDistancePx, cursorPx + scrollDistancePx * normalizedWeight);
    const endScrollPx = Math.round(rawEndPx);
    const scrollDistanceSegPx = Math.max(1, endScrollPx - startScrollPx);

    const frameCount = Math.max(1, Math.round(segDuration * fps));
    const estimatedSizeMb = Number(((mbps * segDuration) / 8).toFixed(2));
    const keyframeAlignedSec = Number(
      Math.max(kfInterval, Math.round(segDuration / kfInterval) * kfInterval).toFixed(2)
    );

    const lineStartIdx = Math.min(
      Math.max(0, lines.length - 1),
      Math.floor((i / segmentCount) * lines.length)
    );
    const previewExcerpt = lines[lineStartIdx]
      ? lines[lineStartIdx].slice(0, 54) +
        (lines[lineStartIdx].length > 54 ? '…' : '')
      : `Segment ${i + 1} scroll span`;

    segments.push({
      index: i + 1,
      startSec,
      endSec,
      durationSec: Number((endSec - startSec).toFixed(2)),
      startScrollPx,
      endScrollPx,
      scrollDistancePx: scrollDistanceSegPx,
      frameCount,
      estimatedSizeMb,
      keyframeAlignedSec,
      previewExcerpt,
    });

    cursorSec = endSec;
    cursorPx = rawEndPx;
  }

  const durations = segments.map((s) => s.durationSec);
  const maxSegmentDurationSec = durations.length
    ? Math.max(...durations)
    : totalDurationSec;
  const minSegmentDurationSec = durations.length
    ? Math.min(...durations)
    : totalDurationSec;
  const totalFrames = segments.reduce((acc, s) => acc + s.frameCount, 0);
  const totalEstimatedMb = Number(
    segments.reduce((acc, s) => acc + s.estimatedSizeMb, 0).toFixed(2)
  );

  return {
    layoutHeightPx: Math.round(layoutHeightPx),
    scrollDistancePx: Math.round(scrollDistancePx),
    totalDurationSec: Number(totalDurationSec.toFixed(2)),
    effectiveSpeedPxPerSec,
    totalFrames,
    totalEstimatedMb,
    maxSegmentDurationSec,
    minSegmentDurationSec,
    segments,
  };
}

export function formatSecondsClock(sec: number): string {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const mins = Math.floor(safe / 60);
  const rem = safe - mins * 60;
  const wholeSec = Math.floor(rem);
  const tenths = Math.floor((rem - wholeSec) * 10);
  return `${mins}:${String(wholeSec).padStart(2, '0')}.${tenths}`;
}
