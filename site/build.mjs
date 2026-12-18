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

const NAV = [['index.html', '排行榜'], ['scenarios.html', '场景'], ['guide.html', '教程'], ['tools.html', '工具'], ['submit.html', '自测'], ['method.html', '方法']];
const MORE = [['starter.html', '5 分钟 Starter'], ['prompts.html', '60 题 Prompt 套件'], ['storyboard.html', '150s 分镜示例'], ['glossary.html', '术语表'], ['estimate.html', '成本 / 时间估算'], ['faq.html', 'FAQ · 报错速查'], ['inspiration.html', '灵感墙'], ['data.html', '数据下载与引用'], ['changelog.html', '更新日志']];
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
  <div class="nav-links">${NAV.map(([h, t]) => `<a href="${h}" class="${h === path ? 'on' : ''}">${t}</a>`).join('')}<details class="nav-more"><summary>更多</summary><div class="nav-menu">${MORE.map(([h, t]) => `<a href="${h}" class="${h === path ? 'on' : ''}">${t}</a>`).join('')}</div></details></div>
</div></nav>
<div class="mockbar"><div class="wrap"><b>示例数据 · MOCK</b> 分数、帧条、失败由脚本生成，用于评审 UI 与口径，<b>不代表任何真实模型表现</b> · 真实跑批后由 <code>bench/score.mjs</code> 产出同结构数据替换</div></div>
${body}
<footer><div class="wrap">
  <div class="fl"><span>Code Video Bench</span><span>·</span><span>代码生成视频的审美评测</span><span>·</span><span>MIT</span></div>
  <div class="fl"><a href="guide.html">教程</a><a href="starter.html">Starter</a><a href="prompts.html">60 题</a><a href="storyboard.html">分镜</a><a href="submit.html">自测 / 提交</a><a href="glossary.html">术语</a><a href="faq.html">FAQ</a><a href="inspiration.html">灵感</a><a href="estimate.html">成本估算</a><a href="data.html">数据</a><a href="changelog.html">更新</a><a href="tools.html">工具</a><a href="method.html">方法</a><span>MOCK · 2026-12</span></div>
</div></footer>
<button class="totop" id="totop" aria-label="回到顶部">↑</button>
<script>
(function(){var b=document.getElementById('totop');if(!b)return;var t=function(){b.classList.toggle('show',window.scrollY>700)};window.addEventListener('scroll',t,{passive:true});t();b.addEventListener('click',function(){window.scrollTo({top:0,behavior:'smooth'})});})();
function c2vFallback(text,done){var ta=document.createElement('textarea');ta.value=text;ta.style.position='fixed';ta.style.left='-9999px';document.body.appendChild(ta);ta.select();try{document.execCommand('copy');done()}catch(e){}document.body.removeChild(ta)}window.__copy=function(text,done){var fin=false;var ok=function(){if(fin)return;fin=true;done()};var fb=function(){if(fin)return;c2vFallback(text,ok)};if(navigator.clipboard&&navigator.clipboard.writeText){var p=null;try{p=navigator.clipboard.writeText(text)}catch(e){}if(p&&p.then){p.then(ok,fb);setTimeout(fb,400)}else{fb()}}else{fb()}};document.querySelectorAll('.checklist[data-checklist]').forEach(function(list){var key=list.getAttribute('data-checklist');var boxes=list.querySelectorAll('input[type=checkbox]');var count=list.querySelector('[data-cl-count]');var bar=list.querySelector('[data-cl-bar]');var reset=list.querySelector('[data-cl-reset]');function sync(){var n=0;for(var i=0;i<boxes.length;i++){if(boxes[i].checked)n++}if(count)count.textContent=n;if(bar)bar.style.width=(boxes.length?(n/boxes.length*100):0)+'%';list.classList.toggle('all-done',n===boxes.length&&n>0)}var saved={};try{saved=JSON.parse(localStorage.getItem(key)||'{}')}catch(e){}for(var i=0;i<boxes.length;i++){if(saved[i])boxes[i].checked=true}for(var i=0;i<boxes.length;i++){(function(b){b.addEventListener('change',function(){var st={};for(var j=0;j<boxes.length;j++)st[j]=boxes[j].checked;try{localStorage.setItem(key,JSON.stringify(st))}catch(e){}sync()})})(boxes[i])}if(reset)reset.addEventListener('click',function(){for(var j=0;j<boxes.length;j++)boxes[j].checked=false;try{localStorage.removeItem(key)}catch(e){}sync()});sync()});
document.querySelectorAll('.copy').forEach(function(btn){btn.addEventListener('click',function(){var code=btn.closest('.code,.cmd').querySelector('pre,code');if(!code)return;var done=function(){btn.textContent='已复制';btn.classList.add('done');setTimeout(function(){btn.textContent='复制';btn.classList.remove('done')},1600)};window.__copy(code.innerText,done)});});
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
  <div class="routebar">
    <a href="starter.html"><span class="rk">我要做一条</span><b>5 分钟 Starter →</b><em>下载就能渲染</em></a>
    <a href="prompts.html"><span class="rk">缺个题</span><b>60 道 Prompt →</b><em>12 场景 × 5 题</em></a>
    <a href="submit.html"><span class="rk">做完了</span><b>自测 / 提交 →</b><em>R0 体检 + 上架</em></a>
    <a href="scenarios.html"><span class="rk">只想看片</span><b>12 个场景 →</b><em>每个 26 条</em></a>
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
<div class="sc-tasks"><span class="sct-k">本场景 5 道题</span>${TASKS.filter((t) => t.scenario === s.id).map((t) => `<a href="prompts.html#psc-${s.id}" title="复制 prompt">${esc(t.title)}</a>`).join('')}<a class="sct-more" href="prompts.html#psc-${s.id}">去拿 Prompt →</a></div>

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
  <div class="sec-head"><h2>复跑这条</h2><span class="note">同题、同栈、同 prompt；真实跑批后这里会是实际命令</span></div>
  ${codeBlock('复跑命令', (function(){ const t = TASKS.find(x => x.scenario === sc.id && x.title === r.task); return '# 1. 取题目 prompt（' + (t ? t.id : sc.id) + '）\n#    prompts.html#psc-' + sc.id + '\n# 2. 用 ' + r.stack.name + ' 栈，把 prompt 喂给模型\n# 3. 渲染后自测\nnode bench/selfcheck.mjs out/' + r.run_id + '.mp4 --scenario ' + sc.id; })())}
  ${codeBlock('run.json（MOCK 示例）', JSON.stringify({ run_id: r.run_id, model: m.id, stack: r.stack.id, scenario: sc.id, task: r.task, prompt_id: (TASKS.find(x => x.scenario === sc.id && x.title === r.task) || {}).id || null, video: { provider: 'bilibili', id: 'BV_MOCK' }, cost_usd: r.cost_usd, token: r.tokens || null }, null, 2))}
  <p class="small" style="margin-top:8px">真实跑批后，run.json → video{provider,id} 会接 B站 / YouTube 播放器；这里同时会给出可复制的 prompt 与命令。</p>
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

const GUIDE_STEPS = [
  { id: 'idea', n: '00', t: '先想清楚', full: '先想清楚：一条片子只讲一件事', min: '1' },
  { id: 'topic', n: '01', t: '选题', full: '选题：反直觉 + 有过程', min: '2' },
  { id: 'beat', n: '02', t: '六段 beat', full: '结构：六段 beat', min: '2' },
  { id: 'visual', n: '03', t: '视觉语法', full: '视觉语法：五区、三色、字号、运动', min: '2' },
  { id: 'code', n: '04', t: '写代码', full: '写代码：三套栈 + 提示词', min: '3' },
  { id: 'check', n: '05', t: '自检 10 条', full: '自检 10 条（发布前逐条过）', min: '1' },
  { id: 'publish', n: '06', t: '发布', full: '发布：标题、封面、引用', min: '1' },
  { id: 'pitfall', n: '07', t: '常见翻车', full: '常见翻车', min: '1' },
  { id: 'next', n: '08', t: '下一步', full: '下一步', min: '0' },
];

/* 可勾选清单：勾选状态存在 localStorage，不联网 */
function checklist(key, items, hint) {
  return `<div class="checklist interactive" data-checklist="${key}">
    <div class="cl-head"><span class="cl-count">已勾选 <b data-cl-count>0</b> / ${items.length}</span><span class="cl-bar"><i data-cl-bar></i></span>${hint ? `<span class="cl-hint">${hint}</span>` : ''}<button class="cl-reset" type="button" data-cl-reset>重置</button></div>
    ${items.map(([what, small, how]) => `<label class="ci"><input type="checkbox" aria-label="${esc(String(what).replace(/<[^>]+>/g, ''))}"/><span class="box" aria-hidden="true"></span><span class="what">${what}${small ? `<small>${small}</small>` : ''}</span><span class="how">${how || ''}</span></label>`).join('')}
  </div>`;
}
function gsecWrap(i, inner) {
  const s = GUIDE_STEPS[i];
  const prev = GUIDE_STEPS[i - 1], next = GUIDE_STEPS[i + 1];
  return `<section class="gsec" id="${s.id}">
    <div class="gh"><span class="n">${s.n}</span><div class="ght"><h2>${s.full}</h2><div class="gk">STEP ${i + 1} / ${GUIDE_STEPS.length}${s.min !== '0' ? ` · 约 ${s.min} 分钟` : ''}</div></div></div>
    ${inner}
    <nav class="gnav" aria-label="小节导航">
      ${prev ? `<a class="gprev" href="#${prev.id}">← ${prev.n} ${esc(prev.t)}</a>` : `<span class="gprev gdisabled">已是第一节</span>`}
      <a class="gup" href="#toc">↑ 目录</a>
      ${next ? `<a class="gnext" href="#${next.id}">${next.n} ${esc(next.t)} →</a>` : `<a class="gnext" href="submit.html">去自测提交 →</a>`}
    </nav>
  </section>`;
}

const TOPIC_QUESTIONS = [
  ['能不能用一个<b>反常识的问题</b>开头？', '「为什么越努力，结果越差？」「一个每天都在用、却从没想明白的东西」', '钩子'],
  ['有没有一个<b>可以画出来的过程</b>？', '变化、流动、拆解、生成、对比——而不是只有结论', '机制'],
  ['有没有一个<b>「啊哈」时刻</b>？', '观众会在哪一秒「哦——原来是这样」', '转折'],
  ['看完能<b>一句话复述</b>吗？', '写下来，放进 script.md 第一行', '落点'],
];
const CHECK_ITEMS = [
  ['能出片：有 MP4，且可播放', '跑不通就没有片子，不进审美比较', 'ffprobe'],
  ['规格：1920×1080 · 30fps · 时长 ±3s', '', 'ffprobe'],
  ['可重建：README 一条命令在干净目录能重跑', '', '重建测试'],
  ['静止秒 &lt; 25% · 无死帧', '逐秒帧差；黑屏/纯色帧直接判死', '逐秒帧差'],
  ['字幕可读：OCR 覆盖 ≥ 95% · 对比 ≥ 4.5:1 · 最小字号 ≥ 屏高 3%', '多尺度 OCR；超大字与竖排要单独处理', 'OCR + 对比度'],
  ['不是 PPT：文字像素占比 &lt; 70%', '纯文字片 = 用字幕当画面', '像素统计'],
  ['每个 beat 有对应的视觉主体', '该段文案在讲什么，画面就要出现什么', '抽帧人工看'],
  ['配色与排印：色相 ≤ 3–5 · 字体族 ≤ 2 · 层级 3–4', '字重与大小建立层级，不是靠缩到 10px', '设计自查'],
  ['构图：视觉重心、留白 20–40%、元素对齐', '', '看 5 帧条'],
  ['合规：金融不承诺收益 · 健康不诊断 · 法律不替代律师 · 政务不错政策', '', '逐句核对'],
];

const guideBody = `<div class="wrap">
<div class="readbar" id="readbar" aria-hidden="true"></div>
<div class="page-head ghead" id="top">
  <div class="ghead-main">
    <div class="eyebrow">Guide · 从 0 到 1</div>
    <h1>做一条 <em style="font-style:normal;color:var(--amber)">Code2Video</em></h1>
    <p class="lede">不是「让 AI 生成视频」，而是<b style="color:var(--paper)">让模型写代码，把知识画出来</b>。一条合格的片子 = 一个反直觉的题 + 六段 beat + 一个可渲染工程 + 一条 MP4 + 一份可复现的证据。</p>
    <div class="meta"><span class="stat">9 节 · 约 12 分钟</span><span class="stat">含 beat 表 / 提示词 / 自检清单</span><span class="stat">对应本站评测口径</span></div>
  </div>
  <aside class="gstart">
    <div class="gs-k">第一次来？按这个顺序</div>
    <a class="gs-item" href="starter.html"><span class="gs-n">1</span><span class="gs-t"><b>先跑通</b><small>5 分钟 Starter → 第一条 MP4</small></span></a>
    <a class="gs-item" href="#idea"><span class="gs-n">2</span><span class="gs-t"><b>再读方法</b><small>下面 9 节 · 约 12 分钟</small></span></a>
    <a class="gs-item" href="prompts.html"><span class="gs-n">3</span><span class="gs-t"><b>做自己的</b><small>60 题 → 自测 → 提交</small></span></a>
  </aside>
</div>
<div class="glinkrow"><span>配套：</span><a href="starter.html">Starter</a><a href="prompts.html">60 道题</a><a href="storyboard.html">150s 分镜</a><a href="submit.html">自测 / 提交</a><a href="glossary.html">术语表</a><a href="faq.html">FAQ</a><span class="glink-hint">本页所有 ☐ 清单可点，进度保存在本机</span></div>

<div class="guide-layout">
  <aside class="toc" id="toc" aria-label="本页目录">
    <div class="tk">本页目录</div>
    <div class="toc-sub">9 节 · 约 12 分钟 · 点击跳转</div>
    <nav class="toc-links">${GUIDE_STEPS.map((s) => `<a href="#${s.id}"><em>${s.n}</em><span>${esc(s.t)}</span></a>`).join('')}</nav>
    <div class="toc-cta"><a class="btn amber" href="starter.html">先跑一条 →</a><button type="button" class="toc-print" id="printBtn">打印 / 存 PDF</button></div>
  </aside>
  <main id="guide-main">
${gsecWrap(0, `
      <p>一条 150 秒的片子，观众能带走的只有一句话。先把这句话写下来，再想画面。三条铁律：</p>
      <ul>
        <li><b>一条片子只讲一件事。</b> 如果选题需要两个「啊哈」，拆成两条。</li>
        <li><b>先写「看得见的过程」，再写文案。</b> 画不出来的东西，不要写进脚本。</li>
        <li><b>字幕是内容，不是画面。</b> 如果画面只有文字在动，它其实是 PPT。</li>
      </ul>
      <div class="callout"><b>写下来。</b> 把「观众看完能复述的一句话」写进 script.md 的第一行。后面每个 beat 都只服务这一句。</div>
