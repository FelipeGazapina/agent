import { useSmoothText } from "@convex-dev/agent/react";
import { useMemo } from "react";
import { chatMessageMarkdown } from "./chat-message-markdown.js";

function isCollapsedMarkdownTableLine(line: string): boolean {
  if (!line.includes("|") || !line.includes("---")) return false;
  if (line.includes("\n")) return false;
  // Heuristic: must have a separator row pattern and enough pipes for rows.
  const pipeCount = (line.match(/\|/g) ?? []).length;
  return pipeCount >= 8 && /\|\s*:?-{3,}:?\s*\|/.test(line);
}

function normalizeCollapsedMarkdownTableLine(line: string): string {
  // Extract the table-ish substring from the first to last pipe.
  const start = line.indexOf("|");
  const end = line.lastIndexOf("|");
  if (start === -1 || end <= start) return line;
  const before = line.slice(0, start).trimEnd();
  const after = line.slice(end + 1).trimStart();
  const tableLike = line.slice(start, end + 1);

  // Match the separator row to infer column count.
  const sepRe =
    /\|\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|/; // e.g. |---|---| or |:---|---:|
  const sepMatch = tableLike.match(sepRe);
  if (!sepMatch || sepMatch.index === undefined) return line;

  const sep = sepMatch[0];
  const sepStart = sepMatch.index;
  const sepEnd = sepStart + sep.length;

  const headerRaw = tableLike.slice(0, sepStart).trim();
  const bodyRaw = tableLike.slice(sepEnd).trim();

  const headerCells = headerRaw
    .split("|")
    .map((c) => c.trim())
    .filter((_, idx, arr) => !(idx === 0 || idx === arr.length - 1));
  const colCount = Math.max(1, headerCells.length || (sep.match(/\|/g)?.length ?? 2) - 1);

  const normalizedHeader =
    headerCells.length === colCount
      ? headerCells
      : [...headerCells, ...Array(Math.max(0, colCount - headerCells.length)).fill("")].slice(
          0,
          colCount,
        );

  const bodyCells = bodyRaw
    .split("|")
    .map((c) => c.trim())
    .filter((_, idx, arr) => !(idx === 0 || idx === arr.length - 1));

  const rows: string[][] = [];
  for (let i = 0; i + colCount <= bodyCells.length; i += colCount) {
    rows.push(bodyCells.slice(i, i + colCount));
  }

  if (rows.length === 0) return line;

  const lines: string[] = [];
  lines.push(`| ${normalizedHeader.join(" | ")} |`);
  lines.push(`| ${Array(colCount).fill("---").join(" | ")} |`);
  for (const r of rows) {
    lines.push(`| ${r.join(" | ")} |`);
  }

  const rebuilt = lines.join("\n");
  const merged =
    (before ? `${before}\n\n` : "") +
    rebuilt +
    (after ? `\n\n${after}` : "");
  return merged;
}

function normalizeCollapsedMarkdownTables(md: string): string {
  // Normalize per-line to avoid touching valid multi-line tables.
  const lines = md.split("\n");
  let changed = false;
  const next = lines.map((line) => {
    if (!isCollapsedMarkdownTableLine(line)) return line;
    const out = normalizeCollapsedMarkdownTableLine(line);
    if (out !== line) changed = true;
    return out;
  });
  return changed ? next.join("\n") : md;
}

export function ChatMessagePartAssistantText({
  text,
  streaming,
}: {
  text: string;
  streaming: boolean;
}) {
  const [visible] = useSmoothText(text, { startStreaming: streaming });
  const rendered = useMemo(() => {
    try {
      const normalized = normalizeCollapsedMarkdownTables(visible);
      return chatMessageMarkdown.processSync(normalized).result;
    } catch {
      return (
        <p className="text-sm leading-relaxed whitespace-pre-wrap">{visible}</p>
      );
    }
  }, [visible]);
  return <div className="min-w-0 text-sm">{rendered}</div>;
}
