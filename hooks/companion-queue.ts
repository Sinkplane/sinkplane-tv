import { authenticatedFetch } from '@sinkplane/shared';

import { logError } from '@/constants/log';
import type { QueuedVideo } from '@/constants/play-queue';
import type { QueueAdd } from '@/hooks/companion-connection';
import { handleCompanionQueue } from '@/hooks/companion-server';
import { addToPlayQueue } from '@/hooks/play-queue';

type JsonObject = Readonly<Record<string, unknown>>;
type Stop = () => void;

let sessionToken: string | null = null;

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null;
}

function hasVideo(post: JsonObject): boolean {
  const attachments = post['videoAttachments'];
  return Array.isArray(attachments) && attachments.length > 0;
}

function queuedVideoOf(post: unknown, postId: string): QueuedVideo | null {
  if (!isObject(post) || post['id'] !== postId || !hasVideo(post)) {
    return null;
  }
  const title = post['title'];
  return typeof title === 'string' ? { id: postId, title } : null;
}

async function fetchQueuedVideo(
  token: string,
  postId: string,
  signal: AbortSignal,
): Promise<QueuedVideo | null> {
  const path = `/api/v3/content/post?id=${encodeURIComponent(postId)}`;
  const response = await authenticatedFetch(path, token, { signal });
  return response.ok ? queuedVideoOf(await response.json(), postId) : null;
}

export async function lookUpQueuedVideo(
  postId: string,
  signal: AbortSignal,
): Promise<QueuedVideo | null> {
  const token = sessionToken;
  if (token === null || token === '') {
    return null;
  }
  try {
    return await fetchQueuedVideo(token, postId, signal);
  } catch (error) {
    if (!signal.aborted) {
      logError('[Companion] Could not load a post to queue:', error);
    }
    return null;
  }
}

export function reportQueueSession(token: string | null): Stop {
  sessionToken = token;
  return () => {
    sessionToken = null;
  };
}

export function takePhoneQueueRequests(): Stop {
  let active = true;
  const addWhileActive =
    (video: QueuedVideo): QueueAdd =>
    () => {
      if (active) {
        addToPlayQueue(video);
      }
      return active;
    };
  const stop = handleCompanionQueue(async (postId, signal) => {
    const video = await lookUpQueuedVideo(postId, signal);
    return video === null ? null : addWhileActive(video);
  });
  return () => {
    active = false;
    stop();
  };
}
