import React, { useRef } from 'react';
import { type HostInstance, View, StyleSheet, PanResponder, Animated, PixelRatio } from 'react-native';
import { useTranslation } from 'react-i18next';
import { GamePiece } from '../store/gameStore';
import { getPieceCellCount, getPieceHeight, getPieceWidth } from '../game/pieces';
import { useTheme } from '../utils/ThemeContext';
import BlockPiece from './BlockPiece';
import RotateSpin from './effects/RotateSpin';
import { hapticLight, hapticMedium } from '../utils/haptics';

interface BlockTrayProps {
  pieces: (GamePiece | null)[];
  // The finger moved far enough for a drag: not called for a tap
  onDragStart?: (pieceIndex: number) => void;
  onDragMove?: (pieceIndex: number, x: number, y: number) => void;
  onDragEnd?: (pieceIndex: number, x: number, y: number) => void;
  onDragCancel?: (pieceIndex: number) => void;
  // A tap selects the piece, to place it by tapping a cell (or rotates it with the rotate power-up)
  onPieceTap?: (pieceIndex: number) => void;
  selectedPieceIndex?: number | null;
  rotateAnimTrigger?: number;
  rotateAnimPieceIndex?: number;
  onRotateMidpoint?: () => void;
  onRotateComplete?: () => void;
}

const TRAY_PIECE_SIZE = 18;
const TAP_THRESHOLD = 5 * PixelRatio.get();

function DraggablePiece({
  gamePiece,
  index,
  onDragStart,
  onDragMove,
  onDragEnd,
  onDragCancel,
  onPieceTap,
  selected,
  rotateAnimTrigger,
  onRotateMidpoint,
  onRotateComplete,
}: {
  gamePiece: GamePiece;
  index: number;
  selected: boolean;
  onDragStart?: (pieceIndex: number) => void;
  onDragMove?: (pieceIndex: number, x: number, y: number) => void;
  onDragEnd?: (pieceIndex: number, x: number, y: number) => void;
  onDragCancel?: (pieceIndex: number) => void;
  onPieceTap?: (pieceIndex: number) => void;
  rotateAnimTrigger?: number;
  onRotateMidpoint?: () => void;
  onRotateComplete?: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const pan = useRef(new Animated.ValueXY()).current;
  const scale = useRef(new Animated.Value(1)).current;
  const pieceViewRef = useRef<HostInstance>(null);
  const dragOffsetY = useRef(0);
  const dragStarted = useRef(false);

  // Store callbacks in refs to avoid stale closures in PanResponder
  const onDragStartRef = useRef(onDragStart);
  onDragStartRef.current = onDragStart;
  const onDragMoveRef = useRef(onDragMove);
  onDragMoveRef.current = onDragMove;
  const onDragEndRef = useRef(onDragEnd);
  onDragEndRef.current = onDragEnd;
  const onDragCancelRef = useRef(onDragCancel);
  onDragCancelRef.current = onDragCancel;
  const onPieceTapRef = useRef(onPieceTap);
  onPieceTapRef.current = onPieceTap;

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (evt) => {
        hapticLight();
        // Measure piece height dynamically for the Y offset
        pieceViewRef.current?.measureInWindow((_x, _y, _w, h) => {
          dragOffsetY.current = -(h || 80);
        });
        const offset = dragOffsetY.current || -80;
        Animated.spring(scale, { toValue: 1.2, useNativeDriver: true }).start();
        pan.setValue({ x: 0, y: offset });
        dragStarted.current = false;
      },
      onPanResponderMove: (evt, gestureState) => {
        if (!dragStarted.current && (Math.abs(gestureState.dx) >= TAP_THRESHOLD || Math.abs(gestureState.dy) >= TAP_THRESHOLD)) {
          dragStarted.current = true;
          onDragStartRef.current?.(index);
        }
        const offset = dragOffsetY.current || -80;
        pan.setValue({ x: gestureState.dx, y: gestureState.dy + offset });
        onDragMoveRef.current?.(index, evt.nativeEvent.pageX, evt.nativeEvent.pageY + offset);
      },
      onPanResponderRelease: (evt, gestureState) => {
        hapticMedium();
        Animated.spring(scale, { toValue: 1, useNativeDriver: true }).start();
        Animated.spring(pan, { toValue: { x: 0, y: 0 }, useNativeDriver: true }).start();

        const isTap = Math.abs(gestureState.dx) < TAP_THRESHOLD && Math.abs(gestureState.dy) < TAP_THRESHOLD;
        if (isTap) {
          // Not a drop: the lifted piece sits just above the tray, so where the tray touches the grid
          // (zen, daily) a tap would otherwise place it on the bottom rows
          onDragCancelRef.current?.(index);
          onPieceTapRef.current?.(index);
        } else {
          const offset = dragOffsetY.current || -80;
          onDragEndRef.current?.(index, evt.nativeEvent.pageX, evt.nativeEvent.pageY + offset);
        }
      },
      onPanResponderTerminate: () => {
        Animated.spring(scale, { toValue: 1, useNativeDriver: true }).start();
        Animated.spring(pan, { toValue: { x: 0, y: 0 }, useNativeDriver: true }).start();
        onDragCancelRef.current?.(index);
      },
    })
  ).current;

  const { piece } = gamePiece;
  return (
    <Animated.View
      ref={pieceViewRef}
      accessible
      accessibilityRole="button"
      accessibilityLabel={t('a11y.piece', {
        count: getPieceCellCount(piece),
        width: getPieceWidth(piece),
        height: getPieceHeight(piece),
      })}
      accessibilityHint={t('a11y.pieceHint')}
      accessibilityState={{ selected }}
      // VoiceOver's double tap selects the piece: there is no drag to make with a screen reader
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === 'activate') onPieceTapRef.current?.(index);
      }}
      style={[
        styles.pieceContainer,
        selected && { borderColor: theme.accent, backgroundColor: theme.surface },
        {
          transform: [
            { translateX: pan.x },
            { translateY: pan.y },
            { scale },
          ],
        },
      ]}
      {...panResponder.panHandlers}
    >
      {rotateAnimTrigger && rotateAnimTrigger > 0 && onRotateMidpoint && onRotateComplete ? (
        <RotateSpin trigger={rotateAnimTrigger} onMidpoint={onRotateMidpoint} onComplete={onRotateComplete}>
          <BlockPiece piece={gamePiece.piece} colorIndex={gamePiece.colorIndex} cellSize={TRAY_PIECE_SIZE} />
        </RotateSpin>
      ) : (
        <BlockPiece piece={gamePiece.piece} colorIndex={gamePiece.colorIndex} cellSize={TRAY_PIECE_SIZE} />
      )}
    </Animated.View>
  );
}

