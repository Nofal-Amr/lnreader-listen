import { StyleSheet, Text, View } from 'react-native';
import { Chip } from 'react-native-paper';
import { Dialog } from '@components/Dialog';
import { useTheme } from '@hooks/persisted';
import {
  formatSleepTimer,
  SLEEP_MINUTE_PRESETS,
  useSleepTimer,
} from '@services/listen/useSleepTimer';

type Props = {
  visible: boolean;
  onDismiss: () => void;
  sleep: ReturnType<typeof useSleepTimer>;
  shakeToExtend: boolean;
};

export default function QuickSleepTimerDialog({
  visible,
  onDismiss,
  sleep,
  shakeToExtend,
}: Props) {
  const theme = useTheme();
  const start = (value: number) => {
    sleep.start({ mode: 'minutes', value, shakeToExtend });
    onDismiss();
  };
  return (
    <Dialog.Root visible={visible} onDismiss={onDismiss}>
      <Dialog.Header>
        <Dialog.Title>Sleep timer</Dialog.Title>
      </Dialog.Header>
      <Dialog.Content>
        {sleep.state.active && (
          <Text style={[styles.remaining, { color: theme.onSurface }]}>
            {formatSleepTimer(sleep.state)}
          </Text>
        )}
        {sleep.state.active && sleep.state.mode === 'minutes' && (
          <View style={styles.options}>
            {[5, 10].map(minutes => (
              <Chip
                key={minutes}
                onPress={() => {
                  sleep.extend(minutes, shakeToExtend);
                  onDismiss();
                }}
              >
                {`+${minutes} min`}
              </Chip>
            ))}
          </View>
        )}
        <View style={styles.options}>
          {SLEEP_MINUTE_PRESETS.map(minutes => (
            <Chip key={minutes} onPress={() => start(minutes)}>
              {`${minutes} min`}
            </Chip>
          ))}
          <Chip
            onPress={() => {
              sleep.start({ mode: 'endOfChapter', value: 1, shakeToExtend });
              onDismiss();
            }}
          >
            End of chapter
          </Chip>
        </View>
      </Dialog.Content>
      <Dialog.Actions>
        {sleep.state.active && (
          <Dialog.Action
            onPress={() => {
              sleep.cancel();
              onDismiss();
            }}
          >
            Turn off
          </Dialog.Action>
        )}
        <Dialog.Action onPress={onDismiss}>Close</Dialog.Action>
      </Dialog.Actions>
    </Dialog.Root>
  );
}

const styles = StyleSheet.create({
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  remaining: { fontSize: 16, marginBottom: 12 },
});
