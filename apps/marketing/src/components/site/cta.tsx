import { ArrowRight } from "lucide-react";
import { Button } from "@repo/ui/button";
import { SIGN_UP_URL } from "@/lib/links";

export function Cta() {
  return (
    <section className="px-4 pb-20 sm:px-6 md:pb-28">
      <div className="relative mx-auto max-w-6xl overflow-hidden rounded-3xl bg-primary px-6 py-16 text-center shadow-lg sm:px-12">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgb(255_255_255/0.18),transparent_45%),radial-gradient(circle_at_80%_90%,rgb(255_255_255/0.12),transparent_40%)]"
        />
        <h2 className="relative text-3xl font-bold tracking-tight text-on-primary sm:text-4xl">Run your next interview this afternoon</h2>
        <p className="relative mx-auto mt-4 max-w-xl text-lg text-on-primary/85">
          Create a workspace, build a pipeline, invite a candidate. No credit card, no candidate accounts.
        </p>
        <Button size="lg" variant="secondary" className="relative mt-8 border-transparent" asChild>
          <a href={SIGN_UP_URL}>
            Get started free <ArrowRight />
          </a>
        </Button>
      </div>
    </section>
  );
}
