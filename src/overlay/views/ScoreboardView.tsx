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
  return props.config.style === 'centered' ? <Centered {...props} /> : <Compact {...props} />;
}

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
