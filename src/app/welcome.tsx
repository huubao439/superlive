import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  Image,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RedButton } from '../components/kit';
import { engine, type PermissionResult } from '../engine';
import { mark, useLang, useT } from '../i18n';
import { useAppStore, type LanguageChoice } from '../store/appStore';
import { colors, radius, spacing } from '../theme';

const LOGO = require('../../assets/logo-horizontal.png');

type IconName = keyof typeof Ionicons.glyphMap;

const STEPS: { icon: IconName; title: string; text: string }[] = [
  {
    icon: 'apps-outline',
    title: mark('Choose where to go live'),
    text: mark('YouTube, a Facebook Page or any server with a stream key.'),
  },
  {
    icon: 'options-outline',
    title: mark('Set up the stream'),
    text: mark('Camera, quality and your overlays: scoreboard, logos, banners.'),
  },
  {
    icon: 'football-outline',
    title: mark('Go live and run the match'),
    text: mark('Score, clock and overlays from buttons on the live screen.'),
  },
];

/**
 * First launch: language, what the app does, then camera and microphone access. Shown once (Home
 * sends new users here); Settings can show it again. Fits the screen without scrolling.
 */
export default function WelcomeScreen() {
  const t = useT();
  const lang = useLang();
  const setLanguage = useAppStore((s) => s.setLanguage);
  const setOnboarded = useAppStore((s) => s.setOnboarded);
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const short = win.height < 560;
  const [page, setPage] = useState(0);
  const [perm, setPerm] = useState<PermissionResult | null>(null);
  const [asking, setAsking] = useState(false);

  const finish = () => {
    setOnboarded(true);
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const ask = async () => {
    setAsking(true);
    try {
      // undefined: this build's engine cannot ask (the system asks when the camera first starts).
      const result = (await engine.requestPermissions()) as PermissionResult | undefined;
      setPerm(result ?? { camera: true, microphone: true });
    } finally {
      setAsking(false);
    }
  };

  const pick = (choice: LanguageChoice) => setLanguage(choice);
  const allowed = perm?.camera && perm.microphone;

  return (
    <View
      style={[
        styles.root,
        {
          paddingTop: insets.top + (short ? spacing.sm : spacing.md),
          paddingBottom: insets.bottom + spacing.md,
          paddingLeft: insets.left + spacing.lg,
          paddingRight: insets.right + spacing.lg,
        },
      ]}
      testID="welcome"
    >
      <View style={styles.top}>
        <Image source={LOGO} style={styles.logo} resizeMode="contain" />
        {page < 2 ? (
          <Pressable onPress={finish} hitSlop={12} testID="welcome-skip">
            <Text style={styles.skip}>{t('Skip')}</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.body}>
        {page === 0 ? (
          <>
            <Text style={[styles.title, short && styles.titleShort]}>
              {t('Stream your match live, with the scoreboard in the picture')}
            </Text>
            <Text style={styles.text}>{t('Choose your language')}</Text>
            <View style={styles.langs}>
              {(
                [
                  ['vi', 'Tiếng Việt'],
                  ['en', 'English'],
                ] as const
              ).map(([code, name]) => (
                <Pressable
                  key={code}
                  onPress={() => pick(code)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: lang === code }}
                  style={[styles.lang, lang === code && styles.langOn]}
                  testID={`welcome-lang-${code}`}
                >
                  <Text style={styles.langText}>{name}</Text>
                  {lang === code ? (
                    <Ionicons name="checkmark-circle" size={22} color={colors.accent} />
                  ) : null}
                </Pressable>
              ))}
            </View>
            <Text style={styles.hint}>{t('You can change it later in Settings.')}</Text>
          </>
        ) : null}

        {page === 1 ? (
          <>
            <Text style={[styles.title, short && styles.titleShort]}>{t('How it works')}</Text>
            <View style={[styles.steps, short && styles.stepsShort]}>
              {STEPS.map((s, i) => (
                <View key={s.title} style={[styles.step, short && styles.stepShort]}>
                  <View style={styles.stepIcon}>
                    <Ionicons name={s.icon} size={short ? 20 : 24} color={colors.text} />
                  </View>
                  <View style={styles.stepText}>
                    <Text style={styles.stepTitle}>
                      {i + 1}. {t(s.title)}
                    </Text>
                    <Text style={styles.stepSub}>{t(s.text)}</Text>
                  </View>
                </View>
              ))}
            </View>
          </>
        ) : null}

        {page === 2 ? (
          <>
            {short ? null : (
              <View style={styles.permIcons}>
                <Ionicons name="videocam" size={34} color={colors.text} />
                <Ionicons name="mic" size={34} color={colors.text} />
              </View>
            )}
            <Text style={[styles.title, short && styles.titleShort]}>
              {t('Camera and microphone')}
            </Text>
            <Text style={styles.text}>
              {t(
                'SuperLive needs the camera and microphone to stream your match. Your phone asks once.',
              )}
            </Text>
            {perm ? (
              <View style={styles.permResult} testID="welcome-perm-result">
                <PermLine ok={perm.camera} label={t('Camera')} />
                <PermLine ok={perm.microphone} label={t('Microphone')} />
                {allowed ? null : (
                  <Text style={styles.hint}>
                    {Platform.OS === 'web'
                      ? t('Turned off. Allow them in the browser’s site settings.')
                      : t('Turned off. You can allow them later in iPhone Settings › SuperLive.')}
                  </Text>
                )}
                {allowed || Platform.OS === 'web' ? null : (
                  <Pressable onPress={() => void Linking.openSettings()} testID="welcome-settings">
                    <Text style={styles.link}>{t('Open Settings')}</Text>
                  </Pressable>
                )}
              </View>
            ) : null}
          </>
        ) : null}
      </View>

      <View style={styles.bottom}>
        <View style={styles.dots}>
          {[0, 1, 2].map((i) => (
            <View key={i} style={[styles.dot, i === page && styles.dotOn]} />
          ))}
        </View>
        {page < 2 ? (
          <RedButton label={t('Next')} onPress={() => setPage(page + 1)} testID="welcome-next" />
        ) : perm ? (
          <RedButton label={t('Get started')} onPress={finish} testID="welcome-done" />
        ) : (
          <RedButton
            label={t('Allow camera & microphone')}
            onPress={() => void ask()}
            busy={asking}
            testID="welcome-allow"
          />
        )}
        {page === 2 && !perm ? (
          <Pressable onPress={finish} hitSlop={8} testID="welcome-later">
            <Text style={styles.later}>{t('Not now')}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function PermLine({ ok, label }: { ok: boolean; label: string }) {
  return (
    <View style={styles.permLine}>
      <Ionicons
        name={ok ? 'checkmark-circle' : 'close-circle'}
        size={20}
        color={ok ? colors.ok : colors.accent}
      />
      <Text style={styles.permText}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, alignItems: 'center' },
  top: {
    width: '100%',
    maxWidth: 560,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  logo: { width: 142, height: 30 },
  skip: { color: colors.textMuted, fontSize: 16, fontWeight: '600' },
  body: {
    flex: 1,
    width: '100%',
    maxWidth: 560,
    justifyContent: 'center',
    gap: spacing.md,
  },
  title: { color: colors.text, fontSize: 28, fontWeight: '800', letterSpacing: -0.3 },
  titleShort: { fontSize: 22 },
  text: { color: colors.text, fontSize: 17, lineHeight: 23 },
  hint: { color: colors.textMuted, fontSize: 14, lineHeight: 19 },
  langs: { flexDirection: 'row', gap: spacing.sm },
  lang: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    minHeight: 54,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  langOn: { borderColor: colors.accent },
  langText: { color: colors.text, fontSize: 18, fontWeight: '700' },
  steps: { gap: spacing.md },
  stepsShort: { gap: spacing.sm },
  step: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  stepShort: { paddingVertical: spacing.sm },
  stepIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceHigh,
  },
  stepText: { flex: 1, gap: 2 },
  stepTitle: { color: colors.text, fontSize: 17, fontWeight: '700' },
  stepSub: { color: colors.textMuted, fontSize: 14, lineHeight: 19 },
  permIcons: { flexDirection: 'row', gap: spacing.md },
  permResult: { gap: spacing.sm },
  permLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  permText: { color: colors.text, fontSize: 16, fontWeight: '600' },
  link: { color: colors.link, fontSize: 16, fontWeight: '600' },
  bottom: { width: '100%', maxWidth: 560, gap: spacing.md, alignItems: 'stretch' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.border },
  dotOn: { backgroundColor: colors.accent, width: 20 },
  later: { color: colors.textMuted, fontSize: 15, textAlign: 'center' },
});
