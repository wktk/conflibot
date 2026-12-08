export interface Conflict {
  number: number;
  headRef: string;
  headSha: string;
  files: string[];
}

export interface Report {
  title: string;
  summary: string;
  text: string;
}

// The Checks API caps output.text at 65535 characters. Counting UTF-8
// bytes keeps within it however the characters are counted.
const MAX_TEXT_BYTES = 65535;
const TRUNCATED = "\n... (truncated)";

function truncateUtf8(text: string, maxBytes: number): string {
  let bytes = 0;
  let end = 0;
  for (const char of text) {
    bytes += Buffer.byteLength(char);
    if (bytes > maxBytes) break;
    end += char.length;
  }
  return text.slice(0, end);
}

// Branch names and file paths are chosen by PR authors, forks
// included. File paths may contain newlines, which would otherwise
// start a new line in the report.
function escapeMarkdown(text: string): string {
  return text
    .replace(
      /\p{Cc}/gu,
      (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`,
    )
    .replace(/[\x21-\x2f\x3a-\x40\x5b-\x60\x7b-\x7e]/g, "\\$&");
}

// encodeURIComponent leaves !'()* as is, but an unbalanced ")" would
// end a Markdown link destination
function encodePath(path: string): string {
  return path
    .split("/")
    .map((segment) =>
      encodeURIComponent(segment).replace(
        /[!'()*]/g,
        (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
      ),
    )
    .join("/");
}

// Error messages may include git's stderr, which can quote paths from
// PRs. A fence longer than any backtick run inside cannot be closed
// early, so nothing in the detail is parsed as Markdown.
export function buildFailureText(detail: string): string {
  const longestRun = (detail.match(/`+/g) ?? []).reduce(
    (max, run) => Math.max(max, run.length),
    0,
  );
  const fence = "`".repeat(Math.max(3, longestRun + 1));
  const room = MAX_TEXT_BYTES - 2 * (fence.length + 1);
  const body =
    Buffer.byteLength(detail) > room
      ? truncateUtf8(detail, room - Buffer.byteLength(TRUNCATED)) + TRUNCATED
      : detail;
  return `${fence}\n${body}\n${fence}`;
}

export function buildConflictReport(
  conflicts: Conflict[],
  repo: { owner: string; repo: string },
): Report {
  const baseUrl = `https://github.com/${repo.owner}/${repo.repo}`;

  const sum = conflicts
    .map((c) => c.files.length)
    .reduce((previous, current) => previous + current);

  const lines = conflicts.flatMap((conflict) => [
    {
      line: `- #${conflict.number} ([${escapeMarkdown(conflict.headRef)}](${baseUrl}/tree/${encodePath(conflict.headRef)}))`,
      isFile: false,
    },
    ...conflict.files.map((file) => ({
      line: `  - [${escapeMarkdown(file)}](${baseUrl}/blob/${conflict.headSha}/${encodePath(file)})`,
      isFile: true,
    })),
  ]);
  const omitted = (count: number) =>
    `\n- ...and ${count} more file(s) not shown`;
  const room = MAX_TEXT_BYTES - Buffer.byteLength(omitted(sum));
  let text = "";
  let bytes = 0;
  let shown = 0;
  for (const { line, isFile } of lines) {
    const next = text === "" ? line : `\n${line}`;
    const nextBytes = Buffer.byteLength(next);
    if (bytes + nextBytes > room) break;
    text += next;
    bytes += nextBytes;
    if (isFile) shown++;
  }
  if (shown < sum) text += omitted(sum - shown);
  const summary = `Found ${sum} potential conflict(s) in ${conflicts.length} other PR(s)!`;

  return { title: summary, summary, text };
}
