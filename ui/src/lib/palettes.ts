/**
 * Color palettes offered in Profile settings. `neutral` is the built-in token
 * set in index.css; every other id has a hue in palettes.css and is listed in
 * the startup script in index.html.
 */
export const PALETTES = [
  { id: "neutral", label: "Neutral" },
  { id: "ocean", label: "Ocean" },
  { id: "forest", label: "Forest" },
  { id: "violet", label: "Violet" },
  { id: "ember", label: "Ember" },
] as const;

export type PaletteId = (typeof PALETTES)[number]["id"];

export function isPaletteId(value: unknown): value is PaletteId {
  return PALETTES.some((palette) => palette.id === value);
}
