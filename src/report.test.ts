import { describe, expect, it } from "vitest";
import { buildConflictReport, buildFailureText } from "./report";

const repo = { owner: "wktk", repo: "conflibot" };

describe("buildConflictReport", () => {
  it("summarizes conflict and file counts", () => {
    const report = buildConflictReport(
      [
        {
          number: 2,
          headRef: "feature-a",
          headSha: "aaa111",
          files: ["src/app.ts", "src/util.ts"],
        },
        {
          number: 5,
          headRef: "feature-b",
          headSha: "bbb222",
          files: ["src/app.ts"],
        },
      ],
      repo,
    );
    expect(report.summary).toBe(
      "Found 3 potential conflict(s) in 2 other PR(s)!",
    );
    expect(report.title).toBe(report.summary);
  });

  it("links each PR to its branch and each file to the target's blob", () => {
    const report = buildConflictReport(
      [
        {
          number: 2,
          headRef: "feature-a",
          headSha: "aaa111",
          files: ["src/app.ts"],
        },
      ],
      repo,
    );
    expect(report.text).toContain(
      "- #2 ([feature\\-a](https://github.com/wktk/conflibot/tree/feature-a))",
    );
    expect(report.text).toContain(
      "  - [src\\/app\\.ts](https://github.com/wktk/conflibot/blob/aaa111/src/app.ts)",
    );
  });

  it("escapes branch names and file paths chosen by PR authors", () => {
    const report = buildConflictReport(
      [
        {
          number: 2,
          headRef: "x](/attacker/phish)",
          headSha: "aaa111",
          files: [
            "a b/c(d)#e.ts",
            "y\n- [Click](https:/evil.example)",
            "`code` <b>@user</b> &amp;",
          ],
        },
      ],
      repo,
    );
    expect(report.text).toBe(
      [
        "- #2 ([x\\]\\(\\/attacker\\/phish\\)](https://github.com/wktk/conflibot/tree/x%5D%28/attacker/phish%29))",
        "  - [a b\\/c\\(d\\)\\#e\\.ts](https://github.com/wktk/conflibot/blob/aaa111/a%20b/c%28d%29%23e.ts)",
        "  - [y\\\\u000a\\- \\[Click\\]\\(https\\:\\/evil\\.example\\)](https://github.com/wktk/conflibot/blob/aaa111/y%0A-%20%5BClick%5D%28https%3A/evil.example%29)",
        "  - [\\`code\\` \\<b\\>\\@user\\<\\/b\\> \\&amp\\;](https://github.com/wktk/conflibot/blob/aaa111/%60code%60%20%3Cb%3E%40user%3C/b%3E%20%26amp%3B)",
      ].join("\n"),
    );
  });
});

describe("buildFailureText", () => {
  it("wraps the detail in a code block", () => {
    expect(buildFailureText("Error: git fetch failed\n    at x")).toBe(
      "```\nError: git fetch failed\n    at x\n```",
    );
  });

  it("uses a fence longer than any backtick run in the detail", () => {
    expect(buildFailureText("a ``` b\n````\n[x](https:/evil.example)")).toBe(
      "`````\na ``` b\n````\n[x](https:/evil.example)\n`````",
    );
  });
});