`)}
${gsecWrap(1, `
      <p>不是所有知识都适合做成动画。用四个问题筛（点方框打勾）：</p>
      ${checklist('c2v-guide-topic', TOPIC_QUESTIONS, '四项都过再动手')}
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
      <div class="cta-row"><a class="btn" href="prompts.html">没思路？去 60 题里挑一个 →</a></div>
`)}
${gsecWrap(2, `
      <p>所有时长都用同一套六段弧，只是缩放不同。<b>先定占比，再换算成秒</b>。选一个时长，下面的色带、边界与表格都会跟着变：</p>
      <div class="beatbar" id="beatBar" aria-hidden="true">
        <div class="b b1">钩子<small>6%</small></div><div class="b b2">锚点<small>16%</small></div><div class="b b3">机制<small>33%</small></div><div class="b b4">转折<small>17%</small></div><div class="b b5">落点<small>16%</small></div><div class="b b6">引用<small>12%</small></div>
      </div>
      <div class="beat-note" id="beatNote"><span>0:00</span><span>0:09</span><span>0:33</span><span>1:22.5</span><span>1:48</span><span>2:12</span><span>2:30</span></div>
      <div class="beatcalc">
        <div class="bc-head"><span class="bcl">换算成秒</span><div class="seg" id="bcSeg">${[45, 60, 90, 120, 150].map((d) => `<button class="tab${d === 150 ? ' on' : ''}" data-bd="${d}" type="button">${d}s</button>`).join('')}</div><span class="bcn" id="bcNote">150 秒 · 每段起止自动换算</span></div>
        <div class="tblwrap"><table class="data" id="bcTable"><thead><tr><th>段落</th><th>占比</th><th>任务</th><th>画面要发生什么</th><th>起止时间</th></tr></thead><tbody>
          ${[['钩子', '0–6%', '让人停下', '一个反常识问题 / 空白 / 数字冲击'], ['锚点', '6–22%', '建立可信', '真实文献 / 历史 / 日常场景'], ['机制', '22–55%', '讲清原理', '核心动画：拆解、生长、流动'], ['转折', '55–72%', '制造意外', '对比、反转、「但是」'], ['落点', '72–88%', '回到现实', '应用 / 案例 / 数字'], ['引用', '88–100%', '收尾', '来源、延伸、署名']].map((r, i) => `<tr><td style="font-weight:600;white-space:nowrap">${r[0]}</td><td class="m">${r[1]}</td><td>${r[2]}</td><td class="w">${r[3]}</td><td class="m bc-time" data-btime="${i}">—</td></tr>`).join('')}
        </tbody></table></div>
      </div>
      <p class="small">占比固定，长度变：150s 的机制段 ≈ 50 秒，45s 的 ≈ 15 秒。45 秒广告版把「落点 / 引用」换成 CTA。已经有剧本的，可以对着 <a href="storyboard.html">150s 分镜示例</a> 逐镜写。</p>
`)}
${gsecWrap(3, `
      <h3>五区布局（1920×1080 示例）</h3>
      <div class="frame-demo" role="img" aria-label="五区布局示意：顶标签、中央演示区、注释带、双语字幕带、安全区">
        <div class="fd-top">顶标签 · 章节 / 进度</div>
        <div class="fd-stage"><span>中央演示区<br/><small>机制动画 · 图形 · 数据</small></span></div>
        <div class="fd-note">注释带 · 一句话解释当前画面</div>
        <div class="fd-sub">双语字幕带 · 中文 + English</div>
        <span class="fd-safe">安全区 ≥ 5%</span>
      </div>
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
`)}
${gsecWrap(4, `
      <p>先选栈，再把提示词喂给 Agent。三套栈的分工（详见 <a href="tools.html" style="color:var(--amber)">工具页</a>）：</p>
      <div class="tblwrap"><table class="data"><thead><tr><th>栈</th><th>语言</th><th>适合</th><th>许可</th></tr></thead><tbody>
        <tr><td><b>S1 HyperFrames</b></td><td>HTML / CSS / JS + GSAP</td><td class="w">最快出片、单文件、LLM 最熟；本站主栈</td><td>Apache-2.0</td></tr>
        <tr><td><b>S2 Remotion</b></td><td>React / TypeScript</td><td class="w">组件复用、官方 8 个 Agent Skill；本站副栈</td><td>个人 / ≤3 人免费</td></tr>
        <tr><td><b>S3 Manim</b></td><td>Python</td><td class="w">数学公式、学术复现；本站仅 A / G 两类</td><td>MIT</td></tr>
      </tbody></table></div>
      <div class="callout ok"><b>只想马上开工？</b> 用 <a href="starter.html">Starter</a> 的工程，把 <a href="prompts.html#how-use">60 题</a> 里的任务提示复制给 Agent——系统提示可以现成用，不必手打。</div>
      <h3>提示词原文（点开可复制）</h3>
      <details class="fold"><summary><span>系统提示 · 所有模型完全一致</span><span class="fold-hint">约 40 行 · 点开复制</span></summary>${codeBlock('system prompt · raw 组', GUIDE_SYSTEM)}</details>
      <details class="fold"><summary><span>任务提示 · 每题、每栈逐字相同</span><span class="fold-hint">含 3–5 条「必须讲清」</span></summary>${codeBlock('task prompt', GUIDE_TASK)}</details>
      <div class="callout"><b>三条工程约束别漏：</b>① 固定 30fps；② 渲染必须确定性（固定随机种子，不读系统时间）；③ 中文用本地字体。这三条是后面所有自检的前提。</div>
`)}
${gsecWrap(5, `
      <p>本站的 10 个信号不是玄学：每一条都有可观察的测法。你可以用同样的方法自查——<b>点方框打勾，进度自动存在本机</b>：</p>
      ${checklist('c2v-guide-check', CHECK_ITEMS, '发布前逐条过')}
      <div class="cta-row"><a class="btn amber" href="submit.html">用自测脚本跑一遍 →</a><a class="btn" href="method.html">看 10 个信号的口径 →</a></div>
      <p class="small">对应本站信号：美观 A1–A4、表现力 E1–E3、张力 T1–T3，权重按场景不同（见 <a href="method.html" style="color:var(--amber)">方法页</a>）。</p>
`)}
${gsecWrap(6, `
      <ul>
        <li><b>标题公式</b>：反直觉问题 + 具体承诺。少用「一个视频看懂…」，多用「为什么…」。</li>
        <li><b>封面</b>：抽 3 秒 / 30 秒 / 60 秒三帧，选信息量最大的一帧；加一行 6–10 字的标题。</li>
        <li><b>来源</b>：结尾列出引用；虚构数据必须在画面与简介里同时标注「虚构示例」。</li>
        <li><b>平台</b>：B站/YouTube 适合 16:9 长片；抖音/小红书竖屏或横屏（小红书把横屏播放列为核心指标）；同一条片子至少准备一横一竖两个版本。</li>
      </ul>
`)}
${gsecWrap(7, `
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
`)}
${gsecWrap(8, `
      <div class="steps">
        <a class="st" href="starter.html"><div class="k">01 · 先跑通</div><h3>5 分钟 Starter →</h3><p>下载就能跑出第一条 45 秒 MP4；4 条命令、三条路径、报错速查。</p></a>
        <a class="st" href="prompts.html"><div class="k">02 · 有题可练</div><h3>60 道题 →</h3><p>12 场景 × 5 题：钩子、必须讲清、观感参考，复制即用。</p></a>
        <a class="st" href="storyboard.html"><div class="k">03 · 有样可抄</div><h3>150s 分镜示例 →</h3><p>《傅里叶变换》17 镜逐镜分镜：时间、画面、字幕、运动、声音。</p></a>
        <a class="st" href="submit.html"><div class="k">04 · 有分可测</div><h3>自测与提交 →</h3><p>R0 体检 + 提交清单 + GitHub issue 模板。</p></a>
        <a class="st" href="tools.html"><div class="k">05 · 选工具</div><h3>工具与方法论 →</h3><p>HyperFrames / Remotion / Manim / Agent 技能，含许可与坑。</p></a>
        <a class="st" href="scenarios.html"><div class="k">06 · 看片子</div><h3>12 个场景 →</h3><p>每个场景 26 条片子并排；先自己看，再看分数。</p></a>
      </div>
      <p class="small" style="margin-top:14px">方法论来源：Vibe 知识大赏风格规范（8 条原片 1091 帧逆向）、Code2Video 论文（ICML 2026）、FrontierVideo 的失败分析，以及本站在 MOCK 阶段前做的四栈实测。参考链接见 <a href="tools.html" style="color:var(--amber)">工具页</a>。</p>
`)}
  </main>
</div>
</div>
<script>
(function(){
  var links=[].slice.call(document.querySelectorAll('.toc-links a'));
  var secs=links.map(function(a){return document.getElementById(a.getAttribute('href').slice(1));});
  var bar=document.getElementById('readbar');
  function onScroll(){
    var max=document.documentElement.scrollHeight-window.innerHeight;
    var p=max>0?Math.min(1,Math.max(0,window.scrollY/max)):0;
    if(bar) bar.style.width=(p*100).toFixed(1)+'%';
    var idx=0;
    for(var i=0;i<secs.length;i++){ if(secs[i] && secs[i].getBoundingClientRect().top<=140) idx=i; }
    links.forEach(function(a,i){ a.classList.toggle('on', i===idx); a.classList.toggle('done', i<idx); });
  }
  window.addEventListener('scroll',onScroll,{passive:true}); window.addEventListener('resize',onScroll); onScroll();
  var pb=document.getElementById('printBtn'); if(pb) pb.addEventListener('click',function(){window.print()});

  var P=[6,16,33,17,16,12], B=[0];
  for(var i=0;i<P.length;i++) B.push(B[i]+P[i]);
  function bf(sec){ var m=Math.floor(sec/60+1e-9); var s=sec-m*60; if(s>59.95){m++;s=0;} var t=Math.abs(s-Math.round(s))<0.05?String(Math.round(s)):s.toFixed(1); if(t.length<2)t='0'+t; return m+':'+t; }
  function setBeat(d){
    for(var i=0;i<P.length;i++){ var c=document.querySelector('[data-btime="'+i+'"]'); if(c) c.textContent=bf(d*B[i]/100)+' – '+bf(d*B[i+1]/100); }
    var mk=document.querySelectorAll('#beatNote span');
    for(var j=0;j<mk.length;j++){ mk[j].textContent=bf(d*B[j]/100); }
    document.querySelectorAll('#bcSeg [data-bd]').forEach(function(b){ b.classList.toggle('on', +b.dataset.bd===d); });
    var n=document.getElementById('bcNote'); if(n) n.textContent=d+' 秒 · 每段起止自动换算';
  }
  document.querySelectorAll('#bcSeg [data-bd]').forEach(function(b){ b.addEventListener('click',function(){ setBeat(+b.dataset.bd); }); });
  setBeat(150);
})();
</script>`;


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
  <div class="cta-row"><a class="btn amber" href="starter.html">用 HyperFrames 跑一条 →</a><a class="btn" href="estimate.html">算算一条多少钱 →</a><a class="btn" href="prompts.html">拿 60 道题 →</a><a class="btn" href="faq.html">许可与报错 →</a></div>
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
  <div class="cta-row"><a class="btn" href="glossary.html">术语表 →</a><a class="btn" href="data.html">数据下载与引用 →</a><a class="btn" href="changelog.html">更新日志 →</a><a class="btn" href="submit.html">自测与提交 →</a></div>
</div>
</div>`;


/* =====================================================================
   P0/P1/P2 — 内容页（starter / prompts / submit / glossary / storyboard /
   faq / inspiration / data / changelog / estimate）
   ===================================================================== */
const PROMPTS = JSON.parse(readFileSync(join(HERE, '..', 'bench', 'config', 'prompts.json'), 'utf8'));
const TASKS = PROMPTS.tasks;
const SYS_PROMPT = PROMPTS.system_prompt;
const TASK_TEMPLATE = PROMPTS.task_template;
const REPO = 'https://github.com/x-rush/code-video-bench';
const STACK_NAMES = ['HyperFrames（S1 · HTML/GSAP）', 'Remotion（S2 · React）'];

function promptFor(t, stack = 'HyperFrames（S1 · HTML/GSAP）') {
  return TASK_TEMPLATE
    .replace('{{title}}', t.title)
    .replace('{{must_cover}}', t.must_cover.map((x, i) => `${i + 1}. ${x}`).join('\n'))
    .replace('{{duration}}', String(t.duration))
    .replace('{{aspect}}', t.aspect)
    .replace('{{ref_desc}}', t.ref_desc)
    .replace('{{stack_name}}', stack);
}

const starterBody = `<div class="wrap">
${crumb([['教程', 'guide.html'], ['Starter', null]])}
<div class="page-head">
  <div class="eyebrow">P0 · STARTER · 5 分钟</div>
  <h1>5 分钟，<br/>跑出第一条 <em style="font-style:normal;color:var(--amber)">MP4</em></h1>
  <p class="lede">一条真实的 45 秒 Code2Video：NOVA 耳机新品预告，1920×1080 / 30fps / 双语字幕 / 无旁白。全部画面由一个 HTML + GSAP 时间线写出来，渲染只要 25 秒——不需要装剪辑软件。</p>
  <div class="meta"><span class="stat">HyperFrames 0.10.43</span><span class="stat"><b>45s</b> 成片</span><span class="stat"><b>25.9s</b> 渲染</span><span class="stat"><b>0 error</b> check</span><span class="stat"><b>层 A/B</b> 自测通过</span></div>
