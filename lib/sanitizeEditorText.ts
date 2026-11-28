export function cleanPastedEditorText(raw: string): string {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const output: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();

    // Remove horizontal rule lines like "---" so they do not appear in the editor or scroll pane
    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      continue;
    }

    // Remove leading blockquote ">" marker(s) while keeping the line content
    const strippedQuote = line.replace(/^\s*(?:>\s?)+/, '');
    output.push(strippedQuote);
  }

  return output.join('\n').replace(/\n{3,}/g, '\n\n');
}
