// Vendored from openfrontio/OpenFrontIO (AGPL-3.0-or-later), commit b6cf48a1f2a77531e1e42b17e82b757c2f0e020f.
// Source: https://github.com/openfrontio/OpenFrontIO/blob/b6cf48a1f2a77531e1e42b17e82b757c2f0e020f/packages/engine-api/src/game/MapFiles.ts
// Unmodified copy - see src/vendor/openfront-core-b6cf48a/README.md.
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
