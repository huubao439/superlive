import { useEffect, useState } from 'react';

import { useT } from '../i18n';
import { copyText } from '../lib/copy';
import { Button } from './ui';

/** Copies a text and says so for a moment. */
export function CopyButton({
  text,
  label,
  testID,
}: {
  text: string;
  label?: string;
  testID?: string;
}) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <Button
      label={copied ? t('Copied') : (label ?? t('Copy'))}
      size="sm"
      onPress={() =>
        void copyText(text).then(
          () => setCopied(true),
          () => undefined,
        )
      }
      testID={testID}
    />
  );
}
