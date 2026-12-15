// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const jedBatchApprove = vi.fn(async () => undefined);
const jedResetApprovals = vi.fn(async () => undefined);

vi.mock("@/contexts/QuestionReviewContext", () => ({
  useQuestionReviews: () => ({ jedBatchApprove, jedResetApprovals }),
}));

import { JedBatchApproveBar } from "@/components/bank/JedBatchApproveBar";

function Harness({ candidateIds }: { candidateIds: string[] }) {
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  return (
    <JedBatchApproveBar
      candidateIds={candidateIds}
      selectedIds={selected}
      selecting={selecting}
      onSelectingChange={setSelecting}
      onSelectionChange={setSelected}
    />
  );
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("JedBatchApproveBar", () => {
  it("approves every selected question after confirmation", async () => {
    render(<Harness candidateIds={["MATH-ALG-001", "MATH-ALG-002"]} />);
    fireEvent.click(screen.getByRole("button", { name: /batch approve/i }));
    fireEvent.click(screen.getByRole("button", { name: /select all shown/i }));
    expect(screen.getByText("2 of 2 provisional selected")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /^approve 2$/i }));
    expect(jedBatchApprove).not.toHaveBeenCalled();
    expect(screen.getByText(/MATH-ALG-001, MATH-ALG-002/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /^approve$/i }));
    await waitFor(() =>
      expect(jedBatchApprove).toHaveBeenCalledWith(["MATH-ALG-001", "MATH-ALG-002"]),
    );
  });

  it("is disabled when no provisional questions are shown", () => {
    render(<Harness candidateIds={[]} />);
    expect(
      (screen.getByRole("button", { name: /batch approve/i }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });
});
