// Vendored from openfrontio/OpenFrontIO (AGPL-3.0-or-later), commit a7a5bb588f68e7facc9f448c12c886c08ed5bffe.
// Source: https://github.com/openfrontio/OpenFrontIO/blob/a7a5bb588f68e7facc9f448c12c886c08ed5bffe/packages/engine-api/src/game/SnapshotHeader.ts
// Unmodified copy - see src/vendor/openfront-core-a7a5bb5/README.md.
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
