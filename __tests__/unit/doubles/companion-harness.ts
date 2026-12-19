import type * as ReactNative from 'react-native';

import type * as Network from '@/__tests__/e2e/helpers/mock-companion-network';
import type * as CompanionServer from '@/hooks/companion-server';

const NETWORK_PATH = '@/__tests__/e2e/helpers/mock-companion-network';

export const STATUS_LINE = '{"v":1,"type":"status"}\n';
export const ID_KEY = 'sinkplane.companion.id';

interface SecureStoreDouble {
  readonly items: Map<string, string>;
  failing: boolean;
  pending: Promise<void> | null;
}

export const mockSecureStoreState: SecureStoreDouble = {
  items: new Map<string, string>(),
  failing: false,
  pending: null,
};

export const mockUuidState = { count: 0 };

export function mockNetwork(): typeof Network {
  return jest.requireActual<typeof Network>(NETWORK_PATH);
}

async function readSecureItem(key: string): Promise<string | null> {
  if (mockSecureStoreState.pending !== null) {
    await mockSecureStoreState.pending;
  }
  if (mockSecureStoreState.failing) {
    throw new Error('keychain locked');
  }
  return mockSecureStoreState.items.get(key) ?? null;
}

export function mockSecureStoreModule(): object {
  return {
    getItemAsync: jest.fn(readSecureItem),
    setItemAsync: jest.fn((key: string, value: string): Promise<void> => {
      mockSecureStoreState.items.set(key, value);
      return Promise.resolve();
    }),
  };
}

export function mockCryptoModule(): object {
  return {
    randomUUID: jest.fn((): string => {
      mockUuidState.count += 1;
      return `uuid-${String(mockUuidState.count)}`;
    }),
  };
}

type AddEventListener = typeof ReactNative.AppState.addEventListener;

export interface CompanionHarness {
  readonly network: typeof Network;
  readonly companion: typeof CompanionServer;
  readonly addEventListener: jest.SpyInstance<
    ReturnType<AddEventListener>,
    Parameters<AddEventListener>
  >;
  readonly appStateSubscription: { readonly remove: jest.Mock };
  readonly consoleError: jest.SpyInstance;
}

export function loadCompanion(): CompanionHarness {
  jest.resetModules();
  mockSecureStoreState.items.clear();
  mockSecureStoreState.failing = false;
  mockSecureStoreState.pending = null;
  mockUuidState.count = 0;
  const network = mockNetwork();
  network.resetCompanionNetwork();
  const { AppState } = jest.requireActual<typeof ReactNative>('react-native');
  const appStateSubscription = { remove: jest.fn() };
  return {
    network,
    companion: jest.requireActual<typeof CompanionServer>('@/hooks/companion-server'),
    addEventListener: jest
      .spyOn(AppState, 'addEventListener')
      .mockReturnValue(appStateSubscription),
    appStateSubscription,
    consoleError: jest.spyOn(console, 'error').mockImplementation(() => undefined),
  };
}

export const flush = (): Promise<void> =>
  new Promise((resolve) => {
    setImmediate(resolve);
  });

export function listening(network: typeof Network): Network.MockTcpServer {
  const server = network.mockTcpState.servers.find((candidate) => candidate.listening);
  if (server === undefined) {
    throw new Error('No listening server');
  }
  return server;
}

export function ask(network: typeof Network, text: string): Network.MockTcpSocket {
  const socket = listening(network).connect();
  socket.sendText(text);
  return socket;
}
