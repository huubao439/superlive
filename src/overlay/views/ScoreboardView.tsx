import { Image, StyleSheet, Text, View } from 'react-native';

import type { ClockDisplay, Period } from '../../match/clock';
import type { ScoreboardConfig, Team } from '../types';

export type ScoreboardProps = {
  config: ScoreboardConfig;
  homeScore: number;
  awayScore: number;
  period: Period;
  clock: ClockDisplay;
  addedMin: number;
  onImageLoad?: () => void;
};

/**
 * Scoreboard overlay, laid out in 1080p output pixels. The width is fixed per style so the
 * captured PNG keeps the same size every clock tick (lets the engine use its fast image-swap path).
 */
export function ScoreboardView(props: ScoreboardProps) {
  switch (props.config.style) {
    case 'centered':
      return <Centered {...props} />;
    case 'compact':
      return <Compact {...props} />;
    default:
      return <Classic {...props} />;
  }
}

/** Natural size of the classic scoreboard in 1080p frame pixels. */
export const CLASSIC_W = 540;
export const CLASSIC_H = 97;
const CLASSIC_ROW = 64;

function Classic({
  config,
  homeScore,
  awayScore,
  period,
  clock,
  addedMin,
  onImageLoad,
}: ScoreboardProps) {
  const c = config.colors;
  const inPlay = period === '1H' || period === '2H';
  const extra = clock.extra ?? (inPlay && addedMin > 0 ? `+${addedMin}` : null);
  return (
    <View style={{ width: CLASSIC_W, height: CLASSIC_H }}>
      <View style={cl.row}>
        <ClassicTeam team={config.home} bg={c.homeBg} text={c.homeText} onImageLoad={onImageLoad} />
        <View style={[cl.score, { backgroundColor: c.scoreBg }]}>
          <Text style={[cl.scoreText, { color: c.scoreText }]}>{homeScore}</Text>
          {config.brandLogoUri ? (
            <Image
              source={{ uri: config.brandLogoUri }}
              style={cl.brand}
              resizeMode="contain"
              onLoad={onImageLoad}
            />
          ) : (
            <Text style={[cl.dash, { color: c.scoreText }]}>-</Text>
          )}
          <Text style={[cl.scoreText, { color: c.scoreText }]}>{awayScore}</Text>
        </View>
        <ClassicTeam
          team={config.away}
          bg={c.awayBg}
          text={c.awayText}
          onImageLoad={onImageLoad}
          reverse
        />
      </View>
      <View style={[cl.clock, { backgroundColor: c.clockBg }]}>
        <Text style={[cl.clockText, { color: c.clockText }]}>{clock.main}</Text>
        {extra ? <Text style={[cl.clockExtra, { color: c.clockText }]}>{extra}</Text> : null}
      </View>
    </View>
  );
}

function ClassicTeam({
  team,
  bg,
  text,
  reverse,
  onImageLoad,
}: {
  team: Team;
  bg: string;
  text: string;
  reverse?: boolean;
  onImageLoad?: () => void;
}) {
  return (
    <View style={[cl.team, { backgroundColor: bg }, reverse && { flexDirection: 'row-reverse' }]}>
      {team.logoUri ? (
        <Image
          source={{ uri: team.logoUri }}
          style={cl.teamLogo}
          resizeMode="contain"
          onLoad={onImageLoad}
        />
      ) : null}
      <Text style={[cl.teamText, { color: text }]} numberOfLines={1}>
        {team.code.toUpperCase()}
      </Text>
    </View>
  );
}

