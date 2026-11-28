"use client";

import { useState } from "react";
import { Menu } from "lucide-react";
import { Button, IconButton } from "@repo/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@repo/ui/sheet";
import { ThemeToggle } from "@repo/ui/theme-toggle";
import { NAV_LINKS, SIGN_IN_URL, SIGN_UP_URL } from "@/lib/links";
import { Logo } from "./logo";

export function Navbar() {
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-bg/75 backdrop-blur-md supports-[backdrop-filter]:bg-bg/60">
      <nav aria-label="Main" className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 sm:px-6">
        <a href="#top" aria-label="Intervue AI, back to top">
          <Logo />
        </a>
        <ul className="hidden flex-1 items-center justify-center gap-1 md:flex">
          {NAV_LINKS.map((link) => (
            <li key={link.href}>
              <a href={link.href} className="rounded-md px-3 py-2 text-sm font-medium text-muted-fg transition-colors hover:text-fg">
                {link.label}
              </a>
            </li>
          ))}
        </ul>
        <div className="ml-auto flex items-center gap-1.5 md:ml-0">
          <ThemeToggle />
          <Button variant="ghost" className="hidden sm:inline-flex" asChild>
            <a href={SIGN_IN_URL}>Sign in</a>
          </Button>
          <Button className="hidden sm:inline-flex" asChild>
            <a href={SIGN_UP_URL}>Get started</a>
          </Button>
          <IconButton aria-label="Open menu" className="md:hidden" onClick={() => setOpen(true)}>
            <Menu />
          </IconButton>
        </div>
      </nav>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent width="sm">
          <SheetTitle className="sr-only">Menu</SheetTitle>
          <div className="flex h-16 items-center border-b border-border px-5">
            <Logo />
          </div>
          <ul className="flex flex-col gap-1 p-3">
            {NAV_LINKS.map((link) => (
              <li key={link.href}>
                <a
                  href={link.href}
                  onClick={() => setOpen(false)}
                  className="block rounded-md px-3 py-3 text-base font-medium text-fg hover:bg-surface-hover"
                >
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
          <div className="mt-auto space-y-2 border-t border-border p-4">
            <Button className="w-full" size="lg" asChild>
              <a href={SIGN_UP_URL}>Get started</a>
            </Button>
            <Button className="w-full" size="lg" variant="secondary" asChild>
              <a href={SIGN_IN_URL}>Sign in</a>
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </header>
  );
}
