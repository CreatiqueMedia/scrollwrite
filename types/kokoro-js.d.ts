declare module 'kokoro-js' {
  export interface KokoroAudioResult {
    audio?: Float32Array;
    sampling_rate?: number;
    toBlob?: () => Blob;
    toWav?: () => ArrayBuffer | Uint8Array;
  }

  export interface KokoroTTSInstance {
    generate: (text: string, opts?: { voice?: string }) => Promise<KokoroAudioResult>;
  }

  export class KokoroTTS {
    static from_pretrained(
      modelId: string,
      options?: {
        dtype?: 'fp32' | 'fp16' | 'q8' | 'q4' | 'q4f16' | 'auto';
        device?: 'webgpu' | 'wasm' | 'cpu' | null;
      }
    ): Promise<KokoroTTSInstance>;
  }
}