const cl = StyleSheet.create({
  row: { flexDirection: 'row', height: CLASSIC_ROW },
  team: {
    width: 175,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 8,
  },
  teamLogo: { width: 40, height: 40 },
  teamText: { fontSize: 34, fontWeight: '900', letterSpacing: 0.5, flexShrink: 1 },
  score: {
    width: 190,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
  },
  scoreText: {
    fontSize: 40,
    fontWeight: '900',
    minWidth: 46,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  brand: { width: 50, height: 50 },
  dash: { fontSize: 34, fontWeight: '800' },
  clock: {
    alignSelf: 'center',
    width: 150,
    height: CLASSIC_H - CLASSIC_ROW,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderBottomLeftRadius: 8,
    borderBottomRightRadius: 8,
  },
  clockText: { fontSize: 24, fontWeight: '800', fontVariant: ['tabular-nums'] },
  clockExtra: { fontSize: 18, fontWeight: '800' },
});

const COMPACT_W = 640;
const CENTERED_W = 1000;

function Compact({
  config,
  homeScore,
  awayScore,
  period,
  clock,
  addedMin,
  onImageLoad,
}: ScoreboardProps) {
  return (
    <View style={{ width: COMPACT_W }}>
      {config.tournament ? (
        <View style={[s.tournament, { alignSelf: 'flex-start' }]}>
          <Text style={s.tournamentText} numberOfLines={1}>
            {config.tournament.toUpperCase()}
          </Text>
        </View>
      ) : null}
      <View style={s.compactRow}>
        <TeamCell team={config.home} onImageLoad={onImageLoad} />
        <View style={s.scoreBox}>
          <Text style={s.scoreText}>{homeScore}</Text>
          <Text style={s.scoreDash}>-</Text>
          <Text style={s.scoreText}>{awayScore}</Text>
        </View>
        <TeamCell team={config.away} onImageLoad={onImageLoad} reverse />
        <ClockCell clock={clock} period={period} addedMin={addedMin} />
      </View>
    </View>
  );
}

function TeamCell({
  team,
  reverse,
  onImageLoad,
}: {
  team: Team;
  reverse?: boolean;
  onImageLoad?: () => void;
}) {
  return (
    <View style={[s.teamCell, reverse && { flexDirection: 'row-reverse' }]}>
      <View style={[s.colorBar, { backgroundColor: team.color }]} />
      {team.logoUri ? (
        <Image
          source={{ uri: team.logoUri }}
          style={s.teamLogo}
          resizeMode="contain"
          onLoad={onImageLoad}
        />
      ) : null}
      <Text style={s.teamCode} numberOfLines={1}>
        {team.code.toUpperCase()}
      </Text>
    </View>
  );
}

function ClockCell({
  clock,
  period,
  addedMin,
}: {
  clock: ClockDisplay;
  period: Period;
  addedMin: number;
}) {
  const inPlay = period === '1H' || period === '2H';
  return (
    <View style={s.clockCell}>
      <Text style={s.clockText}>{clock.main}</Text>
      {clock.extra ? <Text style={s.extraText}>{clock.extra}</Text> : null}
      {!clock.extra && inPlay && addedMin > 0 ? <Text style={s.addedText}>+{addedMin}</Text> : null}
      {inPlay ? <Text style={s.periodText}>{period}</Text> : null}
    </View>
  );
}

function Centered({
  config,
  homeScore,
  awayScore,
  period,
  clock,
  addedMin,
  onImageLoad,
}: ScoreboardProps) {
  const inPlay = period === '1H' || period === '2H';
  return (
    <View style={{ width: CENTERED_W, alignItems: 'center' }}>
      {config.tournament ? (
        <View style={s.tournament}>
          <Text style={s.tournamentText} numberOfLines={1}>
            {config.tournament.toUpperCase()}
          </Text>
        </View>
      ) : null}
      <View style={s.centeredRow}>
        <View style={[s.centeredTeam, { justifyContent: 'flex-end' }]}>
          <Text style={s.centeredName} numberOfLines={1}>
            {config.home.name.toUpperCase()}
          </Text>
          {config.home.logoUri ? (
            <Image
              source={{ uri: config.home.logoUri }}
              style={s.centeredLogo}
              resizeMode="contain"
              onLoad={onImageLoad}
            />
          ) : null}
          <View style={[s.centeredBar, { backgroundColor: config.home.color }]} />
        </View>
        <View style={s.centeredScore}>
          <Text style={s.centeredScoreText}>
            {homeScore} - {awayScore}
          </Text>
        </View>
        <View style={s.centeredTeam}>
          <View style={[s.centeredBar, { backgroundColor: config.away.color }]} />
          {config.away.logoUri ? (
            <Image
              source={{ uri: config.away.logoUri }}
              style={s.centeredLogo}
              resizeMode="contain"
              onLoad={onImageLoad}
            />
          ) : null}
          <Text style={s.centeredName} numberOfLines={1}>
            {config.away.name.toUpperCase()}
          </Text>
        </View>
      </View>
      <View style={s.centeredClock}>
        <Text style={s.centeredClockText}>{clock.main}</Text>
        {clock.extra ? <Text style={s.extraText}>{clock.extra}</Text> : null}
        {!clock.extra && inPlay && addedMin > 0 ? (
          <Text style={s.addedText}>+{addedMin}</Text>
        ) : null}
        {inPlay ? <Text style={s.periodText}>{period}</Text> : null}
      </View>
    </View>
  );
}

const DARK = '#0B1220';
const s = StyleSheet.create({
  tournament: {
    backgroundColor: '#E5243B',
    paddingHorizontal: 14,
    height: 30,
    justifyContent: 'center',
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
  },
  tournamentText: { color: '#fff', fontSize: 17, fontWeight: '800', letterSpacing: 1 },

  compactRow: {
    flexDirection: 'row',
    height: 64,
    backgroundColor: DARK,
    borderRadius: 6,
    overflow: 'hidden',
  },
  teamCell: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 8 },
  colorBar: { width: 10, alignSelf: 'stretch' },
  teamLogo: { width: 42, height: 42 },
  teamCode: { flex: 1, color: '#fff', fontSize: 30, fontWeight: '800', textAlign: 'center' },
  scoreBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
    paddingHorizontal: 12,
    gap: 6,
    minWidth: 120,
  },
  scoreText: { color: DARK, fontSize: 38, fontWeight: '900', minWidth: 30, textAlign: 'center' },
  scoreDash: { color: DARK, fontSize: 30, fontWeight: '700' },
  clockCell: {
    width: 190,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#16213A',
  },
  clockText: { color: '#fff', fontSize: 32, fontWeight: '700', fontVariant: ['tabular-nums'] },
  extraText: { color: '#FFD166', fontSize: 20, fontWeight: '800' },
  addedText: { color: '#FFD166', fontSize: 20, fontWeight: '800' },
  periodText: { color: '#93A1BC', fontSize: 16, fontWeight: '700' },

  centeredRow: { flexDirection: 'row', height: 76, width: '100%' },
  centeredTeam: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: DARK,
    paddingHorizontal: 0,
  },
  centeredName: {
    color: '#fff',
    fontSize: 34,
    fontWeight: '800',
    paddingHorizontal: 16,
    flexShrink: 1,
  },
  centeredLogo: { width: 52, height: 52 },
  centeredBar: { width: 12, alignSelf: 'stretch' },
  centeredScore: {
    backgroundColor: '#fff',
    paddingHorizontal: 26,
    justifyContent: 'center',
    minWidth: 170,
  },
  centeredScoreText: { color: DARK, fontSize: 44, fontWeight: '900', textAlign: 'center' },
  centeredClock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#16213A',
    paddingHorizontal: 18,
    height: 40,
    borderBottomLeftRadius: 6,
    borderBottomRightRadius: 6,
  },
  centeredClockText: {
    color: '#fff',
    fontSize: 26,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});
