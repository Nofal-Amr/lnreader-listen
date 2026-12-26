import { useCallback, useEffect, useRef, useState } from 'react';

import {
  Tts,
  type TtsSession,
  type TtsSleepTimer,
  type TtsSleepTimerState,
} from '@modules/nitro-tts';
import { showToast } from '@utils/showToast';

export const SLEEP_MINUTE_PRESETS = [5, 10, 15, 30, 45, 60, 90] as const;

/** Extending a running timer preserves the actual remaining time. */
export const extendedSleepMinutes = (
  state: TtsSleepTimerState,
  minutes: number,
) =>
  (state.active && state.mode === 'minutes' ? state.remainingMs / 60_000 : 0) +
  minutes;

const idle: TtsSleepTimerState = {
  active: false,
  mode: 'minutes',
  remainingMs: 0,
  remainingChapters: 0,
};

/** Live sleep-timer state plus start/cancel, backed by the native player. */
export const useSleepTimer = () => {
  const [state, setState] = useState<TtsSleepTimerState>(idle);
  const sessionRef = useRef<Promise<TtsSession | null> | null>(null);
  const latestState = useRef(idle);
  const inFlight = useRef(false);

  useEffect(() => {
    let alive = true;
    let subscription: { remove(): void } | undefined;
    sessionRef.current = Tts.createSession()
      .then(session => {
        if (!alive) return null;
        subscription = session.addOnSleepTimerChangedListener(next => {
          latestState.current = next;
          setState(next);
        });
        return session;
      })
      .catch(() => null);
    return () => {
      alive = false;
      sessionRef.current = null;
      subscription?.remove();
    };
  }, []);

  const run = useCallback(
    async (command: (session: TtsSession) => Promise<void>) => {
      if (inFlight.current) return false;
      inFlight.current = true;
      try {
        const pending = sessionRef.current;
        const session = await pending;
        if (!session || pending !== sessionRef.current) {
          throw new Error('Timer unavailable');
        }
        await command(session);
        return true;
      } catch {
        showToast('Sleep timer unavailable. Please try again.');
        return false;
      } finally {
        inFlight.current = false;
      }
    },
    [],
  );

  const start = useCallback(
    (timer: TtsSleepTimer) => run(session => session.setSleepTimer(timer)),
    [run],
  );

  const cancel = useCallback(
    () => run(session => session.cancelSleepTimer()),
    [run],
  );

  const extend = (minutes: number, shakeToExtend: boolean) =>
    run(session => {
      const current = latestState.current;
      if (
        !current.active ||
        current.mode !== 'minutes' ||
        current.remainingMs <= 0
      ) {
        return Promise.reject(new Error('No active minute timer'));
      }
      return session.setSleepTimer({
        mode: 'minutes',
        value: extendedSleepMinutes(current, minutes),
        shakeToExtend,
      });
    });

  return { state, start, cancel, extend };
};

/** "12:05" / "1 chapter left" style label for the sleep timer. */
export const formatSleepTimer = (state: TtsSleepTimerState): string => {
  if (!state.active) return 'Off';
  if (state.mode === 'minutes') {
    const totalSeconds = Math.ceil(state.remainingMs / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${String(seconds).padStart(2, '0')} left`;
  }
  const chapters = state.remainingChapters;
  return chapters === 1 ? 'End of this chapter' : `${chapters} chapters left`;
};
