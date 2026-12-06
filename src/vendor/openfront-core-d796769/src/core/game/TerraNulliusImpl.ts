// Vendored from openfrontio/OpenFrontIO (AGPL-3.0-or-later), commit d796769165dae977114777e5797c955fd79c7cb4.
// Source: https://github.com/openfrontio/OpenFrontIO/blob/d796769165dae977114777e5797c955fd79c7cb4/packages/engine-lib/src/game/TerraNulliusImpl.ts
// Modified for this vendor build (scripts/vendor-engine-packages.mjs): workspace package imports (@openfront/*, resources/*) rewritten to relative paths.
import { TerraNullius } from "./GameTypes";
import { ClientID } from "../Schemas";

export class TerraNulliusImpl implements TerraNullius {
  constructor() {}
  smallID(): number {
    return 0;
  }
  clientID(): ClientID {
    return "TERRA_NULLIUS_CLIENT_ID";
  }

  id() {
    return null;
  }

  isPlayer(): false {
    return false as const;
  }
}
