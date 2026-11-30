"use client";

import { Copy, Download, X } from "lucide-react";
import { Button } from "@repo/ui/button";
import { statusLabel } from "@repo/ui/status-pill";
import { toast } from "@repo/ui/toast";
import { fullName } from "@/lib/format";
import type { Application } from "@/lib/types";
import { interviewLink } from "@/lib/urls";

function csvCell(value: string): string {
  // Quote every cell; neutralise spreadsheet formulas (=, +, -, @) in user-entered text.
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

/** Actions on the selected applications. Runs in the browser; the API has no bulk endpoint. */
export function BulkActions({ applications, onClear }: { applications: Application[]; onClear: () => void }) {
  const count = applications.length;

  async function copyLinks() {
    const text = applications.map((a) => `${fullName(a.candidate)} <${a.candidate.email}>: ${interviewLink(a.inviteToken)}`).join("\n");
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${count} interview link${count > 1 ? "s" : ""} copied`);
    } catch {
      toast.error("Couldn't copy", "Your browser blocked clipboard access.");
    }
  }

  function exportCsv() {
    const header = ["Name", "Email", "Job", "Status", "Invited", "Completed", "Interview link"];
    const rows = applications.map((a) => [
      fullName(a.candidate),
      a.candidate.email,
      a.jobPosting?.title ?? "",
      statusLabel(a.status),
      a.createdAt,
      a.completedAt ?? "",
      interviewLink(a.inviteToken),
    ]);
    const csv = [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `applications-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${count} application${count > 1 ? "s" : ""}`);
  }

  return (
    <div
      role="region"
      aria-label="Bulk actions"
      className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-primary/30 bg-primary-subtle px-3 py-2"
    >
      <p className="tabular mr-auto text-sm font-medium text-primary-fg" aria-live="polite">
        {count} selected
      </p>
      <Button size="sm" variant="secondary" onClick={copyLinks}>
        <Copy /> Copy interview links
      </Button>
      <Button size="sm" variant="secondary" onClick={exportCsv}>
        <Download /> Export CSV
      </Button>
      <Button size="sm" variant="ghost" onClick={onClear}>
        <X /> Clear
      </Button>
    </div>
  );
}
