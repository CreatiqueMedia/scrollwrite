export function cleanMarkdownInput(raw: string): string {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const cleaned: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();

    // Remove horizontal rule lines such as "---" so they do not stay in the editor or scroll text
    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      continue;
    }

    // Remove leading blockquote ">" marker(s) while keeping the line's text
    const withoutQuote = line.replace(/^\s*(?:>\s?)+/, '');
    cleaned.push(withoutQuote);
  }

  return cleaned.join('\n').replace(/\n{3,}/g, '\n\n');
}
