import { useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';

import { useOverlayImageStore } from '../../store/overlayImageStore';
import { HTML2CANVAS_SOURCE } from '../html/vendor/html2canvasSource';

export type WebPageCaptureProps = {
  id: string;
  url: string;
  width: number;
  height: number;
  refreshSec: number;
  transparent: boolean;
};

/**
 * iOS: loads an embed-URL overlay in its own hidden WebView, with the page's scripts running, and
 * draws it to a PNG with html2canvas every refreshSec seconds. html2canvas reads the page's DOM,
 * not the screen, so the WebView can stay off-screen. Identical frames are not re-sent.
 */
export function WebPageCapture({
  id,
  url,
  width,
  height,
  refreshSec,
  transparent,
}: WebPageCaptureProps) {
  const last = useRef<string | null>(null);
  const script = useMemo(
    () => captureScript(width, height, refreshSec, transparent),
    [width, height, refreshSec, transparent],
  );
  const onMessage = (data: string) => {
    let msg: { ok: boolean; uri?: string; w?: number; h?: number; error?: string };
    try {
      msg = JSON.parse(data) as typeof msg;
    } catch {
      return;
    }
    const store = useOverlayImageStore.getState();
    if (msg.ok && msg.uri) {
      if (msg.uri === last.current) return;
      last.current = msg.uri;
      store.setImage(id, { uri: msg.uri, w: msg.w ?? width, h: msg.h ?? height });
    } else {
      store.setError(id, msg.error ?? 'Could not capture the page');
    }
  };
  return (
    <View style={[styles.host, { width, height }]} pointerEvents="none" aria-hidden>
      <WebView
        // A new page load for every setting change keeps the capture loop simple.
        key={`${url}|${width}|${height}|${refreshSec}|${transparent}`}
        source={{ uri: url }}
        injectedJavaScript={script}
        javaScriptEnabled
        originWhitelist={['https://*', 'http://*']}
        onMessage={(e) => onMessage(e.nativeEvent.data)}
        onError={(e) => useOverlayImageStore.getState().setError(id, e.nativeEvent.description)}
        style={{ width, height, backgroundColor: 'transparent' }}
      />
    </View>
  );
}

function captureScript(width: number, height: number, refreshSec: number, transparent: boolean) {
  const opts = JSON.stringify({
    backgroundColor: transparent ? null : '#ffffff',
    scale: 1,
    width,
    height,
    windowWidth: width,
    windowHeight: height,
    useCORS: true,
    logging: false,
  });
  return `${HTML2CANVAS_SOURCE}
;(function () {
  if (window.__slWebCapture) return;
  window.__slWebCapture = true;
  var busy = false;
  function post(m) { window.ReactNativeWebView.postMessage(JSON.stringify(m)); }
  function shot() {
    if (busy || !window.html2canvas) return;
    busy = true;
    window.html2canvas(document.documentElement, ${opts}).then(function (c) {
      busy = false;
      post({ ok: true, uri: c.toDataURL('image/png'), w: c.width, h: c.height });
    }, function (e) {
      busy = false;
      post({ ok: false, error: String((e && e.message) || e) });
    });
  }
  setTimeout(shot, 1500);
  setInterval(shot, ${Math.max(2, Math.round(refreshSec)) * 1000});
})();
true;`;
}

const styles = StyleSheet.create({
  host: { position: 'absolute', left: -14000, top: 0 },
});
