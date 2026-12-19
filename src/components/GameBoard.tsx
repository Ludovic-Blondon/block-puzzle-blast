import React, { useEffect, useState } from 'react';
import { View, StyleSheet, useWindowDimensions, LayoutChangeEvent, AccessibilityInfo } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useShallow } from 'zustand/react/shallow';
import { useGameStore } from '../store/gameStore';
import { usePlayerStore } from '../store/playerStore';
import { GRID_SIZE, CELL_GAP, PowerUpType } from '../constants/config';
import { LineAxis } from '../game/powerups';
import { usePieceDrag } from '../hooks/usePieceDrag';
import { usePowerUpAnimation } from '../hooks/usePowerUpAnimation';
import Grid from './Grid';
import BlockTray from './BlockTray';
import PowerUpBar from './PowerUpBar';
import ComboPopup from './ComboPopup';
import ScreenShake from './effects/ScreenShake';
import ScoreFlyUp from './effects/ScoreFlyUp';
import BombExplosion from './effects/BombExplosion';
import LineSweep from './effects/LineSweep';

interface GameBoardProps {
  // Classic and blitz: power-ups, with their bar between the grid and the tray, and the effects of a
  // scored game (points flying up, combo popup, shake)
  withPowerUps?: boolean;
}

// The grid and the piece tray, shared by every game screen. Pieces are dragged onto the grid, or
// tapped then placed by tapping a cell: one-handed play, and the only way with a screen reader.
export default function GameBoard({ withPowerUps = false }: GameBoardProps) {
  const { t } = useTranslation();
  // The grid takes the screen width, unless the screen is too short for it, the power-up bar and the
  // tray (blitz on an iPhone SE): its area then shrinks, and the grid fits the height it is left
  const { width: screenWidth } = useWindowDimensions();
  const maxGridSize = screenWidth - 32;
  const [gridAreaHeight, setGridAreaHeight] = useState(maxGridSize);
  const gridSize = Math.floor(Math.min(maxGridSize, gridAreaHeight));
  const onGridAreaLayout = (event: LayoutChangeEvent) => setGridAreaHeight(event.nativeEvent.layout.height);
  const cellSize = (gridSize - CELL_GAP * (GRID_SIZE + 1)) / GRID_SIZE;

  const {
    grid, currentPieces, lastClearResult, lastScoreResult, clearId, streak, isStuck,
    endGame, applyBombToGrid, applyClearLineToGrid, rotatePieceInTray,
  } = useGameStore(
    useShallow((s) => ({
      grid: s.grid,
      currentPieces: s.currentPieces,
      lastClearResult: s.lastClearResult,
      lastScoreResult: s.lastScoreResult,
      clearId: s.clearId,
      streak: s.streak,
      isStuck: s.isStuck,
      endGame: s.endGame,
      applyBombToGrid: s.applyBombToGrid,
      applyClearLineToGrid: s.applyClearLineToGrid,
      rotatePieceInTray: s.rotatePieceInTray,
    }))
  );
  const { powerUps, consumePowerUp } = usePlayerStore(
    useShallow((s) => ({ powerUps: s.powerUps, consumePowerUp: s.consumePowerUp }))
  );

  const { gridViewRef, onGridLayout, ghostCells, ghostValid, onDragMove, onDragEnd, onDragCancel, placeOnCell } =
    usePieceDrag();

  // Tray piece tapped, to place on the next tapped cell
  const [selectedPiece, setSelectedPiece] = useState<number | null>(null);
  const hasSelectedPiece = selectedPiece !== null && currentPieces[selectedPiece] != null;

  const [activePowerUp, setActivePowerUp] = useState<PowerUpType | null>(null);
  const [clearLineAxis, setClearLineAxis] = useState<LineAxis>('row');
  const [shakeTrigger, setShakeTrigger] = useState(0);
  const [scoreFlyTrigger, setScoreFlyTrigger] = useState(0);
  const [lastPoints, setLastPoints] = useState(0);

  const {
    animating,
    bombAnimTrigger, bombAnimData, onBombComplete,
    lineAnimTrigger, lineAnimData, onLineComplete,
    rotateAnimTrigger, rotateAnimData, onRotateMidpoint, onRotateComplete,
    handleGridCellPress, handlePieceTap,
  } = usePowerUpAnimation({
    grid,
    activePowerUp,
    setActivePowerUp,
    clearLineAxis,
    consumePowerUp,
    applyBombToGrid,
    applyClearLineToGrid,
    rotatePieceInTray,
    setShakeTrigger,
  });

  useEffect(() => {
    if (lastScoreResult && lastScoreResult.points > 0) {
      setLastPoints(lastScoreResult.points);
      setScoreFlyTrigger((n) => n + 1);
    }
  }, [lastScoreResult]);

  useEffect(() => {
    if (lastClearResult && lastClearResult.linesCleared >= 2) setShakeTrigger((n) => n + 1);
  }, [lastClearResult]);

  // No piece fits: end the game unless a power-up can still get the player out of it
  const powerUpsLeft = powerUps.bomb + powerUps.clearLine + powerUps.rotate;
  useEffect(() => {
    if (withPowerUps && isStuck && !animating && powerUpsLeft === 0) endGame();
  }, [withPowerUps, isStuck, animating, powerUpsLeft]);

  const handlePowerUpSelect = (type: PowerUpType) => {
    setSelectedPiece(null);
    setActivePowerUp(activePowerUp === type ? null : type);
  };

  const handleTrayTap = (pieceIndex: number) => {
    if (withPowerUps && activePowerUp === 'rotate') {
      if (!animating) handlePieceTap(pieceIndex);
      return;
    }
    setActivePowerUp(null);
    setSelectedPiece(selectedPiece === pieceIndex ? null : pieceIndex);
  };

  const handlePlaceOnCell = (row: number, col: number) => {
    if (selectedPiece === null) return;
    if (placeOnCell(selectedPiece, row, col)) setSelectedPiece(null);
    else AccessibilityInfo.announceForAccessibility(t('a11y.pieceDoesNotFit'));
  };

  const isPowerUpTarget = withPowerUps && !animating && (activePowerUp === 'bomb' || activePowerUp === 'clearLine');
  const onCellPress = isPowerUpTarget ? handleGridCellPress : hasSelectedPiece ? handlePlaceOnCell : undefined;

  const gridView = (
    <Grid
      ref={gridViewRef}
      grid={grid}
      ghostCells={ghostCells}
      ghostValid={ghostValid}
      clearedCells={lastClearResult?.clearedCells}
      clearId={clearId}
      onLayout={onGridLayout}
      gridSize={gridSize}
      onCellPress={onCellPress}
      cellPressHint={isPowerUpTarget ? undefined : t('a11y.placeHint')}
    />
  );

  // The effects are drawn over the grid: their wrapper has exactly the grid's size
  const gridWrapperStyle = [styles.gridWrapper, { width: gridSize, height: gridSize }];

  return (
    <>
      <View style={[styles.gridArea, { height: maxGridSize }]} onLayout={onGridAreaLayout}>
        {withPowerUps ? (
          <ScreenShake trigger={shakeTrigger} intensity={lastClearResult && lastClearResult.linesCleared >= 3 ? 8 : 4}>
            <View style={gridWrapperStyle}>
              {gridView}

              {/* Power-up animations */}
              {bombAnimData && (
                <BombExplosion
                  cells={bombAnimData.cells}
                  centerRow={bombAnimData.centerRow}
                  centerCol={bombAnimData.centerCol}
                  cellSize={cellSize}
                  trigger={bombAnimTrigger}
                  onComplete={onBombComplete}
                />
              )}
              {lineAnimData && (
                <LineSweep
                  axis={lineAnimData.axis}
                  index={lineAnimData.index}
                  cellSize={cellSize}
                  gridWidth={gridSize}
                  trigger={lineAnimTrigger}
                  onComplete={onLineComplete}
                />
              )}

              <ScoreFlyUp points={lastPoints} trigger={scoreFlyTrigger} />
              {lastClearResult && lastClearResult.linesCleared >= 2 && (
                <ComboPopup linesCleared={lastClearResult.linesCleared} streak={streak} />
              )}
            </View>
          </ScreenShake>
        ) : (
          <View style={gridWrapperStyle}>{gridView}</View>
        )}
      </View>

      {withPowerUps && (
        <PowerUpBar
          powerUps={powerUps}
          activePowerUp={activePowerUp}
          onSelect={handlePowerUpSelect}
          clearLineAxis={clearLineAxis}
          onToggleClearLineAxis={() => setClearLineAxis(clearLineAxis === 'row' ? 'col' : 'row')}
        />
      )}

      <BlockTray
        pieces={currentPieces}
        onDragStart={() => setSelectedPiece(null)}
        onDragMove={onDragMove}
        onDragEnd={onDragEnd}
        onDragCancel={onDragCancel}
        onPieceTap={handleTrayTap}
        selectedPieceIndex={hasSelectedPiece ? selectedPiece : null}
        rotateAnimTrigger={rotateAnimTrigger}
        rotateAnimPieceIndex={rotateAnimData?.pieceIndex ?? -1}
        onRotateMidpoint={onRotateMidpoint}
        onRotateComplete={onRotateComplete}
      />
    </>
  );
}

const styles = StyleSheet.create({
  gridArea: {
    flexShrink: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridWrapper: {
    position: 'relative',
  },
});