export default function BlockTray({
  pieces,
  onDragStart,
  onDragMove,
  onDragEnd,
  onDragCancel,
  onPieceTap,
  selectedPieceIndex,
  rotateAnimTrigger,
  rotateAnimPieceIndex,
  onRotateMidpoint,
  onRotateComplete,
}: BlockTrayProps) {
  return (
    <View style={styles.tray}>
      {pieces.map((gamePiece, index) => {
        if (!gamePiece) {
          return <View key={index} style={styles.emptySlot} />;
        }

        const isRotateTarget = index === rotateAnimPieceIndex;

        return (
          <DraggablePiece
            key={`${gamePiece.piece.id}-${index}`}
            gamePiece={gamePiece}
            index={index}
            onDragStart={onDragStart}
            onDragMove={onDragMove}
            onDragEnd={onDragEnd}
            onDragCancel={onDragCancel}
            onPieceTap={onPieceTap}
            selected={index === selectedPieceIndex}
            rotateAnimTrigger={isRotateTarget ? rotateAnimTrigger : undefined}
            onRotateMidpoint={isRotateTarget ? onRotateMidpoint : undefined}
            onRotateComplete={isRotateTarget ? onRotateComplete : undefined}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  tray: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 20,
    height: 120,
  },
  pieceContainer: {
    padding: 8,
    borderWidth: 2,
    borderColor: 'transparent',
    borderRadius: 12,
    minWidth: 80,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 100,
  },
  emptySlot: {
    minWidth: 80,
    height: 80,
  },
});
