// Vendored from openfrontio/OpenFrontIO (AGPL-3.0-or-later), commit d796769165dae977114777e5797c955fd79c7cb4.
// Source: https://github.com/openfrontio/OpenFrontIO/blob/d796769165dae977114777e5797c955fd79c7cb4/packages/zbin/src/index.ts
// Unmodified copy - see src/vendor/openfront-core-d796769/README.md.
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
