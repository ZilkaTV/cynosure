// Vendored from openfrontio/OpenFrontIO (AGPL-3.0-or-later), commit acb493d8b6cefc06f32b788b20730fbad7d19df9.
// Source: https://github.com/openfrontio/OpenFrontIO/blob/acb493d8b6cefc06f32b788b20730fbad7d19df9/packages/engine-lib/src/game/TerraNulliusImpl.ts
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
