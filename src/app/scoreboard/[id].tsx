import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';

import { safePickImage } from '../../components/ImageRow';
import {
  Group,
  kitStyles,
  Page,
  RedButton,
  Row,
  ScreenHeader,
  SwitchRow,
} from '../../components/kit';
import { Segmented } from '../../components/ui';
import { useOrientationLock } from '../../features/live/useOrientationLock';
import { GlassSheet } from '../../features/platforms/components';
import { TeamPicker } from '../../features/teams/TeamPicker';
import { readableOn } from '../../teams/savedTeams';
import { engine } from '../../engine';
import { useNow } from '../../hooks/useNow';
import { elapsedMs, formatClock } from '../../match/clock';
import { boardState, DEFAULT_OTSV, OTSV_SIZE, otsvSettings } from '../../overlay/otsv';
import type { OtsvSettings, ScoreboardColors, ScoreboardStyle, Team } from '../../overlay/types';
import { scoreboardSetup, withTeamPatch } from '../../overlay/scoreboardTeams';
import { CLASSIC_W, ScoreboardView } from '../../overlay/views/ScoreboardView';
import { useLiveSettingsStore } from '../../store/liveSettingsStore';
import { useMatchStore, type Side } from '../../store/matchStore';
import { useOverlay, useOverlayStore } from '../../store/overlayStore';
import { colors, radius, spacing, SWATCHES } from '../../theme';
import { mark, useT } from '../../i18n';

const ORANGE = '#FF7A1A';
/** The Pro board's default middle logo (bundled with the engine). */
const DEFAULT_BOARD_LOGO = require('../../../modules/superlive-engine/ios/OTSV/otsv-logo.png');
const STYLE_WIDTH: Record<ScoreboardStyle, number> = {
  classic: CLASSIC_W,
  compact: 640,
  centered: 1000,
  otsv: OTSV_SIZE.w,
};

type SbTab = 'design' | 'logo' | 'home' | 'away' | 'goal' | 'clock';
const PRO_TABS: { value: SbTab; label: string }[] = [
  { value: 'design', label: mark('Design') },
  { value: 'logo', label: mark('Logo') },
  { value: 'home', label: mark('Team 1') },
  { value: 'away', label: mark('Team 2') },
  { value: 'goal', label: mark('GOAL') },
];
const CLASSIC_TABS: { value: SbTab; label: string }[] = [
  { value: 'design', label: mark('Design') },
  { value: 'home', label: mark('Team 1') },
  { value: 'away', label: mark('Team 2') },
  { value: 'clock', label: mark('Score') },
  { value: 'logo', label: mark('Logo') },
];

type ColorKey = keyof ScoreboardColors;
type OtsvColorKey = 'homeColor' | 'awayColor' | 'awayTextColor';
type Picking = { kind: 'classic'; key: ColorKey } | { kind: 'otsv'; key: OtsvColorKey };
/** Logo and colour are only set by picking a team from My Teams. */
type DraftTeam = Pick<Team, 'name' | 'code'> & Partial<Pick<Team, 'color' | 'logoUri'>>;
type Draft = {
  otsv: OtsvSettings;
  home: DraftTeam;
  away: DraftTeam;
  colors: ScoreboardColors;
  brandLogoUri: string | null;
  style: ScoreboardStyle;
};

/**
 * "Scoreboard Setting": team names and every colour of the scoreboard, with a live preview.
 * Nothing changes on the stream until Save; Back discards the edits.
 */
