// Vendored from openfrontio/OpenFrontIO (AGPL-3.0-or-later), commit 8981bf9c6de977b6f4102fc8880b68acee3fee6c.
// Source: https://github.com/openfrontio/OpenFrontIO/blob/8981bf9c6de977b6f4102fc8880b68acee3fee6c/packages/engine-api/src/game/SnapshotHeader.ts
// Unmodified copy - see src/vendor/openfront-core-8981bf9/README.md.
import { ClientID, GameConfig } from "../Schemas";
import { PlayerID, PlayerType } from "./GameTypes";

/** What a snapshot holds that a host needs before it can restore it. */
export interface SnapshotHeader {
  format: number;
  gitCommit: string;
  gameID: string | null;
  tick: number;
  gameConfig: GameConfig;
  /** The human players, by the clientID their intents must carry. */
  humans: { clientID: ClientID; name: string }[];
  /**
   * Every player the snapshot restores, in its order, with the name, clan tag
   * and type the restored player takes.
   */
  players: SnapshotHeaderPlayer[];
  /** The game's nations, in its order, as restored. */
  nations: SnapshotHeaderPlayer[];
  /** Every human the game lists, with a clientID or not. */
  humanIDs: PlayerID[];
  /**
   * The player of every Nation and Spawn execution record. Either adds its
   * player when the game has none by that id, so these are the players a
   * restored game can gain beyond `players`.
   */
  executionPlayerIDs: PlayerID[];
}

export interface SnapshotHeaderPlayer {
  id: PlayerID;
  name: string;
  clanTag: string | null;
  type: PlayerType;
}
