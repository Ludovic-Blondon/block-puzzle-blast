// Calls onTick every second while running. The part of a second already run when it stops carries over
// to when it starts again: restarting a fixed one-second timer instead would let a player who pauses
// more often than once a second keep the clock from ever ticking.
export function createSecondTicker(onTick: () => void) {
  let carriedMs = 0;
  let last = 0;
  let timeout: ReturnType<typeof setTimeout> | null = null;

  const scheduleTick = () => {
    const id = setTimeout(() => {
      const now = Date.now();
      carriedMs += now - last;
      last = now;
      // A late timer (a busy frame) catches up on the seconds it missed. A tick can stop the clock (the
      // game ends), or stop and start it again: this run is then over.
      while (carriedMs >= 1000 && timeout === id) {
        carriedMs -= 1000;
        onTick();
      }
      if (timeout === id) scheduleTick();
    }, 1000 - carriedMs);
    timeout = id;
  };

  return {
    start() {
      if (timeout) return;
      last = Date.now();
      scheduleTick();
    },
    stop() {
      if (!timeout) return;
      clearTimeout(timeout);
      timeout = null;
      // Never a whole second: the clock may be stopped late, once the app is already in the background
      carriedMs = Math.min(carriedMs + Date.now() - last, 999);
    },
    // The next run starts on a whole second
    reset() {
      carriedMs = 0;
    },
  };
}
