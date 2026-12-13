import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MathText } from "@/lib/mathText";

function html(text: string) {
  return renderToStaticMarkup(<MathText text={text} />);
}

function fractions(text: string) {
  const out = html(text);
  return [...out.matchAll(/<span class="math-num">(.*?)<\/span>.*?<span class="math-den">(.*?)<\/span>/g)].map(
    (m) => `${m[1]}|${m[2]}`,
  );
}

describe("MathText fractions", () => {
  it("stacks algebra fractions with parentheses", () => {
    expect(fractions("x = (y + 5)/3")).toEqual(["y + 5|3"]);
    expect(fractions("90/(y + 1) = 3x + 6")).toEqual(["90|y + 1"]);
    expect(fractions("x = (y − 5)/3")).toEqual(["y − 5|3"]);
  });

  it("stacks terms with a variable", () => {
    expect(fractions("x = y/3 + 5")).toEqual(["y|3"]);
    expect(fractions("Solve 3x/4 = 6")).toEqual(["3x|4"]);
    expect(fractions("b²/a is positive")).toEqual(["b²|a"]);
  });

  it("keeps plain number fractions and mixed numbers working", () => {
    expect(fractions("Each bead is worth 3/4 of a blue bead")).toEqual(["3|4"]);
    expect(html("2 1/2 cups")).toContain('class="math-whole">2<');
    expect(fractions("18 × 4/3 = 24")).toEqual(["4|3"]);
  });

  it("leaves words, units and links alone", () => {
    expect(fractions("Choose and/or between his/her options")).toEqual([]);
    expect(fractions("The car moves at 5 m/s")).toEqual([]);
    expect(fractions("See https://stepprephub.com/question/MATH-ALG-015")).toEqual([]);
    expect(fractions("A/B testing")).toEqual([]);
  });

  it("keeps surrounding text", () => {
    const out = html("x = (y + 5)/3 exactly");
    expect(out.replace(/<[^>]+>/g, "")).toBe("x = y + 53 exactly");
  });
});
