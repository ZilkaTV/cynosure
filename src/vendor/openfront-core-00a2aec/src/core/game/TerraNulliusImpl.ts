// Vendored from openfrontio/OpenFrontIO (AGPL-3.0-or-later), commit 00a2aecfab738eb1268f364dc4221cad49e0e084.
// Source: https://github.com/openfrontio/OpenFrontIO/blob/00a2aecfab738eb1268f364dc4221cad49e0e084/packages/engine-lib/src/game/TerraNulliusImpl.ts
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
