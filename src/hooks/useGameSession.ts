import { useEffect } from 'react';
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

// What every game screen does around its board: start the game when the screen is opened another
// way than from the home screen, give feedback on moves, run the blitz clock and confirm leaving.
// Rewards and stats are recorded by the game store, never here.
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
    const { mode: currentMode, startNewGame } = useGameStore.getState();
    if (currentMode !== mode) startNewGame(mode);
  }, [mode]);

  useEffect(() => {
    if (movesPlayed > 0 && !silent) soundManager.play('place');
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
