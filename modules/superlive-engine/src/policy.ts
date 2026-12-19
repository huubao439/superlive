/**
 * Reliability policy shared by every engine. The web mock imports this file; the Swift engine
 * (StreamEngine.swift, AdaptiveBitRate.swift) implements the same numbers. Keep them in sync.
 */

/** Give up reconnecting after this long and report `failed`. */
export const RECONNECT_WINDOW_MS = 60_000;

/** Delay before reconnect attempt `attempt` (1-based): 1 s, 2 s, 4 s, 8 s, then every 10 s. */
export function reconnectDelayMs(attempt: number): number {
  return Math.min(1000 * 2 ** Math.max(0, attempt - 1), 10_000);
}

export type AdaptiveState = {
  /** Bitrate the encoder is set to now. */
  targetKbps: number;
  /** The quality preset's bitrate: never go above it. */
  maxKbps: number;
  /** Consecutive one-second ticks without congestion. */
  goodTicks: number;
};

/** Lowest bitrate the adaptive logic will choose: 20% of the preset, at least 300 kbps. */
export function adaptiveFloorKbps(maxKbps: number): number {
  return Math.max(300, Math.round(maxKbps * 0.2));
}

/** Ticks without congestion needed before stepping the bitrate back up. */
export const ADAPTIVE_RECOVER_TICKS = 5;

export function initialAdaptiveState(maxKbps: number): AdaptiveState {
  return { targetKbps: maxKbps, maxKbps, goodTicks: 0 };
}

/**
 * One-second step. `congested` means the send queue grew (the network can't keep up);
 * `sentKbps` is what actually went out in the last second.
 * Congested: drop to 70% of the target, or 90% of what got through if that is lower.
 * Clear for ADAPTIVE_RECOVER_TICKS seconds: step up by 10% of the preset.
 */
export function adaptiveStep(
  state: AdaptiveState,
  congested: boolean,
  sentKbps: number,
): AdaptiveState {
  const floor = adaptiveFloorKbps(state.maxKbps);
  if (congested) {
    const measured = sentKbps > 0 ? sentKbps * 0.9 : state.targetKbps * 0.7;
    const target = Math.max(floor, Math.round(Math.min(state.targetKbps * 0.7, measured)));
    return { ...state, targetKbps: target, goodTicks: 0 };
  }
  if (state.targetKbps >= state.maxKbps) return { ...state, goodTicks: 0 };
  const goodTicks = state.goodTicks + 1;
  if (goodTicks < ADAPTIVE_RECOVER_TICKS) return { ...state, goodTicks };
  const target = Math.min(state.maxKbps, state.targetKbps + Math.round(state.maxKbps * 0.1));
  return { ...state, targetKbps: target, goodTicks: 0 };
}
