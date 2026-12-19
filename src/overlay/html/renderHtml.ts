import { File } from 'expo-file-system';

import type { RenderJob, RenderResult } from './renderScript';

/**
 * Native: HTML overlays are drawn by the shared render script inside a hidden WebView
 * (HtmlRendererHost). This module queues jobs for it and matches the replies.
 */
type WebViewLike = { injectJavaScript: (js: string) => void };
type Pending = { job: RenderJob; resolve: (r: RenderResult) => void; reject: (e: Error) => void };

let webview: WebViewLike | null = null;
let ready = false;
let nextId = 1;
const pending = new Map<number, Pending>();
const sent = new Set<number>();

export function attachHtmlRenderer(view: WebViewLike | null): void {
  webview = view;
  if (!view) ready = false;
}

/** The WebView reloaded (first load or after its process was killed): send everything again. */
export function htmlRendererReady(): void {
  ready = true;
  sent.clear();
  flush();
}

export function htmlRendererLost(): void {
  ready = false;
}

export function handleHtmlRendererMessage(data: string): void {
  let msg: {
    ready?: boolean;
    id?: number;
    ok?: boolean;
    uri?: string;
    w?: number;
    h?: number;
    error?: string;
  };
  try {
    msg = JSON.parse(data) as typeof msg;
  } catch {
    return;
  }
  if (msg.ready) {
    htmlRendererReady();
    return;
  }
  if (msg.id === undefined) return;
  const p = pending.get(msg.id);
  if (!p) return;
  pending.delete(msg.id);
  sent.delete(msg.id);
  if (msg.ok && msg.uri)
    p.resolve({ uri: msg.uri, w: msg.w ?? p.job.width, h: msg.h ?? p.job.height });
  else p.reject(new Error(msg.error ?? 'overlay render failed'));
}

function flush(): void {
  if (!ready || !webview) return;
  for (const [id, p] of pending) {
    if (sent.has(id)) continue;
    sent.add(id);
    webview.injectJavaScript(`window.__slRun(${JSON.stringify({ id, ...p.job })});true;`);
  }
}

export async function renderHtml(job: RenderJob): Promise<RenderResult> {
  const doc = await inlineLocalFiles(job.doc);
  return new Promise<RenderResult>((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { job: { ...job, doc }, resolve, reject });
    flush();
  });
}

const dataUriCache = new Map<string, string>();
const MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
};

/**
 * The WebView page can't read the app's files (team logos are file:// URIs), so local files the
 * document references are inlined as data URIs.
 */
async function inlineLocalFiles(doc: string): Promise<string> {
  const uris = [...new Set(doc.match(/file:\/\/[^"'()\s<>]+/g) ?? [])];
  if (!uris.length) return doc;
  for (const uri of uris) {
    if (dataUriCache.has(uri)) continue;
    try {
      const ext = uri.split('.').pop()?.toLowerCase() ?? 'png';
      const b64 = await new File(uri).base64();
      dataUriCache.set(uri, `data:${MIME[ext] ?? 'image/png'};base64,${b64}`);
    } catch {
      dataUriCache.set(uri, '');
    }
  }
  return uris.reduce((d, uri) => d.split(uri).join(dataUriCache.get(uri) ?? ''), doc);
}
