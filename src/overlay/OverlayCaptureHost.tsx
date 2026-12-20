import { useMemo, type ReactNode } from 'react';
import { PixelRatio, Platform, StyleSheet, View } from 'react-native';

import { useNow } from '../hooks/useNow';
import { elapsedMs, formatClock, type ClockDisplay, type Period } from '../match/clock';
import { useMatchStore } from '../store/matchStore';
import { allItems, useOverlayStore } from '../store/overlayStore';
import { HtmlRendererHost } from './html/HtmlRendererHost';
import { fillTemplate, matchVars, overlayDocument, type MatchVars } from './html/variables';
import type { MatchSetup, Overlay, ScoreboardColors, ScoreboardStyle } from './types';
import { useHtmlCapture } from './useHtmlCapture';
import { useLayerCapture } from './useLayerCapture';
import { WebPageCapture } from './web/WebPageCapture';
import { ScoreboardView } from './views/ScoreboardView';
import { BannerView, ImageView, TickerView } from './views/SimpleLayerViews';

type Live = {
  setup: MatchSetup;
  homeScore: number;
  awayScore: number;
  period: Period;
  addedMin: number;
  clock: ClockDisplay;
  vars: MatchVars;
};

/**
 * Mounted once at the app root. Renders every overlay in the library off-screen at its real output
 * pixel size and captures each to a transparent PNG when its content changes (RN views with
 * view-shot / html2canvas, HTML overlays with the shared HTML renderer). The PNGs go to
 * overlayImageStore, and useEngineOverlaySync pushes them into the engine.
 */
export function OverlayCaptureHost() {
  const groups = useOverlayStore((s) => s.groups);
  // Every item of every overlay is kept captured, so showing an overlay live is instant.
  const overlays = useMemo(() => allItems(groups), [groups]);
  const setup = useMatchStore((s) => s.setup);
  const homeScore = useMatchStore((s) => s.homeScore);
  const awayScore = useMatchStore((s) => s.awayScore);
  const period = useMatchStore((s) => s.period);
  const clockState = useMatchStore((s) => s.clock);
  const addedMin = useMatchStore((s) => s.addedMin);

  // Tick 4×/s while the clock runs; overlays only re-capture when their text changes.
  const now = useNow(clockState.running ? 250 : null);
  const display = formatClock(period, elapsedMs(clockState, now), setup.halfLengthMin);
  const { main, extra } = display;

  const live = useMemo<Live>(() => {
    const clock = { main, extra };
    return {
      setup,
      homeScore,
      awayScore,
      period,
      addedMin,
      clock,
      vars: matchVars({ setup, homeScore, awayScore, period, clock, addedMin }),
    };
  }, [setup, homeScore, awayScore, period, addedMin, main, extra]);

  return (
    <>
      <View style={styles.host} pointerEvents="none" aria-hidden>
        {overlays.map((o) =>
          o.kind === 'html' ? (
            <HtmlSlot
              key={o.id}
              id={o.id}
              html={o.html}
              width={o.width}
              height={o.height}
              vars={live.vars}
            />
          ) : o.kind === 'web' ? (
            <WebPageCapture
              key={o.id}
              id={o.id}
              url={o.url}
              width={o.width}
              height={o.height}
              refreshSec={o.refreshSec}
              transparent={o.transparent}
            />
          ) : (
            <ViewOverlay key={o.id} overlay={o} live={live} />
          ),
        )}
      </View>
      <HtmlRendererHost />
    </>
  );
}

function HtmlSlot(props: {
  id: string;
  html: string;
  width: number;
  height: number;
  vars: MatchVars;
}) {
  const { id, html, width, height, vars } = props;
  // A string: unchanged text (e.g. the clock ticked but the template doesn't show it) re-renders nothing.
  const doc = useMemo(
    () => overlayDocument(fillTemplate(html, vars), width, height),
    [html, vars, width, height],
  );
  useHtmlCapture(id, doc, width, height);
  return null;
}

function ViewOverlay({
  overlay,
  live,
}: {
  overlay: Exclude<Overlay, { kind: 'html' | 'web' }>;
  live: Live;
}) {
  switch (overlay.kind) {
    case 'scoreboard':
      return (
        <ScoreboardSlot
          id={overlay.id}
          style={overlay.style}
          colors={overlay.colors}
          brandLogoUri={overlay.brandLogoUri}
          live={live}
        />
      );
    case 'image':
      return (
        <ImageSlot
          id={overlay.id}
          uri={overlay.uri}
          w={overlay.w}
          h={overlay.h}
          opacity={overlay.opacity}
        />
      );
    case 'banner':
      return (
        <BannerSlot
          id={overlay.id}
          title={overlay.title}
          subtitle={overlay.subtitle}
          bgColor={overlay.bgColor}
          textColor={overlay.textColor}
        />
      );
    case 'ticker':
      return (
        <TickerSlot
          id={overlay.id}
          text={overlay.text}
          bgColor={overlay.bgColor}
          textColor={overlay.textColor}
        />
      );
  }
}

