// Vendored from openfrontio/OpenFrontIO (AGPL-3.0-or-later), commit b065a432b41f68ff380317f070c5ee25711c7399.
// Source: https://github.com/openfrontio/OpenFrontIO/blob/b065a432b41f68ff380317f070c5ee25711c7399/packages/engine-api/src/game/MatchRules.ts
// Unmodified copy - see src/vendor/openfront-core-b065a43/README.md.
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
