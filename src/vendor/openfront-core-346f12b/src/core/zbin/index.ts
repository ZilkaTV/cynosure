// Vendored from openfrontio/OpenFrontIO (AGPL-3.0-or-later), commit 346f12b5cfd28afac161ae0d1192083316a0b8d8.
// Source: https://github.com/openfrontio/OpenFrontIO/blob/346f12b5cfd28afac161ae0d1192083316a0b8d8/packages/zbin/src/index.ts
// Unmodified copy - see src/vendor/openfront-core-346f12b/README.md.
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
