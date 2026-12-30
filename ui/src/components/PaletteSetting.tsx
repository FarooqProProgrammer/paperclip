import { RadioCardGroup } from "@/components/ui/radio-card";
import { useTheme } from "@/context/ThemeContext";
import { isPaletteId, PALETTES } from "@/lib/palettes";

/** Per-browser color palette choice; applies to both light and dark. */
export function PaletteSetting() {
  const { palette, setPalette } = useTheme();

  return (
    <div className="space-y-2">
      <h2 className="text-sm font-medium">Color palette</h2>
      <p className="text-sm text-muted-foreground">
        Applies to this browser, in light and dark.
      </p>
      <RadioCardGroup
        ariaLabel="Color palette"
        className="sm:grid-cols-5"
        value={palette}
        onValueChange={(value) => {
          if (isPaletteId(value)) setPalette(value);
        }}
        options={PALETTES.map(({ id, label }) => ({ value: id, title: label }))}
      />
    </div>
  );
}
