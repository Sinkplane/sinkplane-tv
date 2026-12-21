import { render, renderHook } from '@testing-library/react-native';
import { authenticatedFetch } from '@sinkplane/shared';

import { CompanionQueueHandler } from '@/components/companion/CompanionQueueHandler';
import type { QueueHandler } from '@/hooks/companion-connection';
import { clearPlayQueue, usePlayQueue } from '@/hooks/play-queue';

jest.mock('@sinkplane/shared', () => ({
  ...jest.requireActual<object>('@sinkplane/shared'),
  authenticatedFetch: jest.fn(),
  useSession: () => mockSession,
}));

const mockSession: { token: string | null } = { token: 'first' };

const mockRegistered: { handlers: QueueHandler[]; stops: number } = { handlers: [], stops: 0 };

jest.mock('@/hooks/companion-server', () => ({
  handleCompanionQueue: (handler: QueueHandler) => {
    mockRegistered.handlers.push(handler);
    return () => {
      mockRegistered.stops += 1;
    };
  },
}));

const fetchMock = jest.mocked(authenticatedFetch);
const POST = { id: 'abc', title: 'A video', videoAttachments: [{ id: 'att' }] };

function responseGate(): {
  readonly promise: Promise<Response>;
  readonly resolve: (response: Response) => void;
} {
  const gate = Promise.withResolvers<Response>();
  return { promise: gate.promise, resolve: gate.resolve };
}

const live = (): AbortSignal => new AbortController().signal;

const queuedIds = async (): Promise<string[]> => {
  const { result } = await renderHook(() => usePlayQueue());
  return result.current.map((video) => video.id);
};

beforeEach(() => {
  clearPlayQueue();
  mockRegistered.handlers = [];
  mockRegistered.stops = 0;
  fetchMock.mockImplementation(() =>
    Promise.resolve(new Response(JSON.stringify(POST), { status: 200 })),
  );
  mockSession.token = 'first';
});

describe('CompanionQueueHandler', () => {
  it('registers once, uses the current token and stops on unmount', async () => {
    const view = await render(<CompanionQueueHandler />);

    expect(mockRegistered.handlers).toHaveLength(1);
    await mockRegistered.handlers[0]?.('abc', live());
    expect(fetchMock).toHaveBeenCalledWith(expect.any(String), 'first', expect.anything());

    await view.unmount();
    expect(mockRegistered.stops).toBe(1);
    await expect(mockRegistered.handlers[0]?.('abc', live())).resolves.toBeNull();
  });

  it('keeps an in-flight request valid across a re-render and uses the new token next', async () => {
    const gate = responseGate();
    fetchMock.mockImplementationOnce(() => gate.promise);
    const view = await render(<CompanionQueueHandler />);
    const pending = mockRegistered.handlers[0]?.('abc', live());

    mockSession.token = 'second';
    await view.rerender(<CompanionQueueHandler />);
    gate.resolve(new Response(JSON.stringify(POST), { status: 200 }));
    const add = await pending;

    expect(mockRegistered.handlers).toHaveLength(1);
    expect(mockRegistered.stops).toBe(0);
    expect(add?.()).toBe(true);
    expect(await queuedIds()).toEqual(['abc']);

    await mockRegistered.handlers[0]?.('abc', live());
    expect(fetchMock).toHaveBeenLastCalledWith(expect.any(String), 'second', expect.anything());
    await view.unmount();
  });

  it('has no token to look up with while the session has none', async () => {
    mockSession.token = null;
    const view = await render(<CompanionQueueHandler />);

    await expect(mockRegistered.handlers[0]?.('abc', live())).resolves.toBeNull();

    expect(fetchMock).not.toHaveBeenCalled();
    await view.unmount();
  });
});
