import { useMemo, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useNow } from '../hooks/useNow';
import { elapsedMs, formatClock } from '../match/clock';
import { useMatchStore } from '../store/matchStore';
import { useActivePreset } from '../store/presetStore';
import type { LayerId } from './types';
import { useLayerCapture } from './useLayerCapture';
import { ScoreboardView } from './views/ScoreboardView';
import { BannerView, LogoView, PosterView, TickerView } from './views/SimpleLayerViews';

/**
 * Mounted once at the app root. Renders every overlay layer off-screen at its real output pixel
 * size and captures each one to a transparent PNG when its content changes. The PNGs go to
 * overlayImageStore, and useEngineOverlaySync pushes them into the engine.
 */
export function OverlayCaptureHost() {
  const preset = useActivePreset();
  const { homeScore, awayScore, period, clock, addedMin } = useMatchStore();

  // Tick 4×/s while the clock runs; the scoreboard only re-captures when the text changes.
  const now = useNow(clock.running ? 250 : null);
  const display = formatClock(period, elapsedMs(clock, now), preset.scoreboard.halfLengthMin);

  const scoreboardKey = useMemo(
    () => ({
      sb: preset.scoreboard,
      homeScore,
      awayScore,
      period,
      addedMin,
      main: display.main,
      extra: display.extra,
    }),
    [preset.scoreboard, homeScore, awayScore, period, addedMin, display.main, display.extra],
  );

  return (
    <View style={styles.host} pointerEvents="none" aria-hidden>
      <Slot id="scoreboard" content={scoreboardKey}>
        {(onImageLoad) => (
          <ScoreboardView
            config={preset.scoreboard}
            homeScore={homeScore}
            awayScore={awayScore}
            period={period}
            clock={display}
            addedMin={addedMin}
            onImageLoad={onImageLoad}
          />
        )}
      </Slot>
      <Slot id="logo" content={preset.logo}>
        {(onImageLoad) => <LogoView config={preset.logo} onImageLoad={onImageLoad} />}
      </Slot>
      <Slot id="banner" content={preset.banner}>
        {() => <BannerView config={preset.banner} />}
      </Slot>
      <Slot id="ticker" content={preset.ticker}>
        {() => <TickerView config={preset.ticker} />}
      </Slot>
      <Slot id="poster" content={preset.poster}>
        {(onImageLoad) => <PosterView config={preset.poster} onImageLoad={onImageLoad} />}
      </Slot>
    </View>
  );
}

function Slot({
  id,
  content,
  children,
}: {
  id: LayerId;
  content: unknown;
  children: (onImageLoad: () => void) => ReactNode;
}) {
  const { ref, onLayout, onImageLoad } = useLayerCapture(id, content);
  return (
    // collapsable={false}: Android would otherwise flatten this view away and it couldn't be captured.
    <View ref={ref} collapsable={false} onLayout={onLayout} style={styles.slot}>
      {children(onImageLoad)}
    </View>
  );
}

const styles = StyleSheet.create({
  // Off-screen (to the left, so it never adds scrollbars) and wide enough that nothing wraps.
  host: { position: 'absolute', left: -12000, top: 0, width: 10000, alignItems: 'flex-start' },
  slot: { alignSelf: 'flex-start', backgroundColor: 'transparent' },
});
