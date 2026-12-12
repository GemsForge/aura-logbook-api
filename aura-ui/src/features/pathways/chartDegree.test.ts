import { describe, expect, it } from "vitest";
import { formatDegree, longitudeToSignDegree } from "./chartDegree";

describe("formatDegree", () => {
  it("truncates provider degrees to whole degrees and arc minutes", () => {
    expect(formatDegree("29.434813105926196")).toBe("29°26′");
    expect(formatDegree("12")).toBe("12°");
    expect(formatDegree("0")).toBe("0°");
    expect(formatDegree("14.9999")).toBe("14°59′");
  });

  it("never rounds a late-sign position up to 30°", () => {
    expect(formatDegree("29.9999")).toBe("29°59′");
  });

  it("does not lose a minute to binary rounding", () => {
    expect(formatDegree("14.35")).toBe("14°21′");
  });

  it("appends a degree sign to non-numeric text only when it has none", () => {
    expect(formatDegree("not a number")).toBe("not a number°");
    expect(formatDegree("12°")).toBe("12°");
  });
});

describe("longitudeToSignDegree", () => {
  it("reduces absolute ecliptic longitude into the 30° sign", () => {
    expect(longitudeToSignDegree(245.5)).toBe(5.5);
    expect(longitudeToSignDegree(0)).toBe(0);
    expect(longitudeToSignDegree(359.75)).toBe(29.75);
    expect(longitudeToSignDegree(-10)).toBe(20);
  });
});
