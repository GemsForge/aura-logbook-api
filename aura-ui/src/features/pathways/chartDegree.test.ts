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
    // Values a hair below a whole degree must not be carried over by the rounding tolerance.
    expect(formatDegree("29.999999999")).toBe("29°59′");
    expect(formatDegree("12.999999999")).toBe("12°59′");
    expect(formatDegree("0.999999999")).toBe("0°59′");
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

  it("doesn't lose a minute to binary noise from a large longitude", () => {
    expect(longitudeToSignDegree(330.15)).toBe(0.15);
    expect(formatDegree(String(longitudeToSignDegree(30.15)))).toBe("0°9′");
    expect(formatDegree(String(longitudeToSignDegree(245.35)))).toBe("5°21′");
    expect(formatDegree(String(longitudeToSignDegree(59.999999999)))).toBe("29°59′");
  });
});
