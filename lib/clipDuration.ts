export function validIntroOutroDuration(seconds: number): boolean {
  return Number.isFinite(seconds) && seconds >= 5 && seconds <= 30;
}

export function introOutroDurationError(name: string): string {
  return `${name} must be between 5 and 30 seconds long.`;
}
