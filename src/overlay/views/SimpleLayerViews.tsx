import { Image, StyleSheet, Text, View } from 'react-native';

import type { BannerConfig, LogoConfig, PosterConfig, TickerConfig } from '../types';

/** Logo / watermark: a 240×240 box, image contained, opacity baked into the PNG. */
export function LogoView({
  config,
  onImageLoad,
}: {
  config: LogoConfig;
  onImageLoad?: () => void;
}) {
  return (
    <View style={{ width: 240, height: 240 }}>
      {config.uri ? (
        <Image
          source={{ uri: config.uri }}
          style={{ width: 240, height: 240, opacity: config.opacity }}
          resizeMode="contain"
          onLoad={onImageLoad}
        />
      ) : null}
    </View>
  );
}

/** Lower third: title + subtitle with an accent bar. Fixed width, height follows the text. */
export function BannerView({ config }: { config: BannerConfig }) {
  return (
    <View style={[s.banner, { backgroundColor: config.bgColor }]}>
      <View style={[s.bannerAccent, { backgroundColor: config.textColor }]} />
      <View style={s.bannerText}>
        <Text style={[s.bannerTitle, { color: config.textColor }]} numberOfLines={1}>
          {config.title}
        </Text>
        {config.subtitle ? (
          <Text style={[s.bannerSubtitle, { color: config.textColor }]} numberOfLines={1}>
            {config.subtitle}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

/**
 * One tile of the scrolling ticker. The engine tiles and scrolls this strip itself (see
 * OverlayLayer.scroll), so it is captured only when the text changes.
 */
export function TickerView({ config }: { config: TickerConfig }) {
  return (
    <View style={[s.ticker, { backgroundColor: config.bgColor }]}>
      <Text style={[s.tickerText, { color: config.textColor }]} numberOfLines={1}>
        {config.text || ' '}
        {'      •      '}
      </Text>
    </View>
  );
}

/** Full-frame poster (lineup, sponsor card). */
export function PosterView({
  config,
  onImageLoad,
}: {
  config: PosterConfig;
  onImageLoad?: () => void;
}) {
  return (
    <View style={s.poster}>
      {config.uri ? (
        <Image
          source={{ uri: config.uri }}
          style={StyleSheet.absoluteFill}
          resizeMode="contain"
          onLoad={onImageLoad}
        />
      ) : (
        <View style={s.posterEmpty}>
          <Text style={s.posterEmptyText}>Poster</Text>
          <Text style={s.posterEmptyHint}>Pick an image in the Overlay Editor</Text>
        </View>
      )}
      {config.caption ? (
        <View style={s.posterCaption}>
          <Text style={s.posterCaptionText} numberOfLines={1}>
            {config.caption}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  banner: { width: 1100, flexDirection: 'row', borderRadius: 8, overflow: 'hidden' },
  bannerAccent: { width: 12 },
  bannerText: { flex: 1, paddingVertical: 18, paddingHorizontal: 28, gap: 4 },
  bannerTitle: { fontSize: 48, fontWeight: '800' },
  bannerSubtitle: { fontSize: 30, fontWeight: '500', opacity: 0.85 },

  ticker: { height: 56, justifyContent: 'center', paddingLeft: 24, alignSelf: 'flex-start' },
  tickerText: { fontSize: 30, fontWeight: '700' },

  poster: { width: 1920, height: 1080, alignItems: 'center', justifyContent: 'center' },
  posterEmpty: {
    width: 1200,
    height: 675,
    backgroundColor: 'rgba(11,18,32,0.92)',
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
  },
  posterEmptyText: { color: '#fff', fontSize: 96, fontWeight: '900' },
  posterEmptyHint: { color: '#93A1BC', fontSize: 40 },
  posterCaption: {
    position: 'absolute',
    bottom: 60,
    backgroundColor: 'rgba(11,18,32,0.9)',
    paddingHorizontal: 40,
    paddingVertical: 16,
    borderRadius: 12,
  },
  posterCaptionText: { color: '#fff', fontSize: 48, fontWeight: '800' },
});
