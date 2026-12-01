// Vendored from openfrontio/OpenFrontIO (AGPL-3.0-or-later), commit 29a5c4119ae305d74145dd50954e98c425aa1b79.
// Source: https://github.com/openfrontio/OpenFrontIO/blob/29a5c4119ae305d74145dd50954e98c425aa1b79/packages/engine-api/src/game/SnapshotHeader.ts
// Unmodified copy - see src/vendor/openfront-core-29a5c41/README.md.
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
