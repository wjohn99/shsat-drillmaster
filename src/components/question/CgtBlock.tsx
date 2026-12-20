import type { CgtSpec } from "@/types";
import { MathText } from "@/lib/mathText";
import { cn } from "@/lib/utils";

type CgtBlockProps = {
  spec: CgtSpec;
  className?: string;
};

export function CgtBlock({ spec, className }: CgtBlockProps) {
  const { visual, sourceNote } = spec;

  return (
    <div className={cn("min-w-0 max-w-full space-y-3", className)}>
      {visual.type === "table" && <CgtTable visual={visual} />}
      {visual.type === "barChart" && <CgtBarChart visual={visual} />}
      {sourceNote ? (
        <p className="text-xs text-muted-foreground">{sourceNote}</p>
      ) : null}
    </div>
  );
}

function CgtTable({
  visual,
}: {
  visual: Extract<CgtSpec["visual"], { type: "table" }>;
}) {
  return (
    <div className="max-w-full overflow-x-auto rounded-lg border border-foreground/15 bg-muted/20">
      {visual.caption ? (
        <p className="border-b border-foreground/10 bg-muted/40 px-3 py-2 text-center text-sm font-medium">
          <MathText text={visual.caption} />
        </p>
      ) : null}
      <table className="w-max min-w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-foreground/20 bg-background">
            {visual.headers.map((h, i) => (
              <th
                key={i}
                scope="col"
                className="whitespace-normal px-3 py-2 text-left align-bottom font-semibold text-foreground"
              >
                <MathText text={h} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {visual.rows.map((row, ri) => (
            <tr key={ri} className="border-b border-foreground/10 last:border-0">
              {row.map((cell, ci) => (
                <td
                  key={ci}
                  className={cn(
                    "px-3 py-2 align-top text-foreground",
                    ci === 0 ? "whitespace-normal" : "whitespace-nowrap",
                  )}
                >
                  <MathText text={String(cell)} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CgtBarChart({
  visual,
}: {
  visual: Extract<CgtSpec["visual"], { type: "barChart" }>;
}) {
  const max = Math.max(1, ...visual.values.map((v) => Math.abs(v)));

  return (
    <div className="max-w-full rounded-lg border border-foreground/15 bg-muted/20 p-3 sm:p-4">
      {visual.title ? (
        <p className="mb-4 text-center text-sm font-medium text-foreground">{visual.title}</p>
      ) : null}
      <div className="grid grid-cols-[minmax(4.5rem,6.5rem)_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-3 sm:grid-cols-[minmax(6rem,8.5rem)_minmax(0,1fr)_auto] sm:gap-x-3">
        {visual.categories.map((cat, i) => {
          const v = visual.values[i] ?? 0;
          const pct = (Math.abs(v) / max) * 100;
          const label = `${v}${visual.valueSuffix ?? ""}`;
          return (
            <div key={i} className="contents">
              <span className="break-words text-right text-xs leading-snug text-muted-foreground sm:text-sm">
                {cat}
              </span>
              <div className="min-w-0 rounded bg-background/80">
                <div
                  className="h-7 rounded bg-primary/85"
                  style={{ width: `${Math.max(pct, 4)}%` }}
                  aria-hidden
                />
              </div>
              <span className="whitespace-nowrap text-xs font-medium tabular-nums text-foreground sm:text-sm">
                {label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
