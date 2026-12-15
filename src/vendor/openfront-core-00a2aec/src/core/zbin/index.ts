// Vendored from openfrontio/OpenFrontIO (AGPL-3.0-or-later), commit 00a2aecfab738eb1268f364dc4221cad49e0e084.
// Source: https://github.com/openfrontio/OpenFrontIO/blob/00a2aecfab738eb1268f364dc4221cad49e0e084/packages/zbin/src/index.ts
// Unmodified copy - see src/vendor/openfront-core-00a2aec/README.md.
export {
  ByteReader,
  ByteWriter,
  MAX_BIGINT_BITS,
  MAX_DECODE_DEPTH,
  MAX_DECODE_ITEMS,
  ZbDecodeError,
  ZbEncodeError,
} from "./bytes";
export { MAX_MAPPING_SIZE, ZbContext } from "./context";
export type { ZbTable } from "./context";
export * as zb from "./zb";
export type { Codec, ZbMethods, ZbSchema } from "./zb";
