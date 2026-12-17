// Vendored from openfrontio/OpenFrontIO (AGPL-3.0-or-later), commit acb493d8b6cefc06f32b788b20730fbad7d19df9.
// Source: https://github.com/openfrontio/OpenFrontIO/blob/acb493d8b6cefc06f32b788b20730fbad7d19df9/packages/zbin/src/index.ts
// Unmodified copy - see src/vendor/openfront-core-acb493d/README.md.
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
