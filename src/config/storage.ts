/**
 * Swappable client key-value storage layer.
 * Uses localStorage in the browser today and can be swapped to native storage
 * (e.g., Capacitor Preferences or desktop store) in a single place later.
 */
export const storage = {
  get(key: string): string | null {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string): void {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Ignore storage quota or privacy mode failures
    }
  },
  remove(key: string): void {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignore storage failures
    }
  },
};
