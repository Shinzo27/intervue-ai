"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { Button } from "@repo/ui/button";
import { cn } from "@repo/ui/lib/cn";
import { Switch } from "@repo/ui/switch";
import { SIGN_UP_URL } from "@/lib/links";
import { Section, SectionHeading } from "./section";

type Feature = string | { label: string; soon: boolean };

// `soon: true` marks a feature that hasn't shipped. Voice copy must match docs/voice-interviews-plan.md:
// turn-based, transcripts only (no audio kept), and typing always available.
const PLANS: {
  name: string;
  description: string;
  monthly: number;
  annual: number;
  recommended: boolean;
  features: Feature[];
}[] = [
  {
    name: "Screening",
    description: "Structured AI screening for teams that want consistent candidate evaluation.",
    monthly: 49,
    annual: 39,
    recommended: false,
    features: [
      "Unlimited job pipelines",
      "Custom screening questions",
      "Rubric-based evaluation",
      "Candidate interview links",
      "Audit-ready decisions",
    ],
  },
  {
    name: "Screening + Voice",
    description:
      "Everything in Screening, plus voice interviews: candidates answer out loud, check the transcript, and can always type instead.",
    monthly: 99,
    annual: 79,
    recommended: true,
    features: [
      "Everything in Screening",
      "Turn-based voice interviews",
      "Questions read aloud",
      "Conversation transcripts",
      "Two-model scoring",
      "Priority support",
    ],
  },
];

export function Pricing() {
  const [annual, setAnnual] = useState(true);
  return (
    <Section id="pricing" className="bg-surface-2/60">
      <SectionHeading eyebrow="Pricing" title="Simple plans, per recruiter seat" />
      <div className="mt-8 flex items-center justify-center gap-3 text-sm">
        <span className={cn(!annual ? "font-semibold text-fg" : "text-muted-fg")}>Monthly</span>
        <Switch checked={annual} onCheckedChange={setAnnual} aria-label="Bill annually" />
        <span className={cn(annual ? "font-semibold text-fg" : "text-muted-fg")}>Annually</span>
        <Badge variant="success">Save 20%</Badge>
      </div>
      <ul className="mx-auto mt-12 grid max-w-4xl gap-6 md:grid-cols-2">
        {PLANS.map((plan) => (
          <li
            key={plan.name}
            className={cn(
              "relative flex flex-col rounded-2xl border bg-surface p-8 shadow-sm",
              plan.recommended ? "border-primary shadow-lg ring-1 ring-primary" : "border-border",
            )}
          >
            {plan.recommended && (
              <Badge variant="primary" className="absolute -top-3 left-8 bg-primary text-on-primary">
                Recommended
              </Badge>
            )}
            <h3 className="text-lg font-semibold text-fg">{plan.name}</h3>
            <p className="mt-2 min-h-12 text-[15px] leading-6 text-muted-fg">{plan.description}</p>
            <p className="mt-6 flex items-baseline gap-1">
              <span className="tabular text-5xl font-bold tracking-tight text-fg">${annual ? plan.annual : plan.monthly}</span>
              <span className="text-sm text-muted-fg">/ seat / month</span>
            </p>
            <p className="mt-1 text-sm text-muted-fg">{annual ? "Billed annually" : "Billed monthly"}</p>
            <Button size="lg" variant={plan.recommended ? "primary" : "secondary"} className="mt-8" asChild>
              <a href={SIGN_UP_URL}>Start with {plan.name}</a>
            </Button>
            <ul className="mt-8 space-y-3 border-t border-border pt-8">
              {plan.features.map((feature) => {
                const label = typeof feature === "string" ? feature : feature.label;
                const soon = typeof feature !== "string" && feature.soon;
                return (
                  <li key={label} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px] text-fg">
                    <Check className="size-5 shrink-0 text-primary" aria-hidden /> {label}
                    {soon && <Badge variant="neutral">Coming soon</Badge>}
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ul>
    </Section>
  );
}
