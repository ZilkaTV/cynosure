// Vendored from openfrontio/OpenFrontIO (AGPL-3.0-or-later), commit 8981bf9c6de977b6f4102fc8880b68acee3fee6c.
// Source: https://github.com/openfrontio/OpenFrontIO/blob/8981bf9c6de977b6f4102fc8880b68acee3fee6c/packages/engine/src/pathfinding/transformers/ComponentCheckTransformer.ts
// Unmodified copy - see src/vendor/openfront-core-8981bf9/README.md.
// Component check transformer - fail fast if src/dst in different components

import { PathFinder } from "../types";

/**
 * Wraps a PathFinder to fail fast when source and destination
 * are in different components (e.g., disconnected water bodies).
 *
 * Avoids running expensive pathfinding when no path exists.
 */
export class ComponentCheckTransformer<T> implements PathFinder<T> {
  constructor(
    private inner: PathFinder<T>,
    private getComponent: (t: T) => number,
  ) {}

  findPath(from: T | T[], to: T): T[] | null {
    const toComponent = this.getComponent(to);

    // Check all sources - at least one must match destination component
    const fromArray = Array.isArray(from) ? from : [from];
    const validSources = fromArray.filter(
      (f) => this.getComponent(f) === toComponent,
    );

    if (validSources.length === 0) {
      return null; // No source in same component as destination
    }

    // Delegate with only valid sources
    const delegateFrom =
      validSources.length === 1 ? validSources[0] : validSources;
    return this.inner.findPath(delegateFrom, to);
  }
}
