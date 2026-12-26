import React from 'react';
import {
  StyleSheet,
  Text,
  ScrollView,
  type ScrollViewInstance,
} from 'react-native';

import { useChapterReaderSettings, useTheme } from '@hooks/persisted';
import type { ChapterReaderSettings } from '@hooks/persisted/useSettings';

import SpeechRulesSection from './SpeechRulesSection';
import { useChapterContext } from '../../ChapterContext';
import {
  describeCleanReport,
  getCleanReport,
} from '@services/listen/cleanReports';
import StoredChaptersSection from './StoredChaptersSection';

/** Watermark cleaning and custom rules for the page text (not only TTS). */
const CleanTab = ({
  scrollRef,
  rulesOnly = false,
}: {
  scrollRef?: React.Ref<ScrollViewInstance>;
  rulesOnly?: boolean;
}) => {
  const theme = useTheme();
  const { tts, setChapterReaderSettings } = useChapterReaderSettings();
  const { chapter, refetch } = useChapterContext();
  // Re-load the open chapter so cleaning changes show at once (the reader
  // otherwise keeps the already-cleaned text in memory).
  const setTts = (next: ChapterReaderSettings['tts']) => {
    setChapterReaderSettings({ tts: next });
    refetch?.();
  };
  const report = describeCleanReport(
    chapter ? getCleanReport(chapter.id) : undefined,
  );
  return (
    <ScrollView
      ref={scrollRef}
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {rulesOnly ? (
        <SpeechRulesSection
          part="rules"
          tts={tts}
          setTts={setTts}
          theme={theme}
        />
      ) : (
        <>
          <Text style={[styles.report, { color: theme.primary }]}>
            {report}
          </Text>
          <SpeechRulesSection
            part="cleanup"
            tts={tts}
            setTts={setTts}
            theme={theme}
          />
          <StoredChaptersSection tts={tts} setTts={setTts} theme={theme} />
        </>
      )}
    </ScrollView>
  );
};

export default React.memo(CleanTab);

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingBottom: 32 },
  report: { paddingHorizontal: 16, paddingTop: 12, fontSize: 14 },
});
