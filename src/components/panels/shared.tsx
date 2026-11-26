"use client";

/** Trigger a client-side download of a generated text file. */
export function downloadText(fileName: string, text: string, mime: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

/** One import problem; `row` is 1-based data row or null for file-level. */
export interface PanelIssue {
  row: number | null;
  message: string;
}

export function IssueList({ issues }: { issues: ReadonlyArray<PanelIssue> }) {
  if (issues.length === 0) return null;
  return (
    <ul className="max-h-32 space-y-1 overflow-y-auto rounded-md border border-[var(--color-warning)]/40 bg-[var(--color-warning)]/10 px-2 py-1.5">
      {issues.map((issue, index) => (
        <li key={index} className="text-[11px] leading-snug text-[var(--color-ink-dim)]">
          <span className="font-semibold text-[var(--color-warning)]">
            {issue.row === null ? "File" : `Row ${issue.row}`}
          </span>{" "}
          — {issue.message}
        </li>
      ))}
    </ul>
  );
}
