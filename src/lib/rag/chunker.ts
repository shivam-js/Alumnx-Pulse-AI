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

/**
 * Splits Markdown by heading hierarchy (#, ##, ###) and preserves section breadcrumbs
 * so every retrieved chunk retains its semantic context (e.g. "Programs > AI FDE").
 */
function splitByHeadings(markdown: string): SectionBlock[] {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const headingStack: string[] = [];
  const sections: SectionBlock[] = [];
  let buffer: string[] = [];

  const flush = () => {
    const text = buffer.join("\n").trim();
    if (text.length > 0) {
      sections.push({
        sectionPath: headingStack.length > 0 ? headingStack.join(" > ") : "General",
        text,
      });
    }
    buffer = [];
  };

  for (const line of lines) {
    const match = /^(#{1,3})\s+(.+?)\s*$/.exec(line);
    if (match && match[1] && match[2]) {
      flush();
      const level = match[1].length;
      const title = match[2].trim();
      headingStack.length = level - 1;
      headingStack[level - 1] = title;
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
  markdown: string,
  options: ChunkOptions = {},
): KbChunkDraft[] {
  const maxTokens = options.maxTokens ?? 420;
  const overlapTokens = options.overlapTokens ?? 60;
  const maxChars = maxTokens * 4;
  const overlapChars = overlapTokens * 4;

  const sections = splitByHeadings(markdown);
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

    // Split long section into overlapping windows preferring paragraph boundaries.
    let start = 0;
    while (start < section.text.length) {
      let end = Math.min(section.text.length, start + maxChars);
      if (end < section.text.length) {
        const lastPara = section.text.lastIndexOf("\n\n", end);
        const lastSpace = section.text.lastIndexOf(" ", end);
        if (lastPara > start + maxChars * 0.5) {
          end = lastPara;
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
