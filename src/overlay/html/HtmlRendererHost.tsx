import { useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';

import { attachHtmlRenderer, handleHtmlRendererMessage, htmlRendererLost } from './renderHtml';
import { HTML_RENDER_SCRIPT } from './renderScript';
import { HTML2CANVAS_SOURCE } from './vendor/html2canvasSource';

/** Page loaded once into the hidden WebView: html2canvas + the shared render script. */
function shellHtml(): string {
  return `<!doctype html><html><head><meta charset="utf-8"></head><body>
<script>${HTML2CANVAS_SOURCE}</script>
<script>${HTML_RENDER_SCRIPT}
window.__slRun = function (job) {
  window.__slRender(job).then(function (r) {
    window.ReactNativeWebView.postMessage(JSON.stringify({ id: job.id, ok: true, uri: r.uri, w: r.w, h: r.h }));
  }, function (e) {
    window.ReactNativeWebView.postMessage(JSON.stringify({ id: job.id, ok: false, error: String((e && e.message) || e) }));
  });
};
window.ReactNativeWebView.postMessage(JSON.stringify({ ready: true }));
</script></body></html>`;
}

/**
 * Native only (web renders in the page itself): a hidden WebView that turns HTML overlays into
 * transparent PNGs. Mounted once, next to OverlayCaptureHost.
 */
export function HtmlRendererHost() {
  const source = useMemo(
    () => ({ html: shellHtml(), baseUrl: 'https://overlay.superlive.local/' }),
    [],
  );
  const webview = useRef<{ reload: () => void } | null>(null);
  return (
    <View style={styles.host} pointerEvents="none" aria-hidden>
      <WebView
        ref={(view) => {
          webview.current = view;
          attachHtmlRenderer(view);
        }}
        source={source}
        originWhitelist={['*']}
        javaScriptEnabled
        onMessage={(e) => handleHtmlRendererMessage(e.nativeEvent.data)}
        onContentProcessDidTerminate={() => {
          // iOS killed the page (memory pressure): reload; queued jobs are resent on "ready".
          htmlRendererLost();
          webview.current?.reload();
        }}
        style={styles.webview}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  host: { position: 'absolute', left: -12000, top: 0, width: 1920, height: 1080 },
  webview: { width: 1920, height: 1080, backgroundColor: 'transparent' },
});
