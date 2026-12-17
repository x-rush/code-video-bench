import { readFileSync, writeFileSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
// 清掉上一轮生成、但本轮已不存在的页面（避免旧 IA 的页面残留成死链）
for (const f of readdirSync(HERE)) if (f.endsWith('.html')) rmSync(join(HERE, f));
const DATA = join(HERE, 'data');
const RUNS = JSON.parse(readFileSync(join(DATA, 'runs.json'), 'utf8')).runs;
const SUM = JSON.parse(readFileSync(join(DATA, 'summary.json'), 'utf8'));
const SC = SUM.scoring;
const MODELS = SUM.models;
const SCEN = [...SUM.scenarios].sort((a, b) => a.heatRank - b.heatRank);
const SRANK = new Map((SUM.scenarioRanks || []).map((r) => [r.id, r]));
const M = new Map(MODELS.map((m) => [m.id, m]));
const STACKS = [{ id: 'S1', name: 'HTML / GSAP', short: 'HTML' }, { id: 'S2', name: 'React / Remotion', short: 'Remotion' }];
const MOCK = true;

function heatOf(id) { return SCEN.find((s) => s.id === id) || {}; }

const esc = (s = '') => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const f2 = (n) => Number(n).toFixed(2);
const pct = (n) => `${(Number(n) * 100).toFixed(0)}%`;
const usd = (n) => { const v = Number(n); const d = v >= 1 ? 2 : v >= 0.01 ? 3 : 4; return `$${v.toFixed(d)}`; };
const dstr = (d) => `00:${String(d).padStart(2, '0')}`;

// 单色相热力（只用明度，避免彩虹）
function heat(v, lo = 2.6, hi = 4.4) {
  const t = Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
  const a = [40, 33, 72], b = [139, 123, 255];
  const c = a.map((x, i) => Math.round(x + (b[i] - x) * t));
  return { bg: `rgba(${c.join(',')},${0.10 + 0.40 * t})`, fg: t > 0.5 ? '#efedff' : '#a9a2d0' };
}
function wilson(k, n) { if (!n) return { mid: 0, half: 0 }; const p = k / n, z = 1.96, d = 1 + z * z / n; return { mid: (p + z * z / (2 * n)) / d, half: z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d }; }
function groupsOf(rows, midFn) {
  const m = new Map(); let g = 0, hi = Infinity;
  for (const r of [...rows].sort((a, b) => midFn(b) - midFn(a))) {
    const mid = midFn(r), half = midFn.half ? 0 : 0;
    if (mid < hi) { g++; hi = mid; }
    m.set(r.id, g);
  }
  return m;
}
function aesCI(modelId) {
  const rs = RUNS.filter((r) => r.model.id === modelId);
  const vals = rs.map((r) => r.metrics.aesthetic);
  const n = vals.length, avg = vals.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(vals.reduce((a, v) => a + (v - avg) ** 2, 0) / Math.max(1, n - 1));
  return { avg, half: 1.96 * sd / Math.sqrt(n), n };
}
const AES = new Map(MODELS.map((m) => [m.id, aesCI(m.id)]));

// 同档分组（按合格率 Wilson 区间）
const GRP = (() => {
  const rows = MODELS.map((m) => { const rs = RUNS.filter((r) => r.model.id === m.id); const k = rs.filter((r) => r.pass).length; const w = wilson(k, rs.length); return { id: m.id, hi: w.mid + w.half, lo: w.mid - w.half }; });
  const m = new Map(); let g = 0, cur = Infinity;
  for (const r of [...rows].sort((a, b) => b.hi - a.hi)) { if (r.hi < cur) { g++; cur = r.lo; } m.set(r.id, g); }
  return m;
})();
const GRP_COUNT = Math.max(...[...GRP.values()]);
const groupLetter = (id) => (GRP_COUNT <= 1 ? '—' : String.fromCharCode(64 + Math.min(26, GRP.get(id) || 1)));

const NAV = [['index.html', '排行榜'], ['scenarios.html', '场景'], ['method.html', '方法']];

function page({ title, path, body, desc }) {
  return `<!doctype html><html lang="zh-CN"><head>
<meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${esc(title)} · Code Video Bench</title>
<meta name="description" content="${esc(desc)}"/>
<link rel="stylesheet" href="assets/style.css"/>
</head><body>
<nav class="nav"><div class="nav-in">
  <a class="brand" href="index.html"><span class="brand-mark"></span>Code Video Bench<span class="tag">MOCK</span></a>
  <div class="nav-links">${NAV.map(([h, t]) => `<a href="${h}" class="${h === path ? 'on' : ''}">${t}</a>`).join('')}</div>
</div></nav>
<div class="mockbar"><div class="wrap"><b>示例数据（MOCK）</b> · 分数、帧条、失败由脚本生成，用于评审 UI 与口径，<b style="color:#ffd88a">不代表任何真实模型表现</b> · 真实跑批后由 <code>bench/score.mjs</code> 产出同结构数据替换</div></div>
${body}
<footer><div class="wrap"><span>Code Video Bench · MIT · 2026</span><span>评测「代码生成的短视频」，不是视频生成模型</span></div></footer>
</body></html>`;
}

/* ================= 首页：排行榜 ================= */
const AES_HALF = Object.fromEntries([...AES].map(([k, v]) => [k, +v.half.toFixed(3)]));
const total = RUNS.length;
const lastRound = '2026-12-16';
const boardBody = `<div class="wrap">
<div class="topline">
  <div class="tl-left">
    <h1 class="tl-title">Code2Video 排行榜</h1>
    <p class="tl-sub">13 个模型 · 12 个场景 · 2 套渲染栈 · ${total} 条片子。先看数字，再点进片子。</p>
  </div>
  <div class="tl-right">
    <span class="stat"><b>最后一轮</b> ${lastRound}</span>
    <span class="stat"><b>探针</b> 5/6 通过</span>
    <span class="stat"><b>采样</b> n=2/模型</span>
  </div>
</div>

<div class="ctl">
  <div class="ctl-row" id="scen"></div>
  <div class="ctl-row">
    <span class="ctl-l">渲染栈</span>
    <div class="seg" id="stk"></div>
    <span class="ctl-l" style="margin-left:16px">显示</span>
    <div class="seg" id="tier"></div>
    <span class="ctl-l" style="margin-left:auto">点列头排序 · 点行展开看片</span>
    <a id="scdetail" href="scenario-A.html" style="font-size:12.5px;color:var(--cy);margin-left:12px">场景详情 →</a>
  </div>
</div>

<div class="lbwrap">
  <div class="lbmain">
    <div class="lbhead" id="lbhead"></div>
    <div id="lbrows"></div>
    <div class="lbnote">方向：<b>↑ 越高越好</b>，<b>↓ 越低越好</b>。审美列的 ± 是 95% CI（12 场景离散度）。<b>同档</b>字母：Wilson 区间重叠即同档，<b>档内不宣称高下</b>。</div>
  </div>
  <aside class="lbside">
    <div class="sidecard">
      <div class="sidecard-h"><b>价格 × 交付</b><span class="sidehint">$ / 合格片 ↙ 越低越好</span></div>
      <div id="scatter" style="margin-top:6px"></div>
      <div class="sidelegend"><span><i class="dot t1"></i>T1 旗舰</span><span><i class="dot t2"></i>T2 主力</span><span><i class="dot t3"></i>T3 高效</span></div>
    </div>
    <div class="sidecard">
      <div class="sidecard-h"><b>场景热度</b><span class="sidehint">外部需求，非我们打分</span></div>
      <div id="heatlist"></div>
    </div>
  </aside>
</div>

<section style="padding-top:26px">
<div class="grid3">
  <div class="card"><div class="k">为什么不做总分</div><h3>45 秒广告 ≠ 150 秒科普</h3><p>两者的权重完全不同。所以只给<b>场景加权分</b>（只在场景内可比）+ 交付指数 + $/合格片，不做跨场景合成分。</p></div>
  <div class="card"><div class="k">怎么算合格</div><h3>层 A 全过 且 加权 ≥ 3.0</h3><p>跑不通、违规、审美不达标的片子不计入 $/合格片 的分母。<a href="method.html" style="color:var(--cy)">口径 →</a></p></div>
  <div class="card"><div class="k">片子在哪</div><h3>点任意一行展开</h3><p>行内直接出播放器（真实数据接入 B站/YouTube 嵌入），下面跟该场景 10 个信号的分项条。</p></div>
</div>
</section></div>
<script>
const M=${JSON.stringify(MODELS.map((m) => ({ id: m.id, label: m.label, tier: m.tier, vendor: m.vendor, route: m.route, ci: AES_HALF[m.id] })))};
const RUNS=${JSON.stringify(RUNS.map((r) => ({ id: r.run_id, mid: r.model.id, model: r.model.label, tier: r.model.tier, st: r.stack.id, stn: r.stack.short, sc: r.scenario.id, pass: r.pass, fail: r.failure, cost: r.cost_usd, w: r.metrics.weighted_score, a: r.metrics.aesthetic, stat: r.metrics.static_second_ratio, it: r.metrics.iterations_to_first_render, lat: r.metrics.latency_s, ocr: r.metrics.ocr_coverage, sig: r.metrics.signals, video: r.video || null })))};
const SCEN=${JSON.stringify(SCEN.map((s) => ({ id: s.id, short: s.short, name: s.name, duration: s.duration, accent: s.accent, heat: s.heat, rank: s.heatRank, w: s.weights })))};
const WJ=${JSON.stringify(SC.scenario_weights)};
const SGN=${JSON.stringify(Object.fromEntries(Object.entries(SC.signals).map(([k, v]) => [k, v.name])))};

var q = new URLSearchParams(location.search);
var sc = q.get('s') && SCEN.some(function(x){return x.id===q.get('s');}) ? q.get('s') : SCEN[0].id;
var stk = 'all', tier = 'all', sortKey = 'weighted', dir = -1, expandId = q.get('m') || null;

function heat(v){var lo=2.6,hi=4.4,t=Math.max(0,Math.min(1,(v-lo)/(hi-lo)));
  var a=[40,33,72],b=[139,123,255],c=a.map(function(x,i){return Math.round(x+(b[i]-x)*t);});
  return {bg:'rgba('+c.join(',')+','+(0.10+0.40*t)+')',fg:t>0.5?'#efedff':'#a9a2d0'};}

function scenRuns(id){ return RUNS.filter(function(r){return r.sc===id;}); }

function rows(){
  var out = M.filter(function(m){return tier==='all'||m.tier===tier;}).map(function(m){
    var rs = scenRuns(sc).filter(function(r){return r.mid===m.id && (stk==='all'||r.st===stk);});
    var n = rs.length;
    var ok = rs.filter(function(r){return r.fail!=='render_failed';});
    var passN = rs.filter(function(r){return r.pass;}).length;
    var sum = function(fn){ return rs.reduce(function(a,r){return a+fn(r);},0); };
    var scW = n ? sum(function(r){return r.w;})/n : 0;
    var scA = ok.length ? ok.reduce(function(a,r){return a+r.a;},0)/ok.length : 0;
    var scExec = n ? ok.length/n : 0;
    var scPass = n ? passN/n : 0;
    var scCpr = n ? sum(function(r){return r.cost;})/n : 0;
    var scCpp = passN ? sum(function(r){return r.cost;})/passN : 0;
    var scIt = n ? sum(function(r){return r.it;})/n : 0;
    var scLat = n ? sum(function(r){return r.lat;})/n : 0;
    var sd = n>1 ? Math.sqrt(rs.reduce(function(a,r){return a+(r.w-scW)*(r.w-scW);},0)/(n-1)) : 0;
    var ci = n>1 ? 1.96*sd/Math.sqrt(n) : 0;
    return {id:m.id,label:m.label,tier:m.tier,vendor:m.vendor,ci:ci,n:n,scW:scW,scA:scA,scExec:scExec,scPass:scPass,scCpr:scCpr,scCpp:scCpp,scIt:scIt,scLat:scLat};
  });
  var key = {weighted:'scW',aesthetic:'scA',exec:'scExec',pass:'scPass',cpp:'scCpp',cpr:'scCpr',it:'scIt',lat:'scLat'}[sortKey] || 'scW';
  out.sort(function(a,b){ return dir*(a[key]-b[key]); });
  return out;
}

// 同档：当前场景 + 当前栈下的加权分 95% CI 重叠即同档
function groupLetters(rs){
  // 按加权分从高到低；当前组的最低下界与下一名的上界不重叠 → 开新组（链式重叠）
  var m = {}, g = 0, curBot = null;
  var sorted = rs.slice().sort(function(a,b){return b.scW-a.scW;});
  sorted.forEach(function(r){
    var lo = r.scW - r.ci, hi = r.scW + r.ci;
    if (curBot === null || hi < curBot) { g++; curBot = lo; }
    else { curBot = Math.min(curBot, lo); }
    m[r.id] = g;
  });
  return {map:m, count:g};
}

var COLS = [
  {k:'name', t:'模型', no:true},
  {k:'weighted', t:'加权分', arrow:'↑', title:'本场景 10 个信号按该场景权重合成'},
  {k:'aesthetic', t:'审美', arrow:'↑', title:'本场景审美均值（仅执行成功）'},
  {k:'exec', t:'exec', arrow:'↑', title:'层 A 执行成功率'},
  {k:'pass', t:'合格率', arrow:'↑', title:'层 A 全过 且 加权≥3.0'},
  {k:'cpp', t:'$/合格片', arrow:'↓', title:'本场景总成本 ÷ 合格片数'},
  {k:'cpr', t:'$/条', arrow:'↓', title:'本场景单条平均成本'},
  {k:'it', t:'迭代', arrow:'↓', title:'几次迭代才首次出片'},
  {k:'lat', t:'耗时', arrow:'↓', title:'单条平均耗时'}
];

function renderHead(){
  document.querySelector('#lbhead').innerHTML = '<div class="lbc pos">#</div><div class="lbc grp" title="当前场景、当前栈下的 95% CI；区间重叠即为同档">同档</div>' +
    COLS.map(function(c){
      return '<div class="lbc '+(c.no?'wide':'')+' '+(c.no?'':'n')+' '+(sortKey===c.k?'sorted':'')+'" '+(c.no?'':'data-k="'+c.k+'" title="'+c.title+'"')+'>'+c.t+(c.arrow?'<span class="ar">'+c.arrow+'</span>':'')+'</div>';
    }).join('');
  document.querySelectorAll('#lbhead [data-k]').forEach(function(el){
    el.onclick = function(){
      var k = el.dataset.k;
      dir = (k===sortKey) ? -dir : (['cpp','cpr','it','lat'].includes(k) ? 1 : -1);
      sortKey = k; render();
    };
  });
}

function expandRow(box, r, gmap){
  var rs = scenRuns(sc).filter(function(x){return x.mid===r.id;});
  var sigKeys = ['A1','A2','A3','A4','E1','E2','E3','T1','T2','T3'];
  var vids = rs.map(function(x){
    var media = x.video
      ? '<iframe src="'+videoSrc(x.video)+'" loading="lazy" allowfullscreen style="width:100%;aspect-ratio:16/9;border:0;border-radius:8px;background:#000"></iframe>'
      : '<div class="mockvid"><img src="assets/stills/'+x.id+'.jpg" alt=""/><span class="mvtag">MOCK · 真实跑批后此处嵌入 B站 / YouTube</span></div>';
    return '<div class="xvid'+(x.fail?' bad':'')+'"><div class="thumbwrap">'+media+'</div>'+
      '<div class="xcap"><b>'+x.stn+'</b><span>'+x.model+' · '+r.tier+'</span></div>'+
      '<div class="xref">加权 '+x.w.toFixed(2)+' · 静止 '+(x.stat*100).toFixed(0)+'% · $'+x.cost.toFixed(3)+(x.fail?' · <span style="color:var(--rd)">✗ '+x.fail+'</span>':'')+' <a href="run-'+x.id+'.html" style="color:var(--cy);float:right">证据 →</a></div></div>';
  }).join('');
  var sigs = sigKeys.map(function(k){
    var v = rs.length ? rs.reduce(function(a,x){return a+(x.sig?x.sig[k]:0);},0)/rs.length : 0;
    return '<div class="sigrow"><span class="sl">'+k+' '+SGN[k]+'</span><span class="sb"><i style="width:'+(v/5*100)+'%"></i></span><span class="sv">'+v.toFixed(2)+'</span></div>';
  }).join('');
  box.innerHTML = '<div class="xp"><div class="xvids">'+vids+'</div>'+
    '<div class="xsig"><div class="xsighead">本场景 10 个信号（1–5，双栈均值）</div>'+sigs+
    '<div class="xsighint">权重：美观 '+WJ[sc].A+'% · 表现力 '+WJ[sc].E+'% · 张力 '+WJ[sc].T+'% · 合规 '+WJ[sc].compliance+'%</div>'+
    '<a class="xlink" href="model-'+r.id+'.html">看这个模型的完整画像 →</a></div></div>';
}

function videoSrc(v){
  if (v.provider === 'bilibili') return 'https://player.bilibili.com/player.html?bvid='+v.id+'&page='+(v.page||1)+'&autoplay=0&danmaku=0&high_quality=1';
  if (v.provider === 'youtube') return 'https://www.youtube-nocookie.com/embed/'+v.id+'?rel=0&modestbranding=1';
  return v.src || '';
}

function render(){
  document.querySelectorAll('#scen [data-id]').forEach(function(b){ b.classList.toggle('on', b.dataset.id===sc); });
  document.querySelectorAll('[data-stk]').forEach(function(b){ b.classList.toggle('on', b.dataset.stk===stk); });
  document.querySelectorAll('[data-tier]').forEach(function(b){ b.classList.toggle('on', b.dataset.tier===tier); });
  var r = rows();
  var gl = groupLetters(r);
  var meta = SCEN.find(function(x){return x.id===sc;});
  document.querySelector('#scdetail').href = 'scenario-'+sc+'.html';
  document.querySelector('#scdetail').textContent = meta.short + ' 场景详情 →';
  renderHead();
  document.querySelector('#lbrows').innerHTML = r.map(function(m,i){
    var hf = heat(m.scW);
    return '<div class="lbrow" data-mid="'+m.id+'">'
      + '<div class="lbc pos">'+(i+1)+'</div>'
      + '<div class="lbc grp"><span class="gl">'+(gl.count<=1?'—':String.fromCharCode(64+gl.map[m.id]))+'</span></div>'
      + '<div class="lbc wide name"><span class="ply">▶</span><span class="nm">'+m.label+'</span><span class="vendor">'+m.vendor+'</span><span class="tierb">'+m.tier+'</span></div>'
      + '<div class="lbc n"><span class="big" style="color:'+hf.fg+';background:'+hf.bg+'">'+m.scW.toFixed(2)+'</span><span class="ci">±'+m.ci.toFixed(2)+'</span></div>'
      + '<div class="lbc n">'+(m.scA>0?m.scA.toFixed(2):'—')+'</div>'
      + '<div class="lbc n"><span class="ex">'+(m.scExec*100).toFixed(0)+'%</span><span class="bar mini"><i style="width:'+(m.scExec*100)+'%"></i></span></div>'
      + '<div class="lbc n">'+(m.scPass*100).toFixed(0)+'%</div>'
      + '<div class="lbc n'+(m.scCpp<1?' cheap':'')+'">'+(m.scCpp?('$'+m.scCpp.toFixed(3)):'—')+'</div>'
      + '<div class="lbc n dim">$'+m.scCpr.toFixed(3)+'</div>'
      + '<div class="lbc n dim">'+m.scIt.toFixed(1)+'</div>'
      + '<div class="lbc n dim">'+Math.round(m.scLat)+'s</div>'
      + '</div><div class="lbexpand" id="x-'+m.id+'"></div>';
  }).join('');

  document.querySelectorAll('.lbrow').forEach(function(row){
    row.onclick = function(){
      var id = row.dataset.mid;
      var box = document.getElementById('x-'+id);
      var opening = !row.classList.contains('open');
      document.querySelectorAll('.lbrow').forEach(function(o){ o.classList.remove('open'); });
      document.querySelectorAll('.lbexpand').forEach(function(o){ o.innerHTML=''; });
      if (!opening) return;
      row.classList.add('open');
      var rrow = r.find(function(x){return x.id===id;});
      expandRow(box, rrow, gl.map);
    };
  });

  if (expandId) {
    var target = document.querySelector('.lbrow[data-mid="'+expandId+'"]');
    if (target) { expandId = null; target.click(); target.scrollIntoView({block:'center'}); }
  }
  renderScatter(r);
}

function renderScatter(rowsArr){
  var W=300,H=238,pad=38;
  var xs = rowsArr.map(function(m){return m.scCpp || 0.001;});
  var ys = rowsArr.map(function(m){return m.scW;});
  var xmin=Math.min.apply(null,xs)*0.85, xmax=Math.max.apply(null,xs)*1.15;
  var ymin=Math.min.apply(null,ys)-0.3, ymax=Math.max.apply(null,ys)+0.25;
  var sx=function(v){return pad+(Math.log(v)-Math.log(xmin))/(Math.log(xmax)-Math.log(xmin))*(W-pad-16);};
  var sy=function(v){return H-pad-(v-ymin)/(ymax-ymin)*(H-pad-22);};
  var sorted=[...rowsArr].sort(function(a,b){return a.scW-b.scW;});
  var labelSet={}; sorted.slice(-4).concat(sorted.slice(0,2)).forEach(function(m){labelSet[m.id]=1;});
  var pts=sorted.map(function(m){
    var fill=m.tier==='T1'?'#8b7bff':m.tier==='T2'?'#5defff':'#4fe39a';
    var lab=!!labelSet[m.id], right=sx(m.scCpp)>W*0.6;
    return '<g title="'+m.label+' · 加权 '+m.scW.toFixed(2)+' · $'+m.scCpp.toFixed(2)+'/合格片 · n='+m.n+'">'
      + '<circle cx="'+sx(m.scCpp)+'" cy="'+sy(m.scW)+'" r="'+(lab?5:3.5)+'" fill="'+fill+'" opacity="'+(lab?'.95':'.55')+'"/>'
      + (lab?'<text x="'+(sx(m.scCpp)+(right?-7:7))+'" y="'+(sy(m.scW)+3)+'" text-anchor="'+(right?'end':'start')+'" fill="#c9c4e0" font-size="8" font-family="ui-monospace,monospace">'+m.label.replace(/\s+/g,'')+'</text>':'')
      + '</g>';
  }).join('');
  document.querySelector('#scatter').innerHTML =
    '<svg viewBox="0 0 '+W+' '+H+'" style="width:100%;height:auto">'
    + '<line x1="'+pad+'" y1="'+(H-pad)+'" x2="'+(W-8)+'" y2="'+(H-pad)+'" stroke="#2a2540"/>'
    + '<line x1="'+pad+'" y1="14" x2="'+pad+'" y2="'+(H-pad)+'" stroke="#2a2540"/>'
    + '<text x="'+pad+'" y="'+(H-4)+'" fill="#6b6483" font-size="8">本场景 $/合格片（对数）→ 越左越省</text>'
    + '<text x="10" y="'+(H/2)+'" fill="#6b6483" font-size="8" transform="rotate(-90 10 '+(H/2)+')" text-anchor="middle">本场景加权分 → 越上越好</text>'
    + pts
    + '<text x="'+(sx(xmin))+'" y="'+(H-pad+13)+'" fill="#4a445e" font-size="7.5">$'+(xmin<1?xmin.toFixed(2):Math.round(xmin))+'</text>'
    + '<text x="'+(sx(xmax)-24)+'" y="'+(H-pad+13)+'" fill="#4a445e" font-size="7.5">$'+(xmax<1?xmax.toFixed(2):Math.round(xmax))+'</text>'
    + '</svg>';
}

document.querySelector('#scen').innerHTML = SCEN.map(function(s){
  return '<button class="chip-tab" data-id="'+s.id+'" title="'+s.heat.label+'（'+s.heat.source+'）"><em>'+s.rank+'</em>'+s.short+'<span>'+s.duration+'s</span></button>';
}).join('');
document.querySelector('#stk').innerHTML = [['all','全部'],['S1','HTML/GSAP'],['S2','Remotion']].map(function(p){return '<button class="tab sm" data-stk="'+p[0]+'">'+p[1]+'</button>';}).join('');
document.querySelector('#tier').innerHTML = [['all','全部'],['T1','T1'],['T2','T2'],['T3','T3']].map(function(p){return '<button class="tab sm" data-tier="'+p[0]+'">'+p[1]+'</button>';}).join('');
document.querySelector('#heatlist').innerHTML = SCEN.slice(0,6).map(function(s){
  return '<a class="hrow" href="scenario-'+s.id+'.html"><span class="hr">'+s.rank+'</span><span class="hn">'+s.short+'</span><span class="hv">'+s.heat.score+'</span></a>';
}).join('');
document.querySelectorAll('#scen [data-id]').forEach(function(b){ b.onclick=function(){ sc=b.dataset.id; render(); }; });
document.querySelectorAll('[data-stk]').forEach(function(b){ b.onclick=function(){ stk=b.dataset.stk; render(); }; });
document.querySelectorAll('[data-tier]').forEach(function(b){ b.onclick=function(){ tier=b.dataset.tier; render(); }; });
render();
</script>`;

/* ================= 场景页 ================= */
function scenarioPage(s) {
  const R = SRANK.get(s.id) || { rows: [], fails: {} };
  const W = s.weights;
  const rs = RUNS.filter((r) => r.scenario.id === s.id);
  const failList = Object.entries(R.fails || {}).sort((a, b) => b[1] - a[1]);
  const vids = R.rows.flatMap((row) => STACKS.map((st) => RUNS.find((r) => r.scenario.id === s.id && r.model.id === row.model && r.stack.id === st.id))).filter(Boolean);
  return page({
    title: `${s.name} · ${s.duration}s`, path: 'scenarios.html',
    desc: `${s.name}：${s.duration} 秒，13 模型 × 2 栈全部片子与该场景的评分口径。`,
    body: `<div class="wrap">
<div class="topline"><div class="tl-left">
  <div class="eyebrow">场景热度 #${s.heatRank}</div>
  <h1 class="tl-title">${esc(s.name)} <span style="font-size:.55em;color:var(--dim);font-weight:400">${s.duration}s · ${s.aspect}</span></h1>
  <p class="tl-sub">${esc(s.task)}　视觉语法：${esc(s.grammar)}${s.regulated ? '　<span class="badge warn">合规硬约束</span>' : ''}</p>
  <p class="tl-sub" style="color:var(--dim2);font-size:12.5px">热度依据：${esc(s.heat.label)}（${esc(s.heat.source)}）</p>
</div><div class="tl-right"><span class="stat"><b>权重</b> 美观 ${W.A} · 表现 ${W.E} · 张力 ${W.T}</span><span class="stat"><b>片子</b> ${vids.length} 条</span></div></div>

<section style="padding:22px 0 6px"><div class="watchgrid">${vids.map((r) => `
  <a class="wvideo${r.fail ? ' bad' : ''}" href="run-${r.run_id}.html">
    <div class="frame"><img src="assets/stills/${r.run_id}.jpg" alt=""/>
      <div class="fbar"><span class="fleft">${esc(r.model.label)}</span><span class="fright">${r.stack.short} · ${r.scenario.duration}s</span></div>
      <div class="play">▶</div></div>
    <div class="ref"><span class="ref-tag">参考</span><span class="num">加权 ${f2(r.metrics.weighted_score)}</span><span class="num dim">审美 ${r.fail ? '—' : f2(r.metrics.aesthetic)}</span><span class="num dim">静止 ${pct(r.metrics.static_second_ratio)}</span><span class="num dim">${r.fail ? `✗ ${r.fail}` : '合格'}</span></div>
  </a>`).join('')}</div></section>

<section style="padding-top:20px"><div class="sec-head"><h2><span class="num">排名</span>该场景参考排名</h2><span class="sub" style="margin:0">n=2 / 模型（每栈 1 条）</span></div>
<table class="data"><thead><tr><th class="no">#</th><th>模型</th><th>档</th><th class="no">加权 ↑</th><th class="no">exec ↑</th><th class="no">美观</th><th class="no">表现力</th><th class="no">张力</th><th class="no">合格</th></tr></thead><tbody>
${R.rows.map((r, i) => `<tr><td class="num" style="color:var(--dim2)">${i + 1}</td>
<td style="font-weight:600"><a href="model-${r.model}.html">${esc(r.label)}</a></td><td><span class="badge">${r.tier}</span></td>
<td><span class="num" style="color:${heat(r.weighted).fg};background:${heat(r.weighted).bg};padding:1px 6px;border-radius:4px;font-weight:700">${f2(r.weighted)}</span></td>
<td class="num">${pct(r.exec)}</td>
<td class="num dim">${[(r.signals.A1 + r.signals.A2 + r.signals.A3 + r.signals.A4) / 4].map((v) => f2(v))}</td>
<td class="num dim">${f2((r.signals.E1 + r.signals.E2 + r.signals.E3) / 3)}</td>
<td class="num dim">${f2((r.signals.T1 + r.signals.T2 + r.signals.T3) / 3)}</td>
<td class="num">${r.pass}/${r.n}</td></tr>`).join('')}
</tbody></table></section>

<section style="padding-top:26px"><div class="sec-head"><h2><span class="num">失败模式</span>这一类题最容易死在哪</h2></div>
${failList.length ? `<div class="panel"><div class="kv" style="grid-template-columns:1fr auto">${failList.map(([f, nn]) => `<div class="k" style="font-family:var(--mono);text-transform:none;font-size:12.5px">${esc(f)}</div><div class="v">${nn} 条</div>`).join('')}</div></div>` : '<div class="panel"><p style="color:var(--gr)">本场景暂无失败记录。</p></div>'}
<p class="sub" style="margin-top:10px">失败模式比名次更有用：它告诉你"这类题该避免什么"，也告诉你我们的指标是不是在真的抓问题。</p></section></div>`,
  });
}

/* ================= 模型页 ================= */
function modelPage(m) {
  const rs = RUNS.filter((r) => r.model.id === m.id);
  const perScen = SCEN.map((s) => {
    const rr = rs.filter((r) => r.scenario.id === s.id);
    return { s, w: rr.reduce((a, r) => a + r.metrics.weighted_score, 0) / rr.length, a: rr.filter((r) => r.metrics.aesthetic > 1).length ? rr.filter((r) => r.metrics.aesthetic > 1).reduce((a, r) => a + r.metrics.aesthetic, 0) / rr.filter((r) => r.metrics.aesthetic > 1).length : 0, exec: rr.filter((r) => !['render_failed'].includes(r.failure)).length / rr.length, pass: rr.filter((r) => r.pass).length, n: rr.length };
  });
  const valid = perScen.filter((x) => x.w > 1.2);   // 排除整场景全崩的（加权=1 是失败地板值）
  const best = [...valid].sort((a, b) => b.w - a.w)[0] || perScen[0];
  const worst = [...valid].sort((a, b) => a.w - b.w)[0] || perScen[0];
  const brokenScen = perScen.filter((x) => x.w <= 1.2).map((x) => x.s.short);
  const fails = rs.filter((r) => r.failure).map((r) => [r.scenario.name, r.stack.short, r.failure]);
  const sigAvgs = Object.keys(SC.signals).map((k) => [k, SC.signals[k].name, rs.filter((r) => r.metrics.exec_ok).reduce((a, r) => a + r.metrics.signals[k], 0) / Math.max(1, rs.filter((r) => r.metrics.exec_ok).length)]);
  const ci = AES.get(m.id);
  const HOT = SCEN.slice(0, 6);
  const hotRuns = rs.filter((r) => HOT.some((s) => s.id === r.scenario.id));
  const hotW = hotRuns.reduce((a, r) => a + r.metrics.weighted_score, 0) / hotRuns.length;
  const allW = rs.reduce((a, r) => a + r.metrics.weighted_score, 0) / rs.length;
  const hotPass = hotRuns.filter((r) => r.pass).length / hotRuns.length;
  const allPass = rs.filter((r) => r.pass).length / rs.length;
  const wall = [...rs].sort((a, b) => a.scenario.heatRank - b.scenario.heatRank || a.stack.id.localeCompare(b.stack.id));
  return page({
    title: m.label, path: 'index.html', desc: `${m.label}：12 场景表现、信号分项、成本与失败清单。`,
    body: `<div class="wrap">
<div class="topline"><div class="tl-left">
  <div class="eyebrow">${m.vendor} · ${m.tier} · ${m.route === 'builtin' ? '火山内置' : 'OpenRouter'}</div>
  <h1 class="tl-title">${esc(m.label)}</h1>
  <p class="tl-sub">最强场景：<b style="color:var(--gr)">${esc(best.s.name)} ${f2(best.w)}</b>　最弱场景：<b style="color:var(--rd)">${esc(worst.s.name)} ${f2(worst.w)}</b>　审美 ${f2(m.aesthetic)} ±${f2(ci.half)} (n=${ci.n})</p>
  ${brokenScen.length ? `<p class="tl-sub" style="color:var(--dim2);font-size:12.5px">整场未出片：${esc(brokenScen.join(' · '))}</p>` : ''}
</div><div class="tl-right">
  <span class="stat"><b>合格率</b> ${pct(m.pass_rate)}</span><span class="stat"><b>exec</b> ${pct(m.exec_rate)}</span>
  <span class="stat"><b>$/合格片</b> ${usd(m.cost_per_pass)}</span><span class="stat"><b>单条</b> ${m.latency_s}s / ${f2(m.iterations)} 轮</span></div></div>

<section style="padding-top:18px">
<div class="kpis" style="grid-template-columns:repeat(4,1fr)">
  <div class="kpi"><div class="n c1 num">${f2(hotW)}</div><div class="l">热门 6 场景加权均分 · 合格率 ${pct(hotPass)}</div></div>
  <div class="kpi"><div class="n c2 num">${f2(allW)}</div><div class="l">全 12 场景加权均分 · 合格率 ${pct(allPass)}</div></div>
  <div class="kpi"><div class="n c3 num">${f2(hotW - allW) >= 0 ? '+' : ''}${f2(hotW - allW)}</div><div class="l">热门 vs 全场景差（>0 说明热门场景更擅长）</div></div>
  <div class="kpi"><div class="n c4 num">${m.sig ? '' : ''}${pct(m.exec_rate)}</div><div class="l">exec（全场景）</div></div>
</div>
</section>

<section style="padding-top:22px"><div class="sec-head"><h2><span class="num">01</span>12 个场景：偏科在哪</h2></div>
<p class="sub">按外部热度排序。同一个模型在不同场景的差距越大，说明它"偏科"越严重——这也是不建议只看总分的原因。</p>
<div class="barlist">${SCEN.map((s) => { const row = perScen.find((x) => x.s.id === s.id); return `<a class="barrow" href="scenario-${s.id}.html"><span class="bl"><em>${s.heatRank}</em>${esc(s.short)}<span class="bt">${s.duration}s</span></span><span class="bb"><i style="width:${(row.w / 5) * 100}%;background:${s.accent}"></i></span><span class="bv num">${f2(row.w)}</span><span class="bp num ${row.pass === row.n ? 'ok' : 'no'}">${row.pass}/${row.n}</span></a>`; }).join('')}</div></section>

<section style="padding-top:26px"><div class="sec-head"><h2><span class="num">02</span>10 个信号分项</h2><span class="sub" style="margin:0">1–5，仅统计执行成功的片子</span></div>
<div class="siggrid">${sigAvgs.map(([k, name, v]) => `<div class="sigbox"><span class="sk">${k}</span><span class="sn">${name}</span><span class="sb"><i style="width:${(v / 5) * 100}%"></i></span><span class="sv num">${f2(v)}</span></div>`).join('')}</div></section>

<section style="padding-top:26px"><div class="sec-head"><h2><span class="num">03</span>成本与效率</h2></div>
<div class="kpis" style="grid-template-columns:repeat(4,1fr)">
  <div class="kpi"><div class="n c1 num">${usd(m.cost_per_run)}</div><div class="l">$/条（按实测 token）</div></div>
  <div class="kpi"><div class="n c3 num">${usd(m.cost_per_pass)}</div><div class="l">$/合格片（推荐对比口径）</div></div>
  <div class="kpi"><div class="n c2 num">${m.latency_s}s</div><div class="l">单条耗时</div></div>
  <div class="kpi"><div class="n c4 num">${f2(m.iterations)}</div><div class="l">迭代次数（几次才出片）</div></div>
</div></section>

<section style="padding-top:26px"><div class="sec-head"><h2><span class="num">04</span>失败清单</h2><span class="sub" style="margin:0">${fails.length} 条</span></div>
${fails.length ? `<table class="data"><thead><tr><th>场景</th><th>栈</th><th>失败原因</th></tr></thead><tbody>${fails.map(([a, b, c]) => `<tr><td>${esc(a)}</td><td class="num">${b}</td><td><span class="badge bad">${esc(c)}</span></td></tr>`).join('')}</tbody></table>`
    : `<div class="panel"><p style="color:var(--gr)">本模型在 mock 数据中没有失败记录。</p></div>`}
</section>

<section style="padding-top:26px"><div class="sec-head"><h2><span class="num">05</span>它的片子</h2></div>
<div class="watchgrid">${wall.map((r) => `<a class="wvideo${r.failure ? ' bad' : ''}" href="run-${r.run_id}.html"><div class="frame"><img src="assets/stills/${r.run_id}.jpg" alt=""/><div class="fbar"><span class="fleft">${esc(r.scenario.short)}</span><span class="fright">${r.stack.short} · ${r.scenario.duration}s</span></div></div><div class="ref"><span class="ref-tag">参考</span><span class="num">加权 ${f2(r.metrics.weighted_score)}</span><span class="num dim">${r.failure ? '✗ ' + r.failure : '合格'}</span></div></a>`).join('')}</div></section></div>`,
  });
}

/* ================= 场景索引 ================= */
const scenIndexBody = `<div class="wrap">
<div class="topline"><div class="tl-left"><div class="eyebrow">Scenarios</div><h1 class="tl-title">12 个场景</h1>
<p class="tl-sub">按<b>外部热度</b>排序，不是按我们打分。热度只决定"先看哪个"，不影响分数。</p></div>
<div class="tl-right"><span class="stat"><b>总片子</b> ${total} 条</span></div></div>
<section style="padding-top:20px"><div class="scgrid">${SCEN.map((s) => {
      const top = (SRANK.get(s.id) || { rows: [] }).rows.slice(0, 3);
      return `<a class="sccard" href="scenario-${s.id}.html"><img src="assets/covers/${s.id}.jpg" alt="" decoding="sync"/>
  <div class="b"><div class="t"><span class="d" style="color:var(--dim2)">热度 #${s.heatRank} · ${s.duration}s · ${s.heat.score}</span><span class="d" style="color:var(--cy)">看全部 →</span></div>
  <div class="top" style="margin-top:8px">${top.map((t, i) => `<span class="chip" style="border-color:${s.accent}55;color:${s.accent}">#${i + 1} ${esc(t.label)} <span class="num">${f2(t.weighted)}</span></span>`).join('')}</div>
  </div></a>`; }).join('')}</div></section></div>`;

/* ================= 方法页 ================= */
const methodBody = `<div class="wrap">
<div class="topline"><div class="tl-left"><div class="eyebrow">Method & Rubric</div><h1 class="tl-title">方法与口径</h1>
<p class="tl-sub">四层指标、10 个信号、场景权重、6 道证伪关卡、保真度探针，以及现在还做不到的部分——全在这一页。</p></div></div>

<section style="padding-top:20px"><div class="sec-head"><h2><span class="num">01</span>谁打分</h2></div>
<table class="data"><thead><tr><th>评审者</th><th>是谁</th><th>成本</th><th>只允许</th><th>不许</th></tr></thead><tbody>
<tr><td style="font-weight:600">R0 确定性</td><td>ffmpeg / Pillow / OCR 脚本</td><td class="num" style="color:var(--gr)">$0</td><td>出<b>事实</b>：有没有片子、动不动、字幕读不读得出</td><td style="color:var(--dim)">不给"好不好看"打分</td></tr>
<tr><td style="font-weight:600">R1 参考模型</td><td>DOVER / Q-Align / LAION</td><td class="num">本地</td><td>出<b>参考序</b></td><td style="color:var(--dim)">自然视频训练，对矢量排版分布外，不能当主判</td></tr>
<tr><td style="font-weight:600">R2 MLLM</td><td>两家族裁判</td><td class="num">$0.01–0.05/次</td><td>只判<b>两条谁更好</b>（换序两次）</td><td style="color:var(--dim)">不判绝对分；不判时序与运镜</td></tr>
<tr><td style="font-weight:600">R3 人类</td><td>盲投 + 专家 rubric</td><td class="num">6–8 人时</td><td><b>金标准</b></td><td style="color:var(--dim)">不能大规模</td></tr>
</tbody></table></section>

<section style="padding-top:26px"><div class="sec-head"><h2><span class="num">02</span>10 个可观察信号（1–5，锚点写死）</h2></div>
<table class="data"><thead><tr><th>组</th><th>信号</th><th>测什么</th><th>1 分</th><th>5 分</th></tr></thead><tbody>
${[['美观', ['A1', 'A2', 'A3', 'A4'], 'var(--vi)'], ['表现力', ['E1', 'E2', 'E3'], 'var(--cy)'], ['张力', ['T1', 'T2', 'T3'], 'var(--pk)']].map(([g, keys, col]) => keys.map((k, i) => `<tr>${i === 0 ? `<td rowspan="${keys.length}" style="font-weight:700;vertical-align:top;color:${col};white-space:nowrap">${g}</td>` : ''}<td style="font-weight:600;white-space:nowrap">${k} ${esc(SC.signals[k].name)}</td><td style="color:var(--dim);white-space:normal">${esc(SC.signals[k].algo)}</td><td style="color:var(--rd);white-space:normal;font-size:12.5px">${esc(SC.anchors[k]['1'])}</td><td style="color:var(--gr);white-space:normal;font-size:12.5px">${esc(SC.anchors[k]['5'])}</td></tr>`).join('')).join('')}
</tbody></table></section>

<section style="padding-top:26px"><div class="sec-head"><h2><span class="num">03</span>场景权重</h2></div>
<table class="data"><thead><tr><th>场景</th><th class="no">时长</th><th class="no">美观</th><th class="no">表现力</th><th class="no">张力</th><th class="no">合规</th><th>为什么</th></tr></thead><tbody>
${SCEN.map((s) => { const w = s.weights; return `<tr><td style="font-weight:600"><a href="scenario-${s.id}.html">${esc(s.name)}</a></td><td class="num">${s.duration}s</td>
<td class="num" style="color:var(--vi)">${w.A}%</td><td class="num" style="color:var(--cy)">${w.E}%</td><td class="num" style="color:var(--pk)">${w.T}%</td><td class="num" style="color:${s.regulated ? 'var(--am)' : 'var(--dim)'}">${w.compliance}%</td>
<td style="color:var(--dim);white-space:normal">${esc(w.why)}</td></tr>`; }).join('')}
</tbody></table></section>

<section style="padding-top:26px"><div class="sec-head"><h2><span class="num">04</span>6 道证伪关卡</h2></div>
<div class="grid3">
  <div class="card"><div class="k">① 人类金标准</div><h3>每场景 8 条盲投</h3><p>成对盲投（Bradley–Terry），作为本项目语料内的尺子。</p></div>
  <div class="card"><div class="k">② 机器 vs 人</div><h3>Kendall τ ≥ 0.5</h3><p>不达标的指标从主榜移除，只在方法页当诊断值。</p></div>
  <div class="card"><div class="k">③ 已知答案集</div><h3>20 条故意崩坏</h3><p>黑屏/溢出/静止/配色脏/字幕裁切 —— 必须全判低分。</p></div>
  <div class="card"><div class="k">④ 重复性</div><h3>R0 方差 = 0</h3><p>同片跑 3 次确定性指标必须完全一致。</p></div>
  <div class="card"><div class="k">⑤ 一致性</div><h3>Krippendorff α ≥ 0.667</h3><p>两名评审同一批；α 低说明锚点写得不清。</p></div>
  <div class="card"><div class="k">⑥ 权重扰动</div><h3>±20% 不翻名次</h3><p>翻转则明确写"这两名不可区分"。</p></div>
</div></section>

<section style="padding-top:26px"><div class="sec-head"><h2><span class="num">05</span>保真度探针（本轮 5/6）</h2></div>
<table class="data"><thead><tr><th class="no">#</th><th>探针</th><th>样本</th><th>测什么</th><th>本轮</th></tr></thead><tbody>
${[['P1', '已知答案集', 20, '模型必须稳定答对', '通过'], ['P2', 'Tokenizer 指纹', 6, '同文本 token 数偏离官方 tokenizer', '通过'], ['P3', '拒绝与边界行为', 8, '版权/越权/拒答的家族措辞', '通过'], ['P4', 'logprobs 分布', 10, '与官方基线的 JS 距离', '跳过（路由不给 logprobs）'], ['P5', '代际差', 6, '过期知识表现', '通过'], ['P6', '延迟/吞吐画像', 20, '首 token 延迟与 tok/s', '通过']].map((r) => `<tr><td class="num" style="color:var(--dim2)">${r[0]}</td><td style="font-weight:600">${esc(r[1])}</td><td class="num">${r[2]}</td><td style="color:var(--dim)">${esc(r[3])}</td><td style="font-family:var(--mono);font-size:12px;color:${r[4] === '通过' ? 'var(--gr)' : 'var(--am)'}">${esc(r[4])}</td></tr>`).join('')}
</tbody></table></section>

<section style="padding-top:26px"><div class="sec-head"><h2><span class="num">06</span>诚实交代</h2></div>
<table class="data"><thead><tr><th>缺口</th><th>现状</th><th>补法</th></tr></thead><tbody>
<tr><td style="font-weight:600">当前是 MOCK</td><td style="color:var(--dim)">分数与帧条由脚本生成</td><td>真实跑批后替换，页面结构不变</td></tr>
<tr><td style="font-weight:600">每格 n=1~2</td><td style="color:var(--dim)">没有统计显著性</td><td>P3 起每条 3 次重复，出 CI</td></tr>
<tr><td style="font-weight:600">美感无公认标尺</td><td style="color:var(--dim)">设计圈本身无统一标准</td><td>用本项目语料内的人类 BT 作尺子，不宣称普适</td></tr>
<tr><td style="font-weight:600">参考模型分布外</td><td style="color:var(--dim)">DOVER/LAION 在照片上训的</td><td>只当参考列，τ 不达标即移除</td></tr>
<tr><td style="font-weight:600">MLLM 时序不可靠</td><td style="color:var(--dim)">FrontierVideo 已证</td><td>不让它判时序，只信逐秒运动包络</td></tr>
</tbody></table>
<p class="sub" style="margin-top:14px">视频托管：真实跑批后每条 run 的 <code>run.json</code> 带 <code>video{provider,id}</code>，B站 / YouTube 嵌入按需懒加载；缩略条自托管，不依赖平台图片。</p></section></div>`;

/* ================= run 证据页 ================= */
function videoSrc(v) {
  if (v.provider === 'bilibili') return `https://player.bilibili.com/player.html?bvid=${v.id}&page=${v.page || 1}&autoplay=0&danmaku=0&high_quality=1`;
  if (v.provider === 'youtube') return `https://www.youtube-nocookie.com/embed/${v.id}?rel=0&modestbranding=1`;
  return v.src || '';
}
function runPage(r) {
  const m = r.model, sc = r.scenario, met = r.metrics;
  const issues = [];
  if (!met.exec_ok) issues.push(['层 A', '渲染未产出 MP4（依赖/运行时/超时）']);
  if (met.static_second_ratio > 0.25) issues.push(['层 B', `静止秒比 ${pct(met.static_second_ratio)} 超过 25% 红线`]);
  if (met.dead_frame_rate > 0) issues.push(['层 B', `死帧率 ${f2(met.dead_frame_rate)}%`]);
  if (met.ocr_coverage < 0.95) issues.push(['层 B', `字幕 OCR 覆盖 ${pct(met.ocr_coverage)}`]);
  if (met.weighted_score < 3.0) issues.push(['层 C', `场景加权分 ${f2(met.weighted_score)} 低于合格线 3.0`]);
  if (!met.compliant) issues.push(['层 D', '触碰合规红线']);
  return page({
    title: `${m.label} · ${sc.name}`, path: 'index.html', desc: `${m.label} 在 ${sc.name} 上的证据页`,
    body: `<div class="wrap"><div class="topline"><div class="tl-left">
  <div class="eyebrow">run evidence</div>
  <h1 class="tl-title">${esc(m.label)} <span style="color:var(--dim);font-weight:400">/</span> ${esc(sc.name)} <span style="color:var(--dim);font-weight:400">/</span> ${r.stack.name}</h1>
  <p class="tl-sub"><code style="font-family:var(--mono);font-size:12px;color:var(--dim2)">${esc(r.run_id)}</code> · ${esc(r.task)}</p></div></div>
<section style="padding-top:16px"><div class="kpis" style="grid-template-columns:repeat(4,1fr)">
  <div class="kpi"><div class="n c1 num">${f2(met.weighted_score)}</div><div class="l">场景加权分（0–5）</div></div>
  <div class="kpi"><div class="n c2 num">${f2(met.aesthetic)}</div><div class="l">审美 / 5</div></div>
  <div class="kpi"><div class="n c3 num">${pct(met.static_second_ratio)}</div><div class="l">静止秒 ↓（红线 25%）</div></div>
  <div class="kpi"><div class="n c4 num">${usd(r.cost_usd)}</div><div class="l">成本 · ${met.iterations_to_first_render} 轮 · ${met.latency_s ?? '—'}s</div></div>
</div></section>
<section style="padding-top:12px"><div class="panel"><div class="kv" style="grid-template-columns:repeat(6,minmax(0,1fr))">
  <div><div class="k">exec</div><div class="v" style="text-align:left;color:${met.exec_ok ? 'var(--gr)' : 'var(--rd)'}">${met.exec_ok ? '通过' : '失败'}</div></div>
  <div><div class="k">运动 ↑</div><div class="v" style="text-align:left">${f2(met.motion_density)}</div></div>
  <div><div class="k">死帧 ↓</div><div class="v" style="text-align:left">${f2(met.dead_frame_rate)}%</div></div>
  <div><div class="k">OCR ↑</div><div class="v" style="text-align:left">${pct(met.ocr_coverage)}</div></div>
  <div><div class="k">合规</div><div class="v" style="text-align:left;color:${met.compliant ? 'var(--gr)' : 'var(--rd)'}">${met.compliant ? 'yes' : 'no'}</div></div>
  <div><div class="k">时长</div><div class="v" style="text-align:left">${met.duration_s}s / ${sc.duration}s</div></div>
</div></div></section>
<section style="padding-top:20px"><div class="sec-head"><h2><span class="num">成片</span>${r.video ? '播放' : 'MOCK 单帧'}</h2></div>
${r.video ? `<iframe src="${videoSrc(r.video)}" loading="lazy" allowfullscreen style="width:100%;max-width:960px;aspect-ratio:16/9;border:0;border-radius:10px;background:#000"></iframe>` : `<img class="strip" style="max-width:960px" src="assets/stills/${r.run_id}.jpg" alt="单帧封面"/><p class="sub" style="margin-top:8px">当前是 MOCK 单帧；真实跑批后此处按 <code>run.json → video{provider,id}</code> 懒加载 B站 / YouTube 播放器。</p>`}</section>
<section style="padding-top:20px"><div class="sec-head"><h2><span class="num">抽帧</span>5 帧条</h2><span class="sub" style="margin:0">10 / 30 / 50 / 70 / 90%</span></div><img class="strip" src="assets/strips/${r.run_id}.jpg" alt="5 帧条"/></section>
<section style="padding-top:20px"><div class="sec-head"><h2><span class="num">崩点</span>按四层归因</h2></div>
${issues.length ? `<div class="panel"><div class="tl">${issues.map(([l, d]) => `<div class="it bad"><span class="t">${l}</span><span class="d">${esc(d)}</span></div>`).join('')}</div></div>` : `<div class="panel"><p style="color:var(--gr)">四层全部通过。</p></div>`}</section>
<section style="padding-top:20px"><div class="sec-head"><h2><span class="num">证据</span>文件</h2></div>
<details class="drawer" open><summary>展开</summary><div class="body">
${[['video.mp4', '真实数据：B站/YouTube 嵌入或本地文件'], ['source/', '模型写出的工程与重建命令'], ['render.log', '渲染器输出全文'], ['score.json', '层 A/B/C/D 原始指标'], ['run.json', 'prompt/参数/token/provider/成本']].map(([f, d]) => `<div class="evidence"><div class="fn">${f}</div><div class="ds">${esc(d)}</div></div>`).join('')}
</div></details></section></div>`,
  });
}

/* ================= 写文件 ================= */
writeFileSync(join(HERE, 'index.html'), page({ title: '排行榜', path: 'index.html', desc: '13 个模型 × 12 个场景 × 2 套栈的 Code2Video 排行榜。', body: boardBody }));
writeFileSync(join(HERE, 'scenarios.html'), page({ title: '场景', path: 'scenarios.html', body: scenIndexBody, desc: '12 个场景，按外部热度排序。' }));
writeFileSync(join(HERE, 'method.html'), page({ title: '方法', path: 'method.html', body: methodBody, desc: '四层指标、10 个信号、场景权重、6 道证伪关卡与保真度探针。' }));
for (const s of SCEN) writeFileSync(join(HERE, `scenario-${s.id}.html`), scenarioPage(s));
for (const m of MODELS) writeFileSync(join(HERE, `model-${m.id}.html`), modelPage(m));
for (const r of RUNS) writeFileSync(join(HERE, `run-${r.run_id}.html`), runPage(r));
console.log(JSON.stringify({ ok: true, pages: 3 + SCEN.length + MODELS.length + RUNS.length, runs: RUNS.length }));
