// Vendored from openfrontio/OpenFrontIO (AGPL-3.0-or-later), commit 8709f29dea742d57dd227030e101d605bd161d9d.
// Source: https://github.com/openfrontio/OpenFrontIO/blob/8709f29dea742d57dd227030e101d605bd161d9d/packages/engine-api/src/game/MatchRules.ts
// Unmodified copy - see src/vendor/openfront-core-8709f29/README.md.
import { GameMode, RankedType } from "./GameTypes";

/**
 * The rules a game plays by when it was made by matchmaking: a ranked game's
 * own type, or for a casual (matchmade, unrated) one the ranked type it copies,
 * so it ends and cancels the same way, only without a rating. Undefined for
 * every other game.
 */
export function matchRules(config: {
  rankedType?: RankedType;
  matchmade?: boolean;
  gameMode: GameMode;
}): RankedType | undefined {
  if (config.rankedType !== undefined) return config.rankedType;
  if (config.matchmade !== true) return undefined;
  return config.gameMode === GameMode.Team
    ? RankedType.TwoVTwo
    : RankedType.OneVOne;
}