</div>

<div class="starter-grid">
  <div class="starter-main">
    <video class="starter-video" controls playsinline preload="metadata" poster="assets/starter/poster.jpg"><source src="assets/starter/nova-45s.mp4" type="video/mp4"/></video>
    <p class="small" style="margin-top:8px">上面这条是真的由 starter 工程渲染出来的（7.5 MB → 压到 4.3 MB 便于网页播放）。NOVA 是虚构品牌，不是真实产品；榜单上的分数是 MOCK，这条片子的帧和渲染时间是真实的。</p>
  </div>
  <aside class="sidecard starter-files">
    <div class="sidecard-h"><b>下载就能跑</b><span class="sidehint">4 个文件</span></div>
    <ul class="filelist">
      <li><span>index.html</span><em>26 KB · 全片</em></li>
      <li><span>package.json</span><em>3 条命令</em></li>
      <li><span>hyperframes.json</span><em>工程配置</em></li>
      <li><span>README.md</span><em>怎么做</em></li>
    </ul>
    <a class="btn amber" href="assets/starter/nova-starter.zip">↓ 下载 nova-starter.zip</a>
    <a class="btn" href="https://github.com/x-rush/code-video-bench/tree/main/starter" target="_blank" rel="noopener">在 GitHub 看源码 ↗</a>
    <p class="small" style="margin-top:10px">版本钉死 <code style="font-family:var(--font-mono);color:#e6c98f">hyperframes@0.10.43</code>，保证你跑出一样的结果。</p>
  </aside>
</div>

<section class="gsec" id="run">
  <div class="gh"><span class="n">00</span><h2>准备：Node 与 FFmpeg</h2></div>
  <p>HyperFrames 需要 <b>Node.js ≥ 22.19</b> 与 <b>FFmpeg</b>。先检查：</p>
  ${codeBlock('检查依赖', 'node -v          # 需要 >= 22.19\nffmpeg -version\nffprobe -version')}
  <div class="callout">没装？macOS：<code>brew install ffmpeg</code>；Node 用 nvm 或官网安装包。不想装环境的话，跳到最后「<a href="#paths">三条上手路径</a>」。</div>

  <div class="gh" style="margin-top:28px"><span class="n">01</span><h2>跑起来：4 条命令</h2></div>
  ${codeBlock('终端', 'unzip nova-starter.zip && cd nova-starter\n\nnpm run check      # 可选：静态检查（字体、时间线、重叠 tween）\nnpm run dev        # 在浏览器里预览\nnpm run render     # 渲染成 MP4 → renders/starter_*.mp4\nnode ../bench/selfcheck.mjs renders/starter_*.mp4 --scenario H')}
  <p>最后一行会用本站的 <a href="submit.html">自测脚本</a> 体检：规格、静止秒、死帧。你应该看到 <b>层 A/B 通过</b>。渲染约 25 秒，成片在 <code>renders/</code> 目录。</p>
  <div class="callout ok"><b>实测记录（本页视频就是这样生成的）：</b> check 0 error（仅 1 条 <code>film_silent</code> 提醒，因为这条片子刻意没有音轨）；render 25.9s；45.0s · 1920×1080 · 30fps · h264；自测静止秒 20%（&lt;25%）、无死帧、无黑屏。</div>

  <div class="gh" style="margin-top:28px"><span class="n">02</span><h2>改一个数，重渲染</h2></div>
  <p>打开 <code>index.html</code>，最上面的 <code>--amber</code> 换个颜色，或把 <code>#s5 .name</code> 的 NOVA 换成你的品牌名，然后 <code>npm run render</code>。这就是从「看教程」到「做自己的」之间最短的一步。</p>
  ${codeBlock('index.html · 开头', ':root {\n  --ground: #0a0a1e;\n  --ink: #f2efe8;\n  --amber: #ffb454;   /* 换成你的强调色 */\n}')}
</section>

<section class="gsec" id="how">
  <div class="gh"><span class="n">03</span><h2>这 45 秒里发生了什么</h2></div>
  <p>它严格按六段 beat 搭：钩子 6% / 锚点 16% / 机制 33% / 转折 17% / 落点 16% / 引用 12%。</p>
  <div class="tblwrap"><table class="data"><thead><tr><th>段落</th><th>时间</th><th>画面</th><th>任务</th></tr></thead><tbody>
    <tr><td style="font-weight:600">钩子</td><td class="m">0:00–0:03</td><td class="w">大字「世界，太吵了。」+ 声波条</td><td>3 秒内让人停下</td></tr>
    <tr><td style="font-weight:600">锚点</td><td class="m">0:03–0:10</td><td class="w">地铁 85 dB 数字 + 噪声计</td><td>建立日常可信的场景</td></tr>
    <tr><td style="font-weight:600">机制</td><td class="m">0:10–0:19.5</td><td class="w">声波收成一条线，−42 dB 计数</td><td>讲清「怎么做到」</td></tr>
    <tr><td style="font-weight:600">转折</td><td class="m">0:19.5–0:25</td><td class="w">85 dB → 43 dB 对照</td><td>把结果可视化</td></tr>
    <tr><td style="font-weight:600">转折 / 落点</td><td class="m">0:25–0:32</td><td class="w">「安静，但不隔绝」三个卖点</td><td>制造「原来如此」</td></tr>
    <tr><td style="font-weight:600">落点</td><td class="m">0:32–0:40</td><td class="w">NOVA 耳机 + 3 个参数 + 开售</td><td>回到行动</td></tr>
    <tr><td style="font-weight:600">引用</td><td class="m">0:40–0:45</td><td class="w">「让世界，小声一点。」+ 虚构声明</td><td>收尾</td></tr>
  </tbody></table></div>
  <p class="small" style="margin-top:10px">完整的六段占比、五区布局与字号规范见 <a href="guide.html#beat">教程</a>；一份 150 秒的逐镜示例见 <a href="storyboard.html">分镜示例</a>。</p>
</section>

<section class="gsec" id="paths">
  <div class="gh"><span class="n">04</span><h2>三条上手路径</h2></div>
  <div class="steps">
    <div class="st"><div class="k">PATH A · 最省事</div><h3>把 starter 丢给 Agent</h3><p>Claude Code / Cursor / DSH 都行。打开 <code>starter/</code>，对它说：</p><p class="mini-code">读 README 和 index.html，把主题换成「复利：为什么 7% 能翻倍」，保持 60 秒、1920×1080、30fps、双语字幕，渲染并用 bench/selfcheck.mjs 自测。</p><p>它会自己改代码、渲染、看报错。你只需要看片。</p></div>
    <div class="st"><div class="k">PATH B · 本地 CLI</div><h3>跟着上面的 4 条命令</h3><p>自己装 Node + FFmpeg，下载 zip，跑 <code>npm run render</code>。适合想把每个像素都握在手里的。</p><p>卡住了 → <a href="faq.html">FAQ 报错速查</a>。</p></div>
    <div class="st"><div class="k">PATH C · 只改内容</div><h3>会一点 HTML 就够了</h3><p>直接改 <code>index.html</code> 里的文案、数字、颜色；时间线已写好，照着 <code>tl.fromTo</code> 复制一段就能加一个镜头。</p><p>想换成 150 秒？把 <code>data-duration</code> 与时间线拉长，再加 3 个场景。</p></div>
  </div>
</section>

<section class="gsec" id="errors">
  <div class="gh"><span class="n">05</span><h2>最容易卡住的 5 件事</h2></div>
  <div class="tblwrap"><table class="data"><thead><tr><th>症状</th><th>原因</th><th>改法</th></tr></thead><tbody>
    <tr><td class="m">command not found: ffmpeg</td><td class="w">没装 FFmpeg</td><td class="w"><code>brew install ffmpeg</code>；Windows 用官网压缩包并加 PATH</td></tr>
    <tr><td class="m">font_family_without_font_face</td><td class="w">用了 PingFang SC 等非映射字体</td><td class="w">改用 <code>Noto Sans SC</code>（HyperFrames 会自动映射），或自己写 <code>@font-face</code></td></tr>
    <tr><td class="m">中文字变豆腐块</td><td class="w">渲染机没有中文字形</td><td class="w">字体栈只留 Noto Sans SC，并在本机安装该字体</td></tr>
    <tr><td class="m">画面全黑 / 时间线不动</td><td class="w">元素初始 opacity 0 却没有 tween；或没注册 <code>window.__timelines</code></td><td class="w">确保每个元素都有进入 tween；<code>window.__timelines["main"] = tl</code></td></tr>
    <tr><td class="m">时长不对 / 渲染超时</td><td class="w"><code>data-duration</code> 与时间线长度不一致；首次下载 Chrome 很慢</td><td class="w">两边设成同一个数；第一次渲染多等一会，或换时间重试</td></tr>
  </tbody></table></div>
  <p class="small" style="margin-top:8px">更多在 <a href="faq.html">FAQ / 报错速查</a>。</p>
</section>

<section class="gsec" id="next">
  <div class="gh"><span class="n">06</span><h2>下一步</h2></div>
  <div class="steps">
    <a class="st" href="prompts.html"><div class="k">01 · 有题可练</div><h3>60 道题 →</h3><p>12 场景 × 5 题，每题带「必须讲清」与观感参考，复制即用。</p></a>
    <a class="st" href="storyboard.html"><div class="k">02 · 有样可抄</div><h3>150s 分镜示例 →</h3><p>《傅里叶变换》逐镜时间、画面、字幕、运动。</p></a>
    <a class="st" href="submit.html"><div class="k">03 · 有分可测</div><h3>自测 & 提交 →</h3><p>本地跑 R0 体检；准备好就来提交。</p></a>
  </div>
</section>
</div>`;

/* ---------- PROMPTS ---------- */
const promptsBody = `<div class="wrap">
${crumb([['教程', 'guide.html'], ['60 题', null]])}
<div class="page-head">
  <div class="eyebrow">P0 · PROMPT SUITE · 60 道题</div>
  <h1>60 道题，<br/><em style="font-style:normal;color:var(--amber)">照着做就行</em></h1>
  <p class="lede">12 个场景 × 5 题。每一题都写好：反直觉的钩子、必须讲清的要点、观感参考（只给一句话气质描述，不给参考视频），以及时长和画幅。配合 <a href="starter.html">Starter</a> 的工程，复制就能开工。</p>
  <div class="meta"><span class="stat"><b>12</b> 场景</span><span class="stat"><b>5</b> 题 / 场景</span><span class="stat"><b>60</b> 题</span><span class="stat">45–150s</span><span class="stat"><a class="amber" href="data/prompts.json" download>下载 prompts.json ↓</a></span></div>
</div>

<section class="gsec" id="how-use">
  <div class="gh"><span class="n">00</span><h2>怎么用</h2></div>
  <div class="steps">
    <div class="st"><div class="k">STEP 1</div><h3>选一题</h3><p>按场景或热度选；新手从 H 营销广告（45s）开始最省时间。</p></div>
    <div class="st"><div class="k">STEP 2</div><h3>拼接两段 prompt</h3><p>系统提示（所有题相同）＋ 本题任务提示（下面每张卡片可复制）。</p></div>
    <div class="st"><div class="k">STEP 3</div><h3>开工</h3><p>把 starter 工程交给 Agent；没有 Agent？把任务提示换成你自己写代码的清单也行。</p></div>
  </div>
  <h3 style="font-family:var(--font-display);margin:18px 0 6px">系统提示（所有题、所有模型完全一致）</h3>
  ${codeBlock('system prompt', SYS_PROMPT)}
  <h3 style="font-family:var(--font-display);margin:18px 0 6px">任务提示模板</h3>
  ${codeBlock('task template', TASK_TEMPLATE)}
  <div class="callout"><b>为什么只给「一句话气质描述」？</b> 因为给参考视频会让模型去模仿画面（甚至复读）。给一句「像黑板上推演一支自己画出来的公式」既给方向，又不限制它。</div>
</section>

<div class="ctl" id="promptfilter">
  <div class="ctl-row"><span class="ctl-l">场景</span>
    <button class="chip-tab on" data-psc="all">全部 <span>60</span></button>
    ${SCEN.map((s) => `<button class="chip-tab" data-psc="${s.id}"><em>${s.heatRank}</em>${s.short}<span>5</span></button>`).join('')}
  </div>
</div>

