import { router, useLocalSearchParams } from 'expo-router';
import { GrammarDrill } from '../../src/features/grammar/GrammarDrill';

const close = () => (router.canGoBack() ? router.back() : router.replace('/learn'));

/**
 * A grammar drill: one topic (`?topic=`) or mixed practice (`?mixed=1`, also the fallback).
 * React Native on every platform: Quran items are drawn in the Mushaf's own glyphs (ADR 0011).
 */
export default function GrammarDrillRoute() {
  const { topic } = useLocalSearchParams<{ topic?: string; mixed?: string }>();
  return <GrammarDrill topicId={topic || undefined} onClose={close} />;
}
