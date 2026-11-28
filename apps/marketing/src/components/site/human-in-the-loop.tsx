import { AlertTriangle, History, Scale, UserCheck } from "lucide-react";
import { Badge } from "@repo/ui/badge";
import { Reveal } from "./reveal";
import { Section, SectionHeading } from "./section";

const POINTS = [
  {
    icon: UserCheck,
    title: "The AI can't overrule a person",
    text: "Overriding a decision is a capability the AI is never granted. A human decision always stands.",
  },
  {
    icon: AlertTriangle,
    title: "Disagreement is surfaced, not hidden",
    text: "When the two models disagree by more than 20 points, the answer is flagged for a human to look at.",
  },
  {
    icon: History,
    title: "Changes keep their history",
    text: "Overrides need a written reason and keep the previous outcome, so you can always see what changed and why.",
  },
  {
    icon: Scale,
    title: "Scores come with reasons",
    text: "Every score breaks down by rubric criterion, with the model's reasoning next to it.",
  },
];

export function HumanInTheLoop() {
  return (
    <Section className="bg-surface-2/60">
      <div className="grid items-center gap-12 lg:grid-cols-2">
        <div>
          <SectionHeading
            align="left"
            eyebrow="Human in the loop"
            title="AI does the interviewing. People make the call."
            description="Speed from automation, accountability from your team. The line between them is enforced in the system, not left to policy."
          />
          <ul className="mt-10 space-y-6">
            {POINTS.map((point, index) => (
              <li key={point.title}>
                <Reveal delay={index * 0.06} className="flex gap-4">
                  <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-surface text-primary shadow-sm ring-1 ring-border">
                    <point.icon className="size-5" aria-hidden />
                  </span>
                  <div>
                    <h3 className="font-semibold text-fg">{point.title}</h3>
                    <p className="mt-1 text-[15px] leading-7 text-muted-fg">{point.text}</p>
                  </div>
                </Reveal>
              </li>
            ))}
          </ul>
        </div>

        <Reveal delay={0.1}>
          <figure className="rounded-2xl border border-border bg-surface p-6 shadow-lg" aria-label="Example override record">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-fg">Decision</p>
              <Badge variant="outline">Example</Badge>
            </div>
            <div className="mt-4 rounded-xl bg-danger-subtle p-4">
              <p className="font-semibold text-fg">Fail</p>
              <p className="tabular text-sm text-muted-fg">7 / 8 points on scored questions</p>
            </div>
            <p className="mt-5 text-xs font-semibold uppercase tracking-wider text-muted-fg">Override history</p>
            <div className="mt-3 rounded-xl border border-border p-4">
              <p className="flex items-center gap-2 text-sm font-medium text-fg">
                <UserCheck className="size-4 text-primary" aria-hidden /> Pass → Fail
              </p>
              <p className="mt-2 text-[15px] leading-6 text-fg">
                Second stage was never answered; not enough evidence to pass.
              </p>
              <p className="mt-2 text-xs text-muted-fg">Recruiter · reason stored with the change</p>
            </div>
            <figcaption className="mt-4 flex items-center gap-2 text-sm text-muted-fg">
              <AlertTriangle className="size-4 text-warning" aria-hidden />
              High score, but a stage was skipped: a person caught what the number missed.
            </figcaption>
          </figure>
        </Reveal>
      </div>
    </Section>
  );
}