${SCEN.map((s) => `<section class="prompt-sc" id="psc-${s.id}" data-psc="${s.id}">
  <div class="psh">
    <div class="psh-l"><span class="pn">${s.id}</span><h2>${esc(s.name)}</h2><span class="pm">${s.duration}s · ${s.aspect} · 热度 #${s.heatRank} · 语法：${esc(s.grammar)}</span></div>
    <a href="scenario-${s.id}.html">看这个场景的 26 条片子 →</a>
  </div>
  <div class="taskgrid">${TASKS.filter((t) => t.scenario === s.id).map((t) => `
    <article class="taskcard" data-task="${t.id}">
      <div class="th"><span class="tid">${t.id}</span><span class="tsc">${esc(t.scenarioName)} · ${t.duration}s</span>${t.regulated ? '<span class="badge warn">合规硬约束</span>' : ''}</div>
      <h3>${esc(t.title)}</h3>
      <p class="hook">${esc(t.hook)}</p>
      <div class="must"><div class="mk">必须讲清</div><ol>${t.must_cover.map((x) => `<li>${esc(x)}</li>`).join('')}</ol></div>
      <div class="refd"><span>观感参考</span>${esc(t.ref_desc)}</div>
      <div class="tactions"><button class="copybtn" data-copy-task="${t.id}" type="button">复制 Prompt ⧉</button><details><summary>看完整 prompt</summary><div class="code"><div class="code-h"><span>task prompt · ${t.id}</span><button class="copy" type="button">复制</button></div><pre id="pre-${t.id}">${esc(promptFor(t))}</pre></div></details></div>
    </article>`).join('')}</div>
</section>`).join('')}

<section class="gsec" id="next">
  <div class="gh"><span class="n">01</span><h2>做完之后</h2></div>
  <div class="steps">
    <a class="st" href="submit.html"><div class="k">自测</div><h3>测测你的 →</h3><p>本地跑 R0 规格 / 静止秒 / 死帧体检。</p></a>
    <a class="st" href="guide.html#check"><div class="k">自检</div><h3>10 条清单 →</h3><p>看片时逐条过一遍。</p></a>
    <a class="st" href="method.html"><div class="k">口径</div><h3>分数怎么算 →</h3><p>加权分、10 信号、场景权重。</p></a>
  </div>
</section>
</div>
<script>
var PROMPTS=${JSON.stringify(TASKS.map((t) => ({ id: t.id, title: t.title, must: t.must_cover, ref: t.ref_desc, d: t.duration, a: t.aspect })))};
var TPL=${JSON.stringify(TASK_TEMPLATE)};
function promptFor(t){return TPL.replace('{{title}}',t.title).replace('{{must_cover}}',t.must.map(function(x,i){return (i+1)+'. '+x;}).join('\\n')).replace('{{duration}}',String(t.d)).replace('{{aspect}}',t.a).replace('{{ref_desc}}',t.ref).replace('{{stack_name}}','HyperFrames（S1 · HTML/GSAP）');}
document.querySelectorAll('[data-copy-task]').forEach(function(btn){btn.addEventListener('click',function(){var q=PROMPTS.find(function(x){return x.id===btn.dataset.copyTask;});if(!q)return;var text=promptFor(q);var ok=function(){btn.textContent='已复制 ✓';btn.classList.add('done');setTimeout(function(){btn.textContent='复制 Prompt ⧉';btn.classList.remove('done')},1500)};if(window.__copy){window.__copy(text,ok)}else{var ta=document.createElement('textarea');ta.value=text;document.body.appendChild(ta);ta.select();document.execCommand('copy');ta.remove();ok();}});});
document.querySelectorAll('#promptfilter [data-psc]').forEach(function(btn){btn.addEventListener('click',function(){var id=btn.dataset.psc;document.querySelectorAll('#promptfilter [data-psc]').forEach(function(b){b.classList.toggle('on',b===btn);});document.querySelectorAll('.prompt-sc').forEach(function(sec){sec.style.display=(id==='all'||sec.dataset.psc===id)?'':'none';});});});
</script>`;

/* ---------- SUBMIT / SELFCHECK ---------- */
const SAMPLE_REPORT = `  Code2Video 自测 · nova-45s.mp4
  场景 H 营销广告 · 目标 45s · 45.00s · 1920×1080 · 30.00fps · h264
  ──────────────────────────────────────────────────────────
  ✓ 有片子、能解码              h264 · 1920×1080 · 45.0s
  ✓ 规格 1920×1080         1920×1080
  ✓ 帧率 30fps             30.00 fps
  ✓ 时长 45s ±3s           45.00s（偏差 0.00s）
  ✓ 静止秒 < 25%            20%（9/45 秒帧差 < 0.8）
  ✓ 无死帧                  0 / 90 帧
  ✓ 全片无黑屏                0 帧平均亮度 < 8
  ──────────────────────────────────────────────────────────
  逐秒帧差均值 2.42（0–255）· 运动包络 CV 0.94 · 峰值 11.91
  结果：层 A/B 通过
  边界：只查 R0 事实，不评审美，也不是榜单分数。`;

const SUBMIT_ITEMS = [
  ['成片链接：B站 / YouTube 公开可播放', '不下载、不搬运；用一个公开链接', '必填'],
  ['源工程：GitHub 仓库或 zip', '能一条命令重建，不能只交成片', '必填'],
  ['run.json：所用模型、渲染栈、prompt id、token、耗时', '用模板里的字段，或直接提供 starter 的 run 记录', '必填'],
  ['自查报告：selfcheck 的 JSON 或输出', '先过层 A/B，省得来回', '推荐'],
  ['授权：同意以 MIT 收录源工程、以链接方式展示成片', '', '在 issue 里勾选'],
];
const SUBMIT_FINAL = [
  ['自测 层 A/B 通过', 'node bench/selfcheck.mjs … --scenario X', '自测脚本'],
  ['10 条自检清单过一遍', '教程 · 自检 10 条', '人工'],
  ['双语字幕在画面内、无裁切', '看 5 帧条 + contact sheet', '抽帧'],
  ['来源 / 虚构声明在片尾与简介', '成片最后 5 秒 + 视频简介', '人工'],
  ['跑过 npm run check（HyperFrames）', '0 error；warning 知道原因即可', '静态检查'],
];

const submitBody = `<div class="wrap">
${crumb([['教程', 'guide.html'], ['自测与提交', null]])}
<div class="page-head">
  <div class="eyebrow">P0 · SELF-CHECK & SUBMIT</div>
  <h1>测测你的，<br/>再<em style="font-style:normal;color:var(--amber)">提交</em></h1>
  <p class="lede">做完一条片子，先别急着发。用本站的 R0 自测脚本跑一遍：规格对不对、有没有静止太久、有没有死帧。然后按下面的清单提交——第一批真实跑批后会进入对应场景页。</p>
  <div class="meta"><span class="stat">本地脚本 · 需要 ffmpeg</span><span class="stat">只查事实，不打审美分</span><span class="stat">R0 · 确定性</span></div>
</div>

<section class="gsec" id="selfcheck">
  <div class="gh"><span class="n">01</span><h2>本地自测：一条命令</h2></div>
  <p>只需要 <code>ffmpeg</code> / <code>ffprobe</code>（macOS 用 <code>brew install ffmpeg</code>）。脚本在仓库的 <code>bench/selfcheck.mjs</code>，纯 Node，无额外依赖。</p>
  ${codeBlock('终端', 'node bench/selfcheck.mjs my-video.mp4 --scenario H\n# 或：node bench/selfcheck.mjs my-video.mp4 --duration 150\n# 生成 JSON 报告：node bench/selfcheck.mjs my-video.mp4 --scenario A --json --out report.json')}
  <p>你大概会看到这样的输出（这就是 <a href="starter.html">starter</a> 那条 45 秒片子的真实自测）：</p>
  ${codeBlock('selfcheck 输出', SAMPLE_REPORT)}
  <h3 style="font-family:var(--font-display);margin:22px 0 6px">它查什么、不查什么</h3>
  <div class="tblwrap"><table class="data"><thead><tr><th>检查</th><th>怎么查</th><th>通过线</th></tr></thead><tbody>
    <tr><td style="font-weight:600">有片子、能解码</td><td class="w">ffprobe</td><td class="m">能读出视频流</td></tr>
    <tr><td style="font-weight:600">规格</td><td class="w">ffprobe</td><td class="m">1920×1080 · 30fps · 时长 ±3s</td></tr>
    <tr><td style="font-weight:600">静止秒比</td><td class="w">2fps 抽 160×90 灰度帧，逐秒帧差均值</td><td class="m">&lt; 25%</td></tr>
    <tr><td style="font-weight:600">死帧 / 黑屏</td><td class="w">平均亮度 &lt;8 或 &gt;247 且方差 &lt;3</td><td class="m">0</td></tr>
    <tr><td style="font-weight:600">运动包络</td><td class="w">逐秒帧差的均值、CV、峰值</td><td class="m">信息项</td></tr>
  </tbody></table></div>
  <div class="callout"><b>它不查：</b> OCR 可读性、配色、构图、字体排印、语义承载、审美、合规。这些在正式评测里由 R0 的 OCR/色组 + R1/R2 裁判 + 人类盲投补上（见 <a href="method.html">方法页</a>）。所以「自测通过」只是过了层 A/B 的硬门槛，不等于能上榜。</div>
  <p class="small">阈值是启发式（帧差 &lt; 0.8 算静止、2fps 采样）。我们在真实跑批后会按 R0 分布校准；当前先用它做「有没有明显问题」的体检。</p>
</section>

<section class="gsec" id="submit">
  <div class="gh"><span class="n">02</span><h2>提交到榜单</h2></div>
  <div class="callout warn"><b>当前阶段：MOCK。</b> 榜单上的分数、帧条与失败由脚本生成（每页顶部有黄条）。第一批真实跑批完成后，提交入口正式启用；现在可以先<a href="${REPO}/issues/new?template=submission.yml" target="_blank" rel="noopener">开一条 issue 登记你的作品</a>，也可以<a href="${REPO}/issues/new?template=suggest-tool.yml" target="_blank" rel="noopener">推荐模型 / 工具</a>。</div>
  <p>我们接受两种：<b>你做的片子</b>（进入对应场景页），或<b>你跑的一组模型</b>（补进排行榜）。请用 GitHub issue 提交，模板会提示要填什么。</p>
  <h3 style="font-family:var(--font-display);margin:20px 0 6px">提交前准备这 5 样</h3>
  ${checklist('c2v-submit-prep', SUBMIT_ITEMS, '必填 / 推荐')}
  <h3 style="font-family:var(--font-display);margin:20px 0 6px">我们会怎么处理</h3>
  <div class="tblwrap"><table class="data"><thead><tr><th>步</th><th>做什么</th><th>标准</th></tr></thead><tbody>
    <tr><td class="m">1</td><td>人工过一遍</td><td class="w">无版权素材、无真实品牌 logo、无隐私；合规场景不越线</td></tr>
    <tr><td class="m">2</td><td>重建测试</td><td class="w">在干净目录按 README 一条命令能再渲染出成片</td></tr>
    <tr><td class="m">3</td><td>R0 + R1/R2</td><td class="w">跑同一套 10 信号；人类盲投作为金标准</td></tr>
    <tr><td class="m">4</td><td>上架</td><td class="w">进入对应场景页，标注作者、模型、栈与日期</td></tr>
  </tbody></table></div>
  <h3 style="font-family:var(--font-display);margin:20px 0 6px">不会被收录的情况</h3>
  <div class="pitfalls">
    <div class="pf"><span class="x">✗</span><div><div class="t">只有成片，没有源工程</div><div class="d">Code2Video 的核心是「代码可重建」，纯剪辑/AI 视频不在范围内。</div></div></div>
    <div class="pf"><span class="x">✗</span><div><div class="t">用了真实品牌 / 版权音乐 / 未授权图片</div><div class="d">合规风险；品牌与机构请全部虚构，BGM 用代码合成。</div></div></div>
    <div class="pf"><span class="x">✗</span><div><div class="t">数据编造且未标注</div><div class="d">金融 / 健康 / 法律 / 政务场景尤其严格；虚构数据要在画面与简介同时标注。</div></div></div>
    <div class="pf"><span class="x">✗</span><div><div class="t">人工剪辑冒充代码生成</div><div class="d">重建测试会检出：干净目录重跑应当得到同一条片子。</div></div></div>
  </div>
  <div class="cta-row">
    <a class="btn amber" href="${REPO}/issues/new?template=submission.yml" target="_blank" rel="noopener">提交一条作品 → GitHub Issue</a>
    <a class="btn" href="${REPO}/issues/new?template=suggest-tool.yml" target="_blank" rel="noopener">推荐模型 / 工具</a>
    <a class="btn" href="${REPO}" target="_blank" rel="noopener">仓库源码 ↗</a>
  </div>
</section>

<section class="gsec" id="checklist">
  <div class="gh"><span class="n">03</span><h2>发布前最后一遍</h2></div>
  ${checklist('c2v-submit-final', SUBMIT_FINAL, '发布前逐条过')}
