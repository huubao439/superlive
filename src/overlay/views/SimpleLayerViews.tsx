import { Image, StyleSheet, Text, View } from 'react-native';

import type { BannerOverlay, ImageOverlay, TickerOverlay } from '../types';
import { useT } from '../../i18n';

export type BannerConfig = Pick<BannerOverlay, 'title' | 'subtitle' | 'bgColor' | 'textColor'>;
export type TickerConfig = Pick<TickerOverlay, 'text' | 'bgColor' | 'textColor'>;
export type ImageConfig = Pick<ImageOverlay, 'uri' | 'w' | 'h' | 'opacity'>;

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

/** A picture at its natural size (frame pixels), contained, with its opacity baked in. */
export function ImageView({
  config,
  onImageLoad,
}: {
  config: ImageConfig;
  onImageLoad?: () => void;
}) {
  const t = useT();
  return (
    <View style={{ width: config.w, height: config.h }}>
      {config.uri ? (
        <Image
          source={{ uri: config.uri }}
          style={{ width: config.w, height: config.h, opacity: config.opacity }}
          resizeMode="contain"
          onLoad={onImageLoad}
        />
      ) : (
        <View style={s.imageEmpty}>
          <Text style={s.imageEmptyText}>{t('Choose an image')}</Text>
        </View>
      )}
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

  imageEmpty: {
    flex: 1,
    backgroundColor: 'rgba(11,18,32,0.85)',
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  imageEmptyText: { color: '#fff', fontSize: 48, fontWeight: '800' },
});
