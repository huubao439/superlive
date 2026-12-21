import { mark } from '../../i18n';

/**
 * Starting points for HTML overlays. Each is plain HTML + CSS sized in 1080p frame pixels, with
 * {{placeholders}} for live data. Users edit them freely or paste their own.
 */
export type HtmlTemplate = {
  id: string;
  name: string;
  description: string;
  width: number;
  height: number;
  html: string;
};

export const HTML_TEMPLATES: HtmlTemplate[] = [
  {
    id: 'score-bug',
    name: mark('Score bug'),
    description: mark('Compact score + clock, top corner'),
    width: 620,
    height: 96,
    html: `<style>
  .bug { display:flex; align-items:stretch; height:96px; font-family: Arial, Helvetica, sans-serif; white-space:nowrap;
         border-radius:14px; overflow:hidden; box-shadow:0 6px 18px rgba(0,0,0,.35); }
  .team { display:flex; align-items:center; gap:14px; padding:0 20px; background:#0B1220; color:#fff;
          font-size:40px; font-weight:800; letter-spacing:1px; }
  .bar { width:10px; align-self:stretch; }
  .score { background:#fff; color:#0B1220; font-size:52px; font-weight:900; padding:0 22px;
           display:flex; align-items:center; }
  .clock { background:#E5243B; color:#fff; font-size:40px; font-weight:800; padding:0 20px;
           display:flex; align-items:center; font-variant-numeric: tabular-nums; }
</style>
<div class="bug">
  <div class="team"><div class="bar" style="background:{{homeColor}}"></div>{{homeCode}}</div>
  <div class="score">{{homeScore}} - {{awayScore}}</div>
  <div class="team">{{awayCode}}<div class="bar" style="background:{{awayColor}}"></div></div>
  <div class="clock">{{clock}}</div>
</div>`,
  },
  {
    id: 'lower-third',
    name: mark('Lower third'),
    description: mark('Title strip for the bottom of the frame'),
    width: 1100,
    height: 150,
    html: `<style>
  .lt { position:absolute; left:0; bottom:0; display:flex; font-family: Arial, Helvetica, sans-serif; white-space:nowrap; }
  .tag { background:#E5243B; color:#fff; font-size:34px; font-weight:900; padding:0 28px;
         display:flex; align-items:center; text-transform:uppercase; }
  .box { background:rgba(11,18,32,.92); color:#fff; padding:18px 32px; }
  .t { font-size:46px; font-weight:800; }
  .s { font-size:28px; opacity:.85; margin-top:4px; }
</style>
<div class="lt">
  <div class="tag">Live</div>
  <div class="box">
    <div class="t">{{homeName}} vs {{awayName}}</div>
    <div class="s">{{tournament}} · {{periodLabel}}</div>
  </div>
</div>`,
  },
  {
    id: 'big-scoreboard',
    name: mark('Big scoreboard'),
    description: mark('Wide centred bar with team names'),
    width: 1200,
    height: 170,
    html: `<style>
  .wrap { font-family: Arial, Helvetica, sans-serif; color:#fff; text-align:center; white-space:nowrap; }
  .top { display:inline-block; background:#E5243B; font-size:26px; font-weight:800; padding:6px 22px;
         border-radius:10px 10px 0 0; text-transform:uppercase; letter-spacing:2px; }
  .row { display:flex; height:110px; border-radius:16px; overflow:hidden; }
  .name { flex:1; display:flex; align-items:center; justify-content:center; font-size:44px;
          font-weight:800; background:#0B1220; text-transform:uppercase; }
  .score { width:220px; display:flex; align-items:center; justify-content:center; gap:18px;
           background:#fff; color:#0B1220; font-size:64px; font-weight:900; }
  .clock { width:170px; display:flex; flex-direction:column; align-items:center; justify-content:center;
           background:#16213A; font-size:40px; font-weight:800; }
  .clock small { font-size:22px; color:#F5A524; }
</style>
<div class="wrap">
  <div class="top">{{tournament}}</div>
  <div class="row">
    <div class="name" style="border-bottom:8px solid {{homeColor}}">{{homeName}}</div>
    <div class="score">{{homeScore}}<span>:</span>{{awayScore}}</div>
    <div class="name" style="border-bottom:8px solid {{awayColor}}">{{awayName}}</div>
    <div class="clock">{{clock}}<small>{{extraTime}}</small></div>
  </div>
</div>`,
  },
  {
    id: 'blank',
    name: mark('Blank'),
    description: mark('Start from an empty box'),
    width: 800,
    height: 200,
    html: `<style>
  .box { font-family: Arial, Helvetica, sans-serif; color:#fff; background:rgba(11,18,32,.85);
         border-radius:16px; padding:24px 32px; font-size:48px; font-weight:800; display:inline-block; }
</style>
<div class="box">Your text here</div>`,
  },
];
