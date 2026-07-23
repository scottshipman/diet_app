import { useEffect, useRef, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Animated, StyleSheet, Text, View } from 'react-native';

import type { BadgeDefinition } from '../../../engine/gamification';
import { BADGE_ICONS } from './badgeIcons';

interface Props {
  /** Badges newly earned on the caller's most recent
   * `computeGamificationSnapshot` call — pass a fresh array reference each
   * time (the snapshot already only returns non-empty here on the one
   * call where a badge actually crosses its threshold, so no de-dup is
   * needed on this end either). */
  justEarnedBadges: BadgeDefinition[];
}

const SLIDE_IN_MS = 280;
const HOLD_MS = 5000;
const SLIDE_OUT_MS = 220;

/**
 * A brief celebratory banner (owner feedback 2026-07-23: badges were
 * earned silently, only visible by later noticing a card flipped from
 * "Locked" to "Earned" on the Progress tab). Slides in from the top,
 * holds, slides out — queued one at a time if more than one badge is
 * earned in the same snapshot (rare, but a fully-planned week can cross
 * two thresholds — "First Week Planned" and "Multi-Condition Master" — in
 * one action). Zest Purple background: the design guide's own
 * "XP bar, level-up moments, premium/achievement framing" color, at
 * ~5.9:1 contrast, so white text on it is AA-safe.
 */
export default function BadgeEarnedToast({ justEarnedBadges }: Props) {
  const [queue, setQueue] = useState<BadgeDefinition[]>([]);
  const [current, setCurrent] = useState<BadgeDefinition | null>(null);
  const translateY = useRef(new Animated.Value(-80)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (justEarnedBadges.length > 0) {
      setQueue((q) => [...q, ...justEarnedBadges]);
    }
  }, [justEarnedBadges]);

  useEffect(() => {
    if (!current && queue.length > 0) {
      const [next, ...rest] = queue;
      setCurrent(next);
      setQueue(rest);
    }
  }, [current, queue]);

  useEffect(() => {
    if (!current) {
      return;
    }
    translateY.setValue(-80);
    opacity.setValue(0);
    const animation = Animated.sequence([
      Animated.parallel([
        Animated.timing(translateY, { toValue: 0, duration: SLIDE_IN_MS, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: SLIDE_IN_MS, useNativeDriver: true }),
      ]),
      Animated.delay(HOLD_MS),
      Animated.parallel([
        Animated.timing(translateY, { toValue: -80, duration: SLIDE_OUT_MS, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0, duration: SLIDE_OUT_MS, useNativeDriver: true }),
      ]),
    ]);
    animation.start(({ finished }) => {
      if (finished) {
        setCurrent(null);
      }
    });
    return () => animation.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current]);

  if (!current) {
    return null;
  }

  return (
    <Animated.View
      style={[styles.toast, { transform: [{ translateY }], opacity }]}
      pointerEvents="none"
      accessibilityLiveRegion="polite"
    >
      <View style={styles.iconCircle}>
        <Ionicons name={BADGE_ICONS[current.id]} size={20} color="#FBBF24" />
      </View>
      <View style={styles.textBlock}>
        <Text style={styles.title}>Badge earned!</Text>
        <Text style={styles.name}>{current.name}</Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    top: 8,
    left: 16,
    right: 16,
    zIndex: 10,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#7C3AED',
    borderRadius: 14,
    padding: 12,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 4,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  textBlock: { flex: 1 },
  title: { fontSize: 11, fontWeight: '700', color: 'rgba(255,255,255,0.85)', textTransform: 'uppercase', letterSpacing: 0.5 },
  name: { fontSize: 15, fontWeight: '700', color: '#FFFFFF', marginTop: 1 },
});
