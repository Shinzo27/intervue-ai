import { ClipboardCheck, Send, Workflow } from "lucide-react";
import { Reveal } from "./reveal";
import { Section, SectionHeading } from "./section";

const STEPS = [
  {
    icon: Workflow,
    title: "Build the interview",
    text: "Group questions into stages and give each a rubric. Publishing freezes a version, so every candidate for a job gets the same interview.",
  },
  {
    icon: Send,
    title: "Invite candidates",
    text: "Each candidate gets a private link. No account, no app: the AI interviewer asks the questions one at a time, and progress is saved.",
  },
  {
    icon: ClipboardCheck,
    title: "Review and decide",
    text: "See every answer with its criterion scores and both models' evaluations. The AI recommends; a person on your team decides.",
  },
];

export function HowItWorks() {
  return (
    <Section id="how-it-works">
      <SectionHeading
        eyebrow="How it works"
        title="From job to decision in three steps"
        description="Structured enough to be fair, conversational enough that candidates finish."
      />
      <ol className="mt-14 grid gap-6 md:grid-cols-3">
        {STEPS.map((step, index) => (
          <li key={step.title}>
            <Reveal delay={index * 0.08} className="h-full">
              <div className="relative h-full rounded-2xl border border-border bg-surface p-6 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="grid size-11 place-items-center rounded-xl bg-primary-subtle text-primary-fg">
                    <step.icon className="size-5" aria-hidden />
                  </span>
                  <span className="tabular font-mono text-sm text-subtle-fg">0{index + 1}</span>
                </div>
                <h3 className="mt-5 text-lg font-semibold text-fg">{step.title}</h3>
                <p className="mt-2 text-[15px] leading-7 text-muted-fg">{step.text}</p>
              </div>
            </Reveal>
          </li>
        ))}
      </ol>
    </Section>
  );
}
