"use client";

import type { ComponentProps, ReactNode } from "react";
import { Tabs as TabsPrimitive } from "radix-ui";
import { cn } from "./lib/cn";

export const Tabs = TabsPrimitive.Root;

export function TabsList({ className, ...props }: ComponentProps<typeof TabsPrimitive.List>) {
  return (
    <TabsPrimitive.List
      className={cn("flex items-center gap-1 overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden shadow-[inset_0_-1px_0_var(--border)]", className)}
      {...props}
    />
  );
}

export function TabsTrigger({ className, ...props }: ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      className={cn(
        "relative inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap border-b-2 border-transparent px-3 text-sm font-medium text-muted-fg transition-colors hover:text-fg data-[state=active]:border-primary data-[state=active]:text-fg [&_svg]:size-4",
        className,
      )}
      {...props}
    />
  );
}

export function TabsContent({ className, ...props }: ComponentProps<typeof TabsPrimitive.Content>) {
  return <TabsPrimitive.Content className={cn("pt-5 focus-visible:outline-none", className)} {...props} />;
}

export interface FilterOption {
  value: string;
  label: ReactNode;
  count?: number;
  icon?: ReactNode;
}

/**
 * Tab-styled filter: changes what a list shows rather than switching panels,
 * so it's a group of pressed/unpressed buttons (no tabpanels to point at).
 */
export function FilterTabs({
  label,
  value,
  onValueChange,
  options,
  className,
  bare = false,
}: {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  options: FilterOption[];
  className?: string;
  /** Hide the baseline under the strip. */
  bare?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "flex items-center gap-1 overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        !bare && "shadow-[inset_0_-1px_0_var(--border)]",
        className,
      )}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onValueChange(option.value)}
            className={cn(
              "relative inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-3 text-sm font-medium transition-colors [&_svg]:size-4",
              active ? "border-primary text-fg" : "border-transparent text-muted-fg hover:text-fg",
            )}
          >
            {option.icon}
            {option.label}
            {option.count !== undefined && (
              <span className="tabular rounded-sm bg-surface-2 px-1.5 text-xs text-muted-fg">{option.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
