// Vendored from openfrontio/OpenFrontIO (AGPL-3.0-or-later), commit b73086031c1f2a42d468207b9a66ad6895585b12.
// Source: https://github.com/openfrontio/OpenFrontIO/blob/b73086031c1f2a42d468207b9a66ad6895585b12/packages/engine-api/src/game/SnapshotHeader.ts
// Unmodified copy - see src/vendor/openfront-core-b730860/README.md.
import { ClientID, GameConfig } from "../Schemas";

/** What a snapshot holds that a host needs before it can restore it. */
export interface SnapshotHeader {
  format: number;
  gitCommit: string;
  gameID: string | null;
  tick: number;
  gameConfig: GameConfig;
  /** The human players, by the clientID their intents must carry. */
  humans: { clientID: ClientID; name: string }[];
}
