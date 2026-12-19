/** Short random id, good enough for local presets and destinations (not security-sensitive). */
export function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
