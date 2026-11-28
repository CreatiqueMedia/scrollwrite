import type { CompressionPreset, ExportFormat } from '@/lib/export';

export type SafetyLevel = 'optimal' | 'caution' | 'heavy';

export interface HardwareProfile {
  logicalCores: number;
  memoryGb: number | null;
  pixelRatio: number;
  hasWorkerAndOffscreen: boolean;
  tierLabel: string;
}

export interface RenderSafetyReport {
  level: SafetyLevel;
  profile: HardwareProfile;
  totalFrames: number;
  megapixelsPerFrame: number;
  estimatedTotalMb: number;
  safeMaxSegmentSec: number;
  recommendedSegments: number;
  recommendedFps: number;
  recommendedPreset: CompressionPreset;
  summary: string;
  reasons: string[];
}

export function detectHardwareProfile(): HardwareProfile {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      logicalCores: 4,
      memoryGb: null,
      pixelRatio: 1,
      hasWorkerAndOffscreen: false,
      tierLabel: 'Standard',
    };
  }

  const nav = navigator as Navigator & { deviceMemory?: number };
  const logicalCores = Math.max(1, Number(nav.hardwareConcurrency) || 4);
  const memoryGb =
    typeof nav.deviceMemory === 'number' && Number.isFinite(nav.deviceMemory)
      ? nav.deviceMemory
      : null;
  const pixelRatio = Math.max(1, Number(window.devicePixelRatio) || 1);
  const hasWorkerAndOffscreen =
    typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined';

  const effectiveScore = logicalCores + (memoryGb ? memoryGb * 0.75 : 4);
  const tierLabel =
    effectiveScore >= 14
      ? 'High-Performance Workstation'
      : effectiveScore >= 8
        ? 'Balanced Desktop / Laptop'
        : 'Constrained / Low-Memory';

  return {
    logicalCores,
    memoryGb,
    pixelRatio,
    hasWorkerAndOffscreen,
    tierLabel,
  };
}

export function bitrateMbpsForPreset(
  width: number,
  height: number,
  fps: number,
  preset: CompressionPreset
): number {
  const pixels = Math.max(1, width * height);
  const baseAt1080p30 = (pixels / (1920 * 1080)) * (fps / 30) * 7.5;
  const mult =
    preset === 'compact' ? 0.55 : preset === 'high' ? 1.75 : 1.0;
  return Math.max(1.5, Number((baseAt1080p30 * mult).toFixed(2)));
}

export function evaluateRenderSafety(params: {
  width: number;
  height: number;
  fps: number;
  durationSec: number;
  segmentCount: number;
  maxSegmentDurationSec: number;
  compressionPreset: CompressionPreset;
  exportFormat: ExportFormat;
}): RenderSafetyReport {
  const profile = detectHardwareProfile();
  const width = Math.max(240, params.width);
  const height = Math.max(240, params.height);
  const fps = Math.max(12, params.fps);
  const durationSec = Math.max(1, params.durationSec);
  const segmentCount = Math.max(1, params.segmentCount);

  const totalFrames = Math.max(1, Math.round(durationSec * fps));
  const megapixelsPerFrame = Number(((width * height) / 1_000_000).toFixed(2));
  const mbps = bitrateMbpsForPreset(width, height, fps, params.compressionPreset);
  const estimatedTotalMb = Number(((mbps * durationSec) / 8).toFixed(1));

  const memFactor = profile.memoryGb ? Math.min(2.0, Math.max(0.5, profile.memoryGb / 8)) : 1.0;
  const coreFactor = Math.min(2.0, Math.max(0.5, profile.logicalCores / 8));
  const resPenalty = Math.max(0.6, 2.07 / Math.max(0.4, megapixelsPerFrame));
  const fpsPenalty = fps >= 60 ? 0.72 : fps >= 30 ? 1.0 : 1.25;

  const safeMaxSegmentSec = Math.max(
    10,
    Math.min(
      180,
      Math.round(45 * memFactor * coreFactor * resPenalty * fpsPenalty)
    )
  );

  const recommendedSegments = Math.max(
    1,
    Math.min(24, Math.ceil(durationSec / safeMaxSegmentSec))
  );

  const recommendedFps =
    megapixelsPerFrame >= 2.0 && fps > 30 && (profile.logicalCores <= 4 || (profile.memoryGb !== null && profile.memoryGb <= 4))
      ? 30
      : fps;

  const recommendedPreset: CompressionPreset =
    estimatedTotalMb > 500 && params.compressionPreset === 'high'
      ? 'balanced'
      : params.compressionPreset;

  const reasons: string[] = [];
  if (params.maxSegmentDurationSec > safeMaxSegmentSec) {
    reasons.push(
      `Longest segment (${params.maxSegmentDurationSec.toFixed(1)}s) exceeds safe hardware budget (${safeMaxSegmentSec}s).`
    );
  }
  if (megapixelsPerFrame >= 2.0 && fps >= 60 && profile.logicalCores < 8) {
    reasons.push(
      `1080p+ at 60 FPS on ${profile.logicalCores} cores increases frame-encoding pressure.`
    );
  }
  if (estimatedTotalMb > 650) {
    reasons.push(
      `Estimated total output (~${estimatedTotalMb} MB) is large; splitting into ${recommendedSegments} segments lowers peak memory.`
    );
  }

  let level: SafetyLevel = 'optimal';
  if (reasons.length >= 2 || params.maxSegmentDurationSec > safeMaxSegmentSec * 1.6) {
    level = 'heavy';
  } else if (reasons.length === 1) {
    level = 'caution';
  }

  const summary =
    level === 'optimal'
      ? `Safe for ${profile.tierLabel}: ${segmentCount} segment(s), max ${safeMaxSegmentSec}s recommended per part.`
      : level === 'caution'
        ? `Moderate load on ${profile.tierLabel}: consider ${recommendedSegments} segment(s) (~${safeMaxSegmentSec}s max each).`
        : `Heavy load for current hardware: split into ${recommendedSegments}+ segments or lower FPS/bitrate.`;

  return {
    level,
    profile,
    totalFrames,
    megapixelsPerFrame,
    estimatedTotalMb,
    safeMaxSegmentSec,
    recommendedSegments,
    recommendedFps,
    recommendedPreset,
    summary,
    reasons,
  };
}
