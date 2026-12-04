// Vendored from openfrontio/OpenFrontIO (AGPL-3.0-or-later), commit 4c138a3412359a0510dae4f75bd31e669fe8b770.
// Source: https://github.com/openfrontio/OpenFrontIO/blob/4c138a3412359a0510dae4f75bd31e669fe8b770/packages/zbin/src/index.ts
// Unmodified copy - see src/vendor/openfront-core-4c138a3/README.md.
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
