import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { ErrorNote, Page, RedButton, ScreenHeader, kitStyles } from '../../components/kit';
import type { FacebookPrivacy } from '../../facebook/api';
import { Avatar, ChipsRow } from '../../features/platforms/components';
import { EventTextFields } from '../../features/platforms/EventFields';
import { useFacebookStore } from '../../store/facebookStore';
import { useLiveTargetStore } from '../../store/liveTargetStore';
import { useMatchStore } from '../../store/matchStore';
import { colors, radius, spacing } from '../../theme';
import { defaultBroadcastTitle } from '../../youtube/session';
import { mark, useT } from '../../i18n';

const PRIVACY: { value: FacebookPrivacy; label: string }[] = [
  { value: 'EVERYONE', label: mark('Public') },
  { value: 'ALL_FRIENDS', label: mark('Friends') },
  { value: 'SELF', label: mark('Only me') },
];

/**
 * A Facebook live without a scheduled match. The live video itself is made at GO LIVE, so nothing
 * is left behind on Facebook if you change your mind.
 */
export default function CreateFacebookEventScreen() {
  const t = useT();
  const setup = useMatchStore((s) => s.setup);
  const target = useFacebookStore((s) => s.target);
  const privacy = useFacebookStore((s) => s.privacy);
  const setPrivacy = useFacebookStore((s) => s.setPrivacy);
  const [title, setTitle] = useState(() => defaultBroadcastTitle(setup.home.name, setup.away.name));
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!target) {
    return (
      <Page header={<ScreenHeader title={t('Create Live')} centered />}>
        <Text style={kitStyles.muted}>{t('Sign in and choose a profile or Page first.')}</Text>
      </Page>
    );
  }

  const onCreate = () => {
    if (!title.trim()) {
      setError(t('Give the live video a title.'));
      return;
    }
    useLiveTargetStore.getState().setTarget({
      kind: 'facebook',
      liveVideoId: '',
      title: title.trim(),
      target,
      now: {
        title: title.trim(),
        description: description.trim(),
        privacy: target.kind === 'profile' ? privacy : undefined,
      },
    });
    router.replace('/setup');
  };

  return (
    <Page
      header={<ScreenHeader title={t('Create Live')} centered />}
      footer={<RedButton label={t('Create Live')} onPress={onCreate} testID="event-create" />}
    >
      <View style={styles.postTo}>
        <Avatar uri={target.pictureUrl} name={target.name} size={40} />
        <View style={{ flex: 1 }}>
          <Text style={styles.postName}>{target.name}</Text>
          <Text style={kitStyles.muted}>
            {target.kind === 'page' ? t('Facebook Page') : t('Your profile')}
          </Text>
        </View>
      </View>
      <EventTextFields
        title={title}
        setTitle={setTitle}
        description={description}
        setDescription={setDescription}
        maxTitle={254}
      />
      {target.kind === 'profile' ? (
        <ChipsRow
          label={t('Who can watch')}
          options={PRIVACY}
          value={privacy}
          onChange={setPrivacy}
          testIDPrefix="event-privacy"
        />
      ) : null}
      {error ? <ErrorNote text={error} testID="event-error" /> : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  postTo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  postName: { color: colors.text, fontSize: 17, fontWeight: '700' },
});
