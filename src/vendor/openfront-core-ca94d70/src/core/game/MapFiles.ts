// Vendored from openfrontio/OpenFrontIO (AGPL-3.0-or-later), commit ca94d7040cb3940d4c5cbc587ae5c7dbcb81865b.
// Source: https://github.com/openfrontio/OpenFrontIO/blob/ca94d7040cb3940d4c5cbc587ae5c7dbcb81865b/packages/engine-api/src/game/MapFiles.ts
// Unmodified copy - see src/vendor/openfront-core-ca94d70/README.md.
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
