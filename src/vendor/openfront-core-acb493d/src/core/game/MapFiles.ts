// Vendored from openfrontio/OpenFrontIO (AGPL-3.0-or-later), commit acb493d8b6cefc06f32b788b20730fbad7d19df9.
// Source: https://github.com/openfrontio/OpenFrontIO/blob/acb493d8b6cefc06f32b788b20730fbad7d19df9/packages/engine-api/src/game/MapFiles.ts
// Unmodified copy - see src/vendor/openfront-core-acb493d/README.md.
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
