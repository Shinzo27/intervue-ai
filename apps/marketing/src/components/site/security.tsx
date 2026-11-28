import { Building2, KeyRound, Lock, ScrollText } from "lucide-react";
import { Reveal } from "./reveal";
import { Section, SectionHeading } from "./section";

const ITEMS = [
  {
    icon: Building2,
    title: "Tenant isolation",
    text: "Every query is scoped to your organization on the server, never from anything the browser sends.",
  },
  {
    icon: KeyRound,
    title: "Links, not accounts",
    text: "A candidate's link opens exactly one interview, expires, and shows only what that candidate should see.",
  },
  {
    icon: Lock,
    title: "Roles and permissions",
    text: "Owner, admin, recruiter and interviewer roles, checked on every request. The AI holds its own, narrower set.",
  },
  {
    icon: ScrollText,
    title: "Audit trail",
    text: "AI actions are recorded with the tool that performed them, so you can tell what a person did from what the AI did.",
  },
];

export function Security() {
  return (
    <Section id="security">
      <SectionHeading
        eyebrow="Security and audit"
        title="Designed to be accountable"
        description="Hiring decisions affect people's lives. The system is built so you can explain every one."
      />
      <ul className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {ITEMS.map((item, index) => (
          <li key={item.title}>
            <Reveal delay={index * 0.06} className="h-full rounded-2xl border border-border bg-surface p-6 shadow-sm">
              <item.icon className="size-6 text-primary" aria-hidden />
              <h3 className="mt-4 font-semibold text-fg">{item.title}</h3>
              <p className="mt-2 text-[15px] leading-7 text-muted-fg">{item.text}</p>
            </Reveal>
          </li>
        ))}
      </ul>
    </Section>
  );
}
