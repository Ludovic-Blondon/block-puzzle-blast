import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useShallow } from 'zustand/react/shallow';
import { GameMode } from '../constants/config';
import { useGameStore } from '../store/gameStore';
import { soundManager } from '../audio/SoundManager';
import { hapticHeavy, hapticSuccess } from '../utils/haptics';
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
  const { movesPlayed, lastClearResult, isGameOver, timerRunning } = useGameStore(
    useShallow((s) => ({
      movesPlayed: s.movesPlayed,
      lastClearResult: s.lastClearResult,
      isGameOver: s.isGameOver,
      timerRunning: s.timerRunning,
    }))
  );

  // The home screen starts the game before navigating, so the first render already shows a fresh
  // game and no effect sees the previous one
  useEffect(() => {
    const { mode: currentMode, startNewGame, resumeGame } = useGameStore.getState();
    if (currentMode !== mode && !resumeGame(mode)) startNewGame(mode);
  }, [mode]);

  // A resumed game opens with moves already played: only new ones make a sound
  const soundedMoves = useRef(movesPlayed);
  useEffect(() => {
    if (movesPlayed > soundedMoves.current && !silent) soundManager.play('place');
    soundedMoves.current = movesPlayed;
  }, [movesPlayed]);

  useEffect(() => {
    if (!lastClearResult || lastClearResult.linesCleared === 0) return;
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

  // Blitz clock: only blitz runs a timer
  useEffect(() => {
    if (!timerRunning || isGameOver) return;
    const interval = setInterval(() => useGameStore.getState().tickTimer(), 1000);
    return () => clearInterval(interval);
  }, [timerRunning, isGameOver]);

  // Zen never ends, so leaving it loses nothing. Blitz stops its timer while the player decides.
  const { quitGame, setTimerPaused } = useGameStore.getState();
  useConfirmQuit(mode !== 'zen' && movesPlayed > 0 && !isGameOver, {
    onOpen: () => setTimerPaused(true),
    onCancel: () => setTimerPaused(false),
    onQuit: quitGame,
  });
}
