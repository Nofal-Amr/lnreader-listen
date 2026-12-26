import { act, renderHook } from '@testing-library/react-native';
import { useRequestedTab } from '../useRequestedTab';

it('opens rules directly, honors tab changes, reopens rules and restores normal settings', () => {
  const { result, rerender } = renderHook(
    ({ target, serial }: { target: number; serial: number }) =>
      useRequestedTab(target, serial),
    { initialProps: { target: 3, serial: 1 } },
  );
  expect(result.current[0]).toBe(3);
  act(() => result.current[1](4));
  expect(result.current[0]).toBe(4);
  rerender({ target: 3, serial: 2 });
  expect(result.current[0]).toBe(3);
  rerender({ target: 0, serial: 3 });
  expect(result.current[0]).toBe(0);
});