</section>
</div>`;

/* ---------- GLOSSARY ---------- */
const GLOSSARY = [
  ['榜单指标', [
    ['加权分', '10 个信号按「场景权重」合成的 0–5 分。只在本场景内可比，不跨场景比。', '排行榜「加权分」列'],
    ['±CI', '95% 置信区间，看这一格的分数有多大不确定性。区间越宽，越别当真。n=2 时它只表示“这两条差多少”，不是严格统计。', '加权分下面的 ±0.02'],
    ['同档', '当前场景、当前栈下，95% CI 有重叠的模型算同档，档内不宣称谁更高。全部重叠就显示 —。', '表格「同档」列'],
    ['exec', '层 A 执行通过率：有没有产出 MP4、规格是否达标、能否重建。', '排行榜「exec」列'],
    ['合格率', '层 A 全过、且加权分 ≥ 3.0、且合规的 run 占比。', '排行榜「合格率」列'],
    ['合格片', '通过层 A + 加权 ≥ 3.0 + 合规的片子。$ / 合格片 的分母。', '方法页 · 合格线'],
    ['$/合格片', '本场景总成本 ÷ 合格片数。比 $/条 更值得看：跑不通的片子不该摊到成本里。', '价格 × 交付 散点'],
    ['$/条', '本场景单条 run 的平均成本（含失败）。', '排行榜「$/条」列'],
    ['迭代', '平均几次「写→渲染→检查」才第一次成功出片。越低越好。', '排行榜「迭代」列'],
    ['耗时', '单条从开始到拿到 MP4 的平均墙钟时间（秒）。', '排行榜「耗时」列'],
    ['n', '该格由几条 run 算出来。本站目前每格 n=2（每栈 1 条），没有统计显著性。', '方法页 · 诚实交代'],
  ]],
  ['10 个信号', [
    ['A1 构图平衡', '视觉重心是否稳定、留白是否合理；用亮度质心偏移与象限能量熵近似。', '信号表'],
    ['A2 配色', '色相数量、饱和度、前后景对比；用 12 色相直方图与 ΔE 近似。', '信号表'],
    ['A3 字体排印', '字体族数量、字号层级、对齐网格、最小字号。', '信号表'],
    ['A4 元素密度', '每 100 万像素有多少元素；是否满屏或太空；是否随 beat 起伏。', '信号表'],
    ['E1 语义承载', '每个 beat 的文案与画面是否对得上；OCR 文字与图形是否匹配。', '信号表'],
    ['E2 视觉化程度', '画面里图形/图表占比；文字像素占画面比例（>70% = 用字幕当画面）。', '信号表'],
    ['E3 可读性', 'OCR 覆盖率、最小字号（屏高占比）、对比度、是否裁切。', '信号表'],
    ['T1 节奏起伏', '逐秒运动包络：静止秒比、变异系数；是否一直静止或全程匀速。', '信号表'],
    ['T2 剪辑密度', '每分钟切了几次、转场类型是否多样。', '信号表'],
    ['T3 积累-释放', '运动包络是否「低 → 爬升 → 突增 → 回落」；有没有铺垫与释放。', '信号表'],
  ]],
  ['制作术语', [
    ['beat', '节拍 / 段。六段弧：钩子 6% · 锚点 16% · 机制 33% · 转折 17% · 落点 16% · 引用 12%。', '教程 · 六段 beat'],
    ['钩子', '开头 0–6%：一个问题、一个反常识或一个画面冲击，让人停下来。', '教程 · 六段 beat'],
    ['锚点', '建立可信：文献、历史、日常场景；让观众相信你要讲的东西。', '教程 · 六段 beat'],
    ['机制', '讲清「为什么 / 怎么做到」，是全片最长的段，通常 1/3。', '教程 · 六段 beat'],
    ['转折', '制造「啊哈」：对比、反转、反例。', '教程 · 六段 beat'],
    ['落点', '回到现实：应用、数据、行动。', '教程 · 六段 beat'],
    ['引用', '收尾：来源、延伸、署名。', '教程 · 六段 beat'],
    ['五区布局', '顶标签 / 中央演示区 / 注释带 / 双语字幕带 / 安全区。', '教程 · 视觉语法'],
    ['视觉主体', '一个 beat 里观众眼睛要盯着的东西；没有主体 = 只有字幕在动。', '教程 · 视觉语法'],
    ['静止秒', '逐秒帧差里「几乎没动」的秒数占比；红线 25%。', '自测 · 方法页'],
    ['死帧', '黑屏、纯色、亮度极低或极高的坏帧。', '自测 · 方法页'],
    ['OCR 覆盖', '字幕/文字被 OCR 读出来的比例；≥95% 才算可读。', '信号 E3'],
    ['vibe-knowledge', '抖音 Vibe 知识大赏的视觉语法：深色底、无旁白、双语字幕、六段 beat、合成 BGM。', '工具页'],
  ]],
  ['评测体系', [
    ['R0 确定性', 'ffmpeg / Pillow / OCR 脚本，只出事实（规格、运动、可读性）。', '方法页 · 谁打分'],
    ['R1 参考模型', 'DOVER / Q-Align 等自然视频质量模型，只做参考序；τ 不达标就移除。', '方法页'],
    ['R2 MLLM 裁判', '两个家族的大模型做换序成对比较，只判「两条谁更好」。', '方法页'],
    ['R3 人类', '盲投 + 专家 rubric，作为金标准；每场景 8 条。', '方法页'],
    ['层 A / B / C / D', 'A 能不能出片 → B 会不会动/能不能读 → C 好不好看 → D 合规不合格。', '方法页'],
    ['保真度探针', '每轮前用 6 项测试确认「模型确实是那个模型」；本轮 5/6（P4 跳过）。', '方法页 · 探针'],
    ['证伪关卡', '6 道校验（人类金标准、已知答案、重复性、一致性…），过不了就不发榜。', '方法页'],
    ['MOCK', '示例数据，由脚本确定性生成；用于评审 UI 与口径，不代表真实模型表现。', '每页顶部黄条'],
    ['加权分 vs 总分', '本站不做跨场景总分：45 秒广告和 150 秒科普的权重不同，硬合一个数是撒谎。', '方法页 · 为什么不做总分'],
  ]],
];

const glossaryBody = `<div class="wrap">
${crumb([['教程', 'guide.html'], ['术语表', null]])}
<div class="page-head">
  <div class="eyebrow">P1 · GLOSSARY</div>
  <h1>30 秒读懂，<br/>再<em style="font-style:normal;color:var(--amber)">慢慢看</em></h1>
  <p class="lede">第一次打开排行榜，只需要看 4 个数字：加权分（±CI）、合格率、$/合格片、静止秒。下面先用一行真实格式的示例过一遍，再是完整术语表。</p>
</div>

<section class="gsec" id="read30">
  <div class="gh"><span class="n">00</span><h2>30 秒读懂一行</h2></div>
  <div class="readrow">
    <div class="rr"><div class="rrk">加权分</div><div class="rrv amber">3.89 <small>±0.02</small></div><div class="rrd">这个场景里 10 个信号按权重合出来的 0–5 分。±CI 是 95% 区间；n=2 时它很粗。</div></div>
    <div class="rr"><div class="rrk">同档</div><div class="rrv">A</div><div class="rrd">95% CI 重叠 = 同一档；全部重叠显示 <b>—</b>，表示「分不出高下」。档内不排名。</div></div>
    <div class="rr"><div class="rrk">exec</div><div class="rrv">100%</div><div class="rrd">层 A：有片子、规格对、能重建。不是审美分。</div></div>
    <div class="rr"><div class="rrk">合格率</div><div class="rrv">100%</div><div class="rrd">层 A 全过 + 加权 ≥3.0 + 合规。</div></div>
    <div class="rr"><div class="rrk">$/合格片</div><div class="rrv mint">$0.467</div><div class="rrd">总成本 ÷ 合格片数。越左越省。</div></div>
    <div class="rr"><div class="rrk">静止秒</div><div class="rrv">11%</div><div class="rrd">逐秒帧差里几乎不动的秒数；红线 25%。看展开行里的信号。</div></div>
  </div>
  <div class="callout"><b>读表口诀：</b>先看 exec 和合格率（能不能用），再看 $/合格片（贵不贵），最后看加权分（好不好）与展开的片子（信不信）。分数只是入口，片子才是结论。</div>
</section>

${GLOSSARY.map(([g, items]) => `<section class="gsec" id="g-${g}">
  <div class="gh"><span class="n">${g}</span><h2>${esc(g)}</h2></div>
  <div class="tblwrap"><table class="data"><thead><tr><th style="width:150px">词</th><th>一句话解释</th><th style="width:150px">在哪看到</th></tr></thead><tbody>
    ${items.map(([k, v, w]) => `<tr><td style="font-weight:600;white-space:nowrap">${esc(k)}</td><td class="w">${esc(v)}</td><td class="w" style="color:var(--dim2);font-size:12px">${esc(w)}</td></tr>`).join('')}
  </tbody></table></div>
</section>`).join('')}
</div>`;

/* ---------- STORYBOARD (150s) ---------- */
const SB = [
  { beat: '钩子', pct: 6, time: '0:00–0:09', goal: '用一个反常识问题抓住人', color: '#ffb454', shots: [
    { t: '0:00–0:03', v: '黑场。一条细白线从中间抖动、变成方波；旁边只出现一个波形标记。', zh: '这个声音，其实是方波。', en: 'This sound… is a square wave.', m: '线从左向右生长；8-bit 方波音 220Hz。无 BGM。', s: '方波音（干声）' },
    { t: '0:03–0:09', v: '方波拆成三条正弦波（1× / 3× / 5×），再叠回一条更方的波。', zh: '而它，只是几个正弦波叠出来的。', en: "And it's just a few sine waves added together.", m: '三条曲线依次生长；叠加项数 1→3→5→9 快闪。', s: 'BGM 进（76 BPM）' },
  ]},
  { beat: '锚点', pct: 16, time: '0:09–0:33', goal: '给出来源与可信的日常锚点', color: '#f5a742', shots: [
    { t: '0:09–0:16', v: '1807 年《热的解析理论》书页、铜版画风格的傅里叶侧影；纸纹泛黄。', zh: '1807 年，傅里叶在研究热传导时提出一个想法。', en: 'In 1807, while studying heat, Fourier had an idea.', m: '书页翻动；手写体公式在页边浮现。', s: '纸张翻动 + 低音垫' },
    { t: '0:16–0:27', v: '一根拨动的琴弦 → 分解成 1、2、3… 条谐波 → 右侧频谱柱依次立起。', zh: '任何复杂的振动，都能拆成简单振动的叠加。', en: 'Any complex vibration can be broken into simple ones.', m: '琴弦振动波腹放大；频谱柱由左至右生长。', s: '拨弦 + 柱状音阶' },
    { t: '0:27–0:33', v: '当年的评审批注：「这不可能」。随后批注被擦掉，换成「它是对的」。', zh: '当时的同行说：这不可能。', en: 'His peers said: impossible.', m: '红笔批注划入；半秒后反转。', s: 'BGM 短暂停顿' },
  ]},
  { beat: '机制', pct: 33, time: '0:33–1:22', goal: '一步不跳地讲清「怎么来的」', color: '#e09a3c', shots: [
    { t: '0:33–0:42', v: '公式逐项写出：f(x) = 4/π (sin x + 1/3 sin3x + 1/5 sin5x + …)。', zh: '把奇次谐波，按 1/n 的权重加起来。', en: 'Add the odd harmonics, each weighted by 1/n.', m: '每一项写出时，右侧对应出现一条正弦波。', s: '笔尖声 + 音高递升' },
    { t: '0:42–0:54', v: '叠加项数 1 → 3 → 7 → 21；波形从圆润变成方波。', zh: '项数越多，棱角越清晰。', en: 'The more terms, the sharper the edges.', m: '同一坐标系里逐帧叠加；右上角项数计数器。', s: 'BGM 渐强' },
    { t: '0:54–1:02', v: '放大方波边角：尖角处出现振铃；标出「吉布斯现象」。', zh: '但尖角处永远差一点——吉布斯现象。', en: 'But the corners never quite settle — the Gibbs phenomenon.', m: '镜头推近 4 倍；尖峰被圆圈圈出。', s: '高频颤音' },
    { t: '1:02–1:12', v: '切到频域：1,3,5,7,9,11 六根柱子，高度 1, 1/3, 1/5…；横轴是频率。', zh: '换成频率来看：每根柱子就是一个频率的权重。', en: 'In frequency: each bar is the weight of one frequency.', m: '横轴从时间轴 morph 成频率轴；柱子依次落下。', s: '低频鼓点' },
    { t: '1:12–1:22', v: '六根柱子同时生长成各自的波，合回时域——与开头同一条方波。', zh: '把它们加起来，波形就回来了。', en: 'Add them back, and the wave returns.', m: '频域 → 时域的反向动画；首尾呼应。', s: 'BGM 到主段落' },
  ]},
  { beat: '转折', pct: 17, time: '1:22–1:48', goal: '一个反转把「级数」推向「变换」', color: '#c9883a', shots: [
    { t: '1:22–1:31', v: '方波被拉长：周期 → 无限长；频谱柱越来越密。', zh: '可如果信号不再重复呢？', en: 'But what if the signal never repeats?', m: '波形横向拉伸；柱子间隙缩小、变密。', s: 'BGM 抽掉，只留长音' },
    { t: '1:31–1:39', v: '离散的柱子连成一条连续曲线（sinc 形状）。', zh: '柱子连成一片——傅里叶变换诞生了。', en: 'The bars merge into a continuum — the Fourier transform is born.', m: '点连成线，再展开为连续谱。', s: '长音 + 玻璃质感音' },
    { t: '1:39–1:48', v: '时域信号 ↔ 频域曲线 双向箭头；中间出现「变换」二字。', zh: '时域和频域，是同一个东西的两张脸。', en: 'Time and frequency: two faces of the same thing.', m: '两边互为镜像地翻转。', s: 'BGM 回归、渐强' },
  ]},
  { beat: '落点', pct: 16, time: '1:48–2:12', goal: '拉回日常：你每天都在用它', color: '#a8773a', shots: [
    { t: '1:48–1:56', v: '耳机里的一首歌 → 波形 → 频谱；再切到 Wi-Fi 信号。', zh: '你的耳机、Wi-Fi 和 MP3，都在用它。', en: 'Your headphones, Wi-Fi and MP3 all run on it.', m: '同一波形在三种场景里连续变形。', s: '音效：耳机「咔」+ 电流声' },
    { t: '1:56–2:04', v: 'JPEG：一张照片切成 8×8 小块 → 每块变成频率系数 → 高频被抹掉。', zh: 'JPEG 把每 8×8 个像素做一次变换，砍掉看不见的高频。', en: 'JPEG transforms every 8×8 block and drops the high frequencies you cannot see.', m: '网格浮现 → 块内频谱 → 高频变灰消失。', s: '轻快鼓点' },
    { t: '2:04–2:12', v: '回到开头：方波再次出现，这次标着 1×、3×、5×… 并逐项变亮。', zh: '所以，下次听到方波——', en: 'So next time you hear a square wave—', m: '与 S01 首尾呼应，色彩从白变琥珀。', s: 'BGM 收束' },
  ]},
  { beat: '引用', pct: 12, time: '2:12–2:30', goal: '收尾、署名、声明', color: '#7c5c33', shots: [
    { t: '2:12–2:17', v: '大字：「它只是几个正弦波。」', zh: '它只是几个正弦波。', en: 'It was only a few sine waves.', m: '黑场，字从中心向外展开。', s: '留白' },
    { t: '2:17–2:24', v: '来源：Fourier (1807) · 3Blue1Brown · 参考书目；标注「MOCK 示例分镜」。', zh: '本片为 MOCK 示例分镜；引用与数据仅作演示。', en: 'Mock storyboard for demonstration only.', m: '字幕左对齐，逐行显现。', s: '轻垫音' },
    { t: '2:24–2:30', v: '字尾：Code2Video Bench · 教程 / 60 题 / 自测。', zh: 'Code2Video Bench', en: 'x-rush.github.io/code-video-bench', m: '淡出。', s: 'BGM 收尾' },
  ]},
];

const storyboardBody = `<div class="wrap">
${crumb([['教程', 'guide.html'], ['分镜示例', null]])}
<div class="page-head">
  <div class="eyebrow">P1 · STORYBOARD · 150s</div>
  <h1>《傅里叶变换》<br/><em style="font-style:normal;color:var(--amber)">150 秒分镜</em></h1>
  <p class="lede">这不是文案模板，而是一份可以直接照着写的逐镜分镜：17 镜、6 段 beat，每一镜都定了时间、画面、中英字幕、运动与声音。照抄结构，换掉内容，就能做你自己的题（A1）。</p>
  <div class="meta"><span class="stat">知识科普 · A 场景</span><span class="stat"><b>150s</b> · 16:9 · 30fps</span><span class="stat"><b>17</b> 镜</span><span class="stat">无旁白 · 双语字幕</span><span class="stat">MOCK 示例 · 非真实成片</span></div>
