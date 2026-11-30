"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, ClipboardList, Search } from "lucide-react";
import { Alert } from "@repo/ui/alert";
import { Avatar } from "@repo/ui/avatar";
import { Badge } from "@repo/ui/badge";
import { Checkbox } from "@repo/ui/checkbox";
import { BulkActions } from "@/components/applications/bulk-actions";
import { DataTable, type Column } from "@repo/ui/data-table";
import { EmptyState } from "@repo/ui/empty-state";
import { Input } from "@repo/ui/input";
import { PageHeader } from "@repo/ui/page-header";
import { paginate, Pagination } from "@repo/ui/pagination";
import { Select } from "@repo/ui/select";
import { StatusPill } from "@repo/ui/status-pill";
import { FilterTabs } from "@repo/ui/tabs";
import { CopyIconButton } from "@/components/copy-button";
import { apiFetch } from "@/lib/api";
import { formatDate, fullName } from "@/lib/format";
import type { Application, Job } from "@/lib/types";
import { interviewLink } from "@/lib/urls";
import { useResource } from "@/lib/use-resource";

const PAGE_SIZE = 25;
const ALL_JOBS = "__all";

const byStatus = (...statuses: string[]) => (a: Application) => statuses.includes(a.status);

const FILTERS: { value: string; label: string; match: (a: Application) => boolean }[] = [
  { value: "all", label: "All", match: () => true },
  { value: "awaiting", label: "Awaiting decision", match: byStatus("COMPLETED") },
  { value: "review", label: "Needs review", match: (a) => a.review?.needsHumanReview === true },
  { value: "active", label: "In progress", match: byStatus("STARTED", "IN_PROGRESS") },
  { value: "invited", label: "Invited", match: byStatus("INVITED") },
  { value: "decided", label: "Decided", match: byStatus("DECIDED") },
];

async function loadApplications() {
  const [applications, jobs] = await Promise.all([
    apiFetch<Application[]>("/applications"),
    apiFetch<Job[]>("/job-postings"),
  ]);
  return { applications, jobs };
}

