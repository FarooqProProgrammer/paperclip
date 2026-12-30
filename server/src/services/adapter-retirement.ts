import { isRetiredAdapterType } from "@paperclipai/shared";
import { hasActiveAdapterOverride } from "../adapters/registry.js";

/**
 * Whether a removed built-in provider is closed to new selections. An external
 * adapter plugin that replaces one stays usable.
 *
 * Suites that exercise the legacy adapter code, which is not deleted yet, mock
 * this module.
 */
export function isAdapterRetired(type: string): boolean {
  return isRetiredAdapterType(type) && !hasActiveAdapterOverride(type);
}
