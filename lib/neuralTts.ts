import type { CuratedVoicePreset } from '@/lib/narration';

export type NeuralSpeakResult = {
  ok: boolean;
  reason?: string;
};

type KokoroSynthesizedAudio = {
  audio: Float32Array;
  sampling_rate: number;
};

type KokoroInstance = {
  generate: (
    text: string,
    opts?: { voice?: string; speed?: number }
  ) => Promise<KokoroSynthesizedAudio>;
};

let kokoroPromise: Promise<KokoroInstance> | null = null;
let activeAudioCtx: AudioContext | null = null;
let activeSourceNode: AudioBufferSourceNode | null = null;
let activePlaybackToken = 0;

export function kokoroVoiceForPreset(preset: CuratedVoicePreset): string {
  switch (preset.id) {
    case 'us-male':
      return 'am_michael';
    case 'uk-female':
      return 'bf_emma';
    case 'uk-male':
      return 'bm_george';
    case 'us-female':
    default:
      return 'af_heart';
  }
}

export function stopKokoroPlayback(): void {
  activePlaybackToken += 1;
  if (activeSourceNode) {
    try {
      activeSourceNode.onended = null;
      activeSourceNode.stop();
      activeSourceNode.disconnect();
    } catch {
      // ignore already-stopped node
    }
    activeSourceNode = null;
  }
  if (activeAudioCtx) {
    try {
      void activeAudioCtx.close();
    } catch {
      // ignore close errors
    }
    activeAudioCtx = null;
  }
}

async function getKokoroModel(
  onStatus?: (message: string) => void
): Promise<KokoroInstance> {
  if (kokoroPromise) {
    return kokoroPromise;
  }

  kokoroPromise = (async () => {
    onStatus?.('Loading local Kokoro-82M neural voice...');
    const pkg = (await import('kokoro-js')) as {
      KokoroTTS?: {
        from_pretrained: (
          modelId: string,
          opts?: { dtype?: string; device?: string }
        ) => Promise<KokoroInstance>;
      };
      default?: {
        KokoroTTS?: {
          from_pretrained: (
            modelId: string,
            opts?: { dtype?: string; device?: string }
          ) => Promise<KokoroInstance>;
        };
      };
    };

    const KokoroTTS = pkg.KokoroTTS ?? pkg.default?.KokoroTTS;
    if (!KokoroTTS || typeof KokoroTTS.from_pretrained !== 'function') {
      throw new Error('KokoroTTS.from_pretrained unavailable');
    }

    const hasWebGpu =
      typeof navigator !== 'undefined' &&
      'gpu' in navigator &&
      Boolean((navigator as unknown as { gpu?: unknown }).gpu);

    const model = await KokoroTTS.from_pretrained(
      'onnx-community/Kokoro-82M-ONNX',
      {
        dtype: hasWebGpu ? 'fp32' : 'q8',
        device: hasWebGpu ? 'webgpu' : 'wasm',
      }
    );
    return model;
  })().catch((err) => {
    kokoroPromise = null;
    throw err;
  });

  return kokoroPromise;
}

/** Speech samples for one passage, for building an export's audio track (nothing is played). */
export async function synthesizeWithKokoro(params: {
  text: string;
  preset: CuratedVoicePreset;
  rate?: number;
  onStatus?: (message: string) => void;
}): Promise<{ samples: Float32Array; sampleRate: number }> {
  const model = await getKokoroModel(params.onStatus);
  const voice = kokoroVoiceForPreset(params.preset);
  const speed = Math.max(0.7, Math.min(1.25, params.rate ?? 0.96));
  const output = await model.generate(params.text.trim(), { voice, speed });
  if (!output || !(output.audio instanceof Float32Array) || output.audio.length === 0) {
    throw new Error('Kokoro returned no audio.');
  }
  return { samples: output.audio, sampleRate: output.sampling_rate || 24000 };
}

export async function speakWithKokoro(params: {
  text: string;
  preset: CuratedVoicePreset;
  rate?: number;
  onStatus?: (message: string) => void;
}): Promise<NeuralSpeakResult> {
  if (typeof window === 'undefined') {
    return { ok: false, reason: 'No browser window available' };
  }

  const trimmed = params.text.trim();
  if (!trimmed) {
    return { ok: false, reason: 'Empty narration text' };
  }

  stopKokoroPlayback();
  const token = activePlaybackToken;

  try {
    const model = await getKokoroModel(params.onStatus);
    if (token !== activePlaybackToken) {
      return { ok: false, reason: 'Playback superseded' };
    }

    const voice = kokoroVoiceForPreset(params.preset);
    const speed = Math.max(0.7, Math.min(1.25, params.rate ?? 0.96));

    params.onStatus?.(`Synthesizing neural audio (${voice})...`);
    const output = await model.generate(trimmed, { voice, speed });
    if (token !== activePlaybackToken) {
      return { ok: false, reason: 'Playback superseded' };
    }

    if (
      !output ||
      !(output.audio instanceof Float32Array) ||
      output.audio.length === 0
    ) {
      return { ok: false, reason: 'Empty neural audio samples' };
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) {
      return { ok: false, reason: 'AudioContext unavailable' };
    }

    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    activeAudioCtx = ctx;

    const sampleRate = output.sampling_rate || 24000;
    const buffer = ctx.createBuffer(1, output.audio.length, sampleRate);
    buffer.copyToChannel(new Float32Array(output.audio), 0);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    activeSourceNode = source;

    source.onended = () => {
      if (token === activePlaybackToken) {
        params.onStatus?.('');
        stopKokoroPlayback();
      }
    };

    source.start(0);
    params.onStatus?.(`Playing Kokoro neural voice (${voice})`);
    return { ok: true };
  } catch (err) {
    if (token !== activePlaybackToken) {
      return { ok: false, reason: 'Playback superseded' };
    }
    const reason =
      err instanceof Error
        ? err.message
        : typeof err === 'string'
          ? err
          : 'Kokoro synthesis error';
    return { ok: false, reason };
  }
}
