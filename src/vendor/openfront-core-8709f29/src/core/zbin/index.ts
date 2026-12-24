// Vendored from openfrontio/OpenFrontIO (AGPL-3.0-or-later), commit 8709f29dea742d57dd227030e101d605bd161d9d.
// Source: https://github.com/openfrontio/OpenFrontIO/blob/8709f29dea742d57dd227030e101d605bd161d9d/packages/zbin/src/index.ts
// Unmodified copy - see src/vendor/openfront-core-8709f29/README.md.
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
