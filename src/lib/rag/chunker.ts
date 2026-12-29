import { createHash } from "crypto";

export interface KbChunkDraft {
  sectionPath: string;
  content: string;
  tokenCount: number;
  contentHash: string;
}

export function estimateTokenCount(text: string): number {
  return Math.max(1, Math.ceil(text.trim().length / 4));
}

export function sha256Hex(content: string): string {
  return createHash("sha256").update(content, "utf8").digest("hex");
}

interface SectionBlock {
  sectionPath: string;
  text: string;
}

interface ParsedHeading {
  level: number;
  title: string;
}

/**
 * Detects BOTH Markdown headings (#, ##, ###) AND Google-Docs exported numbered headings
 * (e.g. "1.  About Alumnx AI Labs", "3.1  AI FDE Accelerator", "5.6  Success stories").
 * Ignores long prose sentences starting with numbers.
 */
function parseHeadingLine(line: string): ParsedHeading | null {
  const trimmed = line.trim();
  if (!trimmed) return null;

  const mdMatch = /^(#{1,3})\s+(.+?)\s*$/.exec(trimmed);
  if (mdMatch && mdMatch[1] && mdMatch[2]) {
    return { level: mdMatch[1].length, title: mdMatch[2].trim() };
  }

  // Numbered subsection e.g. "3.1  AI FDE Accelerator"
  const subMatch = /^(\d+\.\d+)\s{1,4}([A-Z][^\n]{2,80})$/.exec(trimmed);
  if (subMatch && subMatch[1] && subMatch[2] && !subMatch[2].endsWith(".")) {
    return { level: 2, title: `${subMatch[1]} ${subMatch[2].trim()}` };
  }

  // Top-level numbered section e.g. "1.  About Alumnx AI Labs"
  const topMatch = /^(\d+)\.\s{2,}([A-Z][^\n]{2,80})$/.exec(trimmed);
  if (topMatch && topMatch[1] && topMatch[2] && !topMatch[2].endsWith(".")) {
    return { level: 1, title: `${topMatch[1]}. ${topMatch[2].trim()}` };
  }

  return null;
}

function splitByHeadings(docText: string): SectionBlock[] {
  const lines = docText.replace(/\r\n/g, "\n").split("\n");
  const headingStack: string[] = [];
  const sections: SectionBlock[] = [];
  let buffer: string[] = [];

  const flush = () => {
    const text = buffer.join("\n").trim();
    if (text.length > 0) {
      sections.push({
        sectionPath: headingStack.length > 0 ? headingStack.join(" > ") : "Overview",
        text,
      });
    }
    buffer = [];
  };

  for (const line of lines) {
    const heading = parseHeadingLine(line);
    if (heading) {
      flush();
      headingStack.length = heading.level - 1;
      headingStack[heading.level - 1] = heading.title;
    } else {
      buffer.push(line);
    }
  }
  flush();

  return sections;
}

export interface ChunkOptions {
  maxTokens?: number;
  overlapTokens?: number;
}

export function chunkKnowledgeBaseMarkdown(
  docText: string,
  options: ChunkOptions = {},
): KbChunkDraft[] {
  const maxTokens = options.maxTokens ?? 420;
  const overlapTokens = options.overlapTokens ?? 60;
  const maxChars = maxTokens * 4;
  const overlapChars = overlapTokens * 4;

  const sections = splitByHeadings(docText);
  const chunks: KbChunkDraft[] = [];

  for (const section of sections) {
    const prefix = `[${section.sectionPath}]\n`;

    if (estimateTokenCount(prefix + section.text) <= maxTokens) {
      const content = `${prefix}${section.text}`.trim();
      chunks.push({
        sectionPath: section.sectionPath,
        content,
        tokenCount: estimateTokenCount(content),
        contentHash: sha256Hex(content),
      });
      continue;
    }

    let start = 0;
    while (start < section.text.length) {
      let end = Math.min(section.text.length, start + maxChars);
      if (end < section.text.length) {
        const lastPara = section.text.lastIndexOf("\n\n", end);
        const lastNewline = section.text.lastIndexOf("\n", end);
        const lastSpace = section.text.lastIndexOf(" ", end);
        if (lastPara > start + maxChars * 0.45) {
          end = lastPara;
        } else if (lastNewline > start + maxChars * 0.6) {
          end = lastNewline;
        } else if (lastSpace > start + maxChars * 0.7) {
          end = lastSpace;
        }
      }

      const slice = section.text.slice(start, end).trim();
      if (slice.length > 0) {
        const content = `${prefix}${slice}`;
        chunks.push({
          sectionPath: section.sectionPath,
          content,
          tokenCount: estimateTokenCount(content),
          contentHash: sha256Hex(content),
        });
      }

      if (end >= section.text.length) break;
      start = Math.max(start + 1, end - overlapChars);
    }
  }

  return chunks;
}
