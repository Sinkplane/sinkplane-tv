import { render, screen } from '@testing-library/react-native';

import { makeVideo } from '@/__tests__/e2e/helpers/fixture-videos';
import { techCreator } from '@/__tests__/e2e/helpers/fixture-world';
import { VideoCard } from '@/components/videos/VideoCard';

jest.mock('@sinkplane/shared', () =>
  jest.requireActual<object>('@/__tests__/unit/doubles/sinkplane-shared'),
);
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));

describe('VideoCard', () => {
  it('renders title and channel when the post has a thumbnail', async () => {
    const video = makeVideo({
      id: 'v-with-thumb',
      channelId: 'ch-tech-main',
      creator: techCreator,
      index: 0,
    });
    await render(<VideoCard video={video} />);

    expect(screen.getByText(video.title)).toBeOnTheScreen();
    expect(screen.getByText(video.channel.title)).toBeOnTheScreen();
  });

  it('renders without crashing when the post has no thumbnail', async () => {
    const video = makeVideo({
      id: 'v-no-thumb',
      channelId: 'ch-tech-main',
      creator: techCreator,
      index: 1,
    });
    Reflect.deleteProperty(video, 'thumbnail');
    await render(<VideoCard video={video} />);

    expect(screen.getByText(video.title)).toBeOnTheScreen();
  });
});
