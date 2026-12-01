// Vendored from openfrontio/OpenFrontIO (AGPL-3.0-or-later), commit a7a5bb588f68e7facc9f448c12c886c08ed5bffe.
// Source: https://github.com/openfrontio/OpenFrontIO/blob/a7a5bb588f68e7facc9f448c12c886c08ed5bffe/packages/engine-api/src/game/MapFiles.ts
// Unmodified copy - see src/vendor/openfront-core-a7a5bb5/README.md.
import { GameMapSize, GameMapType } from "./GameTypes";
import type { MapManifest } from "./MapManifest";

/**
 * The files one map needs at one size, already loaded: the engine gets
 * these in its init message and never fetches. Normal games use map.bin
 * and map4x.bin, compact ones map4x.bin and map16x.bin.
 */
export interface MapFiles {
  map: GameMapType;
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
