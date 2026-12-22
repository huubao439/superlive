import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { Group, Page, Row, ScreenHeader, kitStyles } from '../components/kit';
import { signOutFacebook } from '../facebook/controller';
import { loadFacebookToken, type FacebookToken } from '../facebook/tokens';
import { confirm } from '../lib/confirm';
import { formatShort, GlassSheet } from '../features/platforms/components';
import { deviceLang, useT } from '../i18n';
import { useAppStore, type LanguageChoice } from '../store/appStore';
import { useDestinationStore } from '../store/destinationStore';
import { useEngineStore } from '../store/engineStore';
import { useFacebookStore } from '../store/facebookStore';
import { useMatchStore } from '../store/matchStore';
import { useOverlayStore } from '../store/overlayStore';
import { useYouTubeStore } from '../store/youtubeStore';
import { colors, spacing } from '../theme';
import { signOutYouTube } from '../youtube/controller';

const chevron = <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />;

/** Settings: overlays, teams, saved stream keys and signed-in accounts. */
export default function SettingsScreen() {
  const t = useT();
  const overlays = useOverlayStore((s) => s.groups);
  const setup = useMatchStore((s) => s.setup);
  const keys = useDestinationStore((s) => s.destinations.length);
  const yt = useYouTubeStore((s) => s.account);
  const fb = useFacebookStore((s) => s.account);
  const [fbToken, setFbToken] = useState<FacebookToken | null>(null);
  const [openedAt] = useState(Date.now);
  useFocusEffect(
    useCallback(() => {
      void loadFacebookToken().then(setFbToken);
    }, []),
  );
  const greeting = useEngineStore((s) => s.greeting);
  const greetingError = useEngineStore((s) => s.greetingError);
  const status = useEngineStore((s) => s.status);
  const language = useAppStore((s) => s.language);
  const setLanguage = useAppStore((s) => s.setLanguage);
  const [langOpen, setLangOpen] = useState(false);
  // Each language is named in its own language, so it can be found whatever is showing now.
  const NAMES = { en: 'English', vi: 'Tiếng Việt' } as const;
  const langLabel =
    language === 'auto'
      ? t('Phone language ({name})', { name: NAMES[deviceLang()] })
      : NAMES[language];
  const choices: { value: LanguageChoice; label: string }[] = [
    { value: 'auto', label: t('Phone language ({name})', { name: NAMES[deviceLang()] }) },
    { value: 'vi', label: NAMES.vi },
    { value: 'en', label: NAMES.en },
  ];
  // On its side the two groups sit next to each other, so nothing scrolls.
  const win = useWindowDimensions();
  const wide = win.width > win.height && win.width >= 560;
  // Short phones (iPhone SE) drop the section heading so the page fits.
  const short = !wide && win.height < 700;

  const engineCard = (
    <View style={styles.engine} testID="engine-card">
      <Text style={[styles.engineText, { color: greeting ? colors.ok : colors.accent }]}>
        {t('Engine:')} {greeting ?? greetingError ?? t('loading…')}
      </Text>
      <Text style={styles.engineText}>
        {t('status:')} {status.status}
        {status.message ? ` (${status.message})` : ''}
      </Text>
    </View>
  );

  return (
    <Page maxWidth={wide ? 900 : 640} header={<ScreenHeader title={t('Settings')} />}>
      <View style={wide ? styles.columns : styles.stack}>
        <View style={wide ? styles.column : styles.stack}>
          <Group>
            <Row
              icon="layers-outline"
              label={t('Overlays')}
              sub={t('{overlays} in the library', { overlays: overlays.length })}
              right={chevron}
              onPress={() => router.push('/overlays')}
              testID="settings-overlays"
            />
            <Row
              icon="people-outline"
              label={t('Teams & match')}
              sub={`${setup.home.name} vs ${setup.away.name}`}
              right={chevron}
              divider
              onPress={() => router.push('/teams')}
              testID="settings-teams"
            />
            <Row
              icon="key-outline"
              label={t('Stream keys')}
              sub={t('{n} saved', { n: keys })}
              right={chevron}
              divider
              onPress={() => router.push('/destinations')}
              testID="home-keys"
            />
          </Group>
          {wide ? engineCard : null}
        </View>
        <View style={wide ? styles.column : styles.stack}>
          {wide || short ? null : <Text style={kitStyles.sectionLabel}>{t('Accounts')}</Text>}
          <Group>
            <Row
              icon="logo-youtube"
              label={t('YouTube')}
              sub={yt ? yt.title : t('Not signed in')}
              divider={false}
              right={yt ? <Text style={{ color: colors.link }}>{t('Sign out')}</Text> : chevron}
              onPress={() =>
                yt
                  ? void confirm(t('Sign out of YouTube?'), '', t('Sign out')).then(
                      (ok) => ok && void signOutYouTube(),
                    )
                  : router.push('/youtube')
              }
            />
            <Row
              icon="logo-facebook"
              label={t('Facebook')}
              sub={
                !fb
                  ? t('Not signed in')
                  : fbToken && fbToken.expiresAt > openedAt
                    ? t('{name} · sign-in lasts until {time}', {
                        name: fb.name,
                        time: formatShort(fbToken.expiresAt),
                      })
                    : t('{name} · sign-in expired', { name: fb.name })
              }
              divider
              right={fb ? <Text style={{ color: colors.link }}>{t('Sign out')}</Text> : chevron}
              onPress={() =>
                fb
                  ? void confirm(t('Sign out of Facebook?'), '', t('Sign out')).then(
                      (ok) => ok && void signOutFacebook(),
                    )
                  : router.push('/facebook')
              }
            />
          </Group>
          <Group>
            <Row
              icon="language-outline"
              label={t('Language')}
              sub={langLabel}
              right={chevron}
              onPress={() => setLangOpen(true)}
              testID="settings-language"
            />
            <Row
              icon="play-circle-outline"
              label={t('Show the intro again')}
              right={chevron}
              divider
              onPress={() => router.push('/welcome')}
              testID="settings-intro"
            />
          </Group>
        </View>
      </View>
      {wide ? null : engineCard}
      {langOpen ? (
        <GlassSheet
          title={t('Language')}
          onClose={() => setLangOpen(false)}
          testID="sheet-language"
        >
          {choices.map((c) => (
            <Pressable
              key={c.value}
              onPress={() => {
                setLanguage(c.value);
                setLangOpen(false);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: language === c.value }}
              style={styles.langRow}
              testID={`language-${c.value}`}
            >
              <Text style={styles.langText}>{c.label}</Text>
              {language === c.value ? (
                <Ionicons name="checkmark" size={22} color={colors.accent} />
              ) : null}
            </Pressable>
          ))}
        </GlassSheet>
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  columns: { flexDirection: 'row', gap: spacing.lg, alignItems: 'flex-start' },
  column: { flex: 1, gap: spacing.md },
  engine: { gap: 2 },
  engineText: { color: colors.textMuted, fontSize: 12 },
  langRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 52,
    paddingHorizontal: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  langText: { color: colors.text, fontSize: 17, fontWeight: '600' },
});
