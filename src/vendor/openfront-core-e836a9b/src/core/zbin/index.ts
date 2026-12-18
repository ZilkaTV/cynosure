// Vendored from openfrontio/OpenFrontIO (AGPL-3.0-or-later), commit e836a9b057d37d2f8507c1b6c83b2c8afcc733d6.
// Source: https://github.com/openfrontio/OpenFrontIO/blob/e836a9b057d37d2f8507c1b6c83b2c8afcc733d6/packages/zbin/src/index.ts
// Unmodified copy - see src/vendor/openfront-core-e836a9b/README.md.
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
