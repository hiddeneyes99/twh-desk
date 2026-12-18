export interface TelemetryPollerOptions {
  intervalMs?: number;
  isHidden: () => boolean;
  onTick: () => void;
  subscribeVisibility?: (cb: () => void) => () => void;
}

export function startTelemetryPoller({
  intervalMs = 5000,
  isHidden,
  onTick,
  subscribeVisibility,
}: TelemetryPollerOptions): () => void {
  let stopped = false;
  const safeIntervalMs =
    Number.isFinite(intervalMs) && intervalMs > 0 ? intervalMs : 5000;

  const safeTick = () => {
    if (stopped || isHidden()) return;
    onTick();
  };

  safeTick();

  const timer = globalThis.setInterval(safeTick, safeIntervalMs);

  let unsubVisibility: (() => void) | undefined;
  if (subscribeVisibility) {
    unsubVisibility = subscribeVisibility(() => {
      if (stopped || isHidden()) return;
      onTick();
    });
  }

  return () => {
    if (stopped) return;
    stopped = true;
    globalThis.clearInterval(timer);
    if (unsubVisibility) {
      unsubVisibility();
      unsubVisibility = undefined;
    }
  };
}
