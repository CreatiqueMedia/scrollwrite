function isStructuralMarkdownLine(trimmed: string): boolean {
  if (!trimmed) return true;
  if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(trimmed)) return true;
  if (/^#{1,6}\s+/.test(trimmed)) return true;
  if (/^(?:[-*+]|\d+\.)\s+/.test(trimmed)) return true;
  return false;
}

export function cleanMarkdownInput(raw: string): string {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const cleanedLines: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();

    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      continue;
    }

    const withoutQuote = line.replace(/^\s*(?:>\s?)+/, '');
    cleanedLines.push(withoutQuote);
  }

  const joined: string[] = [];
  for (const line of cleanedLines) {
    const trimmed = line.trim();
    if (!trimmed) {
      joined.push('');
      continue;
    }

    const prev = joined.length > 0 ? joined[joined.length - 1] : '';
    const prevTrimmed = prev.trim();
    const canJoinWithPrev =
      prevTrimmed.length > 0 &&
      !isStructuralMarkdownLine(prevTrimmed) &&
      !isStructuralMarkdownLine(trimmed);

    if (canJoinWithPrev) {
      joined[joined.length - 1] = `${prev.replace(/\s+$/, '')} ${trimmed.replace(/^\s+/, '')}`;
    } else {
      joined.push(line);
    }
  }

  return joined.join('\n').replace(/\n{3,}/g, '\n\n');
}
