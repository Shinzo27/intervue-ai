"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowRight, Monitor, Moon, Sun, Users } from "lucide-react";
import { Avatar } from "@repo/ui/avatar";
import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@repo/ui/card";
import { Field } from "@repo/ui/field";
import { Input } from "@repo/ui/input";
import { cn } from "@repo/ui/lib/cn";
import { PageHeader } from "@repo/ui/page-header";
import { Skeleton } from "@repo/ui/skeleton";
import { useTheme, type ThemePreference } from "@repo/ui/theme";
import { toast } from "@repo/ui/toast";
import { authClient, useSession } from "@/lib/auth-client";
import { roleLabel } from "@/lib/roles";
import { useOrganization } from "@/lib/use-organization";

const THEMES: { value: ThemePreference; label: string; icon: typeof Sun }[] = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "Match system", icon: Monitor },
];

export default function SettingsPage() {
  const { data: session } = useSession();
  const { data: org, loading, refresh, myRole } = useOrganization();
  const { preference, setPreference } = useTheme();

  return (
    <>
      <PageHeader title="Settings" description="Your organization, your account and how the console looks." />
      <div className="grid max-w-3xl gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Organization</CardTitle>
            <CardDescription>Shown to your team and in candidate emails.</CardDescription>
          </CardHeader>
          <CardContent>
            {loading || !org ? (
              <Skeleton className="h-24" />
            ) : (
              <OrganizationForm key={org.id + org.name} name={org.name} slug={org.slug} editable={myRole === "owner"} onSaved={refresh} />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Team</CardTitle>
            <CardDescription>
              {org ? `${org.members.length} ${org.members.length === 1 ? "member" : "members"}` : "Members"} · your role:{" "}
              {roleLabel(myRole ?? "member")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="secondary" asChild>
              <Link href="/settings/team">
                <Users /> Manage team <ArrowRight />
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Appearance</CardTitle>
            <CardDescription>Saved in this browser.</CardDescription>
          </CardHeader>
          <CardContent>
            <div role="radiogroup" aria-label="Theme" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {THEMES.map((theme) => {
                const active = preference === theme.value;
                return (
                  <button
                    key={theme.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setPreference(theme.value)}
                    className={cn(
                      "flex items-center gap-3 rounded-lg border p-4 text-left text-sm font-medium transition-colors",
                      active ? "border-primary bg-primary-subtle text-primary-fg" : "border-border text-fg hover:bg-surface-hover",
                    )}
                  >
                    <theme.icon className="size-5" aria-hidden /> {theme.label}
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Account</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <Avatar name={session?.user?.name || session?.user?.email || "?"} src={session?.user?.image} size="lg" />
              <div>
                <p className="font-medium text-fg">{session?.user?.name}</p>
                <p className="text-sm text-muted-fg">{session?.user?.email}</p>
              </div>
            </div>
            <Button
              variant="secondary"
              onClick={async () => {
                await authClient.signOut();
                window.location.replace("/sign-in");
              }}
            >
              Sign out
            </Button>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function OrganizationForm({
  name,
  slug,
  editable,
  onSaved,
}: {
  name: string;
  slug: string;
  editable: boolean;
  onSaved: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = String(new FormData(event.currentTarget).get("name")).trim();
    if (!next || next === name) return;
    setBusy(true);
    const { error } = await authClient.organization.update({ data: { name: next } });
    setBusy(false);
    if (error) {
      toast.error("Couldn't rename the organization", error.message);
      return;
    }
    toast.success("Organization renamed");
    await onSaved();
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Name" hint={editable ? undefined : "Only the owner can rename the organization."}>
        <Input name="name" defaultValue={name} disabled={!editable} required />
      </Field>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-fg">
          URL name <Badge variant="outline" className="ml-1 font-mono">{slug}</Badge>
        </p>
        {editable && (
          <Button type="submit" loading={busy}>
            Save
          </Button>
        )}
      </div>
    </form>
  );
}
