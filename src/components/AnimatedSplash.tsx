import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet } from 'react-native';

/**
 * Custom animated splash: the app icon fades + springs in with a soft glow
 * pulse, holds briefly, then the whole overlay fades out to reveal the app.
 *
 * Rendered as a full-screen overlay on top of the app until the animation
 * finishes (onDone). The background is black to match the icon's own corners,
 * so the rounded icon blends seamlessly.
 */

const BG = '#000000';
const LOGO = require('../../assets/images/icon.png');

interface AnimatedSplashProps {
  onDone: () => void;
}

export function AnimatedSplash({ onDone }: AnimatedSplashProps) {
  const container = useRef(new Animated.Value(1)).current;
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const logoScale = useRef(new Animated.Value(0.82)).current;
  const glow = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.parallel([
        Animated.timing(logoOpacity, {
          toValue: 1,
          duration: 480,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.spring(logoScale, {
          toValue: 1,
          friction: 6,
          tension: 60,
          useNativeDriver: true,
        }),
        Animated.timing(glow, {
          toValue: 1,
          duration: 900,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
      Animated.delay(350),
      Animated.timing(container, {
        toValue: 0,
        duration: 420,
        easing: Easing.in(Easing.quad),
        useNativeDriver: true,
      }),
    ]).start(() => onDone());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const glowStyle = {
    opacity: glow.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 0.5, 0] }),
    transform: [{ scale: glow.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1.8] }) }],
  };

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.root, { opacity: container }]}>
      <Animated.View style={[styles.glow, glowStyle]} pointerEvents="none" />
      <Animated.Image
        source={LOGO}
        resizeMode="contain"
        style={[styles.logo, { opacity: logoOpacity, transform: [{ scale: logoScale }] }]}
      />
    </Animated.View>
  );
}

const LOGO_SIZE = 150;
const GLOW_SIZE = 220;

const styles = StyleSheet.create({
  root: {
    backgroundColor: BG,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
    elevation: 1000,
  },
  glow: {
    position: 'absolute',
    width: GLOW_SIZE,
    height: GLOW_SIZE,
    borderRadius: GLOW_SIZE / 2,
    backgroundColor: '#14E2B3',
  },
  logo: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
  },
});
