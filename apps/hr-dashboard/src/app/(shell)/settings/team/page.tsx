"use client";

import { useState, type FormEvent } from "react";
import { Check, Mail, Minus, UserPlus, Users, X } from "lucide-react";
import { Alert } from "@repo/ui/alert";
import { Avatar } from "@repo/ui/avatar";
import { Badge } from "@repo/ui/badge";
import { Button, IconButton } from "@repo/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/card";
import { ConfirmDialog } from "@repo/ui/confirm-dialog";
import { DataTable, type Column } from "@repo/ui/data-table";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@repo/ui/dialog";
import { Field } from "@repo/ui/field";
import { Input } from "@repo/ui/input";
import { PageHeader } from "@repo/ui/page-header";
import { Select } from "@repo/ui/select";
import { Skeleton } from "@repo/ui/skeleton";
import { toast } from "@repo/ui/toast";
import { CopyIconButton } from "@/components/copy-button";
import { authClient } from "@/lib/auth-client";
import { formatDate } from "@/lib/format";
import { canManageMembers, PERMISSION_MATRIX, roleLabel, ROLES } from "@/lib/roles";
import { invitationLink } from "@/lib/urls";
import { useOrganization, type Invitation, type Member } from "@/lib/use-organization";

type AnyRole = "owner" | "admin" | "member";
const ASSIGNABLE = ROLES.filter((r) => r.value !== "owner").map((r) => ({ value: r.value, label: r.label }));