</div>

<div class="beatbar" style="margin-top:22px">
  <div class="b b1">钩子<small>6%</small></div><div class="b b2">锚点<small>16%</small></div><div class="b b3">机制<small>33%</small></div><div class="b b4">转折<small>17%</small></div><div class="b b5">落点<small>16%</small></div><div class="b b6">引用<small>12%</small></div>
</div>
<div class="beat-note"><span>0:00</span><span>0:09</span><span>0:33</span><span>1:22</span><span>1:48</span><span>2:12</span><span>2:30</span></div>

<section class="gsec" id="how-read">
  <div class="gh"><span class="n">00</span><h2>先看三条规则</h2></div>
  <ul>
    <li><b>每段只干一件事。</b> 钩子只负责抓人，机制才负责讲清；不要把解释塞进钩子。</li>
    <li><b>每个 beat 都要有「视觉主体」。</b> 一个观众眼睛会盯着的图形/动画；它变化，字幕只是注解。</li>
    <li><b>声音是最后 20%。</b> 无旁白、BGM 76–78 BPM、关键动作有轻音效；没有也行，但不要抢字幕。</li>
  </ul>
  <div class="callout"><b>时间怎么算：</b> 每段时长 = 150s × 占比。例如机制段 33% ≈ 50 秒；45 秒广告版按同一比例缩到 15 秒。占比不变，长度变。</div>
</section>

${SB.map((b, i) => `<section class="gsec sb-beat" id="sb-${i}">
  <div class="gh"><span class="n">${String(i + 1).padStart(2, '0')}</span><h2>${b.beat} <span style="font-family:var(--font-mono);font-size:12px;color:var(--dim2);font-weight:400">${b.pct}% · ${b.time}</span></h2></div>
  <p>${esc(b.goal)}</p>
  <div class="tblwrap"><table class="data sb-table"><thead><tr><th>镜 / 时间</th><th>画面（发生什么）</th><th>中文字幕</th><th>英文字幕</th><th>运动 / 转场</th><th>声音</th></tr></thead><tbody>
    ${b.shots.map((s, j) => `<tr><td class="m" style="white-space:nowrap"><b style="color:var(--amber)">S${String(i + 1).padStart(2, '0')}${String(j + 1).padStart(2, '0')}</b><br/>${s.t}</td><td class="w">${esc(s.v)}</td><td class="w" style="color:var(--paper)">${esc(s.zh)}</td><td class="w" style="color:var(--dim2);font-size:11.5px">${esc(s.en)}</td><td class="w">${esc(s.m)}</td><td class="w" style="font-size:11.5px;color:var(--dim2)">${esc(s.s)}</td></tr>`).join('')}
  </tbody></table></div>
</section>`).join('')}

<section class="gsec" id="spec">
  <div class="gh"><span class="n">07</span><h2>交付规格（照这个写进 prompt）</h2></div>
  <div class="tblwrap"><table class="data"><thead><tr><th>项</th><th>值</th><th>自检怎么验</th></tr></thead><tbody>
    <tr><td>画幅 / 帧率</td><td class="m">1920×1080 · 30fps</td><td class="w">ffprobe</td></tr>
    <tr><td>时长</td><td class="m">150s ±3s</td><td class="w">selfcheck</td></tr>
    <tr><td>字幕</td><td class="m">中 + 英 · 烧进画面</td><td class="w">抽帧 + OCR</td></tr>
    <tr><td>字号</td><td class="m">标题 72–120 · 字幕 36–44 · 最小 ≥ 27px</td><td class="w">对比度 / OCR</td></tr>
    <tr><td>色彩</td><td class="m">深底 #0A0A1E · 主色 ≤ 3</td><td class="w">色组分析</td></tr>
    <tr><td>运动</td><td class="m">无连续 1.5s 静止 · 静止秒 &lt;25%</td><td class="w">selfcheck</td></tr>
    <tr><td>声音</td><td class="m">无旁白；合成 BGM 76–78 BPM</td><td class="w">人工</td></tr>
  </tbody></table></div>
  <div class="cta-row" style="margin-top:16px"><a class="btn amber" href="prompts.html">去看 A1 的 Prompt →</a><a class="btn" href="starter.html">下载 Starter →</a><a class="btn" href="submit.html">自测与提交 →</a></div>
</section>
</div>`;

/* ---------- FAQ ---------- */
const FAQ_GROUPS = [
  ['开始之前', [
    ['站点是给谁看的？', '两类人：① 想选 Code2Video 模型/工具的人（看排行榜、场景页、工具页）；② 想自己做一条的人（教程、Starter、60 题、分镜、自测）。'],
    ['为什么叫 MOCK？', '当前全站分数、帧条与失败是脚本生成的示例数据，用来把 UI、口径、页面先跑通；每页顶部都有黄条，页脚也写明。真实跑批完成后会整体替换。唯一真实的是：工具页的 star 数、starter 视频、以及文档里的调研数据。'],
    ['什么时候有真实数据？', '第一批目标是 8 条 + 场景 H 的 26 条真实成片，用来验证「26 条片子并排可播放」的体验；之后按场景滚动更新。见 <a href="changelog.html">更新日志</a>。'],
    ['这个站是谁做的？', 'x-rush。代码 MIT，数据与文字请注明来源。联系与提交都在 <a href="' + REPO + '" target="_blank" rel="noopener">GitHub</a>。'],
  ]],
  ['选工具', [
    ['我该选 HyperFrames 还是 Remotion？', '只想最快出片 → HyperFrames（单 HTML，Apache-2.0，本评测 S1 主栈）。要 React 生态、组件复用、官方 Agent Skill → Remotion（注意：个人 / ≤3 人免费，4+ 公司需付费）。数学公式 → Manim。详见 <a href="tools.html">工具页</a>。'],
    ['Remotion 可以商用吗？', '可以，但不是免费。个人和 ≤3 人的公司免费；更大公司需要 Company License。子包写 MIT 不代表整条链路 MIT。'],
    ['要 GPU 吗？', '不需要。HyperFrames 用无头 Chrome 逐帧截图，CPU 可跑；带 GPU 会快一些（starter 45 秒渲染 25.9 秒，在本机用 hardware gpu）。'],
    ['能不用旁白吗？', '本站全部场景按「无旁白 + 双语字幕 + 合成 BGM」评测。这是 Vibe 知识大赏的主流形态，也避免 TTS 引入变量。'],
    ['需要写代码吗？', '不一定。可以用 Claude Code / Cursor / DSH 这类 Agent，让它读 starter 并改主题；你只需要看片和给反馈。完全不碰代码的话，用 Agent 路径（教程 PATH A）。'],
  ]],
  ['渲染与报错', [
    ['<code>command not found: ffmpeg</code>', '没装 FFmpeg。macOS：<code>brew install ffmpeg</code>；Windows：官网下载解压后把 bin 加入 PATH。'],
    ['<code>font_family_without_font_face: PingFang SC</code>', 'HyperFrames 只自动映射一批字体；PingFang SC 不在列表里。把字体栈改成 <code>"Noto Sans SC"</code>（会自动映射），或用 <code>@font-face</code> 指定本地字体文件。'],
    ['中文变成豆腐块（□□□）', '渲染环境没有中文字形。用 Noto Sans SC / 思源黑体，并在机器上安装（或在工程里打包字体文件）。'],
    ['画面全黑 / 元素不出现', '最常见：元素初始 <code>opacity: 0</code>，但忘了加进入的 tween；或者 timeline 没注册。检查 <code>window.__timelines["main"] = tl</code> 的 key 是否与 <code>data-composition-id</code> 一致。'],
    ['报错 <code>overlapping_gsap_tweens</code>', '同一个元素的同一属性被两段 tween 重叠控制。缩短前一段、后移后一段，或给后一段加 <code>overwrite: "auto"</code>。'],
    ['<code>text_below_floor</code> 警告', '字号小于 28px（屏高 2.6%）。把正文提到 ≥28px，或给纯装饰文字加 <code>data-layout-ignore</code>。'],
    ['<code>film_silent</code> 警告', '片子里没有音频。starter 是刻意无声；正式投稿请加合成 BGM（76–78 BPM、无版权音乐）并重新检查。'],
    ['渲染很慢 / 超时', '第一次会下载 Chrome；之后主要是逐帧截图。45 秒大约 25–30 秒。超时先重试，或把无头模式/硬件也开启。'],
    ['时长不是我写的那个', '检查根节点的 <code>data-duration</code> 与 timeline 总长是否一致；tween 的 end time 不能超过总时长。'],
    ['我改了颜色/字，但预览没变', '重启 <code>npm run dev</code>；或确认改的是当前工程里的 index.html（不是下载前的旧文件）。'],
  ]],
  ['榜单与分数', [
    ['为什么没有跨场景总分？', '45 秒广告（张力 45%）和 150 秒科普（表现力 40%）权重完全不同；硬合一个数会误导。榜单只在场景内比较。'],
    ['为什么 n=2？', '当前 MOCK 阶段每模型每场景跑两栈各 1 条；没有统计显著性，±CI 只作参考。真实跑批会做重复。'],
    ['「同档」的字母什么意思？', '当前场景/当前栈下，95% CI 重叠的模型归为一档（A、B…）；全部重叠显示 —，即「分不出高下」。'],
    ['为什么「加权分」和「审美」对不上？', '审美只是 4 个美观信号；加权分还乘了表现力、张力、合规的权重，所以排序可能不同。'],
    ['MOCK 数据能引用吗？', '不能当真实结论引用。请引用方法与口径，等真实数据。'],
  ]],
];

const faqBody = `<div class="wrap">
${crumb([['教程', 'guide.html'], ['FAQ', null]])}
<div class="page-head">
  <div class="eyebrow">P1 · FAQ & TROUBLESHOOTING</div>
  <h1>常见问题<br/>与<em style="font-style:normal;color:var(--amber)">报错速查</em></h1>
  <p class="lede">上手、工具许可、渲染报错、榜单口径、提交——按我们自己在做站和做片时踩过的坑整理。找不到答案？去 <a href="${REPO}/issues" target="_blank" rel="noopener">GitHub Issues</a> 问。</p>
</div>
${FAQ_GROUPS.map(([g, items], gi) => `<section class="gsec">
  <div class="gh"><span class="n">0${gi + 1}</span><h2>${esc(g)}</h2></div>
  ${items.map(([q, a]) => `<details class="drawer faq"><summary>${q}</summary><div class="faq-a">${a}</div></details>`).join('')}
</section>`).join('')}
<section class="gsec">
  <div class="gh"><span class="n">05</span><h2>还卡着？</h2></div>
  <div class="steps">
    <a class="st" href="starter.html"><div class="k">跑一遍</div><h3>Starter →</h3><p>4 条命令，最快确认环境是好的。</p></a>
    <a class="st" href="submit.html"><div class="k">测一遍</div><h3>自测脚本 →</h3><p>看看到底哪一项没过。</p></a>
    <a class="st" href="${REPO}/issues" target="_blank" rel="noopener"><div class="k">问一下</div><h3>GitHub Issues ↗</h3><p>贴上报错与 video 名称。</p></a>
  </div>
