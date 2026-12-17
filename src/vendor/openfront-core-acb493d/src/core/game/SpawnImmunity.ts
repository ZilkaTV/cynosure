// Vendored from openfrontio/OpenFrontIO (AGPL-3.0-or-later), commit acb493d8b6cefc06f32b788b20730fbad7d19df9.
// Source: https://github.com/openfrontio/OpenFrontIO/blob/acb493d8b6cefc06f32b788b20730fbad7d19df9/packages/engine-lib/src/game/SpawnImmunity.ts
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
