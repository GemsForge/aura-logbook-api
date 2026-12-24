/**
 * Marks a Joy or Material popup that opens from inside a library Dialog. React Aria hides everything outside
 * an open dialog from assistive technology and closes it on an outside press; this attribute tells it the
 * popup belongs to the dialog. Spread it on the element that is moved to the end of the page.
 */
export const topLayerProps: object = { "data-react-aria-top-layer": "true" };
