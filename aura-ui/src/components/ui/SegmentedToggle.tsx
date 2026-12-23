/** Props for {@link SegmentedToggle}. */
export interface SegmentedToggleProps<T extends string> {
  /** Accessible name for the group, e.g. "Insights period". */
  label: string;
  options: ReadonlyArray<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
  /** Optional id of the region the choice controls (sets aria-controls on each option). */
  controls?: string;
}

/**
 * Markup for the library's `.gf-segmented` control, which has no React version yet. All styling comes from
 * `@gemsforge/tokens/components.css`; each option is a toggle button with aria-pressed.
 */
export default function SegmentedToggle<T extends string>({ label, options, value, onChange, controls }: SegmentedToggleProps<T>) {
  return (
    <div role="group" aria-label={label} className="gf-segmented">
      {options.map((option) => (
        <button key={option.value} type="button" aria-pressed={option.value === value} aria-controls={controls} onClick={() => onChange(option.value)}>
          {option.label}
        </button>
      ))}
    </div>
  );
}
