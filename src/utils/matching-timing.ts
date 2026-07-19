export const tierOneWaitMs = 2 * 60 * 1000;
export const tierTwoWaitMs = 60 * 1000;
export const seedFallbackWaitMs = tierOneWaitMs + tierTwoWaitMs;

export type WaitingPhase = {
  message: string;
  countdownLabel: string;
  remainingMs: number;
};

export function waitingPhase(createdAt: string, now: number): WaitingPhase {
  const elapsedMs = Math.max(0, now - new Date(createdAt).getTime());

  if (elapsedMs < tierOneWaitMs) {
    return {
      message: "Prioritizing someone who checked in similarly.",
      countdownLabel: "Widening the search in",
      remainingMs: tierOneWaitMs - elapsedMs,
    };
  }

  if (elapsedMs < seedFallbackWaitMs) {
    return {
      message: "Widening the search while keeping it outside your company.",
      countdownLabel: "A demo peer will be ready in",
      remainingMs: seedFallbackWaitMs - elapsedMs,
    };
  }

  return {
    message: "Connecting you now.",
    countdownLabel: "",
    remainingMs: 0,
  };
}

export function formatCountdown(remainingMs: number) {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}
