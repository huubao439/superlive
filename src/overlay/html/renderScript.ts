/**
 * Browser-side renderer for HTML overlays, as plain JS source. The same code runs in the web app
 * (installed with installRenderScript) and inside the iOS app's hidden WebView, so what you see in
 * Chrome is what the iPhone renders. It needs `window.html2canvas`.
 *
 * window.__slRender({ doc, width, height }) puts the document in an off-screen same-origin iframe,
 * waits for fonts and images, and draws it with html2canvas on a transparent background at
 * 1 CSS px = 1 output px. Resolves to { uri: PNG data URI, w, h }.
 */
export const HTML_RENDER_SCRIPT = `
(function () {
  if (window.__slRender) return;
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  window.__slRender = function (job) {
    return new Promise(function (resolve, reject) {
      var iframe = document.createElement('iframe');
      iframe.setAttribute('aria-hidden', 'true');
      iframe.setAttribute('tabindex', '-1');
      iframe.style.cssText = 'position:fixed;left:-30000px;top:0;border:0;margin:0;padding:0;' +
        'width:' + job.width + 'px;height:' + job.height + 'px;';
      var done = false;
      function finish(err, result) {
        if (done) return;
        done = true;
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
        if (err) reject(err); else resolve(result);
      }
      iframe.onload = function () {
        var doc = iframe.contentDocument;
        if (!doc) { finish(new Error('overlay frame has no document')); return; }
        var fonts = doc.fonts && doc.fonts.ready ? doc.fonts.ready : Promise.resolve();
        var imgs = Array.prototype.slice.call(doc.images || []);
        var images = Promise.all(imgs.map(function (img) {
          return img.complete ? null : new Promise(function (r) { img.onload = r; img.onerror = r; });
        }));
        Promise.race([Promise.all([fonts, images]), wait(4000)])
          .then(function () {
            return window.html2canvas(doc.documentElement, {
              backgroundColor: null, scale: 1, width: job.width, height: job.height,
              windowWidth: job.width, windowHeight: job.height, useCORS: true, logging: false
            });
          })
          .then(function (canvas) {
            finish(null, { uri: canvas.toDataURL('image/png'), w: canvas.width, h: canvas.height });
          })
          .catch(function (e) { finish(e instanceof Error ? e : new Error(String(e))); });
      };
      setTimeout(function () { finish(new Error('overlay render timed out')); }, 15000);
      iframe.srcdoc = job.doc;
      document.body.appendChild(iframe);
    });
  };
})();
`;

export type RenderJob = { doc: string; width: number; height: number };
export type RenderResult = { uri: string; w: number; h: number };
