import { Sparkles } from "lucide-react";

export function Logo() {
  return (
    <span className="flex items-center gap-2.5">
      <span className="grid size-8 place-items-center rounded-lg bg-primary text-on-primary shadow-sm">
        <Sparkles className="size-4" aria-hidden />
      </span>
      <span className="text-base font-bold tracking-tight text-fg">Intervue AI</span>
    </span>
  );
}
