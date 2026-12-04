export type BuiltInSound = 'instrumental' | 'ocean' | 'fireplace';

/** Original synthesized loops; no recordings or remote services are used. */
export function createBuiltInSound(kind: BuiltInSound): AudioBuffer {
  const rate = 24000;
  const length = rate * 12;
  const buffer = new AudioBuffer({ length, numberOfChannels: 1, sampleRate: rate });
  const samples = buffer.getChannelData(0);
  let seed = 16973;
  let filtered = 0;
  let crackle = 0;
  const notes = [261.63, 329.63, 392, 523.25, 392, 329.63, 293.66, 349.23, 440, 587.33, 440, 349.23];
  for (let i = 0; i < length; i++) {
    const t = i / rate;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const noise = seed / 0x80000000 - 1;
    if (kind === 'instrumental') {
      const position = t % 1;
      const envelope = Math.sin(Math.PI * position) ** 1.5;
      const frequency = notes[Math.floor(t)];
      samples[i] = 0.22 * envelope * (Math.sin(2 * Math.PI * frequency * t) + 0.3 * Math.sin(4 * Math.PI * frequency * t));
    } else if (kind === 'ocean') {
      filtered += 0.045 * (noise - filtered);
      const swell = 0.25 + 0.75 * Math.sin(Math.PI * (t % 6) / 6) ** 2;
      samples[i] = filtered * swell * 0.8;
    } else {
      filtered += 0.025 * (noise - filtered);
      if ((seed & 8191) === 0) crackle = 0.7;
      crackle *= 0.992;
      samples[i] = filtered * 0.35 + noise * crackle;
    }
  }
  return buffer;
}
