import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

interface LevelMeterProps {
  /** Current peak level in [0, 1]. */
  level: number;
}

/**
 * A horizontal audio level meter with a fast-attack / slow-release envelope so
 * it reads like a real VU/peak meter instead of flickering with each poll.
 */
export function LevelMeter({ level }: LevelMeterProps) {
  const [display, setDisplay] = useState(0);
  const displayRef = useRef(0);

  useEffect(() => {
    const target = Math.max(0, Math.min(1, level));
    const current = displayRef.current;
    // Attack immediately on rise, decay gently on fall.
    const next = target >= current ? target : current * 0.8 + target * 0.2;
    displayRef.current = next;
    setDisplay(next);
  }, [level]);

  const pct = Math.round(display * 100);
  // Green up to ~70%, amber to ~90%, red above.
  const color = display > 0.9 ? '#ff453a' : display > 0.7 ? '#ffd60a' : '#30d158';

  return (
    <View style={styles.track}>
      <View style={[styles.fill, { width: `${pct}%`, backgroundColor: color }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: 10,
    borderRadius: 5,
    backgroundColor: '#1c1c1e',
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#3a3a3c',
  },
  fill: {
    height: '100%',
    borderRadius: 5,
  },
});
