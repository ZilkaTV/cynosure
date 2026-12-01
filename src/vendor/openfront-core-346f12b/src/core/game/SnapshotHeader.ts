// Vendored from openfrontio/OpenFrontIO (AGPL-3.0-or-later), commit 346f12b5cfd28afac161ae0d1192083316a0b8d8.
// Source: https://github.com/openfrontio/OpenFrontIO/blob/346f12b5cfd28afac161ae0d1192083316a0b8d8/packages/engine-api/src/game/SnapshotHeader.ts
// Unmodified copy - see src/vendor/openfront-core-346f12b/README.md.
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
