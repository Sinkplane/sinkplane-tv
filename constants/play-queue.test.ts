import { makeVideo } from '@/__tests__/e2e/helpers/fixture-videos';
import { techCreator } from '@/__tests__/e2e/helpers/fixture-world';
import {
  enqueueVideo,
  findQueuePosition,
  isQueueParam,
  QUEUE_PARAM,
  removeVideo,
} from '@/constants/play-queue';

const video = (id: string, index: number) =>
  makeVideo({ id, channelId: 'ch-tech-main', creator: techCreator, index });

describe('play-queue constants', () => {
  const first = video('v-1', 0);
  const second = video('v-2', 1);
  const third = video('v-3', 2);

  describe('isQueueParam', () => {
    it('recognizes the queue marker string or array containing it', () => {
      expect(isQueueParam(QUEUE_PARAM)).toBe(true);
      expect(isQueueParam([QUEUE_PARAM])).toBe(true);
      expect(isQueueParam(['0', QUEUE_PARAM])).toBe(true);
    });

    it('rejects missing, empty, or non-matching values', () => {
      expect(isQueueParam(undefined)).toBe(false);
      expect(isQueueParam('')).toBe(false);
      expect(isQueueParam('0')).toBe(false);
      expect(isQueueParam('true')).toBe(false);
      expect(isQueueParam([])).toBe(false);
      expect(isQueueParam(['0', '2'])).toBe(false);
    });
  });

  describe('findQueuePosition', () => {
    it('returns the 1-based position when present and undefined when absent', () => {
      const queue = [first, second, third];

      expect(findQueuePosition([], first.id)).toBeUndefined();
      expect(findQueuePosition(queue, 'missing')).toBeUndefined();
      expect(findQueuePosition(queue, first.id)).toBe(1);
      expect(findQueuePosition(queue, second.id)).toBe(2);
      expect(findQueuePosition(queue, third.id)).toBe(3);
    });
  });

  describe('enqueueVideo', () => {
    it('appends new videos in order without mutating the input array', () => {
      const initial = [first];
      const next = enqueueVideo(initial, second);

      expect(initial).toEqual([first]);
      expect(next).toEqual([first, second]);
    });

    it('returns the same reference when the video id is already queued', () => {
      const queue = [first, second];
      const duplicate = video('v-1', 5);

      expect(enqueueVideo(queue, duplicate)).toBe(queue);
    });
  });

  describe('removeVideo', () => {
    it('removes the matching video while preserving the order of the rest', () => {
      const queue = [first, second, third];

      expect(removeVideo(queue, second.id)).toEqual([first, third]);
    });

    it('returns the same reference when the video id is not in the queue', () => {
      const queue = [first, second];

      expect(removeVideo(queue, 'missing')).toBe(queue);
    });
  });
});
