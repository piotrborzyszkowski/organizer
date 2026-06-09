/**
 * RFC 4122 version 4 UUID generator.
 *
 * Uses Math.random, which is sufficient for a non-secret per-install device
 * identifier. It intentionally avoids adding a native crypto dependency.
 */
export function uuidv4(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}
