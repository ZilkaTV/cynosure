// Vendored from openfrontio/OpenFrontIO (AGPL-3.0-or-later), commit 0fa969729af9571dd620aa9e5018b37f72a46063.
// Source: https://github.com/openfrontio/OpenFrontIO/blob/0fa969729af9571dd620aa9e5018b37f72a46063/packages/zbin/src/index.ts
// Unmodified copy - see src/vendor/openfront-core-0fa9697/README.md.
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
