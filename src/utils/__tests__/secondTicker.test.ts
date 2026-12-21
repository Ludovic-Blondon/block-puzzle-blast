import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createSecondTicker } from '../secondTicker';

describe('createSecondTicker', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('ticks every second while running', () => {
    const onTick = vi.fn();
    const ticker = createSecondTicker(onTick);

    ticker.start();
    vi.advanceTimersByTime(3000);
    expect(onTick).toHaveBeenCalledTimes(3);

    ticker.stop();
    vi.advanceTimersByTime(3000);
    expect(onTick).toHaveBeenCalledTimes(3);
  });

  it('keeps ticking when stopped and started more often than once a second', () => {
    // Restarting a fixed one-second timer on every resume froze the blitz clock
    const onTick = vi.fn();
    const ticker = createSecondTicker(onTick);

    for (let i = 0; i < 5; i++) {
      ticker.start();
      vi.advanceTimersByTime(800);
      ticker.stop();
      vi.advanceTimersByTime(200);
    }

    // 5 runs of 800 ms: the time stopped does not count
    expect(onTick).toHaveBeenCalledTimes(4);
  });

  it('carries less than a second over a stop that comes late', () => {
    // The app can be in the background a long time before the clock is stopped
    const onTick = vi.fn();
    const ticker = createSecondTicker(onTick);

    ticker.start();
    vi.advanceTimersByTime(500);
    vi.setSystemTime(Date.now() + 5 * 60 * 1000);
    ticker.stop();
    expect(onTick).not.toHaveBeenCalled();

    ticker.start();
    vi.advanceTimersByTime(1);
    expect(onTick).toHaveBeenCalledTimes(1);
  });

  it('stops for good when a tick stops it', () => {
    // The tick that ends a game stops the clock: it used to schedule the next tick anyway, and kept
    // ticking after the game, twice as fast once the next game's clock started
    const onTick = vi.fn(() => stopping.stop());
    const stopping = createSecondTicker(onTick);

    stopping.start();
    vi.advanceTimersByTime(5000);

    expect(onTick).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('runs a single clock when a tick stops and starts it again', () => {
    const onTick = vi.fn(() => {
      restarting.stop();
      restarting.start();
    });
    const restarting = createSecondTicker(onTick);

    restarting.start();
    vi.advanceTimersByTime(3000);

    expect(onTick).toHaveBeenCalledTimes(3);
    expect(vi.getTimerCount()).toBe(1);
  });

  it('starts on a whole second after a reset', () => {
    const onTick = vi.fn();
    const ticker = createSecondTicker(onTick);
    ticker.start();
    vi.advanceTimersByTime(900);
    ticker.stop();
    ticker.reset();

    ticker.start();
    vi.advanceTimersByTime(900);
    expect(onTick).not.toHaveBeenCalled();
    vi.advanceTimersByTime(100);
    expect(onTick).toHaveBeenCalledTimes(1);
  });
});