export default function ApplicationsPage() {
  const { data, error, loading } = useResource("applications", loadApplications);
  const [filter, setFilter] = useState("all");
  const [jobId, setJobId] = useState(ALL_JOBS);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());

  const applications = data?.applications ?? [];
  const inFilter = (a: Application, value: string) => (FILTERS.find((f) => f.value === value)?.match ?? (() => true))(a);
  const needle = query.trim().toLowerCase();
  const visible = applications.filter(
    (a) =>
      inFilter(a, filter) &&
      (jobId === ALL_JOBS || a.jobPostingId === jobId) &&
      (!needle || `${fullName(a.candidate)} ${a.candidate.email}`.toLowerCase().includes(needle)),
  );

  const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageRows = paginate(visible, currentPage, PAGE_SIZE);

  // Bulk selection works on what's visible; selections hidden by a filter are dropped.
  const visibleIds = new Set(visible.map((a) => a.id));
  const chosen = visible.filter((a) => selected.has(a.id));
  const pageAllSelected = pageRows.length > 0 && pageRows.every((a) => selected.has(a.id));
  const pageSomeSelected = pageRows.some((a) => selected.has(a.id));

  function toggle(id: string, on: boolean) {
    setSelected((current) => {
      const next = new Set([...current].filter((x) => visibleIds.has(x)));
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function togglePage(on: boolean) {
    setSelected((current) => {
      const next = new Set([...current].filter((x) => visibleIds.has(x)));
      for (const a of pageRows) {
        if (on) next.add(a.id);
        else next.delete(a.id);
      }
      return next;
    });
  }

  const columns: Column<Application>[] = [
    {
      key: "select",
      header: (
        <Checkbox
          aria-label="Select all applications on this page"
          checked={pageAllSelected ? true : pageSomeSelected ? "indeterminate" : false}
          onCheckedChange={(value) => togglePage(value === true)}
        />
      ),
      className: "w-10 pr-0",
      cell: (a) => (
        <Checkbox
          aria-label={`Select ${fullName(a.candidate)}`}
          checked={selected.has(a.id)}
          onCheckedChange={(value) => toggle(a.id, value === true)}
          className="z-10"
        />
      ),
    },
    {
      key: "candidate",
      header: "Candidate",
      sortValue: (a) => fullName(a.candidate).toLowerCase(),
      cell: (a) => (
        <div className="flex min-w-0 items-center gap-3">
          <Avatar name={fullName(a.candidate)} size="sm" className="hidden sm:flex" />
          {/* Capped on phones so the status column stays on screen; names and emails truncate. */}
          <div className="min-w-0 max-w-[9rem] sm:max-w-none">
            <Link data-row-link href={`/applications/${a.id}`} className="block truncate font-medium text-fg hover:text-primary">
              {fullName(a.candidate)}
            </Link>
            <p className="truncate text-[13px] text-muted-fg">{a.candidate.email}</p>
          </div>
        </div>
      ),
    },
    {
      key: "job",
      header: "Job",
      hideBelow: "md",
      sortValue: (a) => a.jobPosting?.title ?? "",
      cell: (a) => <span className="text-fg">{a.jobPosting?.title ?? "—"}</span>,
    },
    {
      key: "status",
      header: "Status",
      sortValue: (a) => a.status,
      cell: (a) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusPill status={a.status} />
          {a.review?.needsHumanReview && (
            <Badge variant="warning">
              <AlertTriangle aria-hidden /> {a.review.flaggedAnswers} to review
            </Badge>
          )}
        </div>
      ),
    },
    {
      key: "invited",
      header: "Invited",
      hideBelow: "lg",
      sortValue: (a) => a.createdAt,
      cell: (a) => <span className="text-muted-fg">{formatDate(a.createdAt)}</span>,
    },
    {
      key: "completed",
      header: "Completed",
      hideBelow: "sm",
      sortValue: (a) => a.completedAt ?? "",
      cell: (a) => <span className="text-muted-fg">{a.completedAt ? formatDate(a.completedAt) : "—"}</span>,
    },
    {
      key: "link",
      header: <span className="sr-only">Interview link</span>,
      align: "right",
      hideBelow: "md",
      cell: (a) => <CopyIconButton text={interviewLink(a.inviteToken)} label={`Copy interview link for ${fullName(a.candidate)}`} />,
    },
  ];

  return (
    <>
      <PageHeader
        title="Applications"
        description="Every candidate across your jobs. Finished interviews wait under “Awaiting decision” until someone on your team decides."
      />

      {error && <Alert variant="danger" title="Couldn't load applications" className="mb-4">{error}</Alert>}

      <div className="mb-4 space-y-3">
        <FilterTabs
          label="Filter applications by status"
          value={filter}
          onValueChange={(value) => {
            setFilter(value);
            setPage(1);
          }}
          options={FILTERS.map((f) => ({
            value: f.value,
            label: f.label,
            count: applications.filter((a) => inFilter(a, f.value)).length,
          }))}
        />
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle-fg" aria-hidden />
            <Input
              type="search"
              aria-label="Search candidates"
              placeholder="Search name or email"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              className="pl-9"
            />
          </div>
          <div className="sm:w-64">
            <Select
              aria-label="Filter by job"
              value={jobId}
              onValueChange={(value) => {
                setJobId(value);
                setPage(1);
              }}
              options={[
                { value: ALL_JOBS, label: "All jobs" },
                ...(data?.jobs ?? []).map((job) => ({ value: job.id, label: job.title })),
              ]}
            />
          </div>
        </div>
      </div>

      {chosen.length > 0 && <BulkActions applications={chosen} onClear={() => setSelected(new Set())} />}

      <DataTable
        label="Applications"
        columns={columns}
        rows={pageRows}
        getRowId={(a) => a.id}
        loading={loading}
        rowLinks
        initialSort={{ key: "invited", dir: "desc" }}
        empty={
          applications.length === 0 ? (
            <EmptyState
              icon={ClipboardList}
              title="No applications yet"
              description="Publish a job and invite a candidate. Each invitation creates an application here."
            />
          ) : (
            <EmptyState icon={Search} title="No applications match" description="Try another status, job or search term." />
          )
        }
      />
      <Pagination page={currentPage} pageSize={PAGE_SIZE} total={visible.length} onPageChange={setPage} />
    </>
  );
}
