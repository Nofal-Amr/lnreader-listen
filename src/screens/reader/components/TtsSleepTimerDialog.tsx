import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Chip, TextInput } from 'react-native-paper';
import {
  formatSleepTimer,
  SLEEP_MINUTE_PRESETS,
} from '@services/listen/useSleepTimer';

import { Dialog } from '@components/Dialog';
import { useTheme } from '@hooks/persisted/useTheme';
import { getString } from '@i18n/translations';
import type { TtsSleepTimer, TtsSleepTimerState } from '@modules/nitro-tts';

type TimerResult = void | boolean | Promise<void | boolean>;

type Props = {
  autoPageAdvance: boolean;
  onCancel(): TimerResult;
  onDismiss(): void;
  onStart(config: TtsSleepTimer): TimerResult;
  onExtend?(minutes: number): TimerResult;
  shakeToExtend?: boolean;
  timer: TtsSleepTimerState;
  visible: boolean;
};

const TtsSleepTimerDialog = ({
  autoPageAdvance,
  onCancel,
  onDismiss,
  onStart,
  onExtend,
  shakeToExtend = true,
  timer,
  visible,
}: Props) => {
  const theme = useTheme();
  const [mode, setMode] = useState<'duration' | 'chapters'>('duration');
  const [hours, setHours] = useState('0');
  const [minutes, setMinutes] = useState('30');
  const [chapters, setChapters] = useState('1');
  const [validation, setValidation] = useState('');

  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const dismiss = () => {
    if (busyRef.current) return;
    setValidation('');
    onDismiss();
  };

  const execute = (command: () => TimerResult) => {
    if (busyRef.current) return;
    const finish = (success: void | boolean) => {
      busyRef.current = false;
      setBusy(false);
      if (success !== false) dismiss();
      else setValidation('Sleep timer unavailable. Please try again.');
    };
    busyRef.current = true;
    setBusy(true);
    try {
      const result = command();
      if (result && typeof result !== 'boolean') {
        void result.then(finish, () => finish(false));
      } else {
        finish(result);
      }
    } catch {
      finish(false);
    }
  };

  const start = () => {
    if (mode === 'duration') {
      const parsedHours = Number(hours);
      const parsedMinutes = Number(minutes);
      const totalMinutes = parsedHours * 60 + parsedMinutes;
      if (
        !Number.isInteger(parsedHours) ||
        !Number.isInteger(parsedMinutes) ||
        parsedHours < 0 ||
        parsedHours > 23 ||
        parsedMinutes < 0 ||
        parsedMinutes > 59 ||
        totalMinutes < 1
      ) {
        setValidation(getString('readerScreen.ttsSleepTimer.invalidDuration'));
        return;
      }
      execute(() =>
        onStart({ mode: 'minutes', value: totalMinutes, shakeToExtend }),
      );
    } else {
      const parsedChapters = Number(chapters);
      if (
        !Number.isInteger(parsedChapters) ||
        parsedChapters < 1 ||
        parsedChapters > 999
      ) {
        setValidation(getString('readerScreen.ttsSleepTimer.invalidChapters'));
        return;
      }
      execute(() =>
        onStart({ mode: 'chapters', value: parsedChapters, shakeToExtend }),
      );
    }
  };

  const cancel = () => execute(onCancel);

  return (
    <Dialog.Root visible={visible} onDismiss={dismiss}>
      <Dialog.Header>
        <Dialog.Title>
          {getString('readerScreen.ttsSleepTimer.title')}
        </Dialog.Title>
      </Dialog.Header>
      <Dialog.Content>
        <ScrollView keyboardShouldPersistTaps="handled">
          <Text style={[styles.hint, { color: theme.onSurfaceVariant }]}>
            {formatSleepTimer(timer)}
          </Text>
          <Text style={[styles.hint, { color: theme.onSurfaceVariant }]}>
            {timer.active ? 'Replace timer' : 'Stop after'}
          </Text>
          <View style={styles.presets}>
            {SLEEP_MINUTE_PRESETS.map(value => (
              <Chip
                key={value}
                disabled={busy}
                onPress={() =>
                  execute(() =>
                    onStart({ mode: 'minutes', value, shakeToExtend }),
                  )
                }
              >
                {value} min
              </Chip>
            ))}
            <Chip
              disabled={busy}
              onPress={() =>
                execute(() =>
                  onStart({ mode: 'endOfChapter', value: 1, shakeToExtend }),
                )
              }
            >
              End of chapter
            </Chip>
          </View>
          {timer.active && timer.mode === 'minutes' && onExtend ? (
            <View style={styles.presets}>
              {[5, 10].map(value => (
                <Chip
                  key={value}
                  disabled={busy}
                  onPress={() => execute(() => onExtend(value))}
                >
                  +{value} min
                </Chip>
              ))}
            </View>
          ) : null}
          <View style={styles.modeRow}>
            {(['duration', 'chapters'] as const).map(nextMode => {
              const selected = mode === nextMode;
              return (
                <Pressable
                  key={nextMode}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => {
                    setMode(nextMode);
                    setValidation('');
                  }}
                  style={[
                    styles.modeButton,
                    {
                      backgroundColor: selected
                        ? theme.primaryContainer
                        : theme.surfaceVariant,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: selected
                        ? theme.onPrimaryContainer
                        : theme.onSurfaceVariant,
                    }}
                  >
                    {getString(
                      nextMode === 'duration'
                        ? 'readerScreen.ttsSleepTimer.duration'
                        : 'readerScreen.ttsSleepTimer.chapters',
                    )}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {mode === 'duration' ? (
            <View style={styles.inputRow}>
              <TextInput
                label={getString('readerScreen.ttsSleepTimer.hours')}
                value={hours}
                onChangeText={setHours}
                keyboardType="number-pad"
                mode="outlined"
                style={styles.input}
              />
              <TextInput
                label={getString('readerScreen.ttsSleepTimer.minutes')}
                value={minutes}
                onChangeText={setMinutes}
                keyboardType="number-pad"
                mode="outlined"
                style={styles.input}
              />
            </View>
          ) : (
            <>
              <TextInput
                label={getString('readerScreen.ttsSleepTimer.chapterCount')}
                value={chapters}
                onChangeText={setChapters}
                keyboardType="number-pad"
                mode="outlined"
              />
              {!autoPageAdvance ? (
                <Text style={[styles.hint, { color: theme.onSurfaceVariant }]}>
                  {getString('readerScreen.ttsSleepTimer.autoAdvanceRequired')}
                </Text>
              ) : null}
            </>
          )}
          {validation ? (
            <Text style={[styles.error, { color: theme.error }]}>
              {validation}
            </Text>
          ) : null}
        </ScrollView>
      </Dialog.Content>
      <Dialog.Actions>
        {timer.active ? (
          <Dialog.Action disabled={busy} onPress={cancel}>
            {getString('readerScreen.ttsSleepTimer.cancelTimer')}
          </Dialog.Action>
        ) : null}
        <Dialog.Action disabled={busy} onPress={dismiss}>
          {getString('common.cancel')}
        </Dialog.Action>
        <Dialog.Action disabled={busy} onPress={start}>
          {getString('readerScreen.ttsSleepTimer.start')}
        </Dialog.Action>
      </Dialog.Actions>
    </Dialog.Root>
  );
};

const styles = StyleSheet.create({
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  modeRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  modeButton: {
    alignItems: 'center',
    borderRadius: 20,
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  inputRow: { flexDirection: 'row', gap: 12 },
  input: { flex: 1 },
  hint: { fontSize: 12, marginTop: 8 },
  error: { fontSize: 12, marginTop: 8 },
});

export default TtsSleepTimerDialog;
