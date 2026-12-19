import type { MockTcpServer, MockTcpSocket } from './mock-companion-network';
import type { Runtime } from './runtime';

export const PROTOCOL_VERSION = 1;

export const requestLine = (message: Record<string, unknown>, v = PROTOCOL_VERSION): string =>
  `${JSON.stringify({ v, ...message })}\n`;

export const listeningServer = (rt: Runtime): MockTcpServer => {
  const server = rt.tcp.servers.find((candidate) => candidate.listening);
  if (server === undefined) {
    throw new Error('The companion server is not listening');
  }
  return server;
};

export async function waitForCompanion(rt: Runtime): Promise<void> {
  await rt.until(() => {
    expect(rt.zeroconf.published).toHaveLength(1);
  });
}

export async function phoneSends(rt: Runtime, text: string): Promise<MockTcpSocket> {
  const socket = listeningServer(rt).connect();
  await rt.act(async () => {
    socket.sendText(text);
    await Promise.resolve();
  });
  await rt.advanceTime(0);
  return socket;
}

export async function phoneAsks(rt: Runtime, message: Record<string, unknown>): Promise<unknown> {
  const socket = await phoneSends(rt, requestLine(message));
  expect(socket.ended).toBe(true);
  const [reply] = socket.replies();
  return reply;
}
