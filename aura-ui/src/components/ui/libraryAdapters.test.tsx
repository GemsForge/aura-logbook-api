import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PhotoUploadButton } from "./PhotoUploadButton";
import SegmentedToggle from "./SegmentedToggle";
import { TintedStat } from "./TintedStat";

/** Behavior Aura adds around the library's button, segmented styles and stat tile. */
describe("library adapters", () => {
  it("opens the photo chooser from a named button and reports the chosen files", () => {
    const onChange = vi.fn();
    const { container } = render(<PhotoUploadButton label="Add photos to this entry" onChange={onChange}>Add photos</PhotoUploadButton>);
    const input = container.querySelector<HTMLInputElement>("input[type=file]")!;
    const chooser = vi.spyOn(input, "click");
    fireEvent.click(screen.getByRole("button", { name: "Add photos to this entry" }));
    expect(chooser).toHaveBeenCalledOnce();
    fireEvent.change(input, { target: { files: [new File(["x"], "leaf.png", { type: "image/png" })] } });
    expect(onChange).toHaveBeenCalledOnce();
  });

  it("marks only the current segment as pressed and reports a new choice", () => {
    const onChange = vi.fn();
    render(<SegmentedToggle label="Insights period" value="week" onChange={onChange} options={[{ value: "week", label: "Week" }, { value: "month", label: "Month" }]} />);
    expect(screen.getByRole("group", { name: "Insights period" })).toHaveClass("gf-segmented");
    expect(screen.getByRole("button", { name: "Week" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Month" })).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(screen.getByRole("button", { name: "Month" }));
    expect(onChange).toHaveBeenCalledWith("month");
  });

  it("pairs a stat tint with a readable text color and leaves untinted tiles to the theme", () => {
    const { container, rerender } = render(<TintedStat label="Energy" value="3.0" tint="#1B1B1B" />);
    const tile = container.querySelector<HTMLElement>(".aura-stat")!;
    expect(tile.style.getPropertyValue("--aura-stat-fill")).toBe("#1B1B1B");
    expect(tile.style.getPropertyValue("--aura-stat-ink").toUpperCase()).toMatch(/^#F/);
    rerender(<TintedStat label="Energy" value="3.0" />);
    expect(container.querySelector(".aura-stat")).not.toHaveClass("aura-stat--tinted");
  });
});
