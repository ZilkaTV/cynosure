// Vendored from openfrontio/OpenFrontIO (AGPL-3.0-or-later), commit 8709f29dea742d57dd227030e101d605bd161d9d.
// Source: https://github.com/openfrontio/OpenFrontIO/blob/8709f29dea742d57dd227030e101d605bd161d9d/packages/engine-api/src/game/MapFiles.ts
// Unmodified copy - see src/vendor/openfront-core-8709f29/README.md.
import { GameMapId, GameMapSize } from "./GameTypes";
import type { MapManifest } from "./MapManifest";

/**
 * The files one map needs at one size, already loaded: the engine gets
 * these in its init message and never fetches. Normal games use map.bin
 * and map4x.bin, compact ones map4x.bin and map16x.bin.
 */
export interface MapFiles {
  map: GameMapId;
  mapSize: GameMapSize;
  manifest: MapManifest;
  mapBin?: Uint8Array;
  map4xBin?: Uint8Array;
  map16xBin?: Uint8Array;
}

export type {
  AdditionalNation,
  LayerPlacement,
  MapLayer,
  MapManifest,
  MapMetadata,
  Nation,
} from "./MapManifest";
