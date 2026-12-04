// Vendored from openfrontio/OpenFrontIO (AGPL-3.0-or-later), commit ca94d7040cb3940d4c5cbc587ae5c7dbcb81865b.
// Source: https://github.com/openfrontio/OpenFrontIO/blob/ca94d7040cb3940d4c5cbc587ae5c7dbcb81865b/packages/zbin/src/index.ts
// Unmodified copy - see src/vendor/openfront-core-ca94d70/README.md.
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
