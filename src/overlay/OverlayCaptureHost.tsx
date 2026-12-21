import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { engine } from '../engine';
import { useNow } from '../hooks/useNow';
import { elapsedMs, formatClock, type ClockDisplay, type Period } from '../match/clock';
import { useMatchStore } from '../store/matchStore';
import { useOverlayImageStore } from '../store/overlayImageStore';
import { allItems, useOverlayStore } from '../store/overlayStore';
import { HtmlRendererHost } from './html/HtmlRendererHost';
import { fillTemplate, matchVars, overlayDocument, type MatchVars } from './html/variables';
import { boardState, OTSV_SIZE, otsvSettings } from './otsv';
import { scoreboardSetup } from './scoreboardTeams';
import type {
  MatchSetup,
  OtsvSettings,
  Overlay,
  ScoreboardColors,
  ScoreboardOverlay,
  ScoreboardStyle,
} from './types';
import { useHtmlCapture } from './useHtmlCapture';
import { useLayerCapture } from './useLayerCapture';
import { WebPageCapture } from './web/WebPageCapture';
import { ScoreboardView } from './views/ScoreboardView';
import { BannerView, ImageView, TickerView } from './views/SimpleLayerViews';
import { t } from '../i18n';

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
  const clockSetAtMs = useMatchStore((s) => s.clockSetAtMs);

  // Tick 4×/s while the clock runs; overlays only re-capture when their text changes.
  const now = useNow(clockState.running ? 250 : null);
  const display = formatClock(
    period,
    elapsedMs(clockState, now),
    setup.halfLengthMin,
    clockSetAtMs,
  );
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
      return <ScoreboardItem overlay={overlay} live={live} />;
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

/** A scoreboard sees the Teams screen plus its own team changes (scoreboardSetup). */
function ScoreboardItem({ overlay, live }: { overlay: ScoreboardOverlay; live: Live }) {
  const { teams, tournament } = overlay;
  const setup = useMemo(
    () => scoreboardSetup(live.setup, { teams, tournament }),
    [live.setup, teams, tournament],
  );
  const own = useMemo(() => (setup === live.setup ? live : { ...live, setup }), [live, setup]);
  if (overlay.style === 'otsv')
    return <BoardSlot id={overlay.id} settings={otsvSettings(overlay)} live={own} />;
  return (
    <ScoreboardSlot
      id={overlay.id}
      style={overlay.style}
      colors={overlay.colors}
      brandLogoUri={overlay.brandLogoUri}
      live={own}
    />
  );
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

/**
 * Pro board: its live state goes to the engine (which draws it every frame, GOAL animation
 * included); a PNG of it at rest is kept for the editor and thumbnails.
 */
function BoardSlot({ id, settings, live }: { id: string; settings: OtsvSettings; live: Live }) {
  const { homeName, homeColor, awayColor, awayTextColor, effects, logoUri } = settings;
  const board = useMemo(
    () =>
      boardState(
        { homeName, homeColor, awayColor, awayTextColor, effects, logoUri },
        live.setup,
        live.homeScore,
        live.awayScore,
        live.clock.main,
      ),
    [
      homeName,
      homeColor,
      awayColor,
      awayTextColor,
      effects,
      logoUri,
      live.setup,
      live.homeScore,
      live.awayScore,
      live.clock.main,
    ],
  );
  const seq = useRef(0);
  useEffect(() => {
    useOverlayImageStore.getState().setBoard(id, board);
    const mine = ++seq.current;
    engine
      .renderBoardImage(id, board, OTSV_SIZE.w)
      .then((uri) => {
        if (uri && mine === seq.current)
          useOverlayImageStore.getState().setImage(id, { uri, ...OTSV_SIZE });
      })
      .catch((e: unknown) =>
        useOverlayImageStore.getState().setError(
          id,
          t('Scoreboard preview failed: {reason}', {
            reason: e instanceof Error ? e.message : String(e),
          }),
        ),
      );
  }, [id, board]);
  return null;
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
  // On the phone an opaque picture goes to the engine as its own (already resized) file: a capture
  // would only re-encode it, at 3x the size on iOS. Web keeps the capture (data URIs, CORS).
  const direct = Platform.OS !== 'web' && !!uri && opacity >= 1;
  useEffect(() => {
    if (direct && uri) useOverlayImageStore.getState().setImage(id, { uri, w, h });
  }, [direct, id, uri, w, h]);
  if (direct) return null;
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
