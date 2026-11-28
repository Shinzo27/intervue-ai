import Link from "next/link";
import { Compass } from "lucide-react";
import { Button } from "@repo/ui/button";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center px-6">
      <div className="max-w-md text-center">
        <span className="mx-auto grid size-14 place-items-center rounded-full bg-surface-2 text-muted-fg">
          <Compass className="size-7" aria-hidden />
        </span>
        <p className="tabular mt-6 font-mono text-sm font-medium text-primary">404</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight">This page doesn&apos;t exist</h1>
        <p className="mt-2 text-muted-fg">The link may be old, or the page was moved. Everything else is where you left it.</p>
        <div className="mt-8 flex justify-center gap-2">
          <Button asChild>
            <Link href="/dashboard">Go to dashboard</Link>
          </Button>
          <Button variant="secondary" asChild>
            <Link href="/applications">Applications</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