function ScoreboardSlot({
  id,
  style,
  colors,
  brandLogoUri,
  live,
}: {
  id: string;
  style: ScoreboardStyle;
  colors: ScoreboardColors;
  brandLogoUri: string | null;
  live: Live;
}) {
  const config = useMemo(
    () => ({ ...live.setup, style, colors, brandLogoUri }),
    [live.setup, style, colors, brandLogoUri],
  );
  const content = useMemo(
    () => ({
      config,
      h: live.homeScore,
      a: live.awayScore,
      p: live.period,
      m: live.addedMin,
      c: live.clock,
    }),
    [config, live.homeScore, live.awayScore, live.period, live.addedMin, live.clock],
  );
  return (
    <Slot id={id} content={content}>
      {(onImageLoad) => (
        <ScoreboardView
          config={config}
          homeScore={live.homeScore}
          awayScore={live.awayScore}
          period={live.period}
          clock={live.clock}
          addedMin={live.addedMin}
          onImageLoad={onImageLoad}
        />
      )}
    </Slot>
  );
}

function ImageSlot(props: {
  id: string;
  uri: string | null;
  w: number;
  h: number;
  opacity: number;
}) {
  const { id, uri, w, h, opacity } = props;
  const config = useMemo(() => ({ uri, w, h, opacity }), [uri, w, h, opacity]);
  return (
    <Slot id={id} content={config}>
      {(onImageLoad) => <ImageView config={config} onImageLoad={onImageLoad} />}
    </Slot>
  );
}

function BannerSlot(props: {
  id: string;
  title: string;
  subtitle: string;
  bgColor: string;
  textColor: string;
}) {
  const { id, title, subtitle, bgColor, textColor } = props;
  const config = useMemo(
    () => ({ title, subtitle, bgColor, textColor }),
    [title, subtitle, bgColor, textColor],
  );
  return (
    <Slot id={id} content={config}>
      {() => <BannerView config={config} />}
    </Slot>
  );
}

function TickerSlot(props: { id: string; text: string; bgColor: string; textColor: string }) {
  const { id, text, bgColor, textColor } = props;
  const config = useMemo(() => ({ text, bgColor, textColor }), [text, bgColor, textColor]);
  return (
    <Slot id={id} content={config}>
      {() => <TickerView config={config} />}
    </Slot>
  );
}

function Slot({
  id,
  content,
  children,
}: {
  id: string;
  content: unknown;
  children: (onImageLoad: () => void) => ReactNode;
}) {
  const { ref, onLayout, onImageLoad, size } = useLayerCapture(id, content);
  if (CAPTURE_SCALE === 1) {
    return (
      // collapsable={false}: Android would otherwise flatten this view away and it couldn't be captured.
      <View ref={ref} collapsable={false} onLayout={onLayout} style={styles.slot}>
        {children(onImageLoad)}
      </View>
    );
  }
  // iOS: the PNG must be width x height device pixels, i.e. width/ratio x height/ratio points.
  // view-shot's renderInContext mode (needed off-screen, see lib/capture.ts) draws the view at its
  // own size without fitting it into that box, which once captured only the top-left third. So the
  // captured box is the shrunk size and the content inside is scaled down to fit it exactly.
  // The wide scaler keeps the content's natural layout (nothing wraps inside the small box).
  return (
    <View
      ref={ref}
      collapsable={false}
      style={[
        styles.slot,
        styles.box,
        size && { width: size.w * CAPTURE_SCALE, height: size.h * CAPTURE_SCALE },
      ]}
    >
      <View style={styles.scaler}>
        <View onLayout={onLayout} style={styles.slot}>
          {children(onImageLoad)}
        </View>
      </View>
    </View>
  );
}

/** Points per output pixel for captured views (1 except on iOS, see Slot). */
const CAPTURE_SCALE = Platform.OS === 'ios' ? 1 / PixelRatio.get() : 1;

const styles = StyleSheet.create({
  // Off-screen (to the left, so it never adds scrollbars) and wide enough that nothing wraps.
  host: { position: 'absolute', left: -12000, top: 0, width: 10000, alignItems: 'flex-start' },
  slot: { alignSelf: 'flex-start', backgroundColor: 'transparent' },
  box: { overflow: 'hidden' },
  scaler: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: 10000,
    alignItems: 'flex-start',
    transform: [{ scale: CAPTURE_SCALE }],
    transformOrigin: 'top left',
  },
});
