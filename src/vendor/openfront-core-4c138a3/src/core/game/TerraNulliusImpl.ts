// Vendored from openfrontio/OpenFrontIO (AGPL-3.0-or-later), commit 4c138a3412359a0510dae4f75bd31e669fe8b770.
// Source: https://github.com/openfrontio/OpenFrontIO/blob/4c138a3412359a0510dae4f75bd31e669fe8b770/packages/engine-lib/src/game/TerraNulliusImpl.ts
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
