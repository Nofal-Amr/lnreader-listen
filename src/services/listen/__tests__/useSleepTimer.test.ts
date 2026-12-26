import { act, renderHook } from '@testing-library/react-native';
import {
  Tts,
  type TtsSession,
  type TtsSleepTimerState,
} from '@modules/nitro-tts';
import {
  extendedSleepMinutes,
  formatSleepTimer,
  useSleepTimer,
} from '../useSleepTimer';

jest.mock('@utils/showToast', () => ({ showToast: jest.fn() }));

describe('formatSleepTimer', () => {
  it('shows Off when inactive', () => {
    expect(
      formatSleepTimer({
        active: false,
        mode: 'minutes',
        remainingMs: 0,
        remainingChapters: 0,
      }),
    ).toBe('Off');
  });

  it('formats minutes and seconds left', () => {
    expect(
      formatSleepTimer({
        active: true,
        mode: 'minutes',
        remainingMs: 725_000,
        remainingChapters: 0,
      }),
    ).toBe('12:05 left');
  });

  it('describes chapter modes', () => {
    expect(
      formatSleepTimer({
        active: true,
        mode: 'endOfChapter',
        remainingMs: 0,
        remainingChapters: 1,
      }),
    ).toBe('End of this chapter');
    expect(
      formatSleepTimer({
        active: true,
        mode: 'chapters',
        remainingMs: 0,
        remainingChapters: 3,
      }),
    ).toBe('3 chapters left');
  });
});

describe('timer extension', () => {
  it('adds to the remaining seconds without rounding to whole minutes', () => {
    expect(
      extendedSleepMinutes(
        {
          active: true,
          mode: 'minutes',
          remainingMs: 90_000,
          remainingChapters: 0,
        },
        5,
      ),
    ).toBe(6.5);
  });
});

describe('native timer commands', () => {
  it('waits for session readiness and extends only the live minute timer', async () => {
    let ready!: (session: TtsSession) => void;
    let emit!: (state: TtsSleepTimerState) => void;
    const setSleepTimer = jest.fn(async () => undefined);
    const cancelSleepTimer = jest.fn(async () => undefined);
    const session = {
      setSleepTimer,
      cancelSleepTimer,
      addOnSleepTimerChangedListener: (listener: typeof emit) => {
        emit = listener;
        return { remove: jest.fn() };
      },
    } as unknown as TtsSession;
    const spy = jest.spyOn(Tts, 'createSession').mockImplementationOnce(
      () =>
        new Promise<TtsSession>(resolve => {
          ready = resolve;
        }),
    );
    const { result, unmount } = renderHook(() => useSleepTimer());
    const timer = { mode: 'minutes' as const, value: 5, shakeToExtend: true };
    await act(async () => {
      const command = result.current.start(timer);
      expect(setSleepTimer).not.toHaveBeenCalled();
      ready(session);
      expect(await command).toBe(true);
    });
    expect(setSleepTimer).toHaveBeenLastCalledWith(timer);
    act(() =>
      emit({
        active: true,
        mode: 'minutes',
        remainingMs: 90_000,
        remainingChapters: 0,
      }),
    );
    await act(async () => {
      expect(await result.current.extend(5, true)).toBe(true);
    });
    expect(setSleepTimer).toHaveBeenLastCalledWith({ ...timer, value: 6.5 });
    act(() =>
      emit({
        active: true,
        mode: 'minutes',
        remainingMs: 390_000,
        remainingChapters: 0,
      }),
    );
    await act(async () => {
      expect(await result.current.extend(10, true)).toBe(true);
    });
    expect(setSleepTimer).toHaveBeenLastCalledWith({ ...timer, value: 16.5 });
    act(() =>
      emit({
        active: true,
        mode: 'endOfChapter',
        remainingMs: 0,
        remainingChapters: 1,
      }),
    );
    await act(async () => {
      expect(await result.current.extend(5, true)).toBe(false);
    });
    expect(setSleepTimer).toHaveBeenCalledTimes(3);
    await act(async () => {
      expect(await result.current.cancel()).toBe(true);
    });
    expect(cancelSleepTimer).toHaveBeenCalledTimes(1);
    unmount();
    spy.mockRestore();
  });
});