export default function ScoreboardSettingScreen() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const overlay = useOverlay(id);
  const setup = useMatchStore((s) => s.setup);
  const match = useMatchStore();
  const orientation = useLiveSettingsStore((s) => s.orientation);
  useOrientationLock(orientation);
  const [draft, setDraft] = useState<Draft | null>(() => {
    if (overlay?.kind !== 'scoreboard') return null;
    const own = scoreboardSetup(setup, overlay);
    return {
      home: { name: own.home.name, code: own.home.code },
      away: { name: own.away.name, code: own.away.code },
      colors: { ...overlay.colors },
      brandLogoUri: overlay.brandLogoUri,
      style: overlay.style,
      otsv: otsvSettings(overlay),
    };
  });
  const [picking, setPicking] = useState<Picking | null>(null);
  const [tabChoice, setTab] = useState<SbTab>('home');
  // One tab at a time so the screen fits; on its side the preview sits left of the tabs.
  const win = useWindowDimensions();
  const wide = win.width > win.height && win.width >= 560;
  // Small phones and phones on their side: no room for the hints under the labels.
  const roomy = win.height >= 740;
  const [previewW, setPreviewW] = useState(0);
  const now = useNow(match.clock.running ? 1000 : null);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/overlays'));
  if (!overlay || overlay.kind !== 'scoreboard' || !draft) {
    return (
      <Page header={<ScreenHeader title={t('Scoreboard Setting')} centered />}>
        <Text style={kitStyles.muted}>{t('This scoreboard no longer exists.')}</Text>
      </Page>
    );
  }

  const setTeam = (side: Side, patch: Partial<Draft['home']>) =>
    setDraft({ ...draft, [side]: { ...draft[side], ...patch } });
  /** A team from My Teams: names, logo and colours of both designs. */
  const pickTeam = (side: Side, team: Team) => {
    const text = readableOn(team.color);
    setDraft({
      ...draft,
      [side]: team,
      colors: { ...draft.colors, [`${side}Bg`]: team.color, [`${side}Text`]: text },
      otsv:
        side === 'home'
          ? { ...draft.otsv, homeName: team.code, homeColor: team.color }
          : { ...draft.otsv, awayColor: team.color, awayTextColor: text },
    });
  };
  const setColor = (p: Picking, value: string) =>
    p.kind === 'classic'
      ? setDraft({ ...draft, colors: { ...draft.colors, [p.key]: value } })
      : setDraft({ ...draft, otsv: { ...draft.otsv, [p.key]: value } });
  const setOtsv = (patch: Partial<OtsvSettings>) =>
    setDraft({ ...draft, otsv: { ...draft.otsv, ...patch } });
  const pickedValue = (p: Picking) =>
    p.kind === 'classic' ? draft.colors[p.key] : draft.otsv[p.key];
  const isBoard = draft.style === 'otsv';
  const tabs = isBoard ? PRO_TABS : CLASSIC_TABS;
  const tab: SbTab = tabs.some((x) => x.value === tabChoice) ? tabChoice : 'design';
  const pickBoardLogo = async () => {
    const picked = await safePickImage({ maxSize: 512, format: 'png' });
    if (picked) setOtsv({ logoUri: picked.uri });
  };
  const pickBrand = async () => {
    const img = await safePickImage({ maxSize: 512, format: 'png' });
    if (img) setDraft({ ...draft, brandLogoUri: img.uri });
  };
  // Team names are this scoreboard's own: the Teams screen and other overlays stay as they are.
  const save = () => {
    const home = withTeamPatch(setup, overlay, 'home', draft.home);
    const teams = withTeamPatch(setup, { teams: home }, 'away', draft.away);
    useOverlayStore.getState().update(overlay.id, {
      teams,
      colors: draft.colors,
      brandLogoUri: draft.brandLogoUri,
      style: draft.style,
      otsv: draft.otsv,
    });
    back();
  };

  const base = scoreboardSetup(setup, overlay);
  const config = {
    ...base,
    home: { ...base.home, ...draft.home },
    away: { ...base.away, ...draft.away },
    style: draft.style,
    colors: draft.colors,
    brandLogoUri: draft.brandLogoUri,
  };
  const naturalW = STYLE_WIDTH[draft.style];
  const scale = previewW > 0 ? Math.min(1, (previewW - spacing.lg * 2) / naturalW) : 0;
  const clock = formatClock(
    match.period,
    elapsedMs(match.clock, now),
    setup.halfLengthMin,
    match.clockSetAtMs,
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Page
        maxWidth={wide ? 960 : 640}
        header={
          <ScreenHeader
            title={t('Scoreboard Setting')}
            centered
            onBack={back}
            right={
              wide ? (
                <Pressable
                  onPress={save}
                  style={s.headerSave}
                  accessibilityRole="button"
                  testID="sb-save"
                >
                  <Text style={s.headerSaveText}>{t('Save')}</Text>
                </Pressable>
              ) : undefined
            }
          />
        }
        footer={
          wide ? undefined : (
            <RedButton label={t('Save')} color={ORANGE} onPress={save} testID="sb-save" />
          )
        }
      >
        <View style={wide ? s.wideBody : s.stack}>
          <View style={wide ? s.wideLeft : null}>
            <View
              style={s.preview}
              onLayout={(e) => setPreviewW(e.nativeEvent.layout.width)}
              testID="sb-preview"
            >
              <Text style={s.previewTitle}>{t('Scoreboard Preview')}</Text>
              {isBoard ? (
                <BoardPreview
                  id={overlay.id}
                  settings={draft.otsv}
                  setup={config}
                  homeScore={match.homeScore}
                  awayScore={match.awayScore}
                  clock={clock.main}
                  width={Math.max(0, previewW - spacing.lg * 2)}
                />
              ) : scale > 0 ? (
                <View
                  style={{ height: 110 * scale + 20, alignItems: 'center', overflow: 'hidden' }}
                >
                  <View
                    style={{
                      width: naturalW,
                      transform: [{ scale }],
                      transformOrigin: 'top',
                    }}
                  >
                    <ScoreboardView
                      config={config}
                      homeScore={match.homeScore}
                      awayScore={match.awayScore}
                      period={match.period}
                      clock={clock}
                      addedMin={match.addedMin}
                    />
                  </View>
                </View>
              ) : null}
            </View>
          </View>
          <View style={wide ? s.wideRight : s.stack}>
            <Segmented value={tab} onChange={setTab} options={tabs} testIDPrefix="sb-tab" oneRow />
            {tab === 'design' ? (
              <>
                <Segmented
                  value={draft.style}
                  options={[
                    { value: 'classic', label: mark('Classic') },
                    { value: 'compact', label: mark('Bar') },
                    { value: 'centered', label: mark('Wide') },
                    { value: 'otsv', label: mark('Pro') },
                  ]}
                  onChange={(style) => setDraft({ ...draft, style })}
                  testIDPrefix="sb-style"
                  oneRow
                />
                <Text style={kitStyles.muted}>
                  {isBoard
                    ? t(
                        'Pro: drawn by the stream engine with a 5 s GOAL animation in team colours.',
                      )
                    : t(
                        'Team names and colours are on the Team tabs; score, clock and logo on their own tabs.',
                      )}
                </Text>
              </>
            ) : null}

            {tab === 'home' || tab === 'away' ? (
              <TeamPicker
                onPick={(team) => pickTeam(tab, team)}
                // The Pro board has no team logos.
                logoUri={isBoard ? null : config[tab].logoUri}
                onClearLogo={() => setDraft({ ...draft, [tab]: { ...draft[tab], logoUri: null } })}
                testID={`sb-${tab}-choose`}
              />
            ) : null}

            {isBoard ? (
              <>
                {tab === 'logo' ? (
                  <>
                    <Group>
                      <View style={s.logoRow}>
                        <View style={s.logoThumb}>
                          <Image
                            source={
                              draft.otsv.logoUri ? { uri: draft.otsv.logoUri } : DEFAULT_BOARD_LOGO
                            }
                            style={StyleSheet.absoluteFill}
                            resizeMode="contain"
                          />
                        </View>
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text style={s.logoTitle}>
                            {draft.otsv.logoUri ? t('Your logo') : t('Score Board Logo (default)')}
                          </Text>
                          <Text style={kitStyles.muted}>
                            {t('A square PNG with a transparent background looks best.')}
                          </Text>
                        </View>
                      </View>
                      <View style={s.logoActions}>
                        <Pressable
                          onPress={() => void pickBoardLogo()}
                          accessibilityRole="button"
                          style={s.logoBtn}
                          testID="otsv-logo-pick"
                        >
                          <Text style={s.logoBtnText}>
                            {draft.otsv.logoUri ? t('Change logo') : t('Choose logo')}
                          </Text>
                        </Pressable>
                        {draft.otsv.logoUri ? (
                          <Pressable
                            onPress={() => setOtsv({ logoUri: null })}
                            accessibilityRole="button"
                            style={s.logoBtn}
                            testID="otsv-logo-default"
                          >
                            <Text style={s.logoBtnText}>{t('Use Score Board Logo')}</Text>
                          </Pressable>
                        ) : null}
                      </View>
                    </Group>
                  </>
                ) : null}
                {tab === 'home' ? (
                  <>
                    <Group>
                      <Row
                        label={t('Name on the board')}
                        sub={t('Left side of the board')}
                        right={
                          <TextInput
                            value={draft.otsv.homeName}
                            onChangeText={(homeName) =>
                              setOtsv({ homeName: homeName.toUpperCase() })
                            }
                            maxLength={6}
                            autoCapitalize="characters"
                            placeholder={(draft.home.code || 'HOME').toUpperCase()}
                            placeholderTextColor={colors.textMuted}
                            style={s.input}
                            testID="otsv-home-name"
                          />
                        }
                      />
                      <ColorRow
                        label={t('Team Background Color')}
                        value={draft.otsv.homeColor}
                        onPress={() => setPicking({ kind: 'otsv', key: 'homeColor' })}
                        testID="otsv-homeColor"
                      />
                    </Group>
                  </>
                ) : null}
                {tab === 'away' ? (
                  <>
                    <Group>
                      <Row
                        label={t('Team Name')}
                        right={
                          <TextInput
                            value={draft.away.name}
                            onChangeText={(name) => setTeam('away', { name })}
                            style={s.input}
                            placeholder={t('Full name')}
                            placeholderTextColor={colors.textMuted}
                            testID="otsv-away-name"
                          />
                        }
                      />
                      <Row
                        divider
                        label={t('Short Name')}
                        sub={roomy ? t('Shown on the board') : undefined}
                        right={
                          <TextInput
                            value={draft.away.code}
                            onChangeText={(code) => setTeam('away', { code: code.toUpperCase() })}
                            maxLength={5}
                            autoCapitalize="characters"
                            style={s.input}
                            testID="otsv-away-code"
                          />
                        }
                      />
                      <ColorRow
                        label={t('Team Background Color')}
                        value={draft.otsv.awayColor}
                        onPress={() => setPicking({ kind: 'otsv', key: 'awayColor' })}
                        testID="otsv-awayColor"
                      />
                      <ColorRow
                        label={t('Team Name Color')}
                        value={draft.otsv.awayTextColor}
                        onPress={() => setPicking({ kind: 'otsv', key: 'awayTextColor' })}
                        testID="otsv-awayTextColor"
                      />
                    </Group>
                  </>
                ) : null}
                {tab === 'goal' ? (
                  <>
                    <Group>
                      <SwitchRow
                        label={t('Play when a score goes up')}
                        value={draft.otsv.effects}
                        onChange={(effects) => setOtsv({ effects })}
                        testID="otsv-effects"
                      />
                    </Group>
                    <Text style={kitStyles.muted}>
                      {t(
                        'Score and clock come from the live screen buttons. Each goal plays a 5 second GOAL animation in the scoring team’s colour, in the stream; taking a goal back stops it. The clock box uses a darker shade of team 1’s colour.',
                      )}
                    </Text>
                    <Pressable
                      onPress={() => setDraft({ ...draft, otsv: { ...DEFAULT_OTSV } })}
                      accessibilityRole="button"
                      testID="otsv-reset"
                    >
                      <Text style={s.reset}>{t('Reset Pro design')}</Text>
                    </Pressable>
                  </>
                ) : null}
              </>
            ) : null}

            {!isBoard &&
              (['home', 'away'] as const)
                .filter((side) => side === tab)
                .map((side) => (
                  <View key={side} style={{ gap: spacing.sm }}>
                    <Group>
                      <Row
                        label={t('Team Name')}
                        right={
                          <TextInput
                            value={draft[side].name}
                            onChangeText={(name) => setTeam(side, { name })}
                            style={s.input}
                            placeholder={t('Full name')}
                            placeholderTextColor={colors.textMuted}
                            testID={`sb-${side}-name`}
                          />
                        }
                      />
                      <Row
                        divider
                        label={t('Short Name')}
                        sub={roomy ? t('Shown on the scoreboard') : undefined}
                        right={
                          <TextInput
                            value={draft[side].code}
                            onChangeText={(code) => setTeam(side, { code: code.toUpperCase() })}
                            maxLength={5}
                            autoCapitalize="characters"
                            style={s.input}
                            testID={`sb-${side}-code`}
                          />
                        }
                      />
                      <ColorRow
                        label={t('Team Background Color')}
                        value={draft.colors[`${side}Bg`]}
                        onPress={() => setPicking({ kind: 'classic', key: `${side}Bg` })}
                        testID={`sb-${side}Bg`}
                      />
                      <ColorRow
                        label={t('Team Name Color')}
                        value={draft.colors[`${side}Text`]}
                        onPress={() => setPicking({ kind: 'classic', key: `${side}Text` })}
                        testID={`sb-${side}Text`}
                      />
                    </Group>
                  </View>
                ))}

            {!isBoard && tab === 'clock' ? (
              <>
                <Group>
                  <ColorRow
                    first
                    label={t('Score Title Color')}
                    value={draft.colors.scoreText}
                    onPress={() => setPicking({ kind: 'classic', key: 'scoreText' })}
                    testID="sb-scoreText"
                  />
                  <ColorRow
                    label={t('Set Background Color')}
                    value={draft.colors.scoreBg}
                    onPress={() => setPicking({ kind: 'classic', key: 'scoreBg' })}
                    testID="sb-scoreBg"
                  />
                  <ColorRow
                    label={t('Game Title Color')}
                    value={draft.colors.clockText}
                    onPress={() => setPicking({ kind: 'classic', key: 'clockText' })}
                    testID="sb-clockText"
                  />
                  <ColorRow
                    label={t('Game Background Color')}
                    value={draft.colors.clockBg}
                    onPress={() => setPicking({ kind: 'classic', key: 'clockBg' })}
                    testID="sb-clockBg"
                  />
                </Group>
              </>
            ) : null}
            {!isBoard && tab === 'logo' ? (
              <>
                <View style={s.brandRow}>
                  <Pressable
                    onPress={() => void pickBrand()}
                    style={s.brandBox}
                    accessibilityRole="button"
                    accessibilityLabel={t('Choose media brand logo')}
                    testID="sb-brand"
                  >
                    {draft.brandLogoUri ? (
                      <Image
                        source={{ uri: draft.brandLogoUri }}
                        style={StyleSheet.absoluteFill}
                        resizeMode="contain"
                      />
                    ) : (
                      <Ionicons name="image-outline" size={34} color={colors.textMuted} />
                    )}
                  </Pressable>
                  <Text style={[kitStyles.muted, { flex: 1 }]}>
                    {t(
                      'Shown between the two scores. A square PNG with a transparent background works best.',
                    )}
                  </Text>
                  {draft.brandLogoUri ? (
                    <Pressable
                      onPress={() => setDraft({ ...draft, brandLogoUri: null })}
                      hitSlop={10}
                      accessibilityLabel={t('Remove brand logo')}
                    >
                      <Ionicons name="trash-outline" size={24} color={colors.textMuted} />
                    </Pressable>
                  ) : null}
                </View>
              </>
            ) : null}
          </View>
        </View>
      </Page>

      {picking ? (
        <GlassSheet
          title={t(
            picking.kind === 'classic' ? COLOR_TITLES[picking.key] : OTSV_COLOR_TITLES[picking.key],
          )}
          onClose={() => setPicking(null)}
          maxHeight="60%"
          testID="sheet-color"
        >
          <ColorChooser
            value={pickedValue(picking)}
            onChange={(c) => setColor(picking, c)}
            onDone={() => setPicking(null)}
          />
        </GlassSheet>
      ) : null}
    </View>
  );
}

