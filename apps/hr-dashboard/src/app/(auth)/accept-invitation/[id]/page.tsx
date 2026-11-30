"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Building2, MailCheck } from "lucide-react";
import { Alert } from "@repo/ui/alert";
import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { Skeleton } from "@repo/ui/skeleton";
import { toast } from "@repo/ui/toast";
import { authClient, useSession } from "@/lib/auth-client";
import { formatDate } from "@/lib/format";
import { roleLabel } from "@/lib/roles";
import { useResource } from "@/lib/use-resource";

interface InvitationDetails {
  id: string;
  email: string;
  role: string;
  status: string;
  expiresAt: string | Date;
  organizationId: string;
  organizationName: string;
  inviterEmail: string;
}

/**
 * Opened from the invitation email. Signed-out people sign in or create an
 * account and come straight back here; Better Auth only shows the invitation
 * to the account it was sent to.
 */
export default function AcceptInvitationPage() {
  const id = useParams<{ id: string }>()?.id ?? "";
  const router = useRouter();
  const { data: session, isPending } = useSession();
  const [busy, setBusy] = useState<"accept" | "decline" | null>(null);

  const { data: invitation, error, loading } = useResource(session?.user ? `invitation:${id}` : null, async () => {
    const { data, error } = await authClient.organization.getInvitation({ query: { id } });
    if (error || !data) throw new Error(error?.message ?? "This invitation couldn't be found.");
    return data as unknown as InvitationDetails;
  });

  const back = `/accept-invitation/${id}`;

  if (isPending || (session?.user && loading)) {
    return (
      <div className="space-y-4" aria-busy>
        <Skeleton className="h-8 w-3/4" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-11 w-full" />
      </div>
    );
  }

  if (!session?.user) {
    return (
      <Intro
        title="You've been invited to a team"
        description="Sign in, or create an account with the email address the invitation was sent to. You'll come straight back here to accept it."
      >
        <div className="space-y-3">
          <Button size="lg" className="w-full" asChild>
            <Link href={`/sign-in?next=${encodeURIComponent(back)}`}>Sign in to accept</Link>
          </Button>
          <Button size="lg" variant="secondary" className="w-full" asChild>
            <Link href={`/sign-up?next=${encodeURIComponent(back)}`}>Create an account</Link>
          </Button>
        </div>
      </Intro>
    );
  }

  async function switchAccount() {
    await authClient.signOut();
    router.replace(`/sign-in?next=${encodeURIComponent(back)}`);
  }

  if (error || !invitation) {
    return (
      <Intro
        title="This invitation isn't available"
        description="It may have expired, been cancelled, or been sent to a different email address."
      >
        <Alert variant="warning" title={`You're signed in as ${session.user.email}`}>
          {error}
        </Alert>
        <div className="space-y-3">
          <Button size="lg" variant="secondary" className="w-full" onClick={switchAccount}>
            Sign in with another account
          </Button>
          <Button size="lg" variant="ghost" className="w-full" asChild>
            <Link href="/dashboard">Go to the dashboard</Link>
          </Button>
        </div>
      </Intro>
    );
  }

  if (invitation.status !== "pending") {
    const what =
      { accepted: "already accepted", rejected: "declined", canceled: "cancelled" }[invitation.status] ??
      invitation.status;
    return (
      <Intro title={`This invitation was ${what}`} description={`It was for ${invitation.organizationName}.`}>
        <Button size="lg" className="w-full" asChild>
          <Link href="/dashboard">Go to the dashboard</Link>
        </Button>
      </Intro>
    );
  }

  async function accept() {
    if (!invitation) return;
    setBusy("accept");
    const { error } = await authClient.organization.acceptInvitation({ invitationId: invitation.id });
    if (error) {
      toast.error("Couldn't accept the invitation", error.message);
      setBusy(null);
      return;
    }
    await authClient.organization.setActive({ organizationId: invitation.organizationId });
    toast.success(`Welcome to ${invitation.organizationName}`);
    router.replace("/dashboard");
  }

  async function decline() {
    if (!invitation) return;
    setBusy("decline");
    const { error } = await authClient.organization.rejectInvitation({ invitationId: invitation.id });
    if (error) {
      toast.error("Couldn't decline the invitation", error.message);
      setBusy(null);
      return;
    }
    toast.success("Invitation declined");
    router.replace("/onboarding");
  }

  return (
    <Intro
      title={`Join ${invitation.organizationName}`}
      description={`${invitation.inviterEmail} invited you to work on hiring together in Intervue AI.`}
    >
      <dl className="divide-y divide-border rounded-lg border border-border bg-surface text-sm">
        <Row label="Team">
          <span className="flex items-center justify-end gap-2 font-medium text-fg">
            <Building2 className="size-4 text-muted-fg" aria-hidden /> {invitation.organizationName}
          </span>
        </Row>
        <Row label="Your role">
          <Badge variant="primary">{roleLabel(invitation.role)}</Badge>
        </Row>
        <Row label="Sent to">{invitation.email}</Row>
        <Row label="Expires">{formatDate(invitation.expiresAt)}</Row>
      </dl>
      <div className="space-y-3">
        <Button size="lg" className="w-full" loading={busy === "accept"} disabled={busy !== null} onClick={accept}>
          Accept and join
        </Button>
        <Button size="lg" variant="ghost" className="w-full" loading={busy === "decline"} disabled={busy !== null} onClick={decline}>
          Decline
        </Button>
      </div>
    </Intro>
  );
}

function Intro({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <span className="grid size-10 place-items-center rounded-lg bg-primary/10 text-primary">
          <MailCheck className="size-5" aria-hidden />
        </span>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="text-sm text-muted-fg">{description}</p>
      </div>
      {children}
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-3">
      <dt className="text-muted-fg">{label}</dt>
      <dd className="min-w-0 truncate text-right text-fg">{children}</dd>
    </div>
  );
}
