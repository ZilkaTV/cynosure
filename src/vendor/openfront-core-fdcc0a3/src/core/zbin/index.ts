// Vendored from openfrontio/OpenFrontIO (AGPL-3.0-or-later), commit fdcc0a3e211fad86077a029a2d6a5346aa038615.
// Source: https://github.com/openfrontio/OpenFrontIO/blob/fdcc0a3e211fad86077a029a2d6a5346aa038615/packages/zbin/src/index.ts
// Unmodified copy - see src/vendor/openfront-core-fdcc0a3/README.md.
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
