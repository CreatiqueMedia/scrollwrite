export type NeuralVoiceId =
  | 'bf_emma'
  | 'bf_isabella'
  | 'bm_george'
  | 'bm_fable'
  | 'af_heart'
  | 'af_bella'
  | 'am_michael'
  | 'am_fenrir';

type KokoroGeneratedAudio = {
  audio?: Float32Array;
  sampling_rate?: number;
  toBlob?: () => Blob;
  toWav?: () => ArrayBuffer | Uint8Array;
};

type KokoroEngineLike = {
  generate: (text: string, opts: { voice: string }) => Promise<KokoroGeneratedAudio>;
};

let kokoroInstancePromise: Promise<KokoroEngineLike | null> | null = null;
let activeAudioEl: HTMLAudioElement | null = null;
let activeObjectUrl: string | null = null;
let playbackGeneration = 0;

export function stopNeuralSpeech(): void {
  playbackGeneration += 1;
  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.src = '';
    } catch {}
    activeAudioEl = null;
  }
  if (activeObjectUrl) {
    try {
      URL.revokeObjectURL(activeObjectUrl);
    } catch {}
    activeObjectUrl = null;
  }
}

async function getKokoroEngine(): Promise<KokoroEngineLike | null> {
  if (typeof window === 'undefined') return null;
  if (kokoroInstancePromise) {
    return kokoroInstancePromise;
  }

  kokoroInstancePromise = (async () => {
    try {
      const mod = await import('kokoro-js');
      const KokoroTTS = mod?.KokoroTTS;
      if (!KokoroTTS || typeof KokoroTTS.from_pretrained !== 'function') {
        console.warn('[ScrollWrite NeuralTTS] KokoroTTS export missing; using browser speech fallback.');
        return null;
      }

      const hasWebGpu =
        typeof navigator !== 'undefined' &&
        'gpu' in navigator &&
        Boolean((navigator as Navigator & { gpu?: unknown }).gpu);

      const tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-ONNX', {
        dtype: hasWebGpu ? 'fp32' : 'q8',
        device: hasWebGpu ? 'webgpu' : 'wasm',
      });

      console.info('[ScrollWrite NeuralTTS] Kokoro-82M loaded on', hasWebGpu ? 'webgpu' : 'wasm');
      return tts as unknown as KokoroEngineLike;
    } catch (err) {
      console.warn('[ScrollWrite NeuralTTS] Kokoro load failed; using browser speech fallback:', err);
      return null;
    }
  })().catch(() => null);

  return kokoroInstancePromise;
}

function generatedToBlob(generated: KokoroGeneratedAudio): Blob | null {
  if (typeof generated.toBlob === 'function') {
    const blob = generated.toBlob();
    if (blob && blob.size > 0) return blob;
  }
  if (typeof generated.toWav === 'function') {
    const wav = generated.toWav();
    if (wav) {
      const srcBytes = wav instanceof ArrayBuffer ? new Uint8Array(wav) : wav;
      if (srcBytes.byteLength > 0) {
        const ownedCopy = Uint8Array.from(srcBytes);
        return new Blob([ownedCopy.buffer], { type: 'audio/wav' });
      }
    }
  }
  return null;
}

async function playAudioBlob(blob: Blob, rate: number, gen: number): Promise<void> {
  if (gen !== playbackGeneration) return;
  const url = URL.createObjectURL(blob);
  activeObjectUrl = url;

  await new Promise<void>((resolve, reject) => {
    if (gen !== playbackGeneration) {
      resolve();
      return;
    }
    const audio = new Audio(url);
    activeAudioEl = audio;
    audio.playbackRate = Math.max(0.75, Math.min(1.15, rate));

    const cleanup = () => {
      if (activeAudioEl === audio) {
        activeAudioEl = null;
      }
      if (activeObjectUrl === url) {
        try {
          URL.revokeObjectURL(url);
        } catch {}
        activeObjectUrl = null;
      }
    };

    audio.onended = () => {
      cleanup();
      resolve();
    };
    audio.onerror = () => {
      cleanup();
      reject(new Error('Audio playback failed'));
    };

    void audio.play().catch((err) => {
      cleanup();
      reject(err);
    });
  });
}

export async function speakWithNeuralKokoro(
  chunks: string[],
  voice: NeuralVoiceId,
  rate = 0.94
): Promise<boolean> {
  if (typeof window === 'undefined' || !chunks.length) return false;

  const gen = ++playbackGeneration;
  const engine = await getKokoroEngine();
  if (!engine || gen !== playbackGeneration) {
    return false;
  }

  try {
    for (let idx = 0; idx < chunks.length; idx += 1) {
      if (gen !== playbackGeneration) return true;
      const chunk = chunks[idx];
      const generated = await engine.generate(chunk, { voice });
      if (gen !== playbackGeneration) return true;

      const blob = generatedToBlob(generated);
      if (!blob) {
        throw new Error('Kokoro output did not provide a playable WAV/Blob');
      }
      await playAudioBlob(blob, rate, gen);
    }
    return true;
  } catch (err) {
    console.warn('[ScrollWrite NeuralTTS] Playback error; falling back to browser speech:', err);
    return false;
  }
}
