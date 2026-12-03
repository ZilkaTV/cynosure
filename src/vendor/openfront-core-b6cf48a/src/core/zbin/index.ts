// Vendored from openfrontio/OpenFrontIO (AGPL-3.0-or-later), commit b6cf48a1f2a77531e1e42b17e82b757c2f0e020f.
// Source: https://github.com/openfrontio/OpenFrontIO/blob/b6cf48a1f2a77531e1e42b17e82b757c2f0e020f/packages/zbin/src/index.ts
// Unmodified copy - see src/vendor/openfront-core-b6cf48a/README.md.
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