const OTSV_COLOR_TITLES: Record<OtsvColorKey, string> = {
  homeColor: mark('Team 1 Background Color'),
  awayColor: mark('Team 2 Background Color'),
  awayTextColor: mark('Team 2 Name Color'),
};

/** The OTSV board at rest, drawn by the engine (the same renderer as the stream). */
function BoardPreview({
  id,
  settings,
  setup,
  homeScore,
  awayScore,
  clock,
  width,
}: {
  id: string;
  settings: OtsvSettings;
  setup: Parameters<typeof boardState>[1];
  homeScore: number;
  awayScore: number;
  clock: string;
  width: number;
}) {
  const [uri, setUri] = useState<string | null>(null);
  const board = boardState(settings, setup, homeScore, awayScore, clock);
  const key = JSON.stringify(board);
  useEffect(() => {
    if (width <= 0) return;
    let live = true;
    engine
      .renderBoardImage(`${id}-preview`, JSON.parse(key), Math.round(width * 2))
      .then((u) => {
        if (live && u) setUri(u);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [id, key, width]);
  const h = (width * OTSV_SIZE.h) / OTSV_SIZE.w;
  return (
    <View style={{ alignItems: 'center', paddingHorizontal: spacing.lg }}>
      {uri ? (
        <Image
          source={{ uri }}
          style={{ width, height: h }}
          resizeMode="contain"
          testID="otsv-preview"
        />
      ) : (
        <View style={{ width, height: h }} />
      )}
    </View>
  );
}

const COLOR_TITLES: Record<ColorKey, string> = {
  homeBg: mark('Team Background Color'),
  homeText: mark('Team Name Color'),
  awayBg: mark('Team Background Color'),
  awayText: mark('Team Name Color'),
  scoreText: mark('Score Title Color'),
  scoreBg: mark('Set Background Color'),
  clockText: mark('Game Title Color'),
  clockBg: mark('Game Background Color'),
};

function ColorRow({
  label,
  value,
  onPress,
  first,
  testID,
}: {
  label: string;
  value: string;
  onPress: () => void;
  first?: boolean;
  testID?: string;
}) {
  return (
    <Row
      divider={!first}
      label={label}
      onPress={onPress}
      testID={testID}
      right={<View style={[s.dot, { backgroundColor: value }]} accessibilityLabel={value} />}
    />
  );
}

const EXTRA_SWATCHES = ['#000000', '#E4007C', '#FFD60A', '#FF7A1A', '#0B1A3A', '#14532D'];

/** Swatch grid plus a hex field. */
function ColorChooser({
  value,
  onChange,
  onDone,
}: {
  value: string;
  onChange: (c: string) => void;
  onDone: () => void;
}) {
  const t = useT();
  const [hex, setHex] = useState(value);
  const all = [...new Set([...SWATCHES, ...EXTRA_SWATCHES])];
  return (
    <View style={{ gap: spacing.md }}>
      <View style={s.swatches}>
        {all.map((c) => (
          <Pressable
            key={c}
            onPress={() => {
              onChange(c);
              setHex(c);
            }}
            accessibilityLabel={`colour ${c}`}
            style={[
              s.swatch,
              { backgroundColor: c },
              value.toUpperCase() === c.toUpperCase() && s.swatchOn,
            ]}
          />
        ))}
      </View>
      <View style={s.hexRow}>
        <View style={[s.dot, { backgroundColor: /^#[0-9a-f]{6}$/i.test(hex) ? hex : value }]} />
        <TextInput
          value={hex}
          onChangeText={(v) => {
            setHex(v);
            if (/^#[0-9a-f]{6}$/i.test(v)) onChange(v.toUpperCase());
          }}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={7}
          style={[s.input, s.hexInput]}
          testID="color-hex"
        />
        <RedButton label={t('Done')} onPress={onDone} style={{ flex: 1 }} testID="color-done" />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  stack: { gap: spacing.md },
  wideBody: { flexDirection: 'row', gap: spacing.lg, alignItems: 'flex-start' },
  wideLeft: { flex: 1 },
  wideRight: { flex: 1.3, gap: spacing.sm },
  headerSave: {
    backgroundColor: ORANGE,
    borderRadius: 999,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
  },
  headerSaveText: { color: '#fff', fontSize: 16, fontWeight: '800' },
  preview: {
    backgroundColor: '#1C1C1E',
    borderRadius: radius.lg,
    paddingVertical: spacing.md,
    gap: spacing.md,
  },
  previewTitle: { color: colors.text, fontSize: 17, fontWeight: '700', textAlign: 'center' },
  team: { color: colors.text, fontSize: 20, fontWeight: '800', marginTop: spacing.sm },
  input: {
    minWidth: 100,
    maxWidth: 220,
    color: colors.text,
    fontSize: 17,
    textAlign: 'right',
    paddingVertical: 4,
  },
  dot: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  brandBox: {
    width: 96,
    height: 96,
    borderRadius: radius.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.border,
    backgroundColor: '#1C1C1E',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  swatch: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  swatchOn: { borderWidth: 3, borderColor: colors.teal },
  hexRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  reset: { color: colors.teal, fontSize: 15, fontWeight: '600', textAlign: 'center' },
  logoRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md },
  logoThumb: {
    width: 64,
    height: 64,
    borderRadius: radius.sm,
    backgroundColor: '#1C1C1E',
    overflow: 'hidden',
  },
  logoTitle: { color: colors.text, fontSize: 16, fontWeight: '600' },
  logoActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
  },
  logoBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  logoBtnText: { color: colors.text, fontSize: 15, fontWeight: '600' },
  hexInput: {
    backgroundColor: '#1C1C1E',
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    minHeight: 48,
    textAlign: 'left',
    minWidth: 110,
  },
});
