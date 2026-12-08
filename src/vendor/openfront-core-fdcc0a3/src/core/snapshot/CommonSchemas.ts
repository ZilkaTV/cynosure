// Vendored from openfrontio/OpenFrontIO (AGPL-3.0-or-later), commit fdcc0a3e211fad86077a029a2d6a5346aa038615.
// Source: https://github.com/openfrontio/OpenFrontIO/blob/fdcc0a3e211fad86077a029a2d6a5346aa038615/packages/engine/src/snapshot/CommonSchemas.ts
// Modified for this vendor build (scripts/vendor-engine-packages.mjs): workspace package imports (@openfront/*, resources/*) rewritten to relative paths.
import {
  Cell,
  Nation,
  PlayerInfo,
  PlayerType,
  UnitType,
} from "../game/GameTypes";
import { z } from "zod";
import type { SnapshotReader } from "./SnapshotContext";

// Player and client ids key plain objects (stats, view data). One that names
// an Object.prototype member, such as "__proto__", would reach the prototype.
const zObjectKey = () =>
  z.string().refine((k) => !(k in Object.prototype), "reserved id");

export const PlayerInfoSchema = z.object({
  name: z.string(),
  playerType: z.enum(PlayerType),
  clientID: zObjectKey().nullable(),
  id: zObjectKey(),
  isLobbyCreator: z.boolean(),
  clanTag: z.string().nullable(),
  friends: z.array(z.string()),
  teamIndex: z.number().int().nullable(),
  nationFlag: z.string().nullable(),
});
export type PlayerInfoData = z.infer<typeof PlayerInfoSchema>;

export function playerInfoData(info: PlayerInfo): PlayerInfoData {
  return {
    name: info.name,
    playerType: info.playerType,
    clientID: info.clientID,
    id: info.id,
    isLobbyCreator: info.isLobbyCreator,
    clanTag: info.clanTag,
    friends: [...info.friends],
    teamIndex: info.teamIndex,
    nationFlag: info.nationFlag,
  };
}

export function newPlayerInfo(d: PlayerInfoData): PlayerInfo {
  return new PlayerInfo(
    d.name,
    d.playerType,
    d.clientID,
    d.id,
    d.isLobbyCreator,
    d.clanTag,
    d.friends,
    d.teamIndex,
    d.nationFlag,
  );
}

/**
 * Resolves stored player info to the game's own PlayerInfo object when one
 * exists, so identity matches between executions and players, as it does in
 * a live game.
 */
export function readPlayerInfo(d: PlayerInfoData, r: SnapshotReader) {
  return r.game.findPlayerInfo(d.id) ?? newPlayerInfo(d);
}

export const CellSchema = z.object({ x: z.number(), y: z.number() });

export function cellData(c: Cell): { x: number; y: number } {
  return { x: c.x, y: c.y };
}

export function newCell(d: { x: number; y: number }): Cell {
  return new Cell(d.x, d.y);
}

export const NationSchema = z.object({
  spawnCell: CellSchema.nullable(),
  playerInfo: PlayerInfoSchema,
});

export function nationData(n: Nation): z.infer<typeof NationSchema> {
  return {
    spawnCell: n.spawnCell ? cellData(n.spawnCell) : null,
    playerInfo: playerInfoData(n.playerInfo),
  };
}

export const UnitTypeSchema = z.enum(UnitType);
