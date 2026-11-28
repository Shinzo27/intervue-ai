import Image from "next/image";
import { ArrowRight, Check } from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { SIGN_UP_URL } from "@/lib/links";

const POINTS = ["No candidate accounts", "Two-model scoring", "Every AI action audited"];

export function Hero() {
  return (
    <section id="top" className="relative overflow-hidden px-4 pb-16 pt-16 sm:px-6 md:pb-24 md:pt-24">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 -top-40 -z-10 mx-auto h-[640px] max-w-5xl bg-[radial-gradient(ellipse_at_center,var(--primary-subtle),transparent_65%)] opacity-90"
      />
      <div className="mx-auto max-w-6xl text-center">
        <div>
          <Badge variant="ai" className="mx-auto px-3 py-1 text-[13px]">
            AI interviewer · human decision
          </Badge>
          <h1 className="mx-auto mt-6 max-w-4xl text-4xl font-bold leading-[1.1] tracking-tight text-fg sm:text-5xl md:text-6xl">
            Interviews that show their work.
            <span className="block text-primary">Decisions that stay human.</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg leading-8 text-muted-fg">
            An AI interviewer asks your questions, two models score every answer against your rubric, and your team sees
            the evidence behind each score before anyone decides.
          </p>
          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button size="lg" asChild className="w-full sm:w-auto">
              <a href={SIGN_UP_URL}>
                Get started free <ArrowRight />
              </a>
            </Button>
            <Button size="lg" variant="secondary" asChild className="w-full sm:w-auto">
              <a href="#how-it-works">See how it works</a>
            </Button>
          </div>
          <ul className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-muted-fg">
            {POINTS.map((point) => (
              <li key={point} className="flex items-center gap-1.5">
                <Check className="size-4 text-success" aria-hidden /> {point}
              </li>
            ))}
          </ul>
        </div>

        {/* Above the fold: rendered immediately, never hidden behind a JS-driven reveal (LCP). */}
        <div className="relative mt-16">
          <div className="rounded-2xl border border-white/40 bg-white/40 p-2 shadow-lg ring-1 ring-border/60 backdrop-blur-xl dark:border-white/10 dark:bg-white/5 sm:p-3">
            <div className="overflow-hidden rounded-xl border border-border bg-surface">
              <Image
                src="/product/review.webp"
                alt="The application review screen: a candidate's answers with criterion scores, both models' evaluations, an 88% overall score and the decision panel."
                width={1440}
                height={900}
                priority
                sizes="(min-width: 1152px) 1128px, 100vw"
                className="h-auto w-full"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
