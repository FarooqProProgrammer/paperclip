/**
 * Client-side store for disabled adapter types.
 *
 * Hydrated from the server's GET /api/adapters response.
 * Provides synchronous reads so module-level constants can filter against it.
 * Falls back to "nothing disabled" before the first hydration.
 *
 * Usage in components:
 *   useQuery + adaptersApi.list() populates the store automatically.
 *
 * Usage in non-React code:
 *   import { isAdapterTypeHidden } from "@/adapters/disabled-store";
 */

import { RETIRED_ADAPTER_TYPES } from "@paperclipai/shared";

let disabledTypes = hiddenAdapterTypes(undefined);

/**
 * Types to hide: those the server disabled, plus removed providers the server
 * no longer lists (it still lists one that an external plugin replaces).
 */
export function hiddenAdapterTypes(adapters: ReadonlyArray<{ type: string; disabled: boolean }> | undefined): Set<string> {
  const listed = new Set(adapters?.map((a) => a.type));
  return new Set([
    ...RETIRED_ADAPTER_TYPES.filter((type) => !listed.has(type)),
    ...(adapters ?? []).filter((a) => a.disabled).map((a) => a.type),
  ]);
}

/** Check if an adapter type is hidden from menus (sync read). */
export function isAdapterTypeHidden(type: string): boolean {
  return disabledTypes.has(type);
}

/** Get all hidden adapter types (sync read). */
export function getHiddenAdapterTypes(): Set<string> {
  return disabledTypes;
}

/**
 * Hydrate the store from a server response.
 * Called by components that fetch the adapters list.
 */
export function setDisabledAdapterTypes(types: Iterable<string>): void {
  disabledTypes = new Set(types);
}
