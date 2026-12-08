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
  return `${fence}\n${detail}\n${fence}`;
}

export function buildConflictReport(
  conflicts: Conflict[],
  repo: { owner: string; repo: string },
): Report {
  const baseUrl = `https://github.com/${repo.owner}/${repo.repo}`;

  const text = conflicts
    .map((conflict) => {
      return (
        `- #${conflict.number} ([${escapeMarkdown(conflict.headRef)}](${baseUrl}/tree/${encodePath(conflict.headRef)}))\n` +
        conflict.files
          .map(
            (file) =>
              `  - [${escapeMarkdown(file)}](${baseUrl}/blob/${conflict.headSha}/${encodePath(file)})`,
          )
          .join("\n")
      );
    })
    .join("\n");

  const sum = conflicts
    .map((c) => c.files.length)
    .reduce((previous, current) => previous + current);
  const summary = `Found ${sum} potential conflict(s) in ${conflicts.length} other PR(s)!`;

  return { title: summary, summary, text };
}
