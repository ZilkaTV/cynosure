// Vendored from openfrontio/OpenFrontIO (AGPL-3.0-or-later), commit 8981bf9c6de977b6f4102fc8880b68acee3fee6c.
// Source: https://github.com/openfrontio/OpenFrontIO/blob/8981bf9c6de977b6f4102fc8880b68acee3fee6c/packages/engine-lib/src/game/SpawnImmunity.ts
// Modified for this vendor build (scripts/vendor-engine-packages.mjs): workspace package imports (@openfront/*, resources/*) rewritten to relative paths.
import { PlayerType } from "./GameTypes";
import { GameLike, PlayerLike } from "./ReadViews";

export function isSpawnImmune(player: PlayerLike, game: GameLike): boolean {
  switch (player.type()) {
    case PlayerType.Human:
      return game.isSpawnImmunityActive();
    case PlayerType.Nation:
      return game.isNationSpawnImmunityActive();
    default:
      return false;
  }
}

// Only human attackers respect spawn immunity.
export function spawnImmunityBlocksAttack(
  attacker: PlayerLike,
  target: PlayerLike,
  game: GameLike,
): boolean {
  return attacker.type() === PlayerType.Human && isSpawnImmune(target, game);
}
