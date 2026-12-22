/**
 * Kick-off times are always Vietnam time (Asia/Ho_Chi_Minh, UTC+7 all year), whatever the phone's
 * own time zone is. The date and time wheels work with the phone's local clock, so a "wall" value
 * is the local timestamp that reads the same as the Vietnamese clock.
 */
const VN_OFFSET = 7 * 60 * 60_000;
const pad = (n: number) => String(n).padStart(2, '0');

export function toVnWall(epochMs: number): number {
  const d = new Date(epochMs + VN_OFFSET);
  return new Date(
    d.getUTCFullYear(),
    d.getUTCMonth(),
    d.getUTCDate(),
    d.getUTCHours(),
    d.getUTCMinutes(),
  ).getTime();
}

export function fromVnWall(wallMs: number): number {
  const d = new Date(wallMs);
  return (
    Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()) - VN_OFFSET
  );
}

/** "19:30" and "25/12/2026" in Vietnam. */
export function vnParts(epochMs: number): { time: string; date: string } {
  const d = new Date(epochMs + VN_OFFSET);
  return {
    time: `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`,
    date: `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`,
  };
}

export function formatVn(epochMs: number): string {
  const { time, date } = vnParts(epochMs);
  return `${time}, ${date}`;
}
