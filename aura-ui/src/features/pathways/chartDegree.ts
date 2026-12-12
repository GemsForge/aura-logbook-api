/**
 * Formats a provider degree for display as whole degrees and arc minutes, for example
 * `29.4348` -> `29°26′`. Minutes are truncated, not rounded, as in conventional chart
 * notation, so a position never rounds up into the next degree or sign
 * (`29.9999` -> `29°59′`, never `30°`). Minutes are omitted when they are zero (`12` -> `12°`).
 * Non-numeric provider text is shown as given, with a degree sign appended only when it has none.
 */
export function formatDegree(value: string): string {
  const numeric = Number(value);
  if (value.trim() === "" || !Number.isFinite(numeric)) return value.trimEnd().endsWith("°") ? value : `${value}°`;
  // The small epsilon keeps binary rounding (e.g. 14.35 * 60 = 860.999…) from dropping a minute.
  const totalMinutes = Math.floor(Math.abs(numeric) * 60 + 1e-6);
  const degrees = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const sign = numeric < 0 && totalMinutes > 0 ? "-" : "";
  return minutes === 0 ? `${sign}${degrees}°` : `${sign}${degrees}°${minutes}′`;
}

/**
 * Converts an absolute ecliptic longitude (0–360°) into the degree within its 30° sign,
 * e.g. `245.5` -> `5.5`. Used only when a provider omits the in-sign `degree` field.
 */
export function longitudeToSignDegree(longitude: number): number {
  return ((longitude % 30) + 30) % 30;
}