</section>
</div>`;

/* ---------- INSPIRATION ---------- */
const INSP = [
  ['新榜 · 从 Vibe Coding 到 Vibe 知识', 'https://cp.newrank.cn/article/detail/34823', '电子智人《信息论·惊奇之学》：1600 万播放、140 万点赞、12 万涨粉', '看它怎么把「熵 / 比特」这种抽象概念，翻译成猜诗句、猜数字的互动。选题与「翻译」比画面更值得学。', '现象拆解'],
  ['机器之心 · 即梦动效工作室实测', 'https://www.jiqizhixin.com/articles/2026-11-12-2', '四组测试（60 秒 → 4 分钟），从提示词写到成片', '看他们怎么把「开场意象、中段比喻、点题公式、结尾金句」写进一句提示词；以及刻意避开「黑底发光线」的指令。', '提示词'],
  ['3Blue1Brown · But what is a Fourier series?', 'https://www.youtube.com/watch?v=r6sGWTCMz2k', '24:47 · 1870 万播放', '机制动画的黄金标准。看它如何用「圆上圆」把级数变成看得见的东西——不是炫技，是让抽象有形状。', '机制动画'],
  ['vibe-knowledge-video · 8 条原片逆向', 'https://github.com/xiazhuo123456789/vibe-knowledge-video', '1091 帧逐秒分析出的 Vibe 知识规范', '六段 beat、五区布局、运动密度 3.97、静止秒 <25%、BGM 76–78 BPM 的数字都来自这里。想抄结构，先读它。', '风格规范'],
  ['HyperFrames Inspiration', 'https://hyperframes.heygen.com/examples', '用 HyperFrames 做的发布片、动效、解说', '看单 HTML + GSAP 能做到什么程度。挑一条你喜欢的，在 Studio 里 remix。', '案例库'],
  ['Code2Video · ICML 2026', 'https://github.com/showlab/Code2Video', 'Manim 代码生成教学视频 + MMMC 数据集', '学术路线：把「讲什么」先写成可执行代码，再渲染。适合想系统读论文的人。', '论文 / 数据集'],
  ['Remotion Showcase', 'https://www.remotion.dev/showcase', 'React 写视频的真实作品', '如果选 Remotion 栈，先看它的组件复用思路与动效质感。', '案例库'],
];

const inspPicks = [];
for (const s of SCEN.slice(0, 6)) {
  const rs = RUNS.filter((r) => r.scenario.id === s.id && r.metrics.exec_ok).sort((a, b) => b.metrics.weighted_score - a.metrics.weighted_score);
  if (rs[0]) inspPicks.push({ s, r: rs[0] });
}
const inspirationBody = `<div class="wrap">
${crumb([['教程', 'guide.html'], ['灵感墙', null]])}
<div class="page-head">
  <div class="eyebrow">P1 · INSPIRATION</div>
  <h1>先拆片，<br/>再<em style="font-style:normal;color:var(--amber)">动手</em></h1>
  <p class="lede">「看别人的片子」不是抄画面，而是拆它的结构：几秒钩子、几个镜头、什么在动。下面这些是真实可查的参考（外部链接）+ 本站场景入口。先把一条片子拆透，再写你的第一条。</p>
</div>

<section class="gsec" id="method">
  <div class="gh"><span class="n">00</span><h2>怎么拆一条参考片</h2></div>
  <div class="steps">
    <div class="st"><div class="k">STEP 1 · 记时间</div><h3>每一镜记下起止与画面</h3><p>用一个表格：时间、画面、字幕、什么在动。10 分钟就能记完一条 2 分钟片。</p></div>
    <div class="st"><div class="k">STEP 2 · 标 beat</div><h3>它什么时候转入「机制」？</h3><p>把镜头归到六段 beat 里。你会看到：好的片子，机制段一定最长。</p></div>
    <div class="st"><div class="k">STEP 3 · 偷结构</div><h3>抄占比与节奏，换内容</h3><p>不要抄它的画面元素；抄每段占比、转场位置、运动强弱。</p></div>
  </div>
  <div class="callout"><b>一句提醒：</b>外部作品受版权保护；教程里只给链接、不搬运。你的片子请用虚构品牌与原创图形。</div>
</section>

<section class="gsec" id="refs">
  <div class="gh"><span class="n">01</span><h2>外部参考（真实链接）</h2></div>
  <div class="inspgrid">
    ${INSP.map(([t, u, meta, why, tag]) => `<a class="inspcard" href="${u}" target="_blank" rel="noopener">
      <div class="it"><span class="itag">${esc(tag)}</span><span class="iarr">↗</span></div>
      <h3>${esc(t)}</h3>
      <div class="im">${esc(meta)}</div>
      <p>${esc(why)}</p>
    </a>`).join('')}
  </div>
</section>

<section class="gsec" id="site">
  <div class="gh"><span class="n">02</span><h2>站内：每个场景都有 26 条片子</h2></div>
  <p>按热度排的 12 个场景，各自独立成榜。下面每张是「本站目前 MOCK 数据的场景最高分示例」——等真实跑批后会替换为真实高分片。</p>
  <div class="inspgrid">
    ${inspPicks.map(({ s, r }) => `<a class="inspcard pick" href="scenario-${s.id}.html">
      <img src="assets/stills/${r.run_id}.jpg" alt=""/>
      <div class="it"><span class="itag">MOCK 示例 · ${s.short}</span><span class="iarr">→</span></div>
      <h3>${esc(r.model.label)} · ${esc(r.task)}</h3>
      <div class="im">加权 ${f2(r.metrics.weighted_score)} · 审美 ${f2(r.metrics.aesthetic)} · ${r.stack.short} · ${s.duration}s</div>
    </a>`).join('')}
  </div>
  <div class="cta-row"><a class="btn amber" href="scenarios.html">看全部 12 个场景 →</a><a class="btn" href="prompts.html">去拿 60 道题 →</a></div>
</section>
</div>`;

// 可下载的数据副本 + CSV
for (const f of ['prompts.json', 'models.json', 'scenarios.json', 'scoring.json', 'tools.json']) writeFileSync(join(DATA, f), readFileSync(join(HERE, '..', 'bench', 'config', f)));
const csvEsc = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
const runCols = ['run_id', 'model', 'model_id', 'tier', 'stack', 'scenario', 'task', 'exec_ok', 'spec_ok', 'rebuild_ok', 'duration_s', 'duration_dev', 'static_second_ratio', 'motion_density', 'dead_frame_rate', 'ocr_coverage', 'aesthetic', 'compliant', 'iterations_to_first_render', 'weighted_score', 'latency_s', 'cost_usd', 'pass', 'failure', 'tokens_in_k', 'tokens_out_k'];
const csvRows = RUNS.map((r) => [r.run_id, r.model.label, r.model.id, r.model.tier, r.stack.id, r.scenario.id, r.task, r.metrics.exec_ok, r.metrics.spec_ok, r.metrics.rebuild_ok, r.metrics.duration_s, r.metrics.duration_dev, r.metrics.static_second_ratio, r.metrics.motion_density, r.metrics.dead_frame_rate, r.metrics.ocr_coverage, r.metrics.aesthetic, r.metrics.compliant, r.metrics.iterations_to_first_render, r.metrics.weighted_score, r.metrics.latency_s, r.cost_usd, r.pass, r.failure, r.tokens?.in_k, r.tokens?.out_k].map(csvEsc).join(','));
writeFileSync(join(DATA, 'runs.csv'), runCols.join(',') + '\n' + csvRows.join('\n') + '\n');
const modelCols = ['id', 'label', 'vendor', 'tier', 'route', 'price_in_per_m', 'price_out_per_m', 'released'];
const modelCsv = [modelCols.join(','), ...MODELS.map((m) => [m.id, m.label, m.vendor, m.tier, m.route, m.price_in, m.price_out, m.released].map(csvEsc).join(','))].join('\n') + '\n';
writeFileSync(join(DATA, 'models.csv'), modelCsv);

/* ---------- DATA ---------- */
const dataBody = `<div class="wrap">
${crumb([['方法', 'method.html'], ['数据与引用', null]])}
<div class="page-head">
  <div class="eyebrow">P1 · DATA & CITATION</div>
  <h1>数据下载<br/>与<em style="font-style:normal;color:var(--amber)">引用</em></h1>
  <p class="lede">页面上的每个数字都有出处：312 条运行记录、汇总、60 道题、模型价目、评分口径。全部开放下载，欢迎复核、二次分析或拿去做你自己的表。</p>
  <div class="meta"><span class="stat">MOCK 数据 · 明确标注</span><span class="stat">JSON + CSV</span><span class="stat">MIT</span></div>
</div>

<section class="gsec" id="download">
  <div class="gh"><span class="n">00</span><h2>下载</h2></div>
  <div class="tblwrap"><table class="data"><thead><tr><th>文件</th><th>内容</th><th>大小</th><th>下载</th></tr></thead><tbody>
    ${[['data/runs.json', '312 条 run：模型、场景、栈、10 信号、成本、耗时', 'runs.json'], ['data/summary.json', '模型汇总、场景榜、热度、权重', 'summary.json'], ['data/runs.csv', '同 runs.json 的扁平 CSV，可直接进表格', 'runs.csv'], ['data/prompts.json', '60 道题 + 系统提示 + 任务模板', 'prompts.json'], ['data/models.json', '13 个模型：厂商、档位、价目、路由', 'models.json'], ['data/scenarios.json', '12 个场景：时长、画幅、权重、热度依据', 'scenarios.json'], ['data/scoring.json', '10 信号、1/3/5 锚点、权重、校验阈值', 'scoring.json'], ['data/tools.json', '12 个开源工具 / 技能 / 基准（star 为 2026-12-17）', 'tools.json']].map(([p, d, f]) => `<tr><td class="m">${f}</td><td class="w">${esc(d)}</td><td class="m dim">${(readFileSync(join(HERE, p)).length / 1024).toFixed(0)} KB</td><td><a class="amber" href="${p}" download>↓ 下载</a></td></tr>`).join('')}
  </tbody></table></div>
  <p class="small" style="margin-top:8px">所有数据由 <code>bench/mock/gen.mjs</code> 确定性生成（同一 seed 得到同一份）；真实跑批后会由 <code>bench/score.mjs</code> 产出同结构数据。</p>
</section>

<section class="gsec" id="schema">
  <div class="gh"><span class="n">01</span><h2>字段速查（runs.json）</h2></div>
  <div class="tblwrap"><table class="data"><thead><tr><th>字段</th><th>含义</th><th>示例</th></tr></thead><tbody>
    ${[['run_id', '一次运行：阶段-场景-栈-模型-组-序号', 'p1-A-S1-gpt-6.3-astra-raw-1'], ['model', '模型 id / 名称 / 厂商 / 档位', 'gpt-6.3-astra'], ['stack', '渲染栈 S1 HTML/GSAP 或 S2 Remotion', 'S1'], ['metrics.exec_ok', '层 A：是否产出可解码成片', 'true'], ['metrics.duration_s', '成片时长（秒）', '152.28'], ['metrics.static_second_ratio', '静止秒占比（红线 0.25）', '0.11'], ['metrics.motion_density', '运动密度（1–5）', '3.82'], ['metrics.dead_frame_rate', '死帧率', '0'], ['metrics.ocr_coverage', '字幕 OCR 覆盖率', '0.99'], ['metrics.aesthetic', '审美均分（0–5）', '4.49'], ['metrics.weighted_score', '该场景加权分（0–5）', '3.81'], ['metrics.signals', 'A1–A4 / E1–E3 / T1–T3 十个信号', '{...}'], ['tokens / cost_usd', 'in_k / out_k 与单条成本', '81 / 31 / $1.888'], ['pass / failure', '是否合格 / 失败归因', 'true / null']].map(([k, d, v]) => `<tr><td class="m">${k}</td><td class="w">${esc(d)}</td><td class="m dim" style="font-size:11px">${esc(v)}</td></tr>`).join('')}
  </tbody></table></div>
</section>

<section class="gsec" id="cite">
  <div class="gh"><span class="n">02</span><h2>引用</h2></div>
  ${codeBlock('BibTeX', '@misc{codevideobench2026,\n  title  = {Code Video Bench: a scenario-weighted leaderboard for code-generated videos},\n  author = {x-rush},\n  year   = {2026},\n  url    = {https://x-rush.github.io/code-video-bench/}\n}')}
  <p class="small">引用时请注明：数据为 MOCK 示例阶段（2026-12），不代表任何模型的真实表现；外部工具 star 数与许可信息以 2026-12-17 为准。</p>
  <div class="callout"><b>许可：</b>代码以 MIT 发布（见 <a href="${REPO}/blob/main/LICENSE" target="_blank" rel="noopener">LICENSE</a>）；数据与文字内容可自由用于研究与教学，请保留出处链接。</div>
</section>

<section class="gsec" id="repro">
  <div class="gh"><span class="n">03</span><h2>重新生成 / 复核</h2></div>
  ${codeBlock('终端', 'node bench/mock/gen.mjs        # 重新生成 312 条 MOCK 数据（确定性）\nnode site/build.mjs           # 重建 342 页静态站\nnode bench/selfcheck.mjs x.mp4 --scenario H   # 对任意视频做 R0 自测')}
  <p class="small">想改口径？改 <code>bench/config/scoring.json</code>（唯一真源），再重建数据与站点。</p>
</section>
</div>`;

/* ---------- CHANGELOG ---------- */
const LOG = [
  ['2026-12-18', 'P0/P1/P2：把站变成「能动手」的站', '新增 Starter（真实渲染 45s 成片 + 可下载工程）、60 题 Prompt 套件、R0 自测脚本、提交入口、术语表、150s 分镜示例、FAQ、灵感墙、数据下载/引用、更新日志、成本估算器；首页加三条分流；run 页加复跑命令。', ['starter.html', 'prompts.html', 'submit.html', 'storyboard.html', 'glossary.html', 'faq.html', 'inspiration.html', 'data.html', 'changelog.html', 'estimate.html']],
  ['2026-12-17', '编辑式改版 Signal & Ink', '研究「如何让 AI 做的网站不像模板」后整体重做：暖墨底 + 琥珀强调色、衬线大标题、单色强调、编辑式首屏、实时「本场景领先」卡、设计过的交互状态。新增教程与工具页。', ['index.html', 'guide.html', 'tools.html']],
  ['2026-12-17', 'AA 式排行榜 + 方法与口径', '12 场景 × 5 题、13 模型、10 信号与 1/3/5 锚点、场景权重、6 道证伪关卡、保真度探针 5/6；312 条 run 与全部证据页。', ['method.html', 'scenarios.html', 'index.html']],
  ['2026-12-16', 'MOCK 数据与站点骨架', '确定性生成 312 条 run；13 个模型 / 8 家、两套渲染栈；B站 / YouTube 托管契约写入文档。', ['data.html', 'method.html']],
  ['2026-12-14', '需求、模型矩阵、场景调研、打分体系', '四份文档定稿：需求、13 模型价目、12 场景热度、10 信号与评分口径。', ['https://github.com/x-rush/code-video-bench/blob/main/docs/01-需求.md', 'https://github.com/x-rush/code-video-bench/blob/main/docs/04-场景调研.md', 'https://github.com/x-rush/code-video-bench/blob/main/docs/05-打分体系.md']],
];
const chgBody = `<div class="wrap">
${crumb([['方法', 'method.html'], ['更新日志', null]])}
<div class="page-head">
  <div class="eyebrow">P1 · CHANGELOG & ROADMAP</div>
  <h1>更新日志<br/>与<em style="font-style:normal;color:var(--amber)">路线图</em></h1>
  <p class="lede">这个站怎么一步步长成现在这样；以及下一步要做什么、现在哪里还不行。</p>
  <div class="meta"><span class="stat">最后更新 2026-12-18</span><span class="stat">MOCK 阶段</span></div>
