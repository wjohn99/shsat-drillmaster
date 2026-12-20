// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { CgtBlock } from "@/components/question/CgtBlock";
import { HotSpotBlock } from "@/components/question/HotSpotBlock";
import { PassageBody } from "@/components/exam/PassageBody";
import { loadRevisedBank } from "@/data/questionCatalog";
import { diagnosticPassages } from "@/data/diagnosticPassages";

afterEach(cleanup);

describe("figure display", () => {
  it("keeps bar values outside the bars so short bars stay readable", () => {
    const question = loadRevisedBank().questions.find((item) => item.id === "MATH-DAT-114");
    expect(question?.cgt?.visual.type).toBe("barChart");
    render(<CgtBlock spec={question!.cgt!} />);
    expect(screen.getByText("4 students")).toBeTruthy();
    expect(screen.getByText("18 students")).toBeTruthy();
    const bar = screen.getByText("4 students").previousElementSibling;
    expect(bar?.textContent).toBe("");
  });

  it("renders the diagnostic nesting counts as a table", () => {
    const passage = diagnosticPassages.find((item) => item.id === "RC-DX-INF1");
    render(<PassageBody text={passage!.body} />);
    expect(screen.getByRole("table")).toBeTruthy();
    expect(screen.getByText("Where Counted")).toBeTruthy();
    expect(screen.getByText("Tens of thousands of nesting turtles (film)")).toBeTruthy();
    expect(screen.getByText("702 nests")).toBeTruthy();
  });

  it("shows the correct hot spot without crashing", () => {
    render(
      <HotSpotBlock
        spec={{
          imageSrc: "/diagram.png",
          spots: [{ id: "a", left: 10, top: 10, width: 20, height: 20 }],
          correctSpotId: "a",
        }}
        selectedId="a"
        onSelect={() => {}}
        showSolution
      />,
    );
    expect(screen.getByRole("button", { name: "Region a" }).className).toMatch(/border-success/);
  });
});
