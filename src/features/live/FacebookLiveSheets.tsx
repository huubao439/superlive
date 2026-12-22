import { Share, StyleSheet, Text, View } from 'react-native';

import { CopyButton } from '../../components/CopyButton';
import { RedButton } from '../../components/kit';
import { Button } from '../../components/ui';
import { startFacebookNow } from '../../facebook/controller';
import { useT } from '../../i18n';
import { formatVn } from '../../lib/vnTime';
import { useWatchLink } from '../../live/useWatchLink';
import { useFacebookStore } from '../../store/facebookStore';
import { useLiveTargetStore } from '../../store/liveTargetStore';
import { colors, spacing } from '../../theme';
import { GlassSheet } from '../platforms/components';

/** The live screen's Facebook sheets: how to start a scheduled match, and the live's status. */
export function FacebookLiveSheets({
  open,
  onClose,
  onStart,
}: {
  open: 'start' | 'status' | null;
  onClose: () => void;
  onStart: (mode: 'now' | 'wait') => void;
}) {
  const t = useT();
  const target = useLiveTargetStore((s) => s.target);
  const current = useFacebookStore((s) => s.current);
  const link = useWatchLink(target);
  const at = target?.kind === 'facebook' ? target.plannedStartTime : undefined;

  if (open === 'start') {
    return (
      <GlassSheet title={t('Go live')} onClose={onClose} testID="sheet-fb-start">
        <RedButton label={t('Start now')} onPress={() => onStart('now')} testID="fb-start-now" />
        <Text style={styles.text}>
          {t('Everyone can watch as soon as Facebook has the video.')}
        </Text>
        <Button
          label={t('Wait for kick-off')}
          onPress={() => onStart('wait')}
          testID="fb-start-wait"
        />
        <Text style={styles.text}>
          {at
            ? t(
                'Private preview: nobody sees it. Facebook puts it on air by itself at {time} if the stream is running.',
                { time: formatVn(at) },
              )
            : t(
                'Private preview: nobody sees it. Facebook puts it on air by itself at the event’s start time if the stream is running.',
              )}
        </Text>
      </GlassSheet>
    );
  }
  if (open !== 'status' || !current) return null;
  const status =
    current.phase === 'live'
      ? t('On air: everyone can watch.')
      : current.phase === 'preview'
        ? at
          ? t('Private preview. On air at {time}.', { time: formatVn(at) })
          : t('Private preview until the event’s start time.')
        : (current.message ?? t('Starting…'));
  return (
    <GlassSheet title={t('Facebook')} onClose={onClose} testID="sheet-fb-status">
      <Text style={styles.status} testID="fb-status-text">
        {status}
      </Text>
      {current.phase === 'preview' || current.phase === 'waiting' ? (
        <RedButton
          label={t('Start now')}
          onPress={() => {
            startFacebookNow();
            onClose();
          }}
          testID="fb-status-start"
        />
      ) : null}
      {link ? (
        <>
          <Text style={styles.link} selectable testID="fb-status-link">
            {link}
          </Text>
          <View style={styles.row}>
            <CopyButton text={link} testID="fb-status-copy" />
            <Button
              label={t('Share')}
              size="sm"
              onPress={() => void Share.share({ message: link, url: link }).catch(() => undefined)}
            />
          </View>
        </>
      ) : null}
    </GlassSheet>
  );
}

const styles = StyleSheet.create({
  text: { color: colors.textMuted, fontSize: 15 },
  status: { color: colors.text, fontSize: 17, fontWeight: '600' },
  link: { color: colors.link, fontSize: 15 },
  row: { flexDirection: 'row', gap: spacing.sm },
});
