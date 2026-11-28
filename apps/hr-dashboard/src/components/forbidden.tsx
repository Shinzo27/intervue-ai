import Link from "next/link";
import { ShieldOff } from "lucide-react";
import { Button } from "@repo/ui/button";
import { EmptyState } from "@repo/ui/empty-state";

/** 403 view: names the capability so people know what to ask an admin for. */
export function Forbidden({ capability, what }: { capability: string; what: string }) {
  return (
    <EmptyState
      icon={ShieldOff}
      title="Your role can't open this"
      description={
        <>
          Viewing {what} needs the <code className="rounded bg-surface-2 px-1 font-mono text-[13px]">{capability}</code>{" "}
          permission. Ask an owner or admin to change your role.
        </>
      }
      action={
        <Button variant="secondary" asChild>
          <Link href="/dashboard">Back to dashboard</Link>
        </Button>
      }
    />
  );
}
