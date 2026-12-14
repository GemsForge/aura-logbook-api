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
  const absolute = Math.abs(numeric);
  const scaled = absolute * 60;
  // A tolerance of a few units in the last place absorbs binary rounding (14.35 * 60 = 860.999…
  // becomes 861) without lifting genuinely late values: 29.999999999 * 60 = 1799.99999994 stays 1799.
  const tolerance = scaled * Number.EPSILON * 8;
  // The cap keeps the result inside the value's own whole degree, so it never carries into the next one.
  const totalMinutes = Math.min(Math.floor(scaled + tolerance), Math.floor(absolute) * 60 + 59);
  const degrees = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const sign = numeric < 0 && totalMinutes > 0 ? "-" : "";
  return minutes === 0 ? `${sign}${degrees}°` : `${sign}${degrees}°${minutes}′`;
}

/**
 * Converts an absolute ecliptic longitude (0–360°) into the degree within its 30° sign,
 * e.g. `245.5` -> `5.5`. Used only when a provider omits the in-sign `degree` field.
 * The remainder is cleaned to 12 decimals so binary noise from the larger longitude
 * (330.15 % 30 = 0.149999…) can't cost a minute; the result is always in [0, 30).
 */
export function longitudeToSignDegree(longitude: number): number {
  // `%` is exact for finite doubles; only negative longitudes need the +30 shift.
  const remainder = longitude % 30;
  const inSign = remainder < 0 ? remainder + 30 : remainder;
  if (inSign >= 30) return 0;
  const cleaned = Number(inSign.toFixed(12));
  // Rounding a value a hair below 30 must not produce 30; keep the unrounded value then.
  return cleaned < 30 ? cleaned : inSign;
}
