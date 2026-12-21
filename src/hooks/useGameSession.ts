import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useShallow } from 'zustand/react/shallow';
import { GameMode } from '../constants/config';
import { useGameStore } from '../store/gameStore';
import { soundManager } from '../audio/SoundManager';
import { hapticHeavy, hapticSuccess } from '../utils/haptics';
import { createSecondTicker } from '../utils/secondTicker';
import { useConfirmQuit } from './useConfirmQuit';

interface GameSessionOptions {
  // Zen plays without sound
  silent?: boolean;
}

// What every game screen does around its board: start (or resume) the game when the screen is opened
// another way than from the home screen, give feedback on moves, run the blitz clock, pause it when
// the app goes to the background, and confirm leaving. Rewards and stats are recorded by the game
// store, never here.
export function useGameSession(mode: GameMode, { silent = false }: GameSessionOptions = {}) {
  const { movesPlayed, lastScoreResult, lastClearResult, isGameOver, timerRunning } = useGameStore(
    useShallow((s) => ({
      movesPlayed: s.movesPlayed,
      lastScoreResult: s.lastScoreResult,
      lastClearResult: s.lastClearResult,
      isGameOver: s.isGameOver,
      timerRunning: s.timerRunning,
    }))
  );

  // The home screen starts the game before navigating, so the first render already shows a fresh
  // game and no effect sees the previous one. Opened another way (a deep link, a reload on web), the
  // store holds another mode's game, or the one it was created with, never started: whichever it is,
  // the saved game of this mode is resumed, or a new one started.
  useEffect(() => {
    const { mode: currentMode, started, startNewGame, resumeGame } = useGameStore.getState();
    if ((currentMode !== mode || !started) && !resumeGame(mode)) startNewGame(mode);
  }, [mode]);

  // Every move gives a new score and clear result, and starting or resuming a game resets them: only
  // moves give feedback, not a game resumed with moves already played, even once the screen is open.
  // Nor does the last move of the game the store held when the screen opened.
  const resultsOnOpen = useRef({ lastScoreResult, lastClearResult });
  useEffect(() => {
    if (!lastScoreResult || lastScoreResult === resultsOnOpen.current.lastScoreResult) return;
    if (!silent) soundManager.play('place');
  }, [lastScoreResult]);

  useEffect(() => {
    if (!lastClearResult || lastClearResult === resultsOnOpen.current.lastClearResult) return;
    if (lastClearResult.linesCleared === 0) return;
    hapticSuccess();
    if (silent) return;
    soundManager.play('lineClear');
    if (lastClearResult.linesCleared >= 2) soundManager.play('combo');
  }, [lastClearResult]);

  useEffect(() => {
    if (!isGameOver) return;
    hapticHeavy();
    if (!silent) soundManager.play('gameOver');
  }, [isGameOver]);

  // The blitz clock stops when the player leaves the app (a call, the home screen, the notification
  // center), and waits for them on the pause screen
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') useGameStore.getState().pauseGame();
    });
    return () => subscription.remove();
  }, []);

  // Blitz clock: only blitz runs a timer. It stops for a pause or the quit dialog, and goes on from
  // the part of a second it had run.
  const [ticker] = useState(() => createSecondTicker(() => useGameStore.getState().tickTimer()));
  useEffect(() => {
    if (!timerRunning || isGameOver) return;
    ticker.start();
    return () => {
      ticker.stop();
      // The next game starts on a whole second
      if (useGameStore.getState().isGameOver) ticker.reset();
    };
  }, [timerRunning, isGameOver]);

  // Zen never ends, so leaving it loses nothing. Blitz stops its timer while the player decides.
  const { quitGame, setTimerPaused } = useGameStore.getState();
  useConfirmQuit(mode !== 'zen' && movesPlayed > 0 && !isGameOver, {
    onOpen: () => setTimerPaused(true),
    onCancel: () => setTimerPaused(false),
    onQuit: quitGame,
  });
}
