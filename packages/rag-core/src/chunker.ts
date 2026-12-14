import type { DocumentChunk, WorkspaceDoc } from './types.js';

export interface ChunkOptions {
  maxChars?: number;
  overlapLines?: number;
}

/**
 * Splits a Markdown/text document into heading-aware chunks with exact 1-based line spans.
 */
export function chunkDocument(
  doc: WorkspaceDoc,
  options: ChunkOptions = {}
): DocumentChunk[] {
  const maxChars = options.maxChars ?? 650;
  const overlapLines = options.overlapLines ?? 2;
  const lines = doc.content.split(/\r?\n/);

  interface Section {
    heading: string;
    startLine: number;
    lines: string[];
  }

  const sections: Section[] = [];
  let current: Section = { heading: doc.title, startLine: 1, lines: [] };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const headingMatch = line.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      if (current.lines.some((l) => l.trim().length > 0)) {
        sections.push(current);
      }
      current = {
        heading: headingMatch[2].trim(),
        startLine: i + 1,
        lines: [line],
      };
    } else {
      current.lines.push(line);
    }
  }
  if (current.lines.some((l) => l.trim().length > 0)) {
    sections.push(current);
  }

  const chunks: DocumentChunk[] = [];
  let chunkSeq = 1;

  for (const sec of sections) {
    const fullText = sec.lines.join('\n').trim();
    if (!fullText) continue;

    if (fullText.length <= maxChars) {
      chunks.push({
        id: `${doc.id}#c${chunkSeq++}`,
        docId: doc.id,
        docTitle: doc.title,
        heading: sec.heading,
        content: fullText,
        startLine: sec.startLine,
        endLine: sec.startLine + sec.lines.length - 1,
      });
      continue;
    }

    // Sliding-window line sub-chunking for long sections
    let cursor = 0;
    while (cursor < sec.lines.length) {
      const slice: string[] = [];
      let charCount = 0;
      let endIdx = cursor;

      while (endIdx < sec.lines.length) {
        const nextLine = sec.lines[endIdx];
        if (slice.length > 0 && charCount + nextLine.length + 1 > maxChars) {
          break;
        }
        slice.push(nextLine);
        charCount += nextLine.length + 1;
        endIdx++;
      }

      const content = slice.join('\n').trim();
      if (content.length > 0) {
        chunks.push({
          id: `${doc.id}#c${chunkSeq++}`,
          docId: doc.id,
          docTitle: doc.title,
          heading: sec.heading,
          content,
          startLine: sec.startLine + cursor,
          endLine: sec.startLine + endIdx - 1,
        });
      }

      if (endIdx >= sec.lines.length) break;
      cursor = Math.max(cursor + 1, endIdx - overlapLines);
    }
  }

  return chunks;
}
