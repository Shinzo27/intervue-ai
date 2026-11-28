const FACTS = [
  { value: "2", label: "independent models score every answer" },
  { value: "12", label: "permission-checked tools the AI acts through" },
  { value: "0", label: "accounts candidates need to create" },
  { value: "1", label: "immutable pipeline version per published job" },
];

/** Product facts, all true of the shipped system (see docs/ai.md). */
export function Proof() {
  return (
    <section aria-label="Product facts" className="border-y border-border bg-surface px-4 py-10 sm:px-6">
      <dl className="mx-auto grid max-w-6xl grid-cols-2 gap-8 md:grid-cols-4">
        {FACTS.map((fact) => (
          <div key={fact.label} className="text-center">
            <dt className="sr-only">{fact.label}</dt>
            <dd>
              <span className="tabular block text-4xl font-bold tracking-tight text-fg">{fact.value}</span>
              <span className="mt-1 block text-sm text-muted-fg">{fact.label}</span>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
