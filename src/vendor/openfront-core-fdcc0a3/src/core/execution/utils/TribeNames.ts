// Vendored from openfrontio/OpenFrontIO (AGPL-3.0-or-later), commit fdcc0a3e211fad86077a029a2d6a5346aa038615.
// Source: https://github.com/openfrontio/OpenFrontIO/blob/fdcc0a3e211fad86077a029a2d6a5346aa038615/packages/engine-lib/src/execution/utils/TribeNames.ts
// Modified for this vendor build (scripts/vendor-engine-packages.mjs): workspace package imports (@openfront/*, resources/*) rewritten to relative paths.
import type { GameMapId } from "../../game/GameTypes";
import {
  type CustomTribe,
  type MapInfo,
  maps,
} from "../../game/Maps.gen";
import tribeNameThemesData from "../../../../resources/tribeNameThemes.json";

export interface TribeNameData {
  prefixes: string[];
  suffixes: string[];
  customTribes?: CustomTribe[];
}

interface TribeNameTheme {
  prefixes: string[];
  suffixes: string[];
}

const tribeNameThemes: Record<string, TribeNameTheme> = tribeNameThemesData;

/** Look up MapInfo by GameMapType. */
function getMapInfo(mapType: GameMapId): MapInfo | undefined {
  return maps.find((m) => m.type === mapType);
}

/**
 * Resolve tribe name data for a given map type.
 *
 * Priority:
 * 1. Custom tribes from the map's info.json (used as-is, no prefix/suffix)
 * 2. Theme-based names (prefix + suffix) from the referenced theme
 * 3. Default theme if no theme is specified or the referenced theme is missing
 */
export function resolveTribeNameData(mapType?: GameMapId): TribeNameData {
  if (mapType !== undefined) {
    const mapInfo = getMapInfo(mapType);
    if (mapInfo !== undefined) {
      const themeNames =
        mapInfo.themes !== undefined && mapInfo.themes.length > 0
          ? mapInfo.themes
          : ["default"];

      const mergedPrefixes: string[] = [];
      const mergedSuffixes: string[] = [];

      for (const themeName of themeNames) {
        const theme = tribeNameThemes[themeName];
        if (theme === undefined) {
          console.warn(
            `[TribeNames] Map "${mapType}" references unknown tribe name theme "${themeName}". Skipping.`,
          );
          continue;
        }
        mergedPrefixes.push(...theme.prefixes);
        mergedSuffixes.push(...theme.suffixes);
      }

      // If all themes were unknown, fall back to default.
      if (mergedPrefixes.length === 0 || mergedSuffixes.length === 0) {
        const defaultTheme = tribeNameThemes["default"];
        if (defaultTheme === undefined) {
          throw new Error(
            "[TribeNames] Default theme is missing from tribeNameThemes.json",
          );
        }
        mergedPrefixes.push(...defaultTheme.prefixes);
        mergedSuffixes.push(...defaultTheme.suffixes);
      }

      return {
        prefixes: mergedPrefixes,
        suffixes: mergedSuffixes,
        customTribes:
          mapInfo.customTribes !== undefined && mapInfo.customTribes.length > 0
            ? mapInfo.customTribes
            : undefined,
      };
    }
  }

  // No map type or map not found — use default theme.
  const defaultTheme = tribeNameThemes["default"];
  if (defaultTheme === undefined) {
    throw new Error(
      "[TribeNames] Default theme is missing from tribeNameThemes.json",
    );
  }
  return {
    prefixes: defaultTheme.prefixes,
    suffixes: defaultTheme.suffixes,
  };
}
