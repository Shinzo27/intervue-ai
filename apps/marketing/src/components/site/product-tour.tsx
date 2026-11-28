"use client";

import Image from "next/image";
import { ClipboardCheck, LayoutDashboard, MessagesSquare } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@repo/ui/tabs";
import { Section, SectionHeading } from "./section";

const TOUR = [
  {
    value: "review",
    label: "Review",
    icon: ClipboardCheck,
    title: "Evidence before every decision",
    text: "Each answer with its criterion scores, both models' evaluations and the conversation, next to the decision panel.",
    image: { src: "/product/review.webp", width: 1440, height: 900, alt: "Application review with per-question scores, model evaluations and the decision panel." },
  },
  {
    value: "dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
    title: "What needs you, first",
    text: "Open jobs, interviews in progress and finished interviews waiting on a decision, with the AI's recent activity alongside.",
    image: { src: "/product/dashboard.webp", width: 1440, height: 900, alt: "Recruiter dashboard with job and interview counts, a needs-attention list and an AI activity feed." },
  },
  {
    value: "interview",
    label: "Candidate interview",
    icon: MessagesSquare,
    title: "An interview candidates finish",
    text: "A calm, conversational interview on any device. No account to create, progress saved, and a clear explanation of who decides.",
    image: { src: "/product/interview.webp", width: 780, height: 1560, alt: "The candidate interview on a phone: the AI asks a question and the candidate's answer appears as a chat bubble." },
  },
];

export function ProductTour() {
  return (
    <Section id="product">
      <SectionHeading
        eyebrow="Product"
        title="Built for the people on both sides of the interview"
        description="Real screens from the product, not mock-ups."
      />
      <Tabs defaultValue="review" className="mt-12">
        <TabsList className="mx-auto w-fit max-w-full">
          {TOUR.map((item) => (
            <TabsTrigger key={item.value} value={item.value}>
              <item.icon /> {item.label}
            </TabsTrigger>
          ))}
        </TabsList>
        {TOUR.map((item) => (
          <TabsContent key={item.value} value={item.value} className="pt-10">
            <div className="grid items-center gap-10 lg:grid-cols-[1fr_2fr]">
              <div>
                <h3 className="text-2xl font-bold tracking-tight text-fg">{item.title}</h3>
                <p className="mt-3 text-lg leading-8 text-muted-fg">{item.text}</p>
              </div>
              <div
                className={
                  item.value === "interview"
                    ? "mx-auto w-full max-w-[300px] overflow-hidden rounded-[2rem] border-[6px] border-fg/90 shadow-lg"
                    : "overflow-hidden rounded-xl border border-border shadow-lg"
                }
              >
                <Image
                  src={item.image.src}
                  alt={item.image.alt}
                  width={item.image.width}
                  height={item.image.height}
                  sizes={item.value === "interview" ? "300px" : "(min-width: 1024px) 740px, 100vw"}
                  className="h-auto w-full"
                />
              </div>
            </div>
          </TabsContent>
        ))}
      </Tabs>
    </Section>
  );
}
