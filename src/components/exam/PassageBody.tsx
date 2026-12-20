import type { ReactNode } from "react";
import { MathText } from "@/lib/mathText";
import { splitPassageBlocks, type AsciiTable, type AsciiTableCell } from "@/lib/asciiTable";
import { cn } from "@/lib/utils";

type PassageBodyProps = {
  text: string;
  className?: string;
  paragraphClassName?: string;
  /** Render a source slice. Used by the highlighter so offsets stay on the original passage. */
  renderSlice?: (slice: string, sourceStart: number) => ReactNode;
};

function Slice({
  cell,
  blockStart,
  renderSlice,
}: {
  cell: AsciiTableCell;
  blockStart: number;
  renderSlice?: PassageBodyProps["renderSlice"];
}) {
  const sourceStart = blockStart + cell.start;
  if (renderSlice) {
    return (
      <span data-src-start={sourceStart}>{renderSlice(cell.text, sourceStart)}</span>
    );
  }
  return <MathText text={cell.text} />;
}

function PassageTable({
  table,
  blockStart,
  renderSlice,
}: {
  table: AsciiTable;
  blockStart: number;
  renderSlice?: PassageBodyProps["renderSlice"];
}) {
  return (
    <div className="max-w-full overflow-x-auto rounded-lg border border-foreground/15 bg-muted/20">
      <table className="w-full min-w-[16rem] border-collapse text-sm">
        <thead>
          <tr className="border-b border-foreground/20 bg-background">
            {table.headers.map((header, index) => (
              <th
                key={index}
                scope="col"
                className="px-3 py-2 text-left align-bottom font-semibold text-foreground"
              >
                <Slice cell={header} blockStart={blockStart} renderSlice={renderSlice} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, rowIndex) => (
            <tr key={rowIndex} className="border-b border-foreground/10 last:border-0">
              {row.map((cell, cellIndex) => (
                <td key={cellIndex} className="px-3 py-2 align-top text-foreground">
                  <Slice cell={cell} blockStart={blockStart} renderSlice={renderSlice} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function PassageBody({
  text,
  className,
  paragraphClassName,
  renderSlice,
}: PassageBodyProps) {
  const blocks = splitPassageBlocks(text);

  return (
    <div className={cn("space-y-4", className)}>
      {blocks.map((block, index) =>
        block.kind === "table" ? (
          <PassageTable
            key={`table-${block.start}`}
            table={block.table}
            blockStart={block.start}
            renderSlice={renderSlice}
          />
        ) : (
          <p
            key={`prose-${block.start}`}
            data-src-start={renderSlice ? block.start : undefined}
            className={cn(
              "whitespace-pre-wrap leading-relaxed",
              index === blocks.length - 1 ? "mb-0" : null,
              paragraphClassName,
            )}
          >
            {renderSlice ? renderSlice(block.text, block.start) : block.text}
          </p>
        ),
      )}
    </div>
  );
}