</div>

<section class="gsec" id="log">
  <div class="gh"><span class="n">00</span><h2>更新日志</h2></div>
  <div class="timeline">
    ${LOG.map(([d, t, dsc, links]) => `<div class="tl"><div class="tld">${d}</div><div class="tlb"><h3>${esc(t)}</h3><p>${esc(dsc)}</p><div class="tll">${links.map((l) => `<a href="${l}">${l.replace('.html', '')}</a>`).join('')}</div></div></div>`).join('')}
  </div>
</section>

<section class="gsec" id="road">
  <div class="gh"><span class="n">01</span><h2>路线图</h2></div>
  <div class="tblwrap"><table class="data"><thead><tr><th>阶段</th><th>要做什么</th><th>状态</th></tr></thead><tbody>
    <tr><td style="font-weight:600;white-space:nowrap">现在</td><td class="w">MOCK 全站、教程/工具/Starter/60 题/自测/提交入口；部署到 <b>x-rush.github.io/code-video-bench</b></td><td><span class="chip g">已上线</span></td></tr>
    <tr><td style="font-weight:600;white-space:nowrap">下一批 · 真实数据</td><td class="w">先跑 8 条 + 场景 H 的 26 条真实成片（约 $8–60），接入 B站 / YouTube，验证「26 条并排可播放」</td><td><span class="chip a">待跑</span></td></tr>
    <tr><td style="font-weight:600;white-space:nowrap">之后</td><td class="w">全 12 场景真实跑批（312 条）；人类盲投 8 条 / 场景；R2 双家族裁判；每格 n=3 重复</td><td><span class="chip">计划</span></td></tr>
    <tr><td style="font-weight:600;white-space:nowrap">更远</td><td class="w">每周滚动更新、公开提交与复跑、成本/时间估算接入实时价目、历史趋势</td><td><span class="chip">想法</span></td></tr>
  </tbody></table></div>
</section>

<section class="gsec" id="known">
  <div class="gh"><span class="n">02</span><h2>已知问题（诚实交代）</h2></div>
  <div class="pitfalls">
    <div class="pf"><span class="x">!</span><div><div class="t">全部分数仍是 MOCK</div><div class="d">页面上的加权分、帧条、失败是脚本生成的，不可引用为真实结论。</div></div></div>
    <div class="pf"><span class="x">!</span><div><div class="t">n=1~2，没有统计显著性</div><div class="d">±CI 只作方向参考；同档判定因此很粗。</div></div></div>
    <div class="pf"><span class="x">!</span><div><div class="t">自测脚本不含 OCR / 审美</div><div class="d">只查规格、静止秒、死帧；完整信号以 R0 + 裁判为准。</div></div></div>
    <div class="pf"><span class="x">!</span><div><div class="t">外部链接会失效</div><div class="d">灵感墙指向第三方内容；若打不开请到 GitHub 提 issue。</div></div></div>
    <div class="pf"><span class="x">!</span><div><div class="t">成本估算基于 MOCK 平均 token</div><div class="d">真实用量随模型、迭代次数变化，估算器仅给量级。</div></div></div>
    <div class="pf"><span class="x">!</span><div><div class="t">只评测「代码生成」视频</div><div class="d">纯 AI 视频生成、人工剪辑不在范围内。</div></div></div>
  </div>
</section>
</div>`;

/* ---------- ESTIMATE ---------- */
const EST = MODELS.map((m) => {
  const rs = RUNS.filter((r) => r.model.id === m.id);
  return { id: m.id, label: m.label, vendor: m.vendor, tier: m.tier, pin: m.price_in, pout: m.price_out, route: m.route, pass: +(rs.filter((r) => r.pass).length / Math.max(1, rs.length)).toFixed(2), lat: Math.round(rs.reduce((a, r) => a + r.metrics.latency_s, 0) / Math.max(1, rs.length)), it: +(rs.reduce((a, r) => a + r.metrics.iterations_to_first_render, 0) / Math.max(1, rs.length)).toFixed(1) };
});
const estBody = `<div class="wrap">
${crumb([['方法', 'method.html'], ['成本估算', null]])}
<div class="page-head">
  <div class="eyebrow">P2 · ESTIMATOR</div>
  <h1>跑一条，<br/>要<em style="font-style:normal;color:var(--amber)">多少钱</em>、多久？</h1>
  <p class="lede">选模型、填 token 量，立刻估算单条与总成本，以及挂钟时间。默认值取自 MOCK 样本的平均（输入 99k / 输出 56k token、单条 10 分钟），所以它给的是<b>量级</b>，不是报价。</p>
</div>

<div class="estgrid">
  <div class="estform">
    <div class="fg"><label for="em">模型</label><select id="em">${EST.map((m) => `<option value="${m.id}">${esc(m.label)} · ${m.tier} · $${m.pin}/$${m.pout}</option>`).join('')}</select></div>
    <div class="fg"><label for="er">条数（runs）</label><input id="er" type="number" min="1" max="5000" value="26"/></div>
    <div class="fg"><label for="ein">输入 token / 条（k）</label><input id="ein" type="number" min="1" max="2000" value="99"/></div>
    <div class="fg"><label for="eout">输出 token / 条（k）</label><input id="eout" type="number" min="1" max="2000" value="56"/></div>
    <div class="fg"><label for="elat">单条耗时（分钟）</label><input id="elat" type="number" min="1" max="240" value="10"/></div>
    <div class="fg"><label for="ec">并发数</label><input id="ec" type="number" min="1" max="100" value="1"/></div>
    <p class="small">按官方价目（美元 / 百万 token）：成本 = 输入k × 单价 + 输出k × 单价，再 ÷1000。默认 token 量来自 312 条 MOCK run 的均值。</p>
  </div>
  <div class="estout">
    <div class="kpis" style="grid-template-columns:1fr 1fr">
      <div class="kpi"><div class="n amber num" id="o1">—</div><div class="l">总成本（估算）</div></div>
      <div class="kpi"><div class="n num" id="o2">—</div><div class="l">单条成本</div></div>
      <div class="kpi"><div class="n num" id="o3">—</div><div class="l">预计合格条数（按 MOCK 合格率）</div></div>
      <div class="kpi"><div class="n num" id="o4">—</div><div class="l">合计成本 / 合格片</div></div>
      <div class="kpi"><div class="n num" id="o5">—</div><div class="l">预计挂钟时间（并发后）</div></div>
      <div class="kpi"><div class="n num" id="o6">—</div><div class="l">该模型 MOCK 合格率</div></div>
    </div>
    <p class="small" style="margin-top:10px" id="o7"></p>
  </div>
</div>

<section class="gsec" id="table">
  <div class="gh"><span class="n">00</span><h2>13 个模型的单条成本（默认 token 量）</h2></div>
  <div class="tblwrap"><table class="data"><thead><tr><th>模型</th><th>档</th><th>输入 $/M</th><th>输出 $/M</th><th>单条成本</th><th>MOCK 合格率</th><th>MOCK 单条耗时</th></tr></thead><tbody>
    ${EST.slice().sort((a, b) => (b.pin * 99 + b.pout * 56) - (a.pin * 99 + a.pout * 56)).map((m) => `<tr><td><a href="model-${m.id}.html" style="font-weight:600">${esc(m.label)}</a></td><td><span class="badge">${m.tier}</span></td><td class="m">$${m.pin}</td><td class="m">$${m.pout}</td><td class="m amber">$${((m.pin * 99 + m.pout * 56) / 1000).toFixed(2)}</td><td class="m">${(m.pass * 100).toFixed(0)}%</td><td class="m dim">${m.lat}s</td></tr>`).join('')}
  </tbody></table></div>
  <div class="callout"><b>怎么省：</b>先用 1–2 条便宜的 T3 模型试 prompt；定型后再用 T1 跑正式片。每多一轮迭代，成本大致再加一条。真要省钱，先把分镜写死，再让模型写代码。</div>
</section>
</div>
<script>
var EST=${JSON.stringify(EST)};
var E={m:document.getElementById('em'),r:document.getElementById('er'),i:document.getElementById('ein'),o:document.getElementById('eout'),l:document.getElementById('elat'),c:document.getElementById('ec')};
function money(n){return n>=100?'$'+Math.round(n).toLocaleString('en-US'):n>=1?'$'+n.toFixed(2):'$'+n.toFixed(3);}
function fmtMin(n){ if(n<60) return Math.round(n)+' 分钟'; var h=Math.floor(n/60), m=Math.round(n%60); return h+' 小时'+(m?' '+m+' 分':''); }
function calc(){
  var m=EST.find(function(x){return x.id===E.m.value;});
  var runs=Math.max(1,+E.r.value||1), ink=Math.max(0,+E.i.value||0), outk=Math.max(0,+E.o.value||0), lat=Math.max(1,+E.l.value||1), conc=Math.max(1,+E.c.value||1);
  var per=(ink*m.pin+outk*m.pout)/1000, total=per*runs, passN=runs*m.pass, wall=lat*runs/conc;
  document.getElementById('o1').textContent=money(total);
  document.getElementById('o2').textContent=money(per);
  document.getElementById('o3').textContent=(Math.round(passN*10)/10)+' 条';
  document.getElementById('o4').textContent=passN>0?money(total/passN):'—';
  document.getElementById('o5').textContent=fmtMin(wall);
  document.getElementById('o6').textContent=(m.pass*100).toFixed(0)+'%';
  document.getElementById('o7').textContent='按 '+m.label+'（'+m.vendor+' · '+m.tier+'）：单条约 '+money(per)+'，'+runs+' 条约 '+money(total)+'；按 MOCK 合格率 '+Math.round(m.pass*100)+'% 预计合格 '+Math.round(passN*10)/10+' 条。渲染/网络等待已含在「单条耗时」里。';
}
['input','change'].forEach(function(ev){Object.keys(E).forEach(function(k){E[k].addEventListener(ev,calc);});});
calc();
</script>`;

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
writeFileSync(join(HERE, 'starter.html'), page({ title: '5 分钟跑出第一条 MP4', path: 'starter.html', desc: 'Code2Video Starter：下载即跑，45 秒成片，25 秒渲染，含依赖、命令、6 段拆解与报错速查。', body: starterBody }));
writeFileSync(join(HERE, 'prompts.html'), page({ title: '60 道 Prompt 套件', path: 'prompts.html', desc: '12 个场景 × 5 题：钩子、必须讲清的要点、观感参考、时长画幅与可复制的 prompt。', body: promptsBody }));
writeFileSync(join(HERE, 'submit.html'), page({ title: '自测与提交', path: 'submit.html', desc: '用 R0 自测脚本体检你的 Code2Video，再按清单提交到榜单。', body: submitBody }));
writeFileSync(join(HERE, 'glossary.html'), page({ title: '术语表', path: 'glossary.html', desc: '30 秒读懂排行榜：加权分、CI、同档、exec、$/合格片、静止秒与 10 个信号。', body: glossaryBody }));
writeFileSync(join(HERE, 'storyboard.html'), page({ title: '150s 分镜示例', path: 'storyboard.html', desc: '《傅里叶变换》150 秒逐镜分镜：17 镜、6 段 beat、字幕、运动与声音。', body: storyboardBody }));
writeFileSync(join(HERE, 'faq.html'), page({ title: 'FAQ 与报错速查', path: 'faq.html', desc: '工具许可、渲染报错、榜单口径、提交，按踩过的坑整理。', body: faqBody }));
writeFileSync(join(HERE, 'inspiration.html'), page({ title: '灵感墙', path: 'inspiration.html', desc: '值得拆解的真实参考片与拆片方法，以及本站场景入口。', body: inspirationBody }));
writeFileSync(join(HERE, 'data.html'), page({ title: '数据与引用', path: 'data.html', desc: '下载 312 条运行记录、汇总、60 题、模型与评分口径，及 BibTeX 引用。', body: dataBody }));
writeFileSync(join(HERE, 'changelog.html'), page({ title: '更新日志与路线图', path: 'changelog.html', desc: '网站怎么做成现在这样：更新日志、路线图与已知问题。', body: chgBody }));
writeFileSync(join(HERE, 'estimate.html'), page({ title: '成本 / 时间估算', path: 'estimate.html', desc: '选模型、填 token 量，估算跑一条与一批 Code2Video 的成本与挂钟时间。', body: estBody }));
for (const s of SCEN) writeFileSync(join(HERE, `scenario-${s.id}.html`), scenarioPage(s));
for (const m of MODELS) writeFileSync(join(HERE, `model-${m.id}.html`), modelPage(m));
for (const r of RUNS) writeFileSync(join(HERE, `run-${r.run_id}.html`), runPage(r));

console.log(JSON.stringify({ ok: true, pages: 15 + SCEN.length + MODELS.length + RUNS.length, runs: RUNS.length }));
