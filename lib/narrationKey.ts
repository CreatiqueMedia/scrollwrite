export function narrationKey(markdown: string, voiceId: string, rate: number): string {
  return JSON.stringify([markdown, voiceId, rate]);
}
