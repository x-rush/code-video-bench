import { readFileSync, writeFileSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
for (const f of readdirSync(HERE)) if (f.endsWith('.html')) rmSync(join(HERE, f));

const DATA = join(HERE, 'data');
const RUNS = JSON.parse(readFileSync(join(DATA, 'runs.json'), 'utf8')).runs;
const SUM = JSON.parse(readFileSync(join(DATA, 'summary.json'), 'utf8'));
const SC = SUM.scoring;
const MODELS = SUM.models;
const SCEN = [...SUM.scenarios].sort((a, b) => a.heatRank - b.heatRank);
const SRANK = new Map((SUM.scenarioRanks || []).map((r) => [r.id, r]));
const TOOLS = JSON.parse(readFileSync(join(HERE, '..', 'bench', 'config', 'tools.json'), 'utf8'));
const M = new Map(MODELS.map((m) => [m.id, m]));
const STACKS = [{ id: 'S1', name: 'HTML / GSAP', short: 'HTML' }, { id: 'S2', name: 'React / Remotion', short: 'Remotion' }];
const TOTAL = RUNS.length;

/* ---------------- helpers ---------------- */
const esc = (s = '') => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const f2 = (n) => Number(n).toFixed(2);
const pct = (n) => `${(Number(n) * 100).toFixed(0)}%`;
const usd = (n) => { const v = Number(n); const d = v >= 1 ? 2 : v >= 0.01 ? 3 : 4; return `$${v.toFixed(d)}`; };
const nfmt = (n) => Number(n).toLocaleString('en-US');
function wilson(k, n) { if (!n) return { mid: 0, half: 0 }; const p = k / n, z = 1.96, d = 1 + z * z / n; return { mid: (p + z * z / (2 * n)) / d, half: z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d }; }
function aesCI(modelId) {
  const vals = RUNS.filter((r) => r.model.id === modelId).map((r) => r.metrics.aesthetic);
  const n = vals.length, avg = vals.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(vals.reduce((a, v) => a + (v - avg) ** 2, 0) / Math.max(1, n - 1));
  return { half: 1.96 * sd / Math.sqrt(n) };
}
const AES = new Map(MODELS.map((m) => [m.id, aesCI(m.id)]));
const AES_HALF = Object.fromEntries([...AES].map(([k, v]) => [k, +v.half.toFixed(3)]));
const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

const NAV = [['index.html', '排行榜'], ['scenarios.html', '场景'], ['guide.html', '教程'], ['tools.html', '工具'], ['method.html', '方法']];
const FAVICON = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='7' fill='%23ffb454'/%3E%3Cpath d='M13 10l10 6-10 6z' fill='%231d1507'/%3E%3C/svg%3E";

function page({ title, path, body, desc, og }) {
  return `<!doctype html><html lang="zh-CN"><head>
<meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${esc(title)} · Code Video Bench</title>
<meta name="description" content="${esc(desc)}"/>
<meta property="og:type" content="website"/>
<meta property="og:title" content="${esc(title)} · Code Video Bench"/>
<meta property="og:description" content="${esc(desc)}"/>
${og ? `<meta property="og:image" content="${esc(og)}"/>` : ''}
<meta name="theme-color" content="#0a0908"/>
<link rel="icon" href="${FAVICON}"/>
<link rel="stylesheet" href="assets/style.css"/>
</head><body>
<nav class="nav"><div class="nav-in">
  <a class="brand" href="index.html"><span class="brand-mark"></span><span class="bname">Code Video Bench</span><span class="tag">MOCK</span></a>
  <div class="nav-links">${NAV.map(([h, t]) => `<a href="${h}" class="${h === path ? 'on' : ''}">${t}</a>`).join('')}</div>
</div></nav>
<div class="mockbar"><div class="wrap"><b>示例数据 · MOCK</b> 分数、帧条、失败由脚本生成，用于评审 UI 与口径，<b>不代表任何真实模型表现</b> · 真实跑批后由 <code>bench/score.mjs</code> 产出同结构数据替换</div></div>
${body}
<footer><div class="wrap">
  <div class="fl"><span>Code Video Bench</span><span>·</span><span>代码生成视频的审美评测</span><span>·</span><span>MIT</span></div>
  <div class="fl"><a href="guide.html">做一条 Code2Video</a><a href="tools.html">工具与方法论</a><a href="method.html">方法与口径</a><span>MOCK · 2026-12</span></div>
</div></footer>
<button class="totop" id="totop" aria-label="回到顶部">↑</button>
<script>
(function(){var b=document.getElementById('totop');if(!b)return;var t=function(){b.classList.toggle('show',window.scrollY>700)};window.addEventListener('scroll',t,{passive:true});t();b.addEventListener('click',function(){window.scrollTo({top:0,behavior:'smooth'})});})();
document.querySelectorAll('.copy').forEach(function(btn){btn.addEventListener('click',function(){var code=btn.closest('.code,.cmd').querySelector('pre,code');if(!code)return;var text=code.innerText;var done=function(){btn.textContent='已复制';btn.classList.add('done');setTimeout(function(){btn.textContent='复制';btn.classList.remove('done')},1600)};if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(text).then(done,function(){})}else{var ta=document.createElement('textarea');ta.value=text;document.body.appendChild(ta);ta.select();try{document.execCommand('copy');done()}catch(e){}document.body.removeChild(ta)}})});
</script>
</body></html>`;
}

function codeBlock(label, code) {
  return `<div class="code"><div class="code-h"><span>${esc(label)}</span><button class="copy" type="button">复制</button></div><pre>${esc(code)}</pre></div>`;
}
function crumb(items) {
  return `<div class="crumb">${items.map((it, i) => `${i ? '<i>/</i>' : ''}${it[1] ? `<a href="${it[1]}">${esc(it[0])}</a>` : `<span>${esc(it[0])}</span>`}`).join('')}</div>`;
}

/* =====================================================================
   INDEX — leaderboard
   ===================================================================== */
const boardBody = `<div class="wrap">
<div class="mast">
  <div class="mast-top">
    <div class="mast-copy">
      <div class="eyebrow">Code2Video Benchmark · ${esc('2026-12')}</div>
      <h1>Code2Video<br/><em>排行榜</em></h1>
      <p class="lede">同一个题、同一条渲染管线、同一把尺子：13 个模型自己写代码、自己渲染成片。先看数字，再点开片子——谁在什么场景强、一条合格片子要多少钱。</p>
      <div class="mast-meta">
        <span class="stat"><b>13</b> 模型 · 8 家</span>
        <span class="stat"><b>12</b> 场景 · 45–150s</span>
        <span class="stat"><b>2</b> 渲染栈</span>
        <span class="stat"><b>${TOTAL}</b> 条 run</span>
        <span class="stat"><b>最新</b> 2026-12-16</span>
        <span class="stat"><b>探针</b> 5/6</span>
      </div>
    </div>
    <div class="lead" id="lead">
      <div class="lead-head"><span>本场景领先 · <b id="leadSc">知识科普</b></span><span>MOCK</span></div>
      <img class="lead-strip" src="assets/stills/p1-A-S1-gemini-4-carbon-raw-1.jpg" alt=""/>
      <div class="lead-foot"><div><div class="nm" id="leadName">Gemini 4 Carbon</div><div class="sub" id="leadSub">T1 · 13 模型 × 2 栈</div></div><div class="sc" id="leadScore">3.83 / 5</div></div>
    </div>
  </div>
  <div class="howto">
    <div class="step"><span class="n">01</span><div><div class="t">选一个场景</div><div class="d">按外部热度排（抖音播放、招投标价），不是按我们的分数。分数只在场景内比较。</div></div></div>
    <div class="step"><span class="n">02</span><div><div class="t">看两列数字</div><div class="d">「加权分 ±CI」看质量，「$/合格片」看成本。跑不通或违规的片子不进合格分母。</div></div></div>
    <div class="step"><span class="n">03</span><div><div class="t">点开看片</div><div class="d">每一行都能展开：两套栈的成片、10 个信号分项。分数只是参考，你自己看。 <a href="guide.html" style="color:var(--amber)">新手教程 →</a></div></div></div>
  </div>
</div>

<div class="ctl">
  <div class="ctl-row" id="scen"></div>
  <div class="ctl-row">
    <span class="ctl-l">渲染栈</span><div class="seg" id="stk"></div>
    <span class="ctl-l" style="margin-left:12px">档位</span><div class="seg" id="tier"></div>
    <div class="ctl-right"><span class="ctl-l" style="margin:0">点列头排序 · 点行展开看片</span><a class="ctl-link" id="scdetail" href="scenario-A.html">知识科普 场景详情 →</a></div>
  </div>
</div>

<div class="lbwrap">
  <div class="lbmain">
    <div class="lbhead" id="lbhead"></div>
    <div id="lbrows"></div>
    <div class="lbnote">方向：<b>↑ 越高越好</b>，<b>↓ 越低越好</b>。「同档」：当前场景、当前栈下 95% CI 重叠即为同档，<b>档内不宣称高下</b>；全部重叠显示 —。每格 n=2（每栈 1 条），没有统计显著性，分数只看方向。 <a href="method.html" style="color:var(--amber)">口径 →</a></div>
  </div>
  <aside class="lbside">
    <div class="sidecard">
      <div class="sidecard-h"><b>价格 × 交付</b><span class="sidehint">本场景 $/合格片（对数）↙ 越左越省</span></div>
      <div id="scatter"></div>
      <div class="sidelegend"><span><i class="dot t1"></i>T1 旗舰</span><span><i class="dot t2"></i>T2 主力</span><span><i class="dot t3"></i>T3 高效</span></div>
    </div>
    <div class="sidecard">
      <div class="sidecard-h"><b>场景热度</b><span class="sidehint">外部需求，非我们打分</span></div>
      <div id="heatlist"></div>
    </div>
  </aside>
</div>

<section>
  <div class="cols3">
    <div class="col"><div class="k">为什么不做总分</div><h3>45 秒广告 ≠ 150 秒科普</h3><p>两者的权重完全不同：广告 45% 看张力，科普 40% 看表现力。硬合成一个数字就是撒谎，所以只给<b style="color:var(--paper)">场景内加权分</b>与「$/合格片」。</p></div>
    <div class="col"><div class="k">怎么算合格</div><h3>层 A 全过，且加权 ≥ 3.0</h3><p>跑不通、违规、审美不达标的片子不计入 $/合格片 的分母。四类受管场景（金融、健康、法律、政务）违规一票否决。</p></div>
    <div class="col"><div class="k">片子在哪</div><h3>每一步都能点回证据</h3><p>点任意一行展开两栈成片与 10 信号；点进场景页看 26 条并排；点进证据页看抽帧、崩点与成本。真实跑批后接入 B站 / YouTube 播放器。</p></div>
  </div>
</section>
</div>
<script>
var M=${JSON.stringify(MODELS.map((m) => ({ id: m.id, label: m.label, tier: m.tier, vendor: m.vendor, ci: AES_HALF[m.id] })))};
var RUNS=${JSON.stringify(RUNS.map((r) => ({ id: r.run_id, mid: r.model.id, model: r.model.label, tier: r.model.tier, st: r.stack.id, stn: r.stack.short, sc: r.scenario.id, pass: r.pass, fail: r.failure, cost: r.cost_usd, w: r.metrics.weighted_score, a: r.metrics.aesthetic, stat: r.metrics.static_second_ratio, it: r.metrics.iterations_to_first_render, lat: r.metrics.latency_s, ocr: r.metrics.ocr_coverage, sig: r.metrics.signals })))};
var SCEN=${JSON.stringify(SCEN.map((s) => ({ id: s.id, short: s.short, name: s.name, duration: s.duration, heat: s.heat, rank: s.heatRank, w: s.weights, task: s.task })))};
var WJ=${JSON.stringify(SC.scenario_weights)};
var SGN=${JSON.stringify(Object.fromEntries(Object.entries(SC.signals).map(([k, v]) => [k, v.name])))};
var q = new URLSearchParams(location.search);
var sc = q.get('s') && SCEN.some(function(x){return x.id===q.get('s');}) ? q.get('s') : SCEN[0].id;
var stk = 'all', tier = 'all', sortKey = 'weighted', dir = -1, expandId = q.get('m') || null;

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
function groupLetters(rs){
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
      return '<div class="lbc '+(c.no?'':'n ')+(sortKey===c.k?'sorted ':'')+'" '+(c.no?'':'data-k="'+c.k+'" title="'+c.title+'"')+'>'+c.t+(c.arrow?'<span class="ar">'+c.arrow+'</span>':'')+'</div>';
    }).join('');
  document.querySelectorAll('#lbhead [data-k]').forEach(function(el){
    el.onclick = function(){
      var k = el.dataset.k;
      dir = (k===sortKey) ? -dir : (['cpp','cpr','it','lat'].includes(k) ? 1 : -1);
      sortKey = k; render();
    };
  });
}
function expandRow(box, r){
  var rs = scenRuns(sc).filter(function(x){return x.mid===r.id;});
  var sigKeys = ['A1','A2','A3','A4','E1','E2','E3','T1','T2','T3'];
  var vids = rs.map(function(x){
    return '<div class="xvid'+(x.fail?' bad':'')+'"><div class="mockvid"><img src="assets/stills/'+x.id+'.jpg" alt=""/><span class="mvtag">MOCK · 待接入播放器</span></div>'+
      '<div class="xcap"><b>'+x.stn+'</b><span>'+x.model+' · '+r.tier+'</span></div>'+
      '<div class="xref"><span>加权 '+x.w.toFixed(2)+' · 静止 '+(x.stat*100).toFixed(0)+'% · $'+x.cost.toFixed(3)+'</span>'+(x.fail?'<span style="color:var(--coral)">✗ '+x.fail+'</span>':'')+'<a href="run-'+x.id+'.html">证据 →</a></div></div>';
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
function renderScatter(rs){
  var W=300,H=228,pad=38;
  var xs = rs.map(function(m){return m.scCpp || 0.001;});
  var ys = rs.map(function(m){return m.scW;});
  var xmin=Math.min.apply(null,xs)*0.82, xmax=Math.max.apply(null,xs)*1.18;
  var ymin=Math.min.apply(null,ys)-0.28, ymax=Math.max.apply(null,ys)+0.2;
  var sx=function(v){return pad+(Math.log(v)-Math.log(xmin))/(Math.log(xmax)-Math.log(xmin))*(W-pad-14);};
  var sy=function(v){return H-pad-(v-ymin)/(ymax-ymin)*(H-pad-22);};
  var sorted=rs.slice().sort(function(a,b){return a.scW-b.scW;});
  var labelSet={}; sorted.slice(-4).concat(sorted.slice(0,2)).forEach(function(m){labelSet[m.id]=1;});
  var fill=function(m){return m.tier==='T1'?'#ffb454':m.tier==='T2'?'#f3eee3':'#6b6250';};
  var pts=sorted.map(function(m){
    var lab=!!labelSet[m.id], right=sx(m.scCpp)>W*0.58;
    return '<g title="'+m.label+' · 加权 '+m.scW.toFixed(2)+' · $'+m.scCpp.toFixed(2)+'/合格片 · n='+m.n+'">'
      + '<circle cx="'+sx(m.scCpp)+'" cy="'+sy(m.scW)+'" r="'+(lab?5:3.2)+'" fill="'+fill(m)+'" opacity="'+(lab?'.95':'.55')+'"/>'
      + (lab?'<text x="'+(sx(m.scCpp)+(right?-7:7))+'" y="'+(sy(m.scW)+3)+'" text-anchor="'+(right?'end':'start')+'" fill="#c9bfa9" font-size="8" font-family="ui-monospace,monospace">'+m.label.replace(/\s+/g,'')+'</text>':'')
      + '</g>';
  }).join('');
  document.querySelector('#scatter').innerHTML =
    '<svg viewBox="0 0 '+W+' '+H+'" style="width:100%;height:auto;display:block">'
    + '<line x1="'+pad+'" y1="'+(H-pad)+'" x2="'+(W-6)+'" y2="'+(H-pad)+'" stroke="#2b2519"/>'
    + '<line x1="'+pad+'" y1="12" x2="'+pad+'" y2="'+(H-pad)+'" stroke="#2b2519"/>'
    + '<text x="'+pad+'" y="'+(H-6)+'" fill="#7b7260" font-size="8">本场景 $/合格片 → 越左越省</text>'
    + '<text x="11" y="'+(H/2)+'" fill="#7b7260" font-size="8" transform="rotate(-90 11 '+(H/2)+')" text-anchor="middle">本场景加权分 → 越上越好</text>'
    + pts
    + '<text x="'+sx(xmin)+'" y="'+(H-pad+12)+'" fill="#5c5546" font-size="7.5">$'+(xmin<1?xmin.toFixed(2):Math.round(xmin))+'</text>'
    + '<text x="'+(sx(xmax)-24)+'" y="'+(H-pad+12)+'" fill="#5c5546" font-size="7.5">$'+(xmax<1?xmax.toFixed(2):Math.round(xmax))+'</text>'
    + '</svg>';
}
function renderLead(rs){
  var top=rs.slice().sort(function(a,b){return b.scW-a.scW;})[0];
  if(!top) return;
  var meta=SCEN.find(function(x){return x.id===sc;});
  var lead=document.querySelector('#lead');
  var run=scenRuns(sc).find(function(x){return x.mid===top.id && x.st==='S1';});
  lead.querySelector('#leadSc').textContent=meta.short;
  lead.querySelector('#leadName').textContent=top.label;
  lead.querySelector('#leadSub').textContent=top.tier+' · 加权 '+top.scW.toFixed(2)+' · n='+top.n;
  lead.querySelector('#leadScore').textContent=top.scW.toFixed(2)+' / 5';
  if(run) lead.querySelector('img').src='assets/stills/'+run.id+'.jpg';
}
function render(){
  document.querySelectorAll('#scen [data-id]').forEach(function(b){ b.classList.toggle('on', b.dataset.id===sc); });
  document.querySelectorAll('[data-stk]').forEach(function(b){ b.classList.toggle('on', b.dataset.stk===stk); });
  document.querySelectorAll('[data-tier]').forEach(function(b){ b.classList.toggle('on', b.dataset.tier===tier); });
  var r = rows(), gl = groupLetters(r), meta = SCEN.find(function(x){return x.id===sc;});
  var sd = document.querySelector('#scdetail');
  sd.href='scenario-'+sc+'.html'; sd.textContent=meta.short+' 场景详情 →';
  renderHead(); renderLead(r);
  document.querySelector('#lbrows').innerHTML = r.map(function(m,i){
    return '<div class="lbrow" data-mid="'+m.id+'">'
      + '<div class="lbc pos">'+(i+1)+'</div>'
      + '<div class="lbc grp"><span class="gl">'+(gl.count<=1?'—':String.fromCharCode(64+gl.map[m.id]))+'</span></div>'
      + '<div class="lbc name"><span class="ply">▶</span><span class="nm">'+m.label+'</span><span class="vendor">'+m.vendor+'</span><span class="tierb">'+m.tier+'</span></div>'
      + '<div class="lbc n"><span class="big">'+m.scW.toFixed(2)+'</span><span class="ci">±'+m.ci.toFixed(2)+'</span></div>'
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
      expandRow(box, r.find(function(x){return x.id===id;}));
    };
  });
  if (expandId) {
    var target = document.querySelector('.lbrow[data-mid="'+expandId+'"]');
    if (target) { expandId = null; target.click(); }
  }
  renderScatter(r);
}
document.querySelector('#scen').innerHTML = SCEN.map(function(s){
  return '<button class="chip-tab" data-id="'+s.id+'" title="'+s.heat.label+'（'+s.heat.source+'）"><em>'+s.rank+'</em>'+s.short+'<span>'+s.duration+'s</span></button>';
}).join('');
document.querySelector('#stk').innerHTML = [['all','全部'],['S1','HTML/GSAP'],['S2','Remotion']].map(function(p){return '<button class="tab" data-stk="'+p[0]+'">'+p[1]+'</button>';}).join('');
document.querySelector('#tier').innerHTML = [['all','全部'],['T1','T1'],['T2','T2'],['T3','T3']].map(function(p){return '<button class="tab" data-tier="'+p[0]+'">'+p[1]+'</button>';}).join('');
document.querySelector('#heatlist').innerHTML = SCEN.slice(0,6).map(function(s){
  return '<a class="hrow" href="scenario-'+s.id+'.html"><span class="hr">'+s.rank+'</span><span class="hn">'+s.short+'</span><span class="hv">'+s.heat.score+'</span></a>';
}).join('');
document.querySelectorAll('#scen [data-id]').forEach(function(b){ b.onclick=function(){ sc=b.dataset.id; render(); }; });
document.querySelectorAll('[data-stk]').forEach(function(b){ b.onclick=function(){ stk=b.dataset.stk; render(); }; });
document.querySelectorAll('[data-tier]').forEach(function(b){ b.onclick=function(){ tier=b.dataset.tier; render(); }; });
render();
</script>`;

/* =====================================================================
   SCENARIO PAGE
   ===================================================================== */
function scenarioPage(s) {
  const R = SRANK.get(s.id) || { rows: [], fails: {} };
  const W = s.weights;
  const vids = (R.rows || []).flatMap((row) => STACKS.map((st) => RUNS.find((r) => r.scenario.id === s.id && r.model.id === row.model && r.stack.id === st.id))).filter(Boolean);
  const failList = Object.entries(R.fails || {}).sort((a, b) => b[1] - a[1]);
  return page({
    title: `${s.name} · ${s.duration}s`, path: 'scenarios.html',
    desc: `${s.name}：${s.duration} 秒，13 模型 × 2 栈全部片子与该场景的评分口径。`,
    body: `<div class="wrap">
${crumb([['排行榜', 'index.html'], ['场景', 'scenarios.html'], [s.name, null]])}
<div class="sc-head">
  <div class="eyebrow">场景热度 #${s.heatRank} · ${s.heat.score}/100</div>
  <h1>${esc(s.name)}<span>${s.duration}s · ${s.aspect}</span></h1>
  <p class="lede" style="margin-top:12px">${esc(s.task)}　<span style="color:var(--dim2)">视觉语法：</span>${esc(s.grammar)}${s.regulated ? '　<span class="badge warn">合规硬约束</span>' : ''}</p>
  <p class="small" style="margin-top:8px">热度依据：${esc(s.heat.label)}（${esc(s.heat.source)}）· 热度只决定先看哪个，不参与打分。</p>
  <div class="sc-meta">
    <span class="stat"><b>${vids.length}</b> 条片子</span>
    <span class="stat"><b>${R.rows.length}</b> 个模型</span>
    <span class="stat"><b>n=2</b> 每模型</span>
    <span class="stat"><b>${s.regulated ? '合规' : '常规'}</b> 场景</span>
  </div>
</div>
<div class="weightstrip">
  <div class="wcell"><div class="wk">美观</div><div class="wv" style="color:var(--amber)">${W.A}%</div><div class="wd">构图 · 配色 · 排印 · 密度</div></div>
  <div class="wcell"><div class="wk">表现力</div><div class="wv" style="color:var(--paper)">${W.E}%</div><div class="wd">语义承载 · 视觉化 · 可读性</div></div>
  <div class="wcell"><div class="wk">张力</div><div class="wv" style="color:var(--coral)">${W.T}%</div><div class="wd">节奏 · 剪辑 · 积累-释放</div></div>
  <div class="wcell"><div class="wk">合规</div><div class="wv" style="color:${s.regulated ? 'var(--coral)' : 'var(--dim2)'}">${W.compliance}%</div><div class="wd">${esc(W.why)}</div></div>
</div>

<section style="padding-top:26px">
  <div class="sec-head"><h2>全部片子</h2><span class="note">13 模型 × 2 栈 · 按本场景参考分排序 · 分数只是参考，先自己看</span></div>
  <div class="watchgrid">${vids.map((r) => `
    <a class="wvideo${r.fail ? ' bad' : ''}" href="run-${r.run_id}.html">
      <div class="frame"><img src="assets/stills/${r.run_id}.jpg" alt=""/><div class="play"><span>▶</span></div>
      <div class="fbar"><span class="fleft">${esc(r.model.label)}</span><span class="fright">${r.stack.short} · ${r.scenario.duration}s</span></div></div>
      <div class="ref"><span class="ref-tag">参考</span><span class="num">加权 ${f2(r.metrics.weighted_score)}</span><span class="num">审美 ${r.fail ? '—' : f2(r.metrics.aesthetic)}</span><span class="num">静止 ${pct(r.metrics.static_second_ratio)}</span><span class="${r.fail ? 'bad' : 'ok'}">${r.fail ? `✗ ${r.fail}` : '合格'}</span></div>
    </a>`).join('')}</div>
</section>

<section>
  <div class="sec-head"><h2>该场景参考排名</h2><span class="note">双栈合并 · 加权分只在本场景内可比</span></div>
  <div class="tblwrap"><table class="data"><thead><tr><th>#</th><th>模型</th><th>档</th><th>加权 ↑</th><th>exec ↑</th><th>美观</th><th>表现力</th><th>张力</th><th>合格</th></tr></thead><tbody>
  ${(R.rows || []).map((r, i) => `<tr>
    <td class="m dim2">${i + 1}</td>
    <td><a href="model-${r.model}.html" style="font-weight:600">${esc(r.label)}</a></td>
    <td><span class="badge">${r.tier}</span></td>
    <td class="m amber" style="font-weight:700">${f2(r.weighted)}</td>
    <td class="m">${pct(r.exec)}</td>
    <td class="m dim">${f2((r.signals.A1 + r.signals.A2 + r.signals.A3 + r.signals.A4) / 4)}</td>
    <td class="m dim">${f2((r.signals.E1 + r.signals.E2 + r.signals.E3) / 3)}</td>
    <td class="m dim">${f2((r.signals.T1 + r.signals.T2 + r.signals.T3) / 3)}</td>
    <td class="m">${r.pass}/${r.n}</td></tr>`).join('')}
  </tbody></table></div>
</section>

<section>
  <div class="sec-head"><h2>失败模式</h2><span class="note">这一类题最容易死在哪</span></div>
  ${failList.length
    ? `<div class="issues">${failList.map(([f, n]) => `<div class="issue"><span class="t">✗ ${esc(f)}</span><span class="d">${n} 条</span></div>`).join('')}</div>`
    : `<div class="issues"><div class="issue"><span class="t ok">✓</span><span class="d">本场景暂无失败记录。</span></div></div>`}
  <p class="sub" style="margin-top:10px">失败模式比名次更有用：它告诉你这类题该避免什么，也告诉你指标是不是在真的抓问题。</p>
</section>
</div>`,
  });
}

/* =====================================================================
   MODEL PAGE
   ===================================================================== */
function modelPage(m) {
  const rs = RUNS.filter((r) => r.model.id === m.id);
  const perScen = SCEN.map((s) => {
    const rr = rs.filter((r) => r.scenario.id === s.id);
    const ok = rr.filter((r) => r.metrics.aesthetic > 1);
    return { s, w: rr.reduce((a, r) => a + r.metrics.weighted_score, 0) / rr.length, a: ok.length ? ok.reduce((a, r) => a + r.metrics.aesthetic, 0) / ok.length : 0, exec: rr.filter((r) => r.failure !== 'render_failed').length / rr.length, pass: rr.filter((r) => r.pass).length, n: rr.length };
  });
  const valid = perScen.filter((x) => x.w > 1.2);
  const best = [...valid].sort((a, b) => b.w - a.w)[0] || perScen[0];
  const worst = [...valid].sort((a, b) => a.w - b.w)[0] || perScen[0];
  const brokenScen = perScen.filter((x) => x.w <= 1.2).map((x) => x.s.short);
  const HOT = SCEN.slice(0, 6);
  const hotRuns = rs.filter((r) => HOT.some((s) => s.id === r.scenario.id));
  const hotW = hotRuns.reduce((a, r) => a + r.metrics.weighted_score, 0) / hotRuns.length;
  const allW = rs.reduce((a, r) => a + r.metrics.weighted_score, 0) / rs.length;
  const hotPass = hotRuns.filter((r) => r.pass).length / hotRuns.length;
  const allPass = rs.filter((r) => r.pass).length / rs.length;
  const fails = rs.filter((r) => r.failure).map((r) => [r.scenario.name, r.stack.short, r.failure]);
  const sigKeys = Object.keys(SC.signals);
  const sigAvgs = sigKeys.map((k) => [k, SC.signals[k].name, rs.filter((r) => r.metrics.exec_ok).reduce((a, r) => a + r.metrics.signals[k], 0) / Math.max(1, rs.filter((r) => r.metrics.exec_ok).length)]);
  const ci = AES.get(m.id);
  const wall = [...rs].sort((a, b) => a.scenario.heatRank - b.scenario.heatRank || a.stack.id.localeCompare(b.stack.id));
  return page({
    title: m.label, path: 'index.html', desc: `${m.label}：12 场景表现、信号分项、成本与失败清单。`,
    body: `<div class="wrap">
${crumb([['排行榜', 'index.html'], ['模型', 'index.html'], [m.label, null]])}
<div class="sc-head">
  <div class="eyebrow">${esc(m.vendor)} · ${m.tier} · ${m.route === 'builtin' ? '火山内置' : 'OpenRouter'}</div>
  <h1>${esc(m.label)}</h1>
  <p class="lede" style="margin-top:12px">最强场景：<b style="color:var(--mint)">${esc(best.s.name)} ${f2(best.w)}</b>　最弱场景：<b style="color:var(--coral)">${esc(worst.s.name)} ${f2(worst.w)}</b>　审美 ${f2(m.aesthetic)} ±${f2(ci.half)}（n=${rs.filter((r) => r.metrics.aesthetic > 1).length}）</p>
  ${brokenScen.length ? `<p class="small" style="margin-top:6px">整场未出片：${esc(brokenScen.join(' · '))}</p>` : ''}
  <div class="sc-meta">
    <span class="stat"><b>${pct(m.pass_rate)}</b> 合格率</span>
    <span class="stat"><b>${pct(m.exec_rate)}</b> exec</span>
    <span class="stat"><b>${usd(m.cost_per_pass)}</b> $/合格片</span>
    <span class="stat"><b>${m.latency_s}s</b> 单条耗时</span>
    <span class="stat"><b>${f2(m.iterations)}</b> 迭代次数</span>
  </div>
</div>

<section style="padding-top:22px">
  <div class="kpis">
    <div class="kpi"><div class="n amber num">${f2(hotW)}</div><div class="l">热门 6 场景加权均分 · 合格率 ${pct(hotPass)}</div></div>
    <div class="kpi"><div class="n num">${f2(allW)}</div><div class="l">全 12 场景加权均分 · 合格率 ${pct(allPass)}</div></div>
    <div class="kpi"><div class="n ${hotW - allW >= 0 ? 'mint' : 'coral'} num">${hotW - allW >= 0 ? '+' : ''}${f2(hotW - allW)}</div><div class="l">热门 vs 全场景（>0 说明热门场景更擅长）</div></div>
    <div class="kpi"><div class="n num">${pct(m.exec_rate)}</div><div class="l">exec（全场景）</div></div>
  </div>
</section>

<section>
  <div class="sec-head"><h2>12 个场景：偏科在哪</h2><span class="note">按外部热度排序 · 数值为本模型在该场景的加权均分</span></div>
  <div class="barlist">${SCEN.map((s) => { const row = perScen.find((x) => x.s.id === s.id); return `<a class="barrow" href="scenario-${s.id}.html"><span class="bl"><em>${s.heatRank}</em><span>${esc(s.short)}</span><span class="bt">${s.duration}s</span></span><span class="bb"><i style="width:${(row.w / 5) * 100}%"></i></span><span class="bv">${f2(row.w)}</span><span class="bp ${row.pass === row.n ? 'ok' : 'no'}">${row.pass}/${row.n}</span></a>`; }).join('')}</div>
</section>

<section>
  <div class="sec-head"><h2>10 个信号分项</h2><span class="note">1–5 · 仅统计执行成功的片子 · 全部场景均值</span></div>
  <div class="siggrid">${sigAvgs.map(([k, name, v]) => `<div class="sigbox"><span class="sk">${k}</span><span class="sn">${esc(name)}</span><span class="sb"><i style="width:${(v / 5) * 100}%"></i></span><span class="sv">${f2(v)}</span></div>`).join('')}</div>
</section>

<section>
  <div class="sec-head"><h2>成本与效率</h2><span class="note">按实测 token 与官方价目</span></div>
  <div class="kpis">
    <div class="kpi"><div class="n num">${usd(m.cost_per_run)}</div><div class="l">$/条</div></div>
    <div class="kpi"><div class="n amber num">${usd(m.cost_per_pass)}</div><div class="l">$/合格片（推荐对比口径）</div></div>
    <div class="kpi"><div class="n num">${m.latency_s}s</div><div class="l">单条耗时</div></div>
    <div class="kpi"><div class="n num">${f2(m.iterations)}</div><div class="l">迭代次数（几次才出片）</div></div>
  </div>
</section>

<section>
  <div class="sec-head"><h2>失败清单</h2><span class="note">${fails.length} 条</span></div>
  ${fails.length ? `<div class="tblwrap"><table class="data"><thead><tr><th>场景</th><th>栈</th><th>失败原因</th></tr></thead><tbody>${fails.map(([a, b, c]) => `<tr><td>${esc(a)}</td><td class="m">${b}</td><td><span class="badge warn">${esc(c)}</span></td></tr>`).join('')}</tbody></table></div>` : `<div class="issues"><div class="issue"><span class="t ok">✓</span><span class="d">本模型在 MOCK 数据中没有失败记录。</span></div></div>`}
</section>

<section>
  <div class="sec-head"><h2>它的片子</h2><span class="note">${rs.length} 条 · 按场景热度排序 · 点任意一张看证据</span></div>
  <div class="watchgrid">${wall.map((r) => `<a class="wvideo${r.failure ? ' bad' : ''}" href="run-${r.run_id}.html"><div class="frame"><img src="assets/stills/${r.run_id}.jpg" alt=""/><div class="play"><span>▶</span></div><div class="fbar"><span class="fleft">${esc(r.scenario.short)}</span><span class="fright">${r.stack.short} · ${r.scenario.duration}s</span></div></div><div class="ref"><span class="ref-tag">参考</span><span class="num">加权 ${f2(r.metrics.weighted_score)}</span><span class="${r.failure ? 'bad' : 'ok'}">${r.failure ? '✗ ' + r.failure : '合格'}</span></div></a>`).join('')}</div>
</section>
</div>`,
  });
}

/* =====================================================================
   RUN PAGE
   ===================================================================== */
function videoSrc(v) {
  if (v.provider === 'bilibili') return `https://player.bilibili.com/player.html?bvid=${v.id}&page=${v.page || 1}&autoplay=0&danmaku=0&high_quality=1`;
  if (v.provider === 'youtube') return `https://www.youtube-nocookie.com/embed/${v.id}?rel=0&modestbranding=1`;
  return v.src || '';
}
function runPage(r) {
  const m = r.model, sc = r.scenario, met = r.metrics;
  const issues = [];
  if (!met.exec_ok) issues.push(['层 A', '渲染未产出 MP4（依赖 / 运行时 / 超时）']);
  if (met.static_second_ratio > 0.25) issues.push(['层 B', `静止秒比 ${pct(met.static_second_ratio)} 超过 25% 红线`]);
  if (met.dead_frame_rate > 0) issues.push(['层 B', `死帧率 ${f2(met.dead_frame_rate)}%`]);
  if (met.ocr_coverage < 0.95) issues.push(['层 B', `字幕 OCR 覆盖率 ${pct(met.ocr_coverage)}`]);
  if (met.weighted_score < 3.0) issues.push(['层 C', `场景加权分 ${f2(met.weighted_score)} 低于合格线 3.0`]);
  if (!met.compliant) issues.push(['层 D', '触碰合规红线']);
  const hasContact = existsSync(join(HERE, 'assets/contact', `${r.run_id}.jpg`));
  const verdict = !met.exec_ok
    ? `<span class="badge warn">RENDER FAILED</span><span class="v">这条没能产出成片：${esc(r.failure || 'exec_failed')}，不进审美比较。</span>`
    : !met.compliant
      ? `<span class="badge warn">合规违规</span><span class="v">成片能跑，但触碰了 ${esc(sc.name)} 的合规红线，判不合格。</span>`
      : `<span class="badge ${met.weighted_score >= 3 ? 'ok' : 'warn'}">${met.weighted_score >= 3 ? '合格片' : '审美不达标'}</span><span class="v">加权 ${f2(met.weighted_score)} · 审美 ${f2(met.aesthetic)} · 静止秒 ${pct(met.static_second_ratio)} · 第 ${met.iterations_to_first_render} 次迭代出片 · ${usd(r.cost_usd)}</span>`;
  return page({
    title: `${m.label} · ${sc.name}`, path: 'index.html', desc: `${m.label} 在 ${sc.name} 上的证据页：成片、抽帧、崩点与成本。`,
    body: `<div class="wrap">
${crumb([['排行榜', 'index.html'], ['场景', 'scenario-' + sc.id + '.html'], [sc.name, null], ['run', null]])}
<div class="runhead">
  <h1>${esc(m.label)} <span style="color:var(--dim2);font-weight:400">/</span> ${esc(sc.name)} <span style="color:var(--dim2);font-weight:400">/</span> ${r.stack.name}</h1>
  <div class="rid">${esc(r.run_id)} · ${esc(r.task)} · <a href="model-${m.id}.html" style="color:var(--amber)">模型页 →</a> <a href="scenario-${sc.id}.html" style="color:var(--amber)">场景页 →</a></div>
  <div class="verdict">${verdict}</div>
  <div class="kpis" style="margin-top:14px">
    <div class="kpi"><div class="n amber num">${f2(met.weighted_score)}</div><div class="l">场景加权分（0–5）</div></div>
    <div class="kpi"><div class="n num">${f2(met.aesthetic)}</div><div class="l">审美 / 5</div></div>
    <div class="kpi"><div class="n ${met.static_second_ratio > 0.25 ? 'coral' : 'num'} num">${pct(met.static_second_ratio)}</div><div class="l">静止秒 ↓（红线 25%）</div></div>
    <div class="kpi"><div class="n num">${usd(r.cost_usd)}</div><div class="l">成本 · ${met.iterations_to_first_render} 轮 · ${met.latency_s ?? '—'}s</div></div>
  </div>
  <div class="metastrip">
    <div class="m"><div class="k">exec</div><div class="v" style="color:${met.exec_ok ? 'var(--mint)' : 'var(--coral)'}">${met.exec_ok ? '通过' : '失败'}</div></div>
    <div class="m"><div class="k">运动 ↑</div><div class="v">${f2(met.motion_density)}</div></div>
    <div class="m"><div class="k">死帧 ↓</div><div class="v">${f2(met.dead_frame_rate)}%</div></div>
    <div class="m"><div class="k">OCR ↑</div><div class="v">${pct(met.ocr_coverage)}</div></div>
    <div class="m"><div class="k">合规</div><div class="v" style="color:${met.compliant ? 'var(--mint)' : 'var(--coral)'}">${met.compliant ? 'yes' : 'no'}</div></div>
    <div class="m"><div class="k">时长</div><div class="v">${met.duration_s}s / ${sc.duration}s</div></div>
  </div>
</div>

<section style="padding-top:26px">
  <div class="sec-head"><h2>成片</h2><span class="note">${r.video ? 'B站 / YouTube 嵌入（懒加载）' : 'MOCK 单帧 · 真实跑批后此处懒加载 B站 / YouTube 播放器'}</span></div>
  ${r.video
    ? `<iframe src="${videoSrc(r.video)}" loading="lazy" allowfullscreen style="width:100%;max-width:960px;aspect-ratio:16/9;border:1px solid var(--rule);border-radius:10px;background:#000"></iframe>`
    : `<img class="media" style="max-width:960px" src="assets/stills/${r.run_id}.jpg" alt="MOCK 单帧"/>`}
</section>

<section>
  <div class="sec-head"><h2>抽帧</h2><span class="note">5 帧条 · 10 / 30 / 50 / 70 / 90%${hasContact ? ' · 下方 12 帧 contact sheet' : ''}</span></div>
  <img class="media" src="assets/strips/${r.run_id}.jpg" alt="5 帧条"/>
  ${hasContact ? `<img class="media" style="margin-top:14px" src="assets/contact/${r.run_id}.jpg" alt="12 帧 contact sheet"/><p class="sub" style="margin-top:8px">12 帧 contact sheet：每帧烧印时间码，异常帧红描边（静止段 / 死帧 / 字幕不可读）。</p>` : ''}
</section>

<section>
  <div class="sec-head"><h2>崩在哪</h2><span class="note">按四层归因</span></div>
  ${issues.length
    ? `<div class="issues">${issues.map(([l, d]) => `<div class="issue"><span class="t">${l}</span><span class="d">${esc(d)}</span></div>`).join('')}</div>`
    : `<div class="issues"><div class="issue"><span class="t ok">✓</span><span class="d">四层全部通过：有片子、画面在动、字幕可读、审美过线、合规无问题。</span></div></div>`}
</section>

<section>
  <div class="sec-head"><h2>证据文件</h2><span class="note">真实跑批后每一项都是可下载的实体文件</span></div>
  <details class="drawer" open><summary>展开全部证据（5 项）</summary>
  <div class="evbody">${[['video.mp4', 'B站 / YouTube 嵌入或本地文件；run.json → video{provider,id}'], ['source/', '模型写出的工程与一条命令重建说明'], ['render.log', '渲染器 stdout / stderr 全文'], ['score.json', '层 A/B/C/D 原始指标与 10 信号'], ['run.json', 'prompt / 参数 / token / provider / 成本']].map(([f, d]) => `<div class="evidence"><div class="fn">${f}</div><div class="ds">${esc(d)}</div></div>`).join('')}</div></details>
</section>
</div>`,
  });
}

/* =====================================================================
   SCENARIOS INDEX
   ===================================================================== */
const scenIndexBody = `<div class="wrap">
<div class="page-head">
  <div class="eyebrow">Scenarios · 12 类</div>
  <h1>12 个场景</h1>
  <p class="lede">按<b style="color:var(--paper)">外部热度</b>排序，不是按我们打分。每个场景独立成榜：45 秒广告看张力，150 秒科普看表现力——权重不同，分数不可跨场景比较。</p>
  <div class="meta"><span class="stat"><b>${TOTAL}</b> 条片子</span><span class="stat"><b>60</b> 道题（每场景 5 题）</span><span class="stat"><b>45 / 60 / 90 / 120 / 150s</b> 五种时长</span></div>
</div>
<section>
  <div class="scgrid">${SCEN.map((s) => {
    const top = (SRANK.get(s.id) || { rows: [] }).rows.slice(0, 3);
    return `<a class="sccard" href="scenario-${s.id}.html"><img src="assets/covers/${s.id}.jpg" alt="" decoding="sync"/>
  <div class="b"><div class="t"><span class="d">热度 #${s.heatRank} · ${s.duration}s · ${s.heat.score}</span><span class="go">看全部 →</span></div>
  <div class="top">${top.map((t, i) => `<span class="chip">#${i + 1} ${esc(t.label)} <span class="num">${f2(t.weighted)}</span></span>`).join('')}</div>
  </div></a>`; }).join('')}</div>
</section>
</div>`;

/* =====================================================================
   GUIDE — 做一条 Code2Video
   ===================================================================== */
const GUIDE_TOC = [
  ['idea', '00', '先想清楚'], ['topic', '01', '选题'], ['beat', '02', '六段 beat'], ['visual', '03', '视觉语法'],
  ['code', '04', '写代码'], ['check', '05', '自检 10 条'], ['publish', '06', '发布'], ['pitfall', '07', '常见翻车'], ['next', '08', '下一步'],
];

const GUIDE_SYSTEM = `你是一名视频工程师。你只能通过写代码来产出视频：不得调用任何视频生成模型、
不得下载现成素材、不得使用剪辑软件。所有画面必须由你的代码逐帧渲染出来。

【交付契约】全部满足才算成功：
1. 在当前工作目录产出完整、可从零重建的源工程；
2. 用工程自带的渲染命令，产出一条 MP4；
3. 写 script.md：六段叙事弧（钩子/锚点/机制/转折/落点/引用）逐段文案与时间点；
4. 写 README.md：把"一条命令重建"的命令原样写进去。

【硬指标】
- 1920x1080，30fps，时长 {{duration_s}} 秒 ±3 秒
- 画面必须持续运动：不允许出现连续超过 1.5 秒的静止画面
- 无旁白；中英双语字幕，且字幕必须由代码渲染进画面本身
- 深色底（近似 #0A0A1E），主色不超过 3 种

【工作方式】
- 每写完一版必须自己渲染一次，并检查：是否黑屏/纯色、是否超时、是否掉帧
- 最多迭代 5 轮；超过就交付当前最好版本，并在 README 里说明缺什么
- 结束时输出一行 JSON：
  {"rendered":true,"mp4":"<相对路径>","duration":<秒>,"iterations":<n>,"notes":"<一句话>"}`;

const GUIDE_TASK = `【主题】{{topic}}
【必须讲清（少一个即扣分）】
{{must_cover}}   # 3–5 条
【目标】{{duration_s}} 秒（±3s），1920x1080，30fps，无旁白，中英双语字幕
【风格档位】vibe-knowledge
【观感参考（只给一句话气质描述，不给参考视频，避免模仿）】
{{ref_desc}}
【渲染栈】{{stack_name}}（脚手架已在工作目录中初始化，不要更换技术栈）

请开始：先写 3–6 句的分镜计划，然后写代码，然后渲染、自检、交付。`;

const guideBody = `<div class="wrap">
<div class="page-head">
  <div class="eyebrow">Guide · 从 0 到 1</div>
  <h1>做一条 <em style="font-style:normal;color:var(--amber)">Code2Video</em></h1>
  <p class="lede">不是「让 AI 生成视频」，而是<b style="color:var(--paper)">让模型写代码，把知识画出来</b>。一条合格的片子 = 一个反直觉的题 + 六段 beat + 一个可渲染工程 + 一条 MP4 + 一份可复现的证据。下面是完整的做法。</p>
  <div class="meta"><span class="stat">读完约 12 分钟</span><span class="stat">含 beat 表 / 提示词 / 自检清单</span><span class="stat">对应本站评测口径</span></div>
</div>
<div class="guide-layout">
  <aside class="toc"><div class="tk">目录</div>${GUIDE_TOC.map(([id, n, t]) => `<a href="#${id}"><em>${n}</em>${esc(t)}</a>`).join('')}</aside>
  <main>
    <section class="gsec" id="idea">
      <div class="gh"><span class="n">00</span><h2>先想清楚：一条片子只讲一件事</h2></div>
      <p>一条 150 秒的片子，观众能带走的只有一句话。先把这句话写下来，再想画面。三条铁律：</p>
      <ul>
        <li><b>一条片子只讲一件事。</b> 如果选题需要两个「啊哈」，拆成两条。</li>
        <li><b>先写「看得见的过程」，再写文案。</b> 画不出来的东西，不要写进脚本。</li>
        <li><b>字幕是内容，不是画面。</b> 如果画面只有文字在动，它其实是 PPT。</li>
      </ul>
      <div class="callout"><b>写下来。</b> 把「观众看完能复述的一句话」写进 script.md 的第一行。后面每个 beat 都只服务这一句。</div>
    </section>

    <section class="gsec" id="topic">
      <div class="gh"><span class="n">01</span><h2>选题：反直觉 + 有过程</h2></div>
      <p>不是所有知识都适合做成动画。用四个问题筛：</p>
      <div class="checklist">
        <div class="ci"><span class="box"></span><span class="what">能不能用一个<b>反常识的问题</b>开头？<small>「为什么越努力，结果越差？」「一个每天都在用、却从没想明白的东西」</small></span><span class="how">钩子</span></div>
        <div class="ci"><span class="box"></span><span class="what">有没有一个<b>可以画出来的过程</b>？<small>变化、流动、拆解、生成、对比——而不是只有结论</small></span><span class="how">机制</span></div>
        <div class="ci"><span class="box"></span><span class="what">有没有一个<b>「啊哈」时刻</b>？<small>观众会在哪一秒「哦——原来是这样」</small></span><span class="how">转折</span></div>
        <div class="ci"><span class="box"></span><span class="what">看完能<b>一句话复述</b>吗？</span><span class="how">落点</span></div>
      </div>
      <h3>按场景的钩子写法</h3>
      <div class="tblwrap"><table class="data"><thead><tr><th>场景</th><th>钩子写法</th><th>示例题</th></tr></thead><tbody>
        <tr><td>知识科普</td><td class="w">一个每天都在用、但没想明白的东西</td><td>信息熵、傅里叶变换</td></tr>
        <tr><td>营销广告</td><td class="w">3 秒内制造一个悬念或一个具体好处</td><td>NOVA 耳机新品悬念</td></tr>
        <tr><td>金融理财</td><td class="w">一个反直觉的数字</td><td>复利：为什么 7% 能翻倍</td></tr>
        <tr><td>健康医学</td><td class="w">一个高频误区 / 一个你一直做错的动作</td><td>血压怎么量才对</td></tr>
        <tr><td>法律普法</td><td class="w">一个你以为对、其实会吃亏的常识</td><td>劳动仲裁流程</td></tr>
        <tr><td>政务科普</td><td class="w">一个真实案例 + 三步动作</td><td>反诈预警：三步识破</td></tr>
      </tbody></table></div>
      <div class="callout bad"><b>反例：</b>「XX 知识点汇总」「XX 的定义」「只有一个结论、没有变化过程」——它们做出来只会是带背景的字幕。</div>
    </section>

    <section class="gsec" id="beat">
      <div class="gh"><span class="n">02</span><h2>结构：六段 beat</h2></div>
      <p>所有时长都用同一套六段弧，只是缩放不同。<b>先定占比，再换算成秒</b>：</p>
      <div class="beatbar">
        <div class="b b1">钩子<small>6%</small></div><div class="b b2">锚点<small>16%</small></div><div class="b b3">机制<small>33%</small></div><div class="b b4">转折<small>17%</small></div><div class="b b5">落点<small>16%</small></div><div class="b b6">引用<small>12%</small></div>
      </div>
      <div class="beat-note"><span>0%</span><span>12%</span><span>28%</span><span>61%</span><span>78%</span><span>100%</span></div>
      <div class="tblwrap"><table class="data"><thead><tr><th>段落</th><th>占比</th><th>任务</th><th>画面要发生什么</th><th>150s 版</th><th>45s 广告变体</th></tr></thead><tbody>
        <tr><td>钩子</td><td class="m">0–6%</td><td>让人停下</td><td class="w">一个反常识问题 / 空白 / 数字冲击</td><td class="m">0:00–0:09</td><td class="m">0:00–0:03 悬念</td></tr>
        <tr><td>锚点</td><td class="m">6–22%</td><td>建立可信</td><td class="w">真实文献 / 历史 / 日常场景</td><td class="m">0:09–0:33</td><td class="m">0:03–0:10 用户场景</td></tr>
        <tr><td>机制</td><td class="m">22–55%</td><td>讲清原理</td><td class="w">核心动画：拆解、生长、流动</td><td class="m">0:33–1:22</td><td class="m">0:10–0:25 卖点 1–3</td></tr>
        <tr><td>转折</td><td class="m">55–72%</td><td>制造意外</td><td class="w">对比、反转、「但是」</td><td class="m">1:22–1:48</td><td class="m">0:25–0:32 对比数据</td></tr>
        <tr><td>落点</td><td class="m">72–88%</td><td>回到现实</td><td class="w">应用 / 案例 / 数字</td><td class="m">1:48–2:12</td><td class="m">0:32–0:40 情感落点</td></tr>
        <tr><td>引用</td><td class="m">88–100%</td><td>收尾</td><td class="w">来源、延伸、署名</td><td class="m">2:12–2:30</td><td class="m">0:40–0:45 CTA</td></tr>
      </tbody></table></div>
      <p class="small">换算公式：每段起止 = 时长 × 占比。150s 的机制段是 33% ≈ 50 秒，45s 的机制段是 33% ≈ 15 秒——<b>占比不变，长度变</b>。</p>
    </section>

    <section class="gsec" id="visual">
      <div class="gh"><span class="n">03</span><h2>视觉语法：五区、三色、字号、运动</h2></div>
      <h3>五区布局（1920×1080 示例）</h3>
      <ul>
        <li><b>安全区</b>：四边留 ≥ 5% 边距，重要信息不贴边。</li>
        <li><b>顶标签</b>：章节名 / 进度 / 时间码，建立「这是一条片子」的秩序感。</li>
        <li><b>中央演示区</b>：全片的主角，放机制动画与图形。</li>
        <li><b>注释带</b>：短句解释当前画面，别让观众猜。</li>
        <li><b>双语字幕带</b>：中文 + 英文，由代码渲染进画面，不用后期叠。</li>
      </ul>
      <h3>三色与字号</h3>
      <ul>
        <li>底色 + 文字 + <b>一个</b>强调色；色相 ≤ 3–5，别让观众分心。</li>
        <li>标题 72–120px、副标题 40–52px、正文/注释 30–36px、字幕 36–44px；<b>最小字号 ≥ 屏高 2.5%</b>（1080p 约 27px）。</li>
        <li>字体族 ≤ 2；中文字体必须随工程打包，不依赖在线字体。</li>
      </ul>
      <h3>运动</h3>
      <ul>
        <li><b>不允许连续超过 1.5 秒静止</b>；逐秒运动均值目标约 3.97（爆款数据）。</li>
        <li>元素要「生长 / 流动 / 变形」，不是闪烁；每一下都要有理由。</li>
        <li>转场：硬切、擦除、推拉、叠化；常规 3–8 次/分钟，45 秒广告可到 8–20。</li>
        <li>积累-释放：<b>低 → 爬升 → 突增 → 回落</b>；钩子段密，机制段要「呼吸」。</li>
      </ul>
      <div class="callout"><b>数字是自检线，不是目标。</b> 为了凑「运动密度」而抖画面，比静止更难看。先讲清楚，再谈动。</div>
    </section>

    <section class="gsec" id="code">
      <div class="gh"><span class="n">04</span><h2>写代码：三套栈 + 提示词</h2></div>
      <p>先选栈，再把提示词喂给 Agent。三套栈的分工（详见 <a href="tools.html" style="color:var(--amber)">工具页</a>）：</p>
      <div class="tblwrap"><table class="data"><thead><tr><th>栈</th><th>语言</th><th>适合</th><th>许可</th></tr></thead><tbody>
        <tr><td><b>S1 HyperFrames</b></td><td>HTML / CSS / JS + GSAP</td><td class="w">最快出片、单文件、LLM 最熟；本站主栈</td><td>Apache-2.0</td></tr>
        <tr><td><b>S2 Remotion</b></td><td>React / TypeScript</td><td class="w">组件复用、官方 8 个 Agent Skill；本站副栈</td><td>个人 / ≤3 人免费</td></tr>
        <tr><td><b>S3 Manim</b></td><td>Python</td><td class="w">数学公式、学术复现；本站仅 A / G 两类</td><td>MIT</td></tr>
      </tbody></table></div>
      <h3>系统提示（所有模型完全一致）</h3>
      ${codeBlock('system prompt · raw 组', GUIDE_SYSTEM)}
      <h3>任务提示（每题、每栈逐字相同）</h3>
      ${codeBlock('task prompt', GUIDE_TASK)}
      <div class="callout"><b>三条工程约束别漏：</b>① 固定 30fps；② 渲染必须确定性（固定随机种子，不读系统时间）；③ 中文用本地字体。这三条是后面所有自检的前提。</div>
    </section>

    <section class="gsec" id="check">
      <div class="gh"><span class="n">05</span><h2>自检 10 条（发布前逐条过）</h2></div>
      <p>本站的 10 个信号不是玄学：每一条都有可观察的测法。你可以用同样的方法自查。</p>
      <div class="checklist">
        <div class="ci"><span class="box"></span><span class="what">能出片：有 MP4，且可播放<small>跑不通就没有片子，不进审美比较</small></span><span class="how">ffprobe</span></div>
        <div class="ci"><span class="box"></span><span class="what">规格：1920×1080 · 30fps · 时长 ±3s</span><span class="how">ffprobe</span></div>
        <div class="ci"><span class="box"></span><span class="what">可重建：README 一条命令在干净目录能重跑</span><span class="how">重建测试</span></div>
        <div class="ci"><span class="box"></span><span class="what">静止秒 &lt; 25% · 无死帧<small>逐秒帧差；黑屏/纯色帧直接判死</small></span><span class="how">逐秒帧差</span></div>
        <div class="ci"><span class="box"></span><span class="what">字幕可读：OCR 覆盖 ≥ 95% · 对比 ≥ 4.5:1 · 最小字号 ≥ 屏高 3%<small>多尺度 OCR；超大字与竖排要单独处理</small></span><span class="how">OCR + 对比度</span></div>
        <div class="ci"><span class="box"></span><span class="what">不是 PPT：文字像素占比 &lt; 70%<small>纯文字片 = 用字幕当画面</small></span><span class="how">像素统计</span></div>
        <div class="ci"><span class="box"></span><span class="what">每个 beat 有对应的视觉主体<small>该段文案在讲什么，画面就要出现什么</small></span><span class="how">抽帧人工看</span></div>
        <div class="ci"><span class="box"></span><span class="what">配色与排印：色相 ≤ 3–5 · 字体族 ≤ 2 · 层级 3–4<small>字重与大小建立层级，不是靠缩到 10px</small></span><span class="how">设计自查</span></div>
        <div class="ci"><span class="box"></span><span class="what">构图：视觉重心、留白 20–40%、元素对齐</span><span class="how">看 5 帧条</span></div>
        <div class="ci"><span class="box"></span><span class="what">合规：金融不承诺收益 · 健康不诊断 · 法律不替代律师 · 政务不错政策</span><span class="how">逐句核对</span></div>
      </div>
      <p class="small">对应本站信号：美观 A1–A4、表现力 E1–E3、张力 T1–T3，权重按场景不同（见 <a href="method.html" style="color:var(--amber)">方法页</a>）。</p>
    </section>

    <section class="gsec" id="publish">
      <div class="gh"><span class="n">06</span><h2>发布：标题、封面、引用</h2></div>
      <ul>
        <li><b>标题公式</b>：反直觉问题 + 具体承诺。少用「一个视频看懂…」，多用「为什么…」。</li>
        <li><b>封面</b>：抽 3 秒 / 30 秒 / 60 秒三帧，选信息量最大的一帧；加一行 6–10 字的标题。</li>
        <li><b>来源</b>：结尾列出引用；虚构数据必须在画面与简介里同时标注「虚构示例」。</li>
        <li><b>平台</b>：B站/YouTube 适合 16:9 长片；抖音/小红书竖屏或横屏（小红书把横屏播放列为核心指标）；同一条片子至少准备一横一竖两个版本。</li>
      </ul>
    </section>

    <section class="gsec" id="pitfall">
      <div class="gh"><span class="n">07</span><h2>常见翻车</h2></div>
      <div class="pitfalls">
        <div class="pf"><span class="x">01</span><div><div class="t">只有字幕在动</div><div class="d">文字像素占比 &gt; 70%，画面其实是一页 PPT。</div><div class="fix">→ 每个 beat 至少一个图形/示意/数据图。</div></div></div>
        <div class="pf"><span class="x">02</span><div><div class="t">每段都是同一张卡片</div><div class="d">视觉语法单调，两分钟后观众会疲劳。</div><div class="fix">→ 每 2 个 beat 换一次构图（左对齐/居中/网格/水印）。</div></div></div>
        <div class="pf"><span class="x">03</span><div><div class="t">字体没打包</div><div class="d">换台机器就变豆腐块，或用在线字体加载失败。</div><div class="fix">→ 中文字体随工程打包，固定字号。</div></div></div>
        <div class="pf"><span class="x">04</span><div><div class="t">超大主标题 OCR 读不到</div><div class="d">评测里踩过的坑：单字 ~200px 时，原图尺度 OCR 会漏读，被误判成「没写字」。</div><div class="fix">→ 多尺度 OCR（1600 / 1000 / 640）；评测侧会剔除读不到的部分。</div></div></div>
        <div class="pf"><span class="x">05</span><div><div class="t">静止超过 1.5 秒</div><div class="d">观众滑走；运动包络出现长时间平线。</div><div class="fix">→ 加呼吸、连线、生长、粒子，但别无意义抖动。</div></div></div>
        <div class="pf"><span class="x">06</span><div><div class="t">真实 logo / 版权音乐</div><div class="d">合规风险，也测不出「创作」。</div><div class="fix">→ 品牌与机构全部虚构；BGM 用代码合成（76–78 BPM）。</div></div></div>
        <div class="pf"><span class="x">07</span><div><div class="t">编数据</div><div class="d">模型自己编一个数字，合规场景直接违规。</div><div class="fix">→ prompt 里给虚构但自洽的数据，并声明「虚构」。</div></div></div>
        <div class="pf"><span class="x">08</span><div><div class="t">画幅/时长搞错</div><div class="d">竖屏按横屏做，或 60 秒做成 2 分钟。</div><div class="fix">→ 发布前 ffprobe 一遍；规格写死在提示词里。</div></div></div>
      </div>
    </section>

    <section class="gsec" id="next">
      <div class="gh"><span class="n">08</span><h2>下一步</h2></div>
      <div class="steps">
        <a class="st" href="tools.html"><div class="k">01 · 选工具</div><h3>工具与方法论 →</h3><p>HyperFrames / Remotion / Manim / Agent 技能，含许可与坑。</p></a>
        <a class="st" href="scenarios.html"><div class="k">02 · 看片子</div><h3>12 个场景 →</h3><p>每个场景 26 条片子并排；先自己看，再看分数。</p></a>
        <a class="st" href="method.html"><div class="k">03 · 懂口径</div><h3>方法与打分 →</h3><p>10 个信号、场景权重、6 道证伪关卡。</p></a>
      </div>
      <p class="small" style="margin-top:14px">方法论来源：Vibe 知识大赏风格规范（8 条原片 1091 帧逆向）、Code2Video 论文（ICML 2026）、FrontierVideo 的失败分析，以及本站在 MOCK 阶段前做的四栈实测。参考链接见 <a href="tools.html" style="color:var(--amber)">工具页</a>。</p>
    </section>
  </main>
</div>
</div>`;

/* =====================================================================
   TOOLS — 开源工具与方法论
   ===================================================================== */
function toolCard(t, idx) {
  const stars = t.stars ? `★ ${nfmt(t.stars)}` : '';
  return `<div class="tool">
  <div class="tool-top"><span class="name">${esc(t.name)}</span>${stars ? `<span class="stars">${stars}</span>` : ''}<span class="lic">${esc(t.license)}</span><span class="repo">${esc(t.repo)}</span></div>
  <div class="tool-meta"><span><b>${esc(t.lang)}</b></span><span>${esc(t.role)}</span></div>
  <p class="why">${esc(t.why)}</p>
  ${t.caution ? `<div class="caution">注意：${esc(t.caution)}</div>` : ''}
  <div class="cmd"><code>${esc(t.install)}</code><button class="copy" type="button">复制</button>${t.install2 ? `<code>${esc(t.install2)}</code><button class="copy" type="button">复制</button>` : ''}</div>
  <div class="links"><a href="${esc(t.url)}" target="_blank" rel="noopener">GitHub ↗</a><a href="${esc(t.docs)}" target="_blank" rel="noopener">文档 ↗</a></div>
</div>`;
}
const toolsBody = `<div class="wrap">
<div class="page-head">
  <div class="eyebrow">Ecosystem · 工具与方法论</div>
  <h1>开源工具与方法论</h1>
  <p class="lede">Code2Video 在 2026 年爆发，靠的不是某个模型，而是<b style="color:var(--paper)">「渲染栈 + Agent 技能 + 风格规范」</b>这三样东西被开源出来。下面按用途整理，star 数为 ${esc(TOOLS.updated)} 通过 GitHub API 读取。</p>
  <div class="meta"><span class="stat">${TOOLS.groups.reduce((a, g) => a + g.tools.length, 0)} 个工具 / 技能</span><span class="stat">3 类：渲染栈 · 技能 · 基准</span><span class="stat">更新 ${esc(TOOLS.updated)}</span></div>
</div>

<section style="padding-top:10px">
  <div class="sec-head"><h2>怎么选：三个问题</h2></div>
  <div class="choose">
    <div class="row"><div class="q">想最快出片、团队小、熟 HTML/CSS？</div><div class="a">选 <b>HyperFrames</b> — 单 HTML、Apache-2.0、渲染最快；本评测 S1 主栈。</div></div>
    <div class="row"><div class="q">要 React 生态、官方 Agent Skill、组件复用？</div><div class="a">选 <b>Remotion</b> — 生态最大、8 个官方 skill；个人与 ≤3 人团队免费。</div></div>
    <div class="row"><div class="q">数学公式 / 学术复现？</div><div class="a">选 <b>Manim</b> 或 <b>Code2Video</b> — 3Blue1Brown 同款语汇；MMMC 数据集可直接跑。</div></div>
    <div class="row"><div class="q">想直接抄 Vibe 爆款的六段结构？</div><div class="a">看 <b>vibe-knowledge-video</b>（无旁白风格规范）或 <b>knowledge-video</b>（HyperFrames 技能）。</div></div>
    <div class="row"><div class="q">要旁白 + 多风格 + 1080p60？</div><div class="a">看 <b>vibe-knowledge</b>（Claude Code 技能，44 套风格）。</div></div>
  </div>
</section>

${TOOLS.groups.map((g) => `<section class="toolgroup" id="${g.id}">
  <div class="tg-head"><h2>${esc(g.title)}</h2><span class="count">${g.tools.length} 个</span></div>
  <p class="sub">${esc(g.desc)}</p>
  ${g.tools.map(toolCard).join('')}
</section>`).join('')}

<section>
  <div class="sec-head"><h2>许可与坑（先看这段）</h2></div>
  <div class="callout bad"><b>Remotion 不是 MIT。</b> 主包是双轨许可：个人与 ≤3 人公司免费；4+ 公司需 Company License（Creators $25/席/月，或 Automators $0.01/渲染、$100/月起）。子包写 MIT，不代表整条链路 MIT。</div>
  <div class="callout"><b>HyperFrames 仍是 0.x。</b> 迭代很快（2026-12 已到 0.10.x），接口可能变；需要 Node.js 22.19+ 与 FFmpeg。GSAP 免费但非 OSI 开源。</div>
  <div class="callout"><b>两个不存在的包。</b> <code>@remotion/elements</code> 与 <code>@remotion/shader</code> 从未发布；要 GLSL 只能走 <code>@remotion/three</code> 的 ShaderMaterial 或 Skia 的 RuntimeEffect。（来源：四栈实测）</div>
  <div class="callout"><b>Motion Canvas 没有 CLI 渲染。</b> v3 只能点编辑器里的 RENDER，不适合当自动评测的主栈。</div>
  <div class="callout ok"><b>方法论不是玄学。</b> 六段 beat、五区布局、运动密度 3.97、静止秒 &lt;25%、BGM 76–78 BPM 这些数字，来自对 8 条抖音原片 1091 帧的逐秒逆向；本站把同一套口径做成了 10 个可观察信号。</div>
</section>

<section>
  <div class="sec-head"><h2>继续读</h2></div>
  <div class="cols3">
    <div class="col"><div class="k">教程</div><h3>做一条 Code2Video</h3><p>从选题、六段 beat、视觉语法到自检清单与常见翻车。<a href="guide.html">开始 →</a></p></div>
    <div class="col"><div class="k">口径</div><h3>方法与打分</h3><p>四类评审者、10 个信号与 1/3/5 锚点、场景权重、6 道证伪关卡。<a href="method.html">查看 →</a></p></div>
    <div class="col"><div class="k">来源</div><h3>参考链接</h3><p><a href="https://github.com/showlab/Code2Video" target="_blank" rel="noopener">Code2Video</a> · <a href="https://github.com/heygen-com/hyperframes" target="_blank" rel="noopener">HyperFrames</a> · <a href="https://www.remotion.dev/docs/agents/skills" target="_blank" rel="noopener">Remotion Skills</a> · <a href="https://github.com/xiazhuo123456789/vibe-knowledge-video" target="_blank" rel="noopener">vibe-knowledge-video</a> · <a href="https://cloud.tencent.com.cn/developer/article/2765339" target="_blank" rel="noopener">四栈实测</a></p></div>
  </div>
</section>
</div>`;

/* =====================================================================
   METHOD
   ===================================================================== */
const methodBody = `<div class="wrap">
<div class="page-head">
  <div class="eyebrow">Method & Rubric</div>
  <h1>方法与口径</h1>
  <p class="lede">四层指标、10 个可观察信号、场景权重、6 道证伪关卡、保真度探针，以及现在还做不到的部分——全在这一页。</p>
  <div class="meta"><span class="stat">先看层 A，再看层 C</span><span class="stat">权重按场景不同</span><span class="stat">不做跨场景总榜</span></div>
</div>

<div class="mblock">
  <h2>01 · 谁打分</h2>
  <div class="tblwrap"><table class="data"><thead><tr><th>评审者</th><th>是谁</th><th>成本</th><th>只允许</th><th>不许</th></tr></thead><tbody>
    <tr><td><b>R0 确定性</b></td><td>ffmpeg / Pillow / OCR 脚本</td><td class="m" style="color:var(--mint)">$0</td><td>出<b>事实</b>：有没有片子、动不动、字幕读不读得出</td><td class="w">不给「好不好看」打分</td></tr>
    <tr><td><b>R1 参考模型</b></td><td>DOVER / Q-Align / LAION</td><td class="m">本地</td><td>出<b>参考序</b></td><td class="w">自然视频上训练，对矢量排版分布外，不能当主判</td></tr>
    <tr><td><b>R2 MLLM</b></td><td>两家族裁判</td><td class="m">$0.01–0.05/次</td><td>只判<b>两条谁更好</b>（换序两次）</td><td class="w">不判绝对分；不判时序与运镜（FrontierVideo 已证不可靠）</td></tr>
    <tr><td><b>R3 人类</b></td><td>盲投 + 专家 rubric</td><td class="m">6–8 人时</td><td><b>金标准</b></td><td class="w">不能大规模</td></tr>
  </tbody></table></div>
</div>

<div class="mblock">
  <h2>02 · 10 个可观察信号（1–5，锚点写死）</h2>
  <div class="tblwrap"><table class="data"><thead><tr><th>组</th><th>信号</th><th>测什么</th><th>1 分</th><th>5 分</th></tr></thead><tbody>
    ${[['美观', ['A1', 'A2', 'A3', 'A4']], ['表现力', ['E1', 'E2', 'E3']], ['张力', ['T1', 'T2', 'T3']]].map(([g, keys]) => keys.map((k, i) => `<tr>${i === 0 ? `<td rowspan="${keys.length}" style="font-weight:600;white-space:nowrap;color:var(--amber);vertical-align:top">${g}</td>` : ''}<td style="font-weight:600;white-space:nowrap">${k} ${esc(SC.signals[k].name)}</td><td class="w">${esc(SC.signals[k].algo)}</td><td class="w" style="color:var(--coral)">${esc(SC.anchors[k]['1'])}</td><td class="w" style="color:var(--mint)">${esc(SC.anchors[k]['5'])}</td></tr>`).join('')).join('')}
  </tbody></table></div>
</div>

<div class="mblock">
  <h2>03 · 场景权重（先验设定，非拟合）</h2>
  <p class="sub">同一个模型在 45 秒广告上强、在 150 秒科普上弱是常态。所以权重按场景重算、每个场景独立成榜。权重扰动 ±20% 后若名次翻转，就明确写「这两名不可区分」。</p>
  <div class="tblwrap"><table class="data"><thead><tr><th>场景</th><th>热度</th><th>时长</th><th>美观</th><th>表现力</th><th>张力</th><th>合规</th><th>为什么</th></tr></thead><tbody>
    ${SCEN.map((s) => { const w = s.weights; return `<tr><td style="font-weight:600;white-space:nowrap"><a href="scenario-${s.id}.html">${esc(s.name)}</a></td><td class="m" style="color:var(--amber)">#${s.heatRank}</td><td class="m">${s.duration}s</td>
      <td class="m">${w.A}%</td><td class="m">${w.E}%</td><td class="m">${w.T}%</td><td class="m" style="color:${s.regulated ? 'var(--coral)' : 'var(--dim2)'}">${w.compliance}%</td>
      <td class="w">${esc(w.why)}</td></tr>`; }).join('')}
  </tbody></table></div>
</div>

<div class="mblock">
  <h2>04 · 6 道证伪关卡</h2>
  <div class="gates">
    <div class="gate"><div class="k">① 人类金标准</div><h3>每场景 8 条盲投</h3><p>成对盲投（Bradley–Terry），作为本项目语料内的尺子；不宣称普适。</p></div>
    <div class="gate"><div class="k">② 机器 vs 人</div><h3>Kendall τ ≥ 0.5</h3><p>自动指标排序 vs 人类排序。不达标的指标从主榜移除，只在方法页当诊断值。</p></div>
    <div class="gate"><div class="k">③ 已知答案集</div><h3>20 条故意崩坏</h3><p>黑屏 / 溢出 / 静止 / 配色脏 / 字幕裁切——必须全判低分，一条误判都不许有。</p></div>
    <div class="gate"><div class="k">④ 重复性</div><h3>R0 方差 = 0</h3><p>同片跑 3 次，确定性指标必须完全一致；参考模型方差 &lt;5%。</p></div>
    <div class="gate"><div class="k">⑤ 评审者一致性</div><h3>Krippendorff α ≥ 0.667</h3><p>两名评审同一批 rubric；α 低说明锚点写得不清，要重写。</p></div>
    <div class="gate"><div class="k">⑥ 权重扰动</div><h3>±20% 不翻名次</h3><p>翻名次就明确写「这两名不可区分」；两个 MLLM 家族裁判须 Spearman ≥ 0.6。</p></div>
  </div>
</div>

<div class="mblock">
  <h2>05 · 保真度探针（本轮 5 / 6）</h2>
  <p class="sub">一个榜单说「GPT-6.3 Astra 得几分」，前提是那真的是 GPT-6.3 Astra。每轮跑批前先过六项探针（约 70 次短请求，成本可忽略）。</p>
  <div class="tblwrap"><table class="data"><thead><tr><th>#</th><th>探针</th><th>样本</th><th>测什么</th><th>本轮</th></tr></thead><tbody>
    ${[['P1', '已知答案集', 20, '模型必须稳定答对', '通过'], ['P2', 'Tokenizer 指纹', 6, '同文本 token 数偏离官方 tokenizer', '通过'], ['P3', '拒绝与边界行为', 8, '版权 / 越权 / 拒答的家族措辞', '通过'], ['P4', 'logprobs 分布', 10, '与官方基线的 JS 距离', '跳过（路由不给 logprobs）'], ['P5', '代际差', 6, '过期知识表现', '通过'], ['P6', '延迟 / 吞吐画像', 20, '首 token 延迟与 tok/s', '通过']].map((r) => `<tr><td class="m dim2">${r[0]}</td><td style="font-weight:600">${esc(r[1])}</td><td class="m">${r[2]}</td><td class="w">${esc(r[3])}</td><td class="m" style="color:${r[4] === '通过' ? 'var(--mint)' : 'var(--amber)'}">${esc(r[4])}</td></tr>`).join('')}
  </tbody></table></div>
</div>

<div class="mblock">
  <h2>06 · 诚实交代</h2>
  <div class="tblwrap"><table class="data"><thead><tr><th>缺口</th><th>现状</th><th>补法</th></tr></thead><tbody>
    <tr><td style="font-weight:600;white-space:nowrap">当前是 MOCK</td><td class="w">分数与帧条由脚本生成</td><td class="w">真实跑批后替换，页面结构不变</td></tr>
    <tr><td style="font-weight:600;white-space:nowrap">每格 n=1~2</td><td class="w">没有统计显著性</td><td class="w">P3 起每条 3 次重复，出 CI</td></tr>
    <tr><td style="font-weight:600;white-space:nowrap">美感无公认标尺</td><td class="w">设计圈本身无统一标准</td><td class="w">用本项目语料内的人类 BT 作尺子，不宣称普适</td></tr>
    <tr><td style="font-weight:600;white-space:nowrap">参考模型分布外</td><td class="w">DOVER / LAION 在照片上训的</td><td class="w">只当参考列，τ 不达标即移除</td></tr>
    <tr><td style="font-weight:600;white-space:nowrap">MLLM 时序不可靠</td><td class="w">FrontierVideo 已证</td><td class="w">不让它判时序，只信逐秒运动包络</td></tr>
    <tr><td style="font-weight:600;white-space:nowrap">视频托管</td><td class="w">B站 / YouTube，iframe 懒加载；缩略图自托管</td><td class="w">run.json → video{provider,id}</td></tr>
  </tbody></table></div>
</div>

<div class="mblock">
  <h2>07 · 复现</h2>
  ${codeBlock('commands', `# 生成（每 (模型, 场景, 栈) 一次，不重试）
node bench/runner.mjs --scenario A --stack S1 --model gpt-6.3-astra

# 打分（层 A/B/C/D 指标）
node bench/score.mjs

# 聚合 + 重建站点
node bench/aggregate.mjs && node site/build.mjs`)}
  <p class="small">当前站点为 MOCK 数据：每页顶部有黄色横幅说明。真实跑批后只替换 <code style="font-family:var(--font-mono);font-size:11.5px;color:var(--amber)">site/data/*.json</code> 与 <code style="font-family:var(--font-mono);font-size:11.5px;color:var(--amber)">assets/</code>，页面代码不变。</p>
</div>
</div>`;

/* =====================================================================
   WRITE ALL PAGES
   ===================================================================== */
writeFileSync(join(HERE, 'index.html'), page({
  title: '排行榜', path: 'index.html',
  desc: 'Code2Video 排行榜：13 个模型 × 12 个场景 × 2 套渲染栈，按热度切换场景，看加权分、$/合格片与全部成片。',
  og: 'assets/covers/A.jpg', body: boardBody,
}));
writeFileSync(join(HERE, 'scenarios.html'), page({ title: '场景', path: 'scenarios.html', desc: '12 个大众关注场景，按外部热度排序。', og: 'assets/covers/A.jpg', body: scenIndexBody }));
writeFileSync(join(HERE, 'guide.html'), page({ title: '做一条 Code2Video', path: 'guide.html', desc: '从选题到成片：六段 beat、视觉语法、提示词、自检清单与常见翻车。', body: guideBody }));
writeFileSync(join(HERE, 'tools.html'), page({ title: '工具与方法论', path: 'tools.html', desc: 'Code2Video 生态的开源渲染栈、Agent 技能与学术基准。', body: toolsBody }));
writeFileSync(join(HERE, 'method.html'), page({ title: '方法与口径', path: 'method.html', desc: '四层指标、10 个信号、场景权重、6 道证伪关卡与保真度探针。', body: methodBody }));
for (const s of SCEN) writeFileSync(join(HERE, `scenario-${s.id}.html`), scenarioPage(s));
for (const m of MODELS) writeFileSync(join(HERE, `model-${m.id}.html`), modelPage(m));
for (const r of RUNS) writeFileSync(join(HERE, `run-${r.run_id}.html`), runPage(r));
console.log(JSON.stringify({ ok: true, pages: 5 + SCEN.length + MODELS.length + RUNS.length, runs: RUNS.length }));
