import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { FAQ_CATEGORIES } from '../../../content/faq';
import type { SettingsStackScreenProps } from '../../../navigation/types';

type Props = SettingsStackScreenProps<'Faq'>;

/**
 * Settings > Help & FAQ (owner request, 2026-07-24) — a plain accordion
 * over `content/faq.ts`'s three categories (how to use the app, what it's
 * for, and the privacy/data-sourcing differentiators). No navigation
 * params, no data fetching — this screen is pure static content, unlike
 * every other Settings sub-screen.
 *
 * Expand/collapse state is a `Set` of open entry ids rather than an
 * accordion-library dependency — with ~13 entries total, "every open
 * entry independently, several at once" is simpler than single-open
 * accordion semantics and needs no new package for a one-screen feature.
 */
export default function FaqScreen(_props: Props) {
  const [openIds, setOpenIds] = useState<Set<string>>(new Set());

  function toggle(id: string) {
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {FAQ_CATEGORIES.map((category) => (
        <View key={category.id} style={styles.categoryBlock}>
          <Text style={styles.categoryTitle}>{category.title}</Text>
          {category.entries.map((entry) => {
            const isOpen = openIds.has(entry.id);
            return (
              <View key={entry.id} style={styles.entryCard}>
                <Pressable
                  style={styles.questionRow}
                  onPress={() => toggle(entry.id)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: isOpen }}
                >
                  <Text style={styles.questionText}>{entry.question}</Text>
                  <Text style={styles.chevron}>{isOpen ? '−' : '+'}</Text>
                </Pressable>
                {isOpen && <Text style={styles.answerText}>{entry.answer}</Text>}
              </View>
            );
          })}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FEFBE8' },
  content: { padding: 20, paddingBottom: 40, gap: 24 },
  categoryBlock: { gap: 10 },
  categoryTitle: { fontSize: 13, fontWeight: '700', color: '#1B8A5A', textTransform: 'uppercase', letterSpacing: 0.5 },
  entryCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 0.5,
    borderColor: '#E5E7EB',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  questionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  questionText: { flex: 1, fontSize: 15, fontWeight: '600', color: '#1F2937' },
  chevron: { fontSize: 18, fontWeight: '700', color: '#1B8A5A', width: 18, textAlign: 'center' },
  answerText: { fontSize: 13.5, color: '#6B7280', lineHeight: 20, marginTop: 10 },
});
