import { ChevronDown } from "lucide-react";
import { Section, SectionHeading } from "./section";

const QUESTIONS = [
  {
    q: "Does the AI decide who gets hired?",
    a: "No. The AI asks the questions, scores the answers against your rubric and can recommend an outcome. A person on your team makes the decision and can override any recommendation with a reason.",
  },
  {
    q: "Do candidates need an account?",
    a: "No. Each candidate gets a private link that opens only their interview. They can refresh or come back later and continue where they left off.",
  },
  {
    q: "How are answers scored?",
    a: "Against the rubric you write for each question. The same prompt runs on two models; if they agree closely the scores are averaged, and if they disagree by more than 20 points the answer is flagged for a person to review.",
  },
  {
    q: "What happens if I change a pipeline after publishing a job?",
    a: "Nothing changes for that job. Publishing freezes a version of the pipeline, so every candidate for a job is interviewed on exactly the same questions and rubric.",
  },
  {
    q: "Can I see what the AI did?",
    a: "Yes. The audit trail separates actions by people from actions by the AI, and AI actions record the tool they used.",
  },
];

export function Faq() {
  return (
    <Section id="faq">
      <SectionHeading eyebrow="FAQ" title="Questions teams ask first" />
      <div className="mx-auto mt-12 max-w-3xl divide-y divide-border rounded-2xl border border-border bg-surface shadow-sm">
        {QUESTIONS.map((item) => (
          <details key={item.q} className="group px-6">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-left font-semibold text-fg [&::-webkit-details-marker]:hidden">
              {item.q}
              <ChevronDown className="size-5 shrink-0 text-muted-fg transition-transform duration-200 group-open:rotate-180" aria-hidden />
            </summary>
            <p className="pb-5 text-[15px] leading-7 text-muted-fg">{item.a}</p>
          </details>
        ))}
      </div>
    </Section>
  );
}
