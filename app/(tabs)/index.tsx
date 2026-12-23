import { useState, type ReactElement, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';

import { ChannelPicker } from '@/components/home/ChannelPicker';
import { CreatorScrollView } from '@/components/home/CreatorScrollView';
import { HomeToolbar } from '@/components/home/HomeToolbar';
import { loadMoreNearBottom } from '@/components/infinite-scroll';
import { ThemedText } from '@/components/ThemedText';
import { ThemedView } from '@/components/ThemedView';
import { useVideoFeed, type VideoFeed } from '@/components/videos/useVideoFeed';
import { Videos, type VideoView } from '@/components/videos/Videos';
import { SPACE } from '@/constants/layout';
import { useShowsAllSubscriptions } from '@/hooks/feed-scope';
import { useScale } from '@/hooks/useScale';
import { AssDass, useSession } from '@sinkplane/shared';
import { type Channel, type Creator } from '@sinkplane/shared/types/creator-list.interface';

const ALL_SUBSCRIPTIONS_TITLE = 'All Subscriptions';

interface CreatorHomeProps {
  readonly creator: Creator;
  readonly defaultChannel: Channel;
  readonly token: string;
}

function NotSubscribed({ creator }: { readonly creator: Creator | undefined }): ReactElement {
  const scale = useScale();
  const styles = StyleSheet.create({
    centerContainer: {
      alignItems: 'center',
      justifyContent: 'center',
      padding: SPACE.xl * scale,
    },
  });
  return (
    <CreatorScrollView creator={creator}>
      <ThemedView style={styles.centerContainer}>
        <ThemedText type="title">You are not subscribed to any creators</ThemedText>
      </ThemedView>
    </CreatorScrollView>
  );
}

interface DisplayPrefs {
  readonly view: VideoView;
  readonly sort: AssDass;
  readonly toggleView: () => void;
  readonly toggleSort: () => void;
}

function useDisplayPrefs(): DisplayPrefs {
  const [view, setView] = useState<VideoView>('card');
  const [sort, setSort] = useState(AssDass.DESC);
  return {
    view,
    sort,
    toggleView: (): void => {
      setView(view === 'card' ? 'list' : 'card');
    },
    toggleSort: (): void => {
      setSort(sort === AssDass.ASC ? AssDass.DESC : AssDass.ASC);
    },
  };
}

function useChannelPicker(defaultChannel: Channel) {
  const [channel, setChannel] = useState(defaultChannel);
  const [isPickerVisible, setIsPickerVisible] = useState(false);
  return {
    channel,
    isPickerVisible,
    openPicker: (): void => {
      setIsPickerVisible(true);
    },
    closePicker: (): void => {
      setIsPickerVisible(false);
    },
    selectChannel: (selected: Channel): void => {
      setChannel(selected);
      setIsPickerVisible(false);
    },
  };
}

interface FeedScreenProps {
  readonly creator: Creator | undefined;
  readonly feed: VideoFeed;
  readonly view: VideoView;
  readonly children: ReactNode;
}

function FeedScreen({ creator, feed, view, children }: FeedScreenProps): ReactElement {
  return (
    <CreatorScrollView
      creator={creator}
      onScroll={(event) => {
        loadMoreNearBottom(feed.query, event);
      }}
    >
      <ThemedView>
        {children}
        <Videos feed={feed} view={view} />
      </ThemedView>
    </CreatorScrollView>
  );
}

interface CreatorHomeScreenProps extends CreatorHomeProps {
  readonly prefs: DisplayPrefs;
}

function CreatorHome(props: CreatorHomeScreenProps): ReactElement {
  const { creator, token, prefs } = props;
  const controls = useChannelPicker(props.defaultChannel);
  const { channel } = controls;
  const feed = useVideoFeed({
    token,
    creatorIds: [creator.id],
    channelId: channel.id,
    sort: prefs.sort,
  });

  return (
    <FeedScreen creator={creator} feed={feed} view={prefs.view}>
      <HomeToolbar
        title={`${channel.title} Videos`}
        view={prefs.view}
        sort={prefs.sort}
        onOpenChannels={controls.openPicker}
        onToggleView={prefs.toggleView}
        onToggleSort={prefs.toggleSort}
      />
      <ChannelPicker
        visible={controls.isPickerVisible}
        channels={creator.channels}
        selectedId={channel.id}
        onSelect={controls.selectChannel}
        onClose={controls.closePicker}
      />
    </FeedScreen>
  );
}

interface AllSubscriptionsHomeProps {
  readonly token: string;
  readonly creatorIds: readonly string[];
  readonly prefs: DisplayPrefs;
}

function AllSubscriptionsHome({
  token,
  creatorIds,
  prefs,
}: AllSubscriptionsHomeProps): ReactElement {
  const feed = useVideoFeed({ token, creatorIds, channelId: undefined, sort: prefs.sort });
  return (
    <FeedScreen creator={undefined} feed={feed} view={prefs.view}>
      <HomeToolbar
        title={ALL_SUBSCRIPTIONS_TITLE}
        view={prefs.view}
        sort={prefs.sort}
        onToggleView={prefs.toggleView}
        onToggleSort={prefs.toggleSort}
      />
    </FeedScreen>
  );
}

function usableToken(token: string | null | undefined): string | undefined {
  return token === null || token === undefined || token === '' ? undefined : token;
}

function browsableCreatorIds(creators: readonly Creator[] | undefined): string[] {
  return (creators ?? [])
    .filter((creator) => creator.channels.length > 0)
    .map((creator) => creator.id);
}

function creatorHome(creator: Creator | undefined, token: string): CreatorHomeProps | undefined {
  const defaultChannel = creator?.channels[0];
  return creator === undefined || defaultChannel === undefined
    ? undefined
    : { creator, defaultChannel, token };
}

export default function HomeScreen(): ReactElement {
  const { creator, creators, token } = useSession();
  const showsAll = useShowsAllSubscriptions();
  const prefs = useDisplayPrefs();
  const signedInToken = usableToken(token);
  const creatorIds = browsableCreatorIds(creators);

  if (signedInToken === undefined || creatorIds.length === 0) {
    return <NotSubscribed creator={creator} />;
  }
  if (showsAll) {
    return <AllSubscriptionsHome token={signedInToken} creatorIds={creatorIds} prefs={prefs} />;
  }
  const home = creatorHome(creator, signedInToken);
  if (home === undefined) {
    return <NotSubscribed creator={creator} />;
  }
  return <CreatorHome key={home.creator.id} {...home} prefs={prefs} />;
}