export default function TeamPage() {
  const { data: org, error, loading, refresh, myRole, userId } = useOrganization();
  const manage = canManageMembers(myRole);

  async function run(action: () => Promise<{ error?: { message?: string } | null }>, success: string) {
    const { error } = await action();
    if (error) {
      toast.error("That didn't work", error.message ?? "Try again.");
      return;
    }
    toast.success(success);
    await refresh();
  }

  const memberColumns: Column<Member>[] = [
    {
      key: "name",
      header: "Member",
      sortValue: (m) => (m.user.name || m.user.email).toLowerCase(),
      cell: (m) => (
        <div className="flex min-w-0 items-center gap-3">
          <Avatar name={m.user.name || m.user.email} src={m.user.image} size="sm" />
          <div className="min-w-0">
            <p className="truncate font-medium text-fg">
              {m.user.name || m.user.email}
              {m.userId === userId && <span className="ml-1.5 text-xs font-normal text-muted-fg">(you)</span>}
            </p>
            <p className="truncate text-[13px] text-muted-fg">{m.user.email}</p>
          </div>
        </div>
      ),
    },
    {
      key: "role",
      header: "Role",
      sortValue: (m) => m.role,
      cell: (m) =>
        manage && m.role !== "owner" && m.userId !== userId ? (
          <div className="w-40">
            <Select
              aria-label={`Role for ${m.user.name || m.user.email}`}
              value={m.role}
              options={ASSIGNABLE}
              onValueChange={(role) =>
                run(
                  () => authClient.organization.updateMemberRole({ memberId: m.id, role: role as AnyRole }),
                  `${m.user.name || m.user.email} is now ${roleLabel(role)}`,
                )
              }
            />
          </div>
        ) : (
          <Badge variant={m.role === "owner" ? "primary" : "neutral"}>{roleLabel(m.role)}</Badge>
        ),
    },
    {
      key: "joined",
      header: "Joined",
      hideBelow: "md",
      sortValue: (m) => m.createdAt,
      cell: (m) => <span className="text-muted-fg">{formatDate(m.createdAt)}</span>,
    },
    {
      key: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "right",
      cell: (m) =>
        manage && m.role !== "owner" && m.userId !== userId ? (
          <ConfirmDialog
            trigger={
              <Button variant="ghost" size="sm" className="text-danger hover:text-danger">
                Remove
              </Button>
            }
            title={`Remove ${m.user.name || m.user.email}?`}
            description="They lose access to this organization immediately. Their past actions stay in the audit trail."
            confirmLabel="Remove member"
            destructive
            onConfirm={() =>
              run(() => authClient.organization.removeMember({ memberIdOrEmail: m.id }), "Member removed")
            }
          />
        ) : null,
    },
  ];

  const pending = (org?.invitations ?? []).filter((i) => i.status === "pending");

  return (
    <>
      <PageHeader
        title="Team"
        description="People in this organization and what each role can do."
        actions={manage ? <InviteDialog onInvited={refresh} /> : undefined}
      />
      {error && <Alert variant="danger" title="Couldn't load your team" className="mb-6">{error}</Alert>}
      {!manage && !loading && (
        <Alert className="mb-6" title="Only owners and admins can invite or change members">
          Your role is {roleLabel(myRole ?? "member")}. You can see the team and the permission matrix.
        </Alert>
      )}

      <div className="space-y-8">
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <Users className="size-4 text-muted-fg" aria-hidden /> Members
            {org && <span className="tabular text-sm font-normal text-muted-fg">{org.members.length}</span>}
          </h2>
          {loading ? (
            <Skeleton className="h-40" />
          ) : (
            <DataTable label="Members" columns={memberColumns} rows={org?.members ?? []} getRowId={(m) => m.id} />
          )}
        </section>

        {pending.length > 0 && (
          <section className="space-y-3">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <Mail className="size-4 text-muted-fg" aria-hidden /> Pending invitations
              <span className="tabular text-sm font-normal text-muted-fg">{pending.length}</span>
            </h2>
            <p className="text-sm text-muted-fg">
              Each person gets an email with a link to join. You can also copy the link and send it yourself.
            </p>
            <Card>
              <ul className="divide-y divide-border">
                {pending.map((invite) => (
                  <InvitationRow key={invite.id} invite={invite} manage={manage} onCancel={() =>
                    run(() => authClient.organization.cancelInvitation({ invitationId: invite.id }), "Invitation cancelled")
                  } />
                ))}
              </ul>
            </Card>
          </section>
        )}

        <Card>
          <CardHeader>
            <CardTitle>What each role can do</CardTitle>
            <p className="text-sm text-muted-fg">Checked by the server on every request.</p>
          </CardHeader>
          <CardContent>
            {/* Phones: one row per capability with the roles that hold it. */}
            <ul className="divide-y divide-border sm:hidden">
              {PERMISSION_MATRIX.map((row) => (
                <li key={row.capability} className="py-3">
                  <p className="text-sm text-fg">{row.capability}</p>
                  <ul className="mt-2 flex flex-wrap gap-1.5" aria-label={`Roles that can ${row.capability.toLowerCase()}`}>
                    {row.roles.map((role) => (
                      <li key={role}>
                        <Badge>{roleLabel(role)}</Badge>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
            <table className="hidden w-full text-sm sm:table">
              <thead>
                <tr className="border-b border-border text-left text-xs font-medium text-muted-fg">
                  <th scope="col" className="py-2 pr-4">Capability</th>
                  {ROLES.map((role) => (
                    <th key={role.value} scope="col" className="px-2 py-2 text-center">
                      {role.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {PERMISSION_MATRIX.map((row) => (
                  <tr key={row.capability} className="border-b border-border last:border-0">
                    <th scope="row" className="py-2.5 pr-4 text-left font-normal text-fg">
                      {row.capability}
                    </th>
                    {ROLES.map((role) => (
                      <td key={role.value} className="px-2 py-2.5 text-center">
                        {row.roles.includes(role.value) ? (
                          <Check className="mx-auto size-4 text-success" aria-label="Allowed" />
                        ) : (
                          <Minus className="mx-auto size-4 text-subtle-fg" aria-label="Not allowed" />
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function InvitationRow({ invite, manage, onCancel }: { invite: Invitation; manage: boolean; onCancel: () => void }) {
  return (
    <li className="flex items-center gap-3 px-5 py-3">
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-surface-2 text-muted-fg">
        <Mail className="size-4" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-fg">{invite.email}</p>
        <p className="text-[13px] text-muted-fg">
          {roleLabel(invite.role)} · expires {formatDate(invite.expiresAt)}
        </p>
      </div>
      <CopyIconButton text={invitationLink(invite.id)} label={`Copy invitation link for ${invite.email}`} what="Invitation link" />
      {manage && (
        <IconButton aria-label={`Cancel invitation for ${invite.email}`} size="sm" onClick={onCancel}>
          <X />
        </IconButton>
      )}
    </li>
  );
}

function InviteDialog({ onInvited }: { onInvited: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState("recruiter");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email")).trim();
    setBusy(true);
    setError(null);
    const { error } = await authClient.organization.inviteMember({ email, role: role as AnyRole });
    setBusy(false);
    if (error) {
      setError(error.message ?? "Couldn't create the invitation.");
      return;
    }
    toast.success("Invitation created", email);
    setOpen(false);
    await onInvited();
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <UserPlus /> Invite member
        </Button>
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>Invite a teammate</DialogTitle>
            <DialogDescription>They join this organization with the role you choose.</DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            {error && <Alert variant="danger" title={error} />}
            <Field label="Email" required>
              <Input name="email" type="email" placeholder="name@company.com" required autoFocus />
            </Field>
            <Field label="Role" hint={ROLES.find((r) => r.value === role)?.description}>
              <Select value={role} onValueChange={setRole} options={ASSIGNABLE} />
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={busy}>
              Create invitation
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
