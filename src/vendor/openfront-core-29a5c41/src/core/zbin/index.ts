// Vendored from openfrontio/OpenFrontIO (AGPL-3.0-or-later), commit 29a5c4119ae305d74145dd50954e98c425aa1b79.
// Source: https://github.com/openfrontio/OpenFrontIO/blob/29a5c4119ae305d74145dd50954e98c425aa1b79/packages/zbin/src/index.ts
// Unmodified copy - see src/vendor/openfront-core-29a5c41/README.md.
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
