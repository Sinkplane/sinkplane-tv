import { act, renderHook } from '@testing-library/react-native';

import {
  showActiveCreator,
  showAllSubscriptions,
  useShowsAllSubscriptions,
} from '@/hooks/feed-scope';

const renderScope = async () => {
  const renders = { count: 0 };
  const { result } = await renderHook(() => {
    renders.count += 1;
    return useShowsAllSubscriptions();
  });
  return { result, renders };
};

describe('feed scope', () => {
  beforeEach(() => {
    showAllSubscriptions();
  });

  it('starts on all subscriptions', async () => {
    const { result } = await renderScope();

    expect(result.current).toBe(true);
  });

  it('switches to the active creator and back', async () => {
    const { result } = await renderScope();

    await act(() => {
      showActiveCreator();
    });
    expect(result.current).toBe(false);

    await act(() => {
      showAllSubscriptions();
    });
    expect(result.current).toBe(true);
  });

  it('does not re-render when the scope does not change', async () => {
    const { renders } = await renderScope();
    const before = renders.count;

    await act(() => {
      showAllSubscriptions();
    });

    expect(renders.count).toBe(before);
  });
});
