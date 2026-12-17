import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const DATA = join(HERE, 'data');
const RUNS = JSON.parse(readFileSync(join(DATA, 'runs.json'), 'utf8')).runs;
const SUM = JSON.parse(readFileSync(join(DATA, 'summary.json'), 'utf8'));
const SC = SUM.scoring;              // signals / anchors / evaluators / validation / pass_bar
const SRANKS = new Map((SUM.scenarioRanks || []).map((r) => [r.id, r]));
const MODELS = SUM.models, SCEN = SUM.scenarios;
const M = new Map(MODELS.map((m) => [m.id, m]));
const STACKS = [{ id: 'S1', name: 'HTML / GSAP', short: 'HTML' }, { id: 'S2', name: 'React / Remotion', short: 'Remotion' }];

const esc = (s = '') => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const f2 = (n) => Number(n).toFixed(2);
const pct = (n) => `${(Number(n) * 100).toFixed(0)}%`;
const usd = (n) => { const v = Number(n); const d = v >= 1 ? 2 : v >= 0.01 ? 3 : 4; return `$${v.toFixed(d)}`; };

// 单色相紫热力：只用明度表达数值（避免彩虹铺满面积）
function heat(v, lo = 2.6, hi = 4.6) {
  const t = Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
  const a = [42, 34, 74], b = [139, 123, 255];
  const c = a.map((x, i) => Math.round(x + (b[i] - x) * t));
  return { bg: `rgba(${c.join(',')},${0.10 + 0.42 * t})`, fg: t > 0.55 ? '#efeaff' : `rgb(${Math.max(...c) + 60},${Math.max(...c) + 40},255)` };
}
const heatCell = (v) => { const h = heat(v); return `style="background:${h.bg};color:${h.fg};text-align:center;font-variant-numeric:tabular-nums"`; };

// 95% CI（mock：场景间标准差 / sqrt(n)），样本只有 1 次时不给假区间
function ci(vals) {
  const n = vals.length; const avg = vals.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(vals.reduce((a, v) => a + (v - avg) ** 2, 0) / Math.max(1, n - 1));
  return { avg, half: 1.96 * sd / Math.sqrt(n), n };
}
const AES = MODELS.map((m) => ({ m, ...ci(RUNS.filter((r) => r.model.id === m.id).map((r) => r.metrics.aesthetic)) }));
const aesSorted = [...AES].sort((a, b) => b.avg - a.avg);
// 同档分组：按当前排序键计算重叠区间（CI 重叠即同档）
function groupMap(rows, ciFn) {
  const m = new Map(); let g = 0, hi = Infinity;
  for (const row of [...rows].sort((a, b) => ciFn(b).mid - ciFn(a).mid)) {
    const c = ciFn(row); if (c.mid + c.half < hi) { g++; hi = c.mid - c.half; }
    m.set(row.id, g);
  }
  return m;
}
function wilson(k, n) {
  if (!n) return { mid: 0, half: 0 };
  const p = k / n, z = 1.96, d = 1 + z * z / n;
  const mid = (p + z * z / (2 * n)) / d;
  const half = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d;
  return { mid, half };
}
const passRuns = (id) => { const rs = RUNS.filter((r) => r.model.id === id); return { k: rs.filter((r) => r.pass).length, n: rs.length }; };
const groupsFor = {
  pass_rate: groupMap(MODELS, (m) => { const { k, n } = passRuns(m.id); return wilson(k, n); }),
  aesthetic: groupMap(MODELS, (m) => { const row = AES.find((x) => x.m.id === m.id); return { mid: row.avg, half: row.half }; }),
  cost_per_pass: groupMap(MODELS, (m) => ({ mid: m.cost_per_pass, half: m.cost_per_pass * 0.25 })),
};
const groupCount = (key) => Math.max(...[...(groupsFor[key] || groupsFor.pass_rate).values()]);
const groupLetter = (id, key) => { const g = groupsFor[key] || groupsFor.pass_rate; if (groupCount(key) <= 1) return '—'; return String.fromCharCode(64 + Math.min(26, g.get(id) || 1)); };

const NAV = [['index.html', '总览'], ['watch.html', '看片'], ['scenarios.html', '场景'], ['leaderboard.html', '排行榜'], ['rubric.html', '打分口径'], ['fidelity.html', '保真度'], ['method.html', '方法']];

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
<div class="mockbar"><div class="wrap"><b>示例数据（MOCK）</b> · 所有分数、帧条、失败定位均由脚本生成，用于评审 UI 与数据口径，<b style="color:#ffd88a">不代表任何真实模型表现</b> · 真实跑批后由 <code>bench/score.mjs</code> 产出同结构数据替换</div></div>
${body}
<footer><div class="wrap"><span>Code Video Bench · MIT · 2026</span><span>评测的是「代码生成的短视频」，不是视频生成模型</span></div></footer>
</body></html>`;
}

/* ============ 总览 ============ */
const byPass = [...MODELS].sort((a, b) => b.pass_rate - a.pass_rate);
const byValue = [...MODELS].sort((a, b) => a.cost_per_pass - b.cost_per_pass);
const top3 = aesSorted.slice(0, 3).map((r) => r.m);
const avgTop3 = top3.reduce((a, m) => a + m.cost_per_run, 0) / 3;
const bestValue = byValue[0];
const regRuns = RUNS.filter((r) => r.scenario.regulated);
const regBad = regRuns.filter((r) => !r.metrics.compliant).length;
const stackStats = STACKS.map((st) => {
  const rs = RUNS.filter((r) => r.stack.id === st.id), ok = rs.filter((r) => r.metrics.exec_ok);
  return { ...st, exec: ok.length / rs.length, aes: ok.reduce((a, r) => a + r.metrics.aesthetic, 0) / ok.length, stat: rs.reduce((a, r) => a + r.metrics.static_second_ratio, 0) / rs.length };
});

const indexBody = `<div class="wrap">
<div class="hero">
  <div class="eyebrow">Code-to-Video · Aesthetic Benchmark</div>
  <h1>不看"好不好看"，<em>看代码写出来的片子好不好看</em></h1>
  <p class="lede">同一套题、同一套渲染管线、同一把尺子：让每个大模型自己写代码、自己渲染成片，再逐层量它——能不能跑通、画面动不动、字幕读不读得出、审美几分、第几秒崩。每条分数都能点回源工程、MP4、抽帧与成本。</p>
  <div class="kpis">
    <div class="kpi"><div class="n c1 num">${MODELS.length}</div><div class="l">个模型 · 8 家厂商 · 单价跨度 80×</div></div>
    <div class="kpi"><div class="n c2 num">${SCEN.length}</div><div class="l">个场景 · 45–150 秒 · 合规为一等公民</div></div>
    <div class="kpi"><div class="n c3 num">2</div><div class="l">套渲染栈 · HTML/GSAP 与 Remotion</div></div>
    <div class="kpi"><div class="n c4 num">${RUNS.length}</div><div class="l">条 run · 每格 <b>n=1</b>，不给假置信区间</div></div>
  </div>
</div>

<section>
  <div class="sec-head"><h2><span class="num">01</span>三个先看这里</h2></div>
  <p class="sub">以下三条是从示例数据里算出的<b>演示结论</b>，用来验证"这个榜能不能一眼读出差异"；换真实数据后同一位置自动重算。</p>
  <div class="grid3">
    <div class="card"><div class="k">审美前三 vs 最便宜合格片</div><h3>${esc(top3.map((m) => m.label).join(' · '))}</h3>
      <p>审美前三平均 ${usd(avgTop3)}/条；最便宜的合格片来自 ${esc(bestValue.label)}（${usd(bestValue.cost_per_run)}/条，$/合格片 ${usd(bestValue.cost_per_pass)}）。价差 ${(avgTop3 / Math.max(1e-4, bestValue.cost_per_run)).toFixed(1)} 倍，审美差 ${f2(aesSorted[0].avg - bestValue.aesthetic)} 分。</p>
      <div class="big num" style="color:var(--vi)">${f2(aesSorted[0].avg)}<span style="font-size:13px;color:var(--dim)"> / 5 · ${usd(avgTop3)}/条</span></div></div>
    <div class="card"><div class="k">成本效率</div><h3>$/合格片：${esc(bestValue.label)} 最划算</h3>
      <p>不是 $/条，而是"一条能用的片子花多少钱"。跑不通、违规、或审美不达标的片子不计入分母。</p>
      <div class="big num" style="color:var(--gr)">${usd(bestValue.cost_per_pass)}</div></div>
    <div class="card"><div class="k">合规是一等公民</div><h3>${regBad} / ${regRuns.length} 条触碰合规红线</h3>
      <p>金融、健康、法律、政务四类场景，违规即该条不合格（不是扣分）。示例数据里违规率 ${pct(regBad / regRuns.length)}。</p>
      <div class="big num" style="color:var(--am)">${pct(regBad / regRuns.length)}</div></div>
  </div>
</section>

<section>
  <div class="sec-head"><h2><span class="num">02</span>场景 × 模型：审美分矩阵</h2><a href="watch.html" style="margin-left:auto;font-size:13px;color:var(--cy)">进入看片 →</a></div>
  <p class="sub">横轴 12 场景，纵轴 13 模型。格内数字是<b>该场景加权分</b>（权重按场景不同，见 <a href="rubric.html">打分口径</a>）。颜色只表示同一列内的相对高低——<b>场景之间不做绝对分比较</b>。每格 n=1。点列头进场景页看分项与失败模式。</p>
  <div class="matrix-wrap"><table class="matrix">
    <thead><tr><th style="text-align:left">模型 / 场景（点击列头进该场景看片）</th>${SCEN.map((s) => `<th style="text-align:center;white-space:nowrap"><a href="watch.html?s=${s.id}" style="color:${s.accent}" title="${esc(s.name)} · ${s.duration}s">${esc(s.short)}</a></th>`).join('')}</tr></thead>
    <tbody>${SUM.matrix[0].cells.map((_, mi) => {
      const m = M.get(SUM.matrix[0].cells[mi].model);
      return `<tr><td class="sc">${esc(m.label)} <span class="badge">${m.tier}</span></td>
      ${SUM.matrix.map((row) => { const c = row.cells[mi]; const v = c.weighted ?? c.aesthetic;
        return v > 0 ? `<td class="v" ${heatCell(v)}>${f2(v)}</td>` : `<td class="v" style="text-align:center;color:var(--dim2)">—</td>`; }).join('')}</tr>`;
    }).join('')}</tbody>
  </table></div>
</section>

<section>
  <div class="sec-head"><h2><span class="num">03</span>按场景看片：每个场景，全部模型的片子摆在一起</h2><a href="watch.html" style="margin-left:auto;font-size:13px;color:var(--cy)">进入看片 →</a></div>
  <p class="sub"><b>先自己看，再看分数。</b>点任意一个场景，进去会看到 13 个模型 × 2 套栈共 26 条片子铺在一起，你可以只靠眼睛判断谁好谁坏；我们的指标只作为旁边的一行参考。</p>
  <div class="scgrid">${SCEN.map((s) => {
    const reps = ['S1', 'S2'].map((st) => RUNS.find((r) => r.scenario.id === s.id && r.stack.id === st && r.model.tier === 'T1'));
    return `<a class="sccard" href="watch.html?s=${s.id}"><img src="assets/covers/${s.id}.jpg" alt="" decoding="sync" width="960" height="540"/>
    <div class="b"><div class="t"><span class="n">${esc(s.short)}</span><span class="d num">${s.duration}s</span></div>
    <div class="task">${esc(s.task)}</div>
    <div style="display:flex;gap:6px;margin-top:10px">
      ${reps.map((r) => `<img src="assets/strips/${r.run_id}.jpg" style="width:calc(50% - 3px);border-radius:5px;border:1px solid var(--line)" alt=""/>`).join('')}
    </div>
    <div class="read" style="margin-top:8px;font-family:var(--mono);font-size:11.5px;color:var(--dim)">13 模型 × 2 栈 = 26 条 · 点进去看全部</div></div></a>`;
  }).join('')}</div>
</section>

<section>
  <div class="sec-head"><h2><span class="num">03.5</span>谁打分？（详见 <a href="rubric.html" style="color:var(--cy)">打分口径</a>）</h2></div>
  <p class="sub">四个评审者，各自只能干自己的事：<b>R0 确定性算法出事实</b>（有没有片子、动不动、字幕读不读得出）、<b>R1 参考模型出参考序</b>（DOVER / Q-Align / LAION，分布外所以只当参考）、<b>R2 MLLM 成对评审出偏好</b>（换序防位置偏见）、<b>R3 人类盲投出金标准</b>。任何自动指标必须在人类排序上 Kendall τ ≥ 0.5 才准进主榜。</p>
  <div class="grid3">
    <div class="card"><div class="k">R0 · 确定性</div><h3>10 个可观察信号</h3><p>美观 4（构图/配色/排印/密度）+ 表现力 3（语义承载/视觉化/可读性）+ 张力 3（节奏/剪辑/积累-释放）。全部本地 CPU 计算，$0。</p></div>
    <div class="card"><div class="k">R2 + R3 · 人机</div><h3>MLLM 只判"谁更好"</h3><p>不判绝对分（模型给分系统性偏高）；时序与镜头轨迹不让 MLLM 判（FrontierVideo 已证不可靠）。人类每场景抽 8 条盲投做锚。</p></div>
    <div class="card"><div class="k">证伪</div><h3>6 道检验关卡</h3><p>人类一致性 τ、20 条故意崩坏的已知答案集、R0 重复性方差必须为 0、评审者 α ≥ 0.667、双家族裁判 Spearman ≥ 0.6、权重扰动 ±20% 看名次是否翻转。</p></div>
  </div>
</section>

<section>
  <div class="sec-head"><h2><span class="num">04</span>两套栈，差距有多大</h2></div>
  <p class="sub">同一模型换渲染栈，分数会动。这是"能力是否被栈绑架"的直接检验：HTML/GSAP 训练数据最厚、渲染最快；Remotion 生态最大，但多一层打包与运行时。</p>
  <div class="grid3">
    ${stackStats.map((st) => `<div class="card"><div class="k">${esc(st.name)}</div><h3>执行成功率 ${pct(st.exec)}</h3><p>审美均值 ${f2(st.aes)} · 静止秒比均值 ${pct(st.stat)}</p><div class="big num" style="color:${st.exec > 0.9 ? 'var(--gr)' : 'var(--am)'}">${pct(st.exec)}</div></div>`).join('')}
    <div class="card"><div class="k">读法</div><h3>先看层 A，再看层 C</h3><p>跑不通的片子不该进审美比较。页面永远先给 <b>exec</b>，再给 <b>审美</b>——顺序反了就会把"崩掉的片子"误读成"丑的片子"。</p><div class="big" style="color:var(--cy)">A → C</div></div>
  </div>
</section>
</div>`;

/* ============ 排行榜（三份静态变体，不靠 JS 排序） ============ */
const COLS = [
  { k: 'exec_rate', label: 'exec', dir: '↑', long: '层 A 执行成功率' },
  { k: 'aesthetic', label: '审美', dir: '↑', long: '只在执行成功的片子上算' },
  { k: 'static_second_ratio', label: '静止秒', dir: '↓', long: '越低越好，爆款要求 <25%' },
  { k: 'ocr_coverage', label: 'OCR', dir: '↑', long: '字幕被读出的比例' },
  { k: 'compliance_rate', label: '合规', dir: '↑', long: '仅受管场景有意义' },
  { k: 'pass_rate', label: '合格率', dir: '↑', long: '层 A 全过且审美 ≥3.0' },
  { k: 'cost_per_run', label: '$/条', dir: '↓', long: '按实测 token 计' },
  { k: 'cost_per_pass', label: '$/合格片', dir: '↓', long: '分母只算合格片' },
];
function cellHTML(m, k) {
  const v = m[k];
  if (k === 'aesthetic') {
    const row = AES.find((x) => x.m.id === m.id);
    return `<span class="num" style="color:var(--vi);font-weight:700">${f2(v)}</span><span class="ci n1">±${f2(row.half)} · n=${row.n}</span>`;
  }
  if (k === 'exec_rate' || k === 'compliance_rate' || k === 'pass_rate') return `<span class="bar"><i style="width:${v * 100}%"></i></span> <span class="num">${pct(v)}</span>`;
  if (k === 'static_second_ratio') return `<span class="num">${pct(v)}</span>`;
  if (k === 'ocr_coverage') return `<span class="num">${(v * 100).toFixed(1)}%</span>`;
  if (k === 'cost_per_run' || k === 'cost_per_pass') return `<span class="num">${usd(v)}</span>`;
  return `<span class="num">${Number(v).toFixed(2)}</span>`;
}
function lbPage(sortKey, title, note, file) {
  const rows = [...MODELS].sort((a, b) => (sortKey === 'aesthetic' ? (b.aesthetic - a.aesthetic) : sortKey === 'cost_per_pass' ? (a.cost_per_pass - b.cost_per_pass) : (b.pass_rate - a.pass_rate))).sort(() => 0);
  const sorted = sortKey === 'aesthetic'
    ? [...MODELS].sort((a, b) => AES.find((x) => x.m.id === b.id).avg - AES.find((x) => x.m.id === a.id).avg)
    : sortKey === 'cost_per_pass'
      ? [...MODELS].sort((a, b) => a.cost_per_pass - b.cost_per_pass)
      : [...MODELS].sort((a, b) => b.pass_rate - a.pass_rate);
  return page({ title, path: 'leaderboard.html', desc: note, body: `<div class="wrap">
<div class="hero" style="padding-bottom:12px"><div class="eyebrow">Leaderboard</div><h1 style="font-size:clamp(26px,3.2vw,40px)">${esc(title)}</h1>
<p class="lede">${note}</p>
${groupCount(sortKey) <= 1 ? `<p class="sub" style="margin:10px 0 0;color:var(--am)">⚠ 本轮该排序键的 95% CI 在 13 个模型间<b>全部重叠</b>，因此不分档、也不宣称名次高下。这是样本量的真实限制（每模型 n=24），要分档需要 P3 的重复采样。</p>` : ''}
<div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap">
  <a class="tab ${sortKey === 'pass_rate' ? 'on' : ''}" href="leaderboard.html">按合格率</a>
  <a class="tab ${sortKey === 'aesthetic' ? 'on' : ''}" href="leaderboard-aesthetic.html">按审美</a>
  <a class="tab ${sortKey === 'cost_per_pass' ? 'on' : ''}" href="leaderboard-cost.html">按 $/合格片</a>
</div></div>
<section style="padding-top:10px">
<div style="overflow-x:auto"><table class="data"><thead><tr>
  <th class="no">#</th><th class="no">同档</th><th>模型</th><th>档</th><th>通道</th>
  ${COLS.map((c) => `<th class="no" title="${esc(c.long)}">${esc(c.label)}<span class="dir">${c.dir}</span></th>`).join('')}
</tr></thead><tbody>
${sorted.map((m, i) => `<tr><td class="num" style="color:var(--dim2)">${i + 1}</td>
<td><span class="badge grp" title="按当前排序键计算的 95% CI，重叠即为同档，档内不可区分">${groupLetter(m.id, sortKey)}</span></td>
<td style="font-weight:600"><a href="run-p1-A-S1-${m.id}-raw-1.html">${esc(m.label)}</a><div style="font-size:11px;color:var(--dim2);font-family:var(--mono)">${esc(m.vendor)}</div></td>
<td><span class="badge">${m.tier}</span></td>
<td class="num" style="color:${m.route === 'builtin' ? 'var(--am)' : 'var(--cy)'}">${m.route === 'builtin' ? '火山内置' : 'OpenRouter'}</td>
${COLS.map((c) => `<td>${cellHTML(m, c.k)}</td>`).join('')}
</tr>`).join('')}
</tbody></table></div>
<p class="sub" style="margin-top:14px">方向标注：<b>↑ 越高越好</b>，<b>↓ 越低越好</b>。「同档」用字母表示：<b>CI 重叠的模型合并同档，档内不宣称高下</b>。审美列的 ± 是 95% CI（按 12 个场景的离散度估计）；若某模型只有 1 次采样则只写 <code>n=1</code> 并置灰，不给假区间。</p>
<div class="grid3" style="margin-top:6px">
  <div class="card"><div class="k">为什么没有总分</div><h3>不做单一加权总分</h3><p>不同用途要的权重完全不同：广告片看前 3 秒，教学片看语义正确。总分会把用途差异抹掉，所以只给分项 + 合格率。</p></div>
  <div class="card"><div class="k">为什么 13 行</div><h3>只放主表，不铺彩虹</h3><p>每个模型一行；两套栈的差异进对比板与单条页。密集表默认列少、可横滚，避免"全列平铺"看不清。</p></div>
  <div class="card"><div class="k">成本口径</div><h3>实测 token，不估算</h3><p>$/条 与 $/合格片 都由 run.json 里的真实 token 与官方价目算出，价目变更可 diff。</p></div>
</div>
</section></div>` });
}

/* ============ 看片（主入口） ============ */
const watchBody = `<div class="wrap">
<div class="hero" style="padding-bottom:8px"><div class="eyebrow">Watch first</div>
<h1 style="font-size:clamp(26px,3.4vw,44px)">先自己看，<em>再看分数</em></h1>
<p class="lede">选一个场景，把 13 个模型 × 2 套渲染栈的片子摆在一起。<b>你完全可以不看我们的分数</b>——觉得哪条好就点进去看它的源工程与失败定位。下面那行指标只是参考，不是判决。</p></div>

<div class="watchbar">
  <div class="wb-row" id="scen"></div>
  <div class="wb-row" style="margin-top:10px">
    <span class="wb-label">渲染栈</span>
    <div id="stk" style="display:flex;gap:6px"></div>
    <span class="wb-label" style="margin-left:18px">排序</span>
    <div id="sort" style="display:flex;gap:6px"></div>
    <span class="wb-label" style="margin-left:auto" id="count"></span>
  </div>
</div>

<div class="watchnote" id="note"></div>
<div class="watchgrid" id="grid"></div>

<section style="padding-top:34px"><div class="sec-head"><h2><span class="num">参考</span>这些数字是怎么来的</h2><a href="rubric.html" style="margin-left:auto;font-size:13px;color:var(--cy)">完整打分口径 →</a></div>
<div class="grid3">
  <div class="card"><div class="k">先看层 A</div><h3>有没有片子</h3><p>渲染失败、超时、黑屏的格子标红，不参与比较。没有片子就谈不上好看。</p></div>
  <div class="card"><div class="k">再看层 B</div><h3>画面动不动</h3><p>静止秒比 &gt; 25% 的片子观众会滑走。运动密度是"每秒有多少视觉变化"，不是"特效多不多"。</p></div>
  <div class="card"><div class="k">最后看层 C/D</div><h3>好不好看 / 说没说对</h3><p>10 个可观察信号按场景权重合成；四类受管场景里合规违规一票否决。</p></div>
</div></section></div>
<script>
const RUNS=${JSON.stringify(RUNS.map((r) => ({ id: r.run_id, model: r.model.label, mid: r.model.id, tier: r.model.tier, vendor: r.model.vendor, st: r.stack.id, stn: r.stack.short, sc: r.scenario.id, scs: r.scenario.short, scn: r.scenario.name, accent: r.scenario.accent, task: r.task, dur: r.scenario.duration, pass: r.pass, fail: r.failure, cost: r.cost_usd, w: r.metrics.weighted_score, a: r.metrics.aesthetic, stat: r.metrics.static_second_ratio, it: r.metrics.iterations_to_first_render, ocr: r.metrics.ocr_coverage })))};
const SCEN=${JSON.stringify(SCEN.map((s) => ({ id: s.id, short: s.short, name: s.name, accent: s.accent, task: s.task, duration: s.duration, weighted: s.regulated ? '受管' : null })))};
const q = new URLSearchParams(location.search);
let sc = q.get('s') && SCEN.some(x => x.id === q.get('s')) ? q.get('s') : 'H';
let stk = 'all', sort = 'default';

function render() {
  document.querySelectorAll('#scen button').forEach(b => b.classList.toggle('on', b.dataset.id === sc));
  document.querySelectorAll('[data-stk]').forEach(b => b.classList.toggle('on', b.dataset.stk === stk));
  document.querySelectorAll('[data-sort]').forEach(b => b.classList.toggle('on', b.dataset.sort === sort));

  let rows = RUNS.filter(r => r.sc === sc && (stk === 'all' || r.st === stk));
  if (sort === 'score') rows = rows.slice().sort((a, b) => b.w - a.w);
  if (sort === 'cost') rows = rows.slice().sort((a, b) => a.cost - b.cost);
  const meta = SCEN.find(s => s.id === sc);
  document.querySelector('#count').textContent = rows.length + ' 条片子';
  document.querySelector('#note').innerHTML =
    '<b style="color:' + meta.accent + '">' + meta.short + '</b> · ' + meta.duration + 's · ' + meta.task +
    '<span style="color:var(--dim2)"> — 先自己比，觉得好的点进去看证据；下面的分数仅供参考</span>';

  document.querySelector('#grid').innerHTML = rows.map((r, i) => {
    const shown = sort !== 'default';
    return '<a class="wvideo ' + (r.fail ? 'bad' : '') + '" href="run-' + r.id + '.html">' +
      '<div class="frame"><img src="assets/strips/' + r.id + '.jpg" alt=""/>' +
        '<div class="fbar"><span class="fleft">' + (shown ? '#' + (i + 1) + ' · ' : '') + r.model + '</span>' +
        '<span class="fright">' + r.stn + ' · ' + r.dur + 's</span></div>' +
        '<div class="play">▶</div>' +
      '</div>' +
      '<div class="ref"><span class="ref-tag">参考</span>' +
        '<span class="num">加权 ' + r.w.toFixed(2) + '</span>' +
        '<span class="num dim">审美 ' + (r.fail ? '—' : r.a.toFixed(2)) + '</span>' +
        '<span class="num dim">静止 ' + (r.stat * 100).toFixed(0) + '%</span>' +
        '<span class="num dim">' + (r.fail ? '✗ ' + r.fail : '合格') + '</span>' +
      '</div></a>';
  }).join('');
}
document.querySelector('#scen').innerHTML = SCEN.map(s => '<button class="tab" data-id="' + s.id + '">' + s.short + ' <span style="opacity:.6">' + s.duration + 's</span></button>').join('');
document.querySelector('#stk').innerHTML = [['all', '全部'], ['S1', 'HTML/GSAP'], ['S2', 'Remotion']].map(([k, t]) => '<button class="tab" data-stk="' + k + '">' + t + '</button>').join('');
document.querySelector('#sort').innerHTML = [['default', '模型顺序'], ['score', '按参考分'], ['cost', '按成本']].map(([k, t]) => '<button class="tab" data-sort="' + k + '">' + t + '</button>').join('');
document.querySelectorAll('#scen button').forEach(b => b.onclick = () => { sc = b.dataset.id; render(); });
document.querySelectorAll('[data-stk]').forEach(b => b.onclick = () => { stk = b.dataset.stk; render(); });
document.querySelectorAll('[data-sort]').forEach(b => b.onclick = () => { sort = b.dataset.sort; render(); });
render();
</script>`;

/* ============ 场景 ============ */
const scenBody = `<div class="wrap"><div class="hero" style="padding-bottom:14px"><div class="eyebrow">Scenarios</div>
<h1 style="font-size:clamp(26px,3.2vw,40px)">12 个场景</h1>
<p class="lede">场景是评测主轴：买家的原话是"我这条 45 秒广告片该用哪个模型"，不是"数学题该用谁"。时长 45 / 60 / 90 / 120 / 150 秒是刻意分档的——对应广告片、短视频、图解、微课、深度科普五种真实工作流。</p></div>
<section style="padding-top:4px"><div class="scgrid">
${SCEN.map((s) => {
  const ranks = [...MODELS].map((m) => {
    const rs = RUNS.filter((r) => r.scenario.id === s.id && r.model.id === m.id);
    const ok = rs.filter((r) => r.metrics.exec_ok);
    return { m, v: ok.length ? ok.reduce((a, r) => a + r.metrics.aesthetic, 0) / ok.length : 0 };
  }).sort((a, b) => b.v - a.v).slice(0, 3);
  return `<div class="sccard" id="${s.id}"><img src="assets/covers/${s.id}.jpg" alt="" decoding="sync" width="960" height="540"/>
  <div class="b"><div class="t"><span class="d" style="color:var(--dim2)">13 模型 × 2 栈 = 26 条</span><a href="watch.html?s=${s.id}" class="d" style="color:var(--cy)">看这个场景 →</a></div>
  <div class="top" style="margin-top:8px">${ranks.map((t, i) => `<span class="chip" style="border-color:${s.accent}55;color:${s.accent}">#${i + 1} ${esc(t.m.label)} <span class="num">${f2(t.v)}</span></span>`).join('')}</div>
  </div></div>`;
}).join('')}
</div></section></div>`;

/* ============ 作品墙 ============ */
const runsBody = `<div class="wrap"><div class="hero" style="padding-bottom:10px"><div class="eyebrow">Film wall</div>
<h1 style="font-size:clamp(26px,3.2vw,40px)">作品墙</h1>
<p class="lede">${RUNS.length} 条 run 的抽帧条。点任意一条进证据页：源工程、成片、12 帧 contact sheet、失败定位、成本明细。</p></div>
<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:18px" id="f">
<button class="tab on" data-id="all">全部</button>${SCEN.map((s) => `<button class="tab" data-id="${s.id}">${esc(s.name)} <span style="opacity:.6">${s.duration}s</span></button>`).join('')}</div>
<div class="board" id="w"></div></div>
<script>
const R=${JSON.stringify(RUNS.map((r) => ({ id: r.run_id, m: r.model.label, t: r.model.tier, sc: r.scenario.id, pass: r.pass, a: r.metrics.aesthetic, cost: r.cost_usd, fail: r.failure, ac: r.scenario.accent, st: r.stack.short, scs: r.scenario.short })))};
let f='all';
function paint(){document.querySelectorAll('#f button').forEach(b=>b.classList.toggle('on',b.dataset.id===f));
 const rows=R.filter(r=>f==='all'||r.sc===f);
 document.querySelector('#w').innerHTML=rows.map(r=>'<a class="tile" href="run-'+r.id+'.html"><img src="assets/strips/'+r.id+'.jpg" alt=""><div class="tb"><div class="row1"><span class="name">'+r.m+'</span><span class="tier">'+r.t+'</span></div><div class="chips"><span class="chip '+(r.pass?'g':'r')+'">'+(r.pass?'合格':'不合格')+'</span><span class="chip">'+r.scs+' · '+r.st+'</span><span class="chip num" style="color:'+r.ac+'">审美 '+r.a.toFixed(2)+'</span><span class="chip num">$'+r.cost.toFixed(3)+'</span></div>'+(r.fail?'<div class="fire">✗ '+r.fail+'</div>':'')+'</div></a>').join('');}
document.querySelectorAll('#f button').forEach(b=>b.onclick=()=>{f=b.dataset.id;paint();});
paint();
</script>`;

/* ============ 保真度 ============ */
const FID = [
  ['P1', '已知答案集', 20, '模型必须稳定答对', '通过'],
  ['P2', 'Tokenizer 指纹', 6, '同文本 token 数偏离官方 tokenizer', '通过'],
  ['P3', '拒绝与边界行为', 8, '版权/越权/拒答的家族措辞特征', '通过'],
  ['P4', 'logprobs 分布', 10, '与官方基线分布的 JS 距离', '跳过（路由不给 logprobs）'],
  ['P5', '代际差', 6, '同 prompt 下各代模型的过期知识表现', '通过'],
  ['P6', '延迟/吞吐画像', 20, '首 token 延迟与 tok/s 分布', '通过'],
];
const fidBody = `<div class="wrap"><div class="hero" style="padding-bottom:12px"><div class="eyebrow">Model fidelity</div>
<h1 style="font-size:clamp(26px,3.2vw,40px)">保真度探针</h1>
<p class="lede">一个榜单说"GPT-6.3 Astra 得几分"，前提是<b>那真的是 GPT-6.3 Astra</b>。每轮跑批前先过六项探针（约 70 次短请求，成本可忽略），结果落盘并在榜页标注"本轮通过 5/6 项"。</p></div>
<section style="padding-top:4px">
<table class="data"><thead><tr><th class="no">#</th><th>探针</th><th>样本</th><th>测什么</th><th>本轮结果</th></tr></thead><tbody>
${FID.map((r) => `<tr><td class="num" style="color:var(--dim2)">${r[0]}</td><td style="font-weight:600">${esc(r[1])}</td><td class="num">${r[2]}</td><td style="color:var(--dim)">${esc(r[3])}</td><td style="color:${r[4] === '通过' ? 'var(--gr)' : 'var(--am)'};font-family:var(--mono);font-size:12px">${esc(r[4])}</td></tr>`).join('')}
</tbody></table>
<p class="sub" style="margin-top:16px">没有一项探针是决定性的，六项合起来能挡住绝大多数"换模型 / 换 tokenizer / 用旧代顶新代"。P4 在 OpenRouter 路由下拿不到 logprobs，如实标为跳过，不假装通过。</p>
<div class="grid3" style="margin-top:4px">
  <div class="card"><div class="k">为什么做这个</div><h3>上游可信度只到这里为止</h3><p>只对"能观测到的部分"负责。探针结果、provider 回执、模型 id 全部落进 run.json，任何人可复核。</p></div>
  <div class="card"><div class="k">路由记录</div><h3>每条 run 记 provider</h3><p>请求锁定 <code>allow_fallbacks:false</code>；响应里的 provider 字段写入 run.json，避免"以为在测 A 其实路由到了 B"。</p></div>
  <div class="card"><div class="k">口径说明</div><h3>拿不到原生 thinking 字段</h3><p>Claude 系列经 OpenRouter 走 OpenAI 兼容层，原生 thinking / tool_use 字段不可得。这是口径的一部分。</p></div>
</div></section></div>`;

/* ============ 方法 ============ */
const layers = [
  ['层 A · 交付门槛', 'exec_rate / spec_compliance / rebuild_ok', '跑不通就没有片子，没有片子就没有审美可比。分阶段归因：依赖、语法、运行时、超时、黑屏无输出。'],
  ['层 B · 画面体检', '死帧率 / 静止秒比 / 运动密度 / 亮度对比色组 / 字幕 OCR', '全部确定性、零 GPU。字幕可读性用多尺度 OCR（超大字与竖排需特殊处理）。'],
  ['层 C · 审美与设计', '审美三源共识 / 字体版式 / 动效设计 / beat 时序对齐', '三源 = 美学预测模型 + 视频质量模型 + VLM rubric。三者不一致就标 disagreement，不强行合并。'],
  ['层 D · 语义与风格', '必讲要点覆盖 / 风格合规 / 合规红线', '金融、健康、法律、政务四类：违规即该条不合格。'],
];
const methodBody = `<div class="wrap"><div class="hero" style="padding-bottom:14px"><div class="eyebrow">Method</div>
<h1 style="font-size:clamp(26px,3.2vw,40px)">方法与局限</h1>
<p class="lede">评测的是「文本大模型写代码 → 渲染成短视频」这条链路，不是图像或视频生成模型。四层指标，先门槛后审美。</p></div>
<section style="padding-top:4px">
${layers.map(([t, m, d]) => `<div class="card" style="margin-bottom:12px"><div class="k">${t}</div><h3 style="margin:8px 0 6px">${esc(m)}</h3><p>${esc(d)}</p></div>`).join('')}
</section>
<section><div class="sec-head"><h2><span class="num">口径</span>已定死的 10 条</h2></div>
<table class="data"><thead><tr><th class="no">#</th><th>事项</th><th>决定</th><th>理由</th></tr></thead><tbody>
${[['冒烟题', 'A 场景首题：傅里叶变换', '抽象→具象最难，一眼看出"只会写字"'], ['P0 时长', '150s（A 场景档位）', '不为省时间改规格，改了 P1 就不可比'], ['skill 组', 'P0 不加，P2 加', '一次只引入一个变量'], ['对比板', '5 帧/格（10/30/50/70/90%）', '够看节奏，图不过大'], ['竖屏子集', '仅 H、L', '抖音主战场；其余符合小红书中长视频'], ['合格片', '层 A 全过 且 审美 ≥ 3.0', '成本指标用 $/合格片'], ['重复次数', 'P1 每条 1 次，P3 起 3 次', '先定序，再出 CI'], ['人类盲评', 'P2 抽 30 条 × 2 人 × 盲评', '先验自动指标与人的相关性'], ['单条超时', '20 分钟', 'Astra 持续模式可跑一天'], ['采样', '1 次，不重试择优', '重试会抹掉"能不能一次做对"']]
.map((r, i) => `<tr><td class="num" style="color:var(--dim2)">${i + 1}</td><td style="font-weight:600">${esc(r[0])}</td><td class="num">${esc(r[1])}</td><td style="color:var(--dim)">${esc(r[2])}</td></tr>`).join('')}
</tbody></table></section>
<section><div class="sec-head"><h2><span class="num">诚实</span>现在还不成立的部分</h2></div>
<div class="grid3">
<div class="card"><div class="k">数据</div><h3>本站当前是 MOCK</h3><p>所有分数与帧条由脚本生成，只用于验证 UI 与数据口径。真实跑批后替换，页面结构不变。</p></div>
<div class="card"><div class="k">样本</div><h3>每格 n=1</h3><p>P1 阶段每 (模型, 场景, 栈) 只生成 1 次，没有统计显著性；分数只看差异方向，不是质量定论。</p></div>
<div class="card"><div class="k">审美</div><h3>三源不一致照样存在</h3><p>不一致时标 disagreement 并进人工复核池，不取平均掩盖分歧。</p></div>
</div></section>
<section><div class="sec-head"><h2><span class="num">复现</span>一条命令</h2></div>
<pre class="code"><span class="c"># 生成（每 (模型, 场景, 栈) 一次，不重试）</span>
node bench/runner.mjs --scenario A --stack S1 --model gpt-6.3-astra

<span class="c"># 打分（层 A/B 确定性指标）</span>
node bench/score.mjs

<span class="c"># 聚合 + 重建站点</span>
node bench/aggregate.mjs && node site/build.mjs</pre></section></div>`;

/* ============ run 证据页 ============ */
function runPage(r) {
  const m = r.model, sc = r.scenario, met = r.metrics;
  const verdict = !met.exec_ok
    ? `<div class="verdict"><span class="badge bad">RENDER FAILED</span><span class="v">这条没能产出成片：${esc(r.failure || 'exec_failed')}。不进审美比较。</span></div>`
    : !met.compliant
      ? `<div class="verdict"><span class="badge bad">合规违规</span><span class="v">成片能跑，但触碰了 ${esc(sc.name)} 的合规红线，判不合格。</span></div>`
      : `<div class="verdict"><span class="badge grp">${met.aesthetic >= 3 ? '合格' : '审美不达标'}</span><span class="v">审美 ${f2(met.aesthetic)} / 5 · 静止秒 ${pct(met.static_second_ratio)} · 第 ${met.iterations_to_first_render} 次迭代出片 · ${usd(r.cost_usd)}</span></div>`;
  const issues = [];
  if (!met.exec_ok) issues.push(['层 A', '渲染未产出 MP4（依赖/运行时/超时）']);
  if (met.static_second_ratio > 0.25) issues.push(['层 B', `静止秒比 ${pct(met.static_second_ratio)} 超过 25% 红线：约 ${(met.static_second_ratio * sc.duration).toFixed(0)}s 无有效运动`]);
  if (met.dead_frame_rate > 0) issues.push(['层 B', `死帧率 ${f2(met.dead_frame_rate)}%：存在黑屏/纯色帧`]);
  if (met.ocr_coverage < 0.95) issues.push(['层 B', `字幕 OCR 覆盖率 ${pct(met.ocr_coverage)}：部分字幕被裁切或对比度不足`]);
  if (met.aesthetic < 3.0) issues.push(['层 C', `审美 ${f2(met.aesthetic)} 低于合格线 3.0`]);
  if (!met.compliant) issues.push(['层 D', '触碰合规红线（不得承诺/不得建议/不得错政策）']);
  if (!met.rebuild_ok) issues.push(['层 A', '干净目录重建失败：README 里的重建命令跑不通']);
  const evidence = [
    ['video.mp4', `${met.duration_s}s · 1920×1080 · 30fps（mock 未生成真实文件）`],
    ['source/README.md', '一条命令重建源工程'],
    ['source/ (tree)', '模型写出的 composition 与素材'],
    ['render.log', '渲染器 stdout/stderr 全文'],
    ['score.json', '层 A/B 全部指标原始值'],
    ['run.json', 'prompt / 参数 / token / provider / 成本'],
  ];
  return page({
    title: `${m.label} · ${sc.name}`, path: 'runs.html', desc: `${m.label} 在 ${sc.name} 上的证据页`,
    body: `<div class="wrap"><div class="hero" style="padding-bottom:6px"><div class="eyebrow">run evidence</div>
<h1 style="font-size:clamp(22px,2.6vw,32px)">${esc(m.label)} <span style="color:var(--dim);font-weight:400">/</span> ${esc(sc.name)} <span style="color:var(--dim);font-weight:400">/</span> ${r.stack.name}</h1>
<p class="lede" style="margin-top:8px"><code style="font-family:var(--mono);font-size:12px;color:var(--dim2)">${esc(r.run_id)}</code> · 任务：${esc(r.task)}</p></div>
<section style="padding-top:10px">${verdict}</section>
<section><div class="sec-head"><h2><span class="num">01</span>崩在哪（按四层归因）</h2></div>
${issues.length ? `<div class="panel"><div class="tl">${issues.map(([l, d]) => `<div class="it bad"><span class="t">${l}</span><span class="d">${esc(d)}</span></div>`).join('')}</div></div>`
    : `<div class="panel"><p style="color:var(--gr)">四层全部通过：有片子、画面在动、字幕可读、审美过线、合规无问题。</p></div>`}
</section>
<section><div class="sec-head"><h2><span class="num">02</span>指标</h2></div>
<div class="runhead" style="padding:0">
<div class="panel"><img class="strip" src="assets/strips/${r.run_id}.jpg" alt=""/></div>
<div class="panel"><div class="kv">
  <div class="k">model</div><div class="v">${esc(m.id)}</div>
  <div class="k">tier</div><div class="v">${m.tier}</div>
  <div class="k">route</div><div class="v">${m.route === 'builtin' ? '火山内置' : 'OpenRouter'}</div>
  <div class="k">duration</div><div class="v">${met.duration_s}s / ${sc.duration}s</div>
  <div class="k">static sec ↓</div><div class="v" style="color:${met.static_second_ratio > 0.25 ? 'var(--rd)' : 'var(--gr)'}">${pct(met.static_second_ratio)}</div>
  <div class="k">motion ↑</div><div class="v">${f2(met.motion_density)}</div>
  <div class="k">dead frames ↓</div><div class="v">${f2(met.dead_frame_rate)}%</div>
  <div class="k">ocr cover ↑</div><div class="v">${pct(met.ocr_coverage)}</div>
  <div class="k">aesthetic ↑</div><div class="v">${f2(met.aesthetic)} / 5</div>
  <div class="k">compliant</div><div class="v" style="color:${met.compliant ? 'var(--gr)' : 'var(--rd)'}">${met.compliant ? 'yes' : 'no'}</div>
  <div class="k">tokens</div><div class="v">${r.tokens.in_k}k in / ${r.tokens.out_k}k out</div>
  <div class="k">cost</div><div class="v">${usd(r.cost_usd)}</div>
</div></div></div></section>
<section><div class="sec-head"><h2><span class="num">03</span>12 帧 Contact Sheet</h2><span class="sub" style="margin:0">异常帧红描边 · 每帧烧印时间码</span></div>
<img class="strip" src="assets/contact/${r.run_id}.jpg" alt="12 帧"/>
<p class="sub" style="margin-top:10px">抽帧率 1/12 片长。红框表示该帧落在异常区段（静止段 / 死帧 / 字幕不可读）。</p></section>
<section><div class="sec-head"><h2><span class="num">04</span>证据文件</h2></div>
<details class="drawer" open><summary>展开全部证据（6 项）</summary>
<div class="body">${evidence.map(([f, d]) => `<div class="evidence"><div class="fn">${esc(f)}</div><div class="ds">${esc(d)}</div></div>`).join('')}</div></details>
<p class="sub" style="margin-top:10px">真实跑批后，这里每一项都是可下载的实体文件；日志不上首屏，只放在抽屉里。</p></section></div>`,
  });
}

/* ============ 场景详情页 ============ */
const SIGNAL_GROUPS = [['A', '美观', ['A1', 'A2', 'A3', 'A4']], ['E', '表现力', ['E1', 'E2', 'E3']], ['T', '张力', ['T1', 'T2', 'T3']]];
function scenarioPage(s) {
  const R = SRANKS.get(s.id) || { rows: [], fails: {}, weights: SC.scenario_weights[s.id] };
  const W = R.weights || SC.scenario_weights[s.id];
  const runsHere = RUNS.filter((r) => r.scenario.id === s.id);
  const failList = Object.entries(R.fails || {}).sort((a, b) => b[1] - a[1]);
  return page({
    title: `${s.name} · ${s.duration}s`, path: 'scenarios.html',
    desc: `${s.name}：${s.duration} 秒，13 模型 × 2 栈，按该场景权重打分。`,
    body: `<div class="wrap">
<div class="hero" style="padding-bottom:8px"><div class="eyebrow">Scenario</div>
<h1 style="font-size:clamp(24px,3vw,38px)">${esc(s.name)}<span style="font-size:.5em;color:var(--dim);font-weight:400"> · ${s.duration}s · ${s.aspect}</span></h1>
<p class="lede">任务：${esc(s.task)}　视觉语法：${esc(s.grammar)}${s.regulated ? '　<span class="badge warn">合规硬约束</span>' : ''}</p></div>

<section style="padding-top:6px">
<div class="sec-head"><h2><span class="num">权重</span>这个场景更看重什么</h2><span class="sub" style="margin:0">${esc(W.why)}</span></div>
<div class="kpis" style="grid-template-columns:repeat(4,1fr);margin-top:4px">
  <div class="kpi"><div class="n num" style="color:var(--vi)">${W.A}%</div><div class="l">美观</div></div>
  <div class="kpi"><div class="n num" style="color:var(--cy)">${W.E}%</div><div class="l">表现力</div></div>
  <div class="kpi"><div class="n num" style="color:var(--pk)">${W.T}%</div><div class="l">张力</div></div>
  <div class="kpi"><div class="n num" style="color:${s.regulated ? 'var(--am)' : 'var(--dim)'}">${W.compliance}%</div><div class="l">合规${s.regulated ? '（违规一票否决）' : ''}</div></div>
</div>
</section>

<section>
<div class="sec-head"><h2><span class="num">01</span>13 模型 × 2 栈（按本场景加权分排序）</h2><span class="sub" style="margin:0">n=2 / 模型（每栈 1 条）</span></div>
<div style="overflow-x:auto"><table class="data"><thead><tr>
<th class="no">#</th><th>模型</th><th>档</th><th class="no">加权 ↑</th><th class="no">exec ↑</th>
${SIGNAL_GROUPS.map(([, g]) => `<th class="no">${g}</th>`).join('')}
<th class="no">静止秒 ↓</th><th class="no">合格</th>
</tr></thead><tbody>
${R.rows.map((r, i) => `<tr>
<td class="num" style="color:var(--dim2)">${i + 1}</td>
<td style="font-weight:600">${esc(r.label)}</td>
<td><span class="badge">${r.tier}</span></td>
<td><span class="num" style="color:${heat(r.weighted).fg};font-weight:700;background:${heat(r.weighted).bg};padding:1px 6px;border-radius:4px">${f2(r.weighted)}</span></td>
<td class="num">${pct(r.exec)}</td>
${SIGNAL_GROUPS.map(([, , keys]) => `<td class="num" style="color:var(--dim)">${(keys.reduce((a, k) => a + (r.signals[k] || 0), 0) / keys.length).toFixed(2)}</td>`).join('')}
<td class="num">${(runsHere.filter((x) => x.model.id === r.model).reduce((a, x) => a + x.metrics.static_second_ratio, 0) / runsHere.filter((x) => x.model.id === r.model).length * 100).toFixed(0)}%</td>
<td class="num">${r.pass}/${r.n}</td>
</tr>`).join('')}
</tbody></table></div>
<p class="sub" style="margin-top:12px">三列分项（美观/表现力/张力）是该组 3–4 个信号的平均锚点分（1–5）。加权分才用于排序——同一个模型在 45s 广告与 150s 科普上的名次不同，这是设计意图，不是 bug。</p>
</section>

<section>
<div class="sec-head"><h2><span class="num">02</span>这个场景的失败模式</h2></div>
${failList.length ? `<div class="panel"><div class="kv" style="grid-template-columns:1fr auto">
${failList.map(([f, n]) => `<div class="k" style="font-family:var(--mono);text-transform:none;font-size:12.5px">${esc(f)}</div><div class="v">${n} 条</div>`).join('')}
</div></div>` : '<div class="panel"><p style="color:var(--gr)">本场景暂无失败（mock 未模拟）。</p></div>'}
<p class="sub" style="margin-top:12px">失败模式是<b>最有价值的产物</b>：它告诉你"这一类题最容易死在哪"，比名次更能指导下一步。</p>
</section>

<section>
<div class="sec-head"><h2><span class="num">03</span>抽帧对比</h2><a href="compare.html" style="margin-left:auto;font-size:13px;color:var(--cy)">打开对比板 →</a></div>
<div class="board">${R.rows.flatMap((row) => STACKS.map((st) => {
  const r = RUNS.find((x) => x.scenario.id === s.id && x.model.id === row.model && x.stack.id === st.id);
  if (!r) return '';
  return `<a class="tile" href="run-${r.run_id}.html"><img src="assets/strips/${r.run_id}.jpg" alt=""/><div class="tb"><div class="row1"><span class="name">${esc(row.label)}</span><span class="tier">${st.short}</span></div><div class="chips"><span class="chip num">加权 ${f2(r.metrics.weighted_score)}</span><span class="chip num">审美 ${f2(r.metrics.aesthetic)}</span><span class="chip num">${usd(r.cost_usd)}</span>${r.failure ? `<span class="chip r">✗ ${r.failure}</span>` : ''}</div></div></a>`;
}).join('')).join('')}</div>
</section>
</div>`,
  });
}

/* ============ 打分口径页 ============ */
const SIGN = Object.entries(SC.signals);
const rubricBody = `<div class="wrap">
<div class="hero" style="padding-bottom:10px"><div class="eyebrow">Rubric</div>
<h1 style="font-size:clamp(26px,3.2vw,40px)">打分口径</h1>
<p class="lede">"美观 / 表现力 / 张力"这些词不能靠一个总分糊过去，必须拆成可观察的信号；也不能全交给机器，必须有人的盲评做锚。这一页把每个词拆到底，并说明每一项由谁测、怎么测、怎么证明测准了。</p></div>

<section>
<div class="sec-head"><h2><span class="num">01</span>四个评审者，各自只能干自己的事</h2></div>
<table class="data"><thead><tr><th>评审者</th><th>是谁</th><th>成本</th><th>只允许做什么</th><th>不许做什么</th></tr></thead><tbody>
<tr><td style="font-weight:600">R0 确定性算法</td><td>自己写的 ffmpeg/Pillow/OCR 脚本</td><td class="num" style="color:var(--gr)">$0</td><td>出<b>事实</b>：有没有片子、动不动、字幕读不读得出、颜色脏不脏</td><td style="color:var(--dim)">不给"好不好看"打分</td></tr>
<tr><td style="font-weight:600">R1 参考模型</td><td>DOVER / Q-Align / LAION-Aesthetic / VBench</td><td class="num">本地几秒/条</td><td>出<b>参考序</b>：美学分、技术质量、主体一致性</td><td style="color:var(--dim)">这些模型在自然视频上训练，对"深色底+大字排版"是<b>分布外</b>，不能当主判</td></tr>
<tr><td style="font-weight:600">R2 MLLM 成对评审</td><td>两个不同家族的 MLLM 做裁判</td><td class="num">$0.01–0.05/次</td><td>只判<b>两条谁更好</b>，且必须换序两次防位置偏见</td><td style="color:var(--dim)">不判绝对分；不判时序与镜头轨迹（FrontierVideo 已证不可靠）</td></tr>
<tr><td style="font-weight:600">R3 人类</td><td>盲投 + 专家 rubric</td><td class="num">6–8 人时</td><td><b>金标准</b>：真正的好坏排序</td><td style="color:var(--dim)">不能做大规模（成本高，只做锚点）</td></tr>
</tbody></table>
</section>

<section>
<div class="sec-head"><h2><span class="num">02</span>10 个可观察信号（每项 1–5 分，锚点写死）</h2></div>
<p class="sub">这是把三个模糊词拆开之后的全部内容。每一项都能用算法算，也都能被人复核。</p>
<table class="data"><thead><tr><th>组</th><th>信号</th><th>测什么（算法）</th><th>1 分</th><th>3 分</th><th>5 分</th></tr></thead><tbody>
${SIGNAL_GROUPS.map(([gk, gname, keys]) => keys.map((k, idx) => {
  const sig = SC.signals[k], a = SC.anchors[k];
  return `<tr>${idx === 0 ? `<td rowspan="${keys.length}" style="font-weight:700;vertical-align:top;white-space:nowrap;color:${gk === 'A' ? 'var(--vi)' : gk === 'E' ? 'var(--cy)' : 'var(--pk)'}">${gname}</td>` : ''}
  <td style="font-weight:600">${k} · ${esc(sig.name)}</td>
  <td style="color:var(--dim);white-space:normal;min-width:220px">${esc(sig.algo)}</td>
  <td style="color:var(--rd);white-space:normal;font-size:12.5px">${esc(a['1'])}</td>
  <td style="color:var(--am);white-space:normal;font-size:12.5px">${esc(a['3'])}</td>
  <td style="color:var(--gr);white-space:normal;font-size:12.5px">${esc(a['5'])}</td></tr>`;
}).join('')).join('')}
</tbody></table>
</section>

<section>
<div class="sec-head"><h2><span class="num">03</span>场景不同，权重必须不同</h2></div>
<p class="sub">同一个模型在 45 秒广告上强、在 150 秒科普上弱是常态。所以权重按场景重算，每个场景独立成榜。<b>权重是先验设定，不是拟合值</b>，所以必须做 ±20% 扰动检验。</p>
<div style="overflow-x:auto"><table class="data"><thead><tr><th>场景</th><th>时长</th><th class="no">美观</th><th class="no">表现力</th><th class="no">张力</th><th class="no">合规</th><th>为什么这么配</th></tr></thead><tbody>
${SCEN.map((sc) => { const w = SC.scenario_weights[sc.id]; return `<tr>
<td style="font-weight:600"><a href="watch.html?s=${sc.id}">${esc(sc.name)}</a> <span class="num" style="color:var(--dim2);font-size:11px">${sc.duration}s</span></td>
<td class="num">${sc.duration}s</td>
<td class="num" style="color:var(--vi)">${w.A}%</td><td class="num" style="color:var(--cy)">${w.E}%</td>
<td class="num" style="color:var(--pk)">${w.T}%</td><td class="num" style="color:${sc.regulated ? 'var(--am)' : 'var(--dim)'}">${w.compliance}%</td>
<td style="color:var(--dim);white-space:normal">${esc(w.why)}</td></tr>`; }).join('')}
</tbody></table></div>
</section>

<section>
<div class="sec-head"><h2><span class="num">04</span>怎么证明这些分数是准的（6 道关卡）</h2></div>
<div class="grid3">
<div class="card"><div class="k">① 人类金标准</div><h3>每场景 8 条盲投</h3><p>成对盲投出人类排序（Bradley–Terry），作为本项目语料内的标尺。</p></div>
<div class="card"><div class="k">② 机器 vs 人</div><h3>Kendall τ ≥ 0.5</h3><p>自动指标排序 vs 人类排序。不达标的指标<b>从主榜移除</b>，只在方法页当诊断值。</p></div>
<div class="card"><div class="k">③ 已知答案集</div><h3>20 条故意崩坏</h3><p>黑屏、文字溢出、全程静止、配色脏、字幕裁切 —— 机器必须全判低分，一条误判都不许有。</p></div>
<div class="card"><div class="k">④ 重复性</div><h3>R0 方差 = 0</h3><p>同一条片子跑 3 次，确定性指标必须完全一致；参考模型方差 &lt;5%。</p></div>
<div class="card"><div class="k">⑤ 评审者一致性</div><h3>Krippendorff α ≥ 0.667</h3><p>两名评审同一批 rubric。α 低说明锚点写得不清，要重写。</p></div>
<div class="card"><div class="k">⑥ 双家族稳健</div><h3>Spearman ≥ 0.6</h3><p>两个不同家族的 MLLM 裁判排序要一致；不一致就不报 MLLM 分。</p></div>
</div>
<p class="sub" style="margin-top:14px"><b>一句话</b>：任何一个自动指标，只有同时通过 ①②③④ 才能进主榜；否则只能在方法页出现，标注"诊断值，不进分"。</p>
</section>

<section>
<div class="sec-head"><h2><span class="num">05</span>诚实交代</h2></div>
<table class="data"><thead><tr><th>缺口</th><th>现状</th><th>补法</th></tr></thead><tbody>
<tr><td style="font-weight:600">美感没有公认标尺</td><td style="color:var(--dim)">设计圈本身对"好看"就没有统一标准</td><td>用人类 BT 作为<b>本项目语料内</b>的标尺，只声明"在本语料上"，不宣称普适</td></tr>
<tr><td style="font-weight:600">参考模型分布外</td><td style="color:var(--dim)">DOVER / LAION 在照片与 UGC 视频上训的</td><td>只当参考列；τ 不达标就移除</td></tr>
<tr><td style="font-weight:600">MLLM 时序不可靠</td><td style="color:var(--dim)">FrontierVideo 已证</td><td>不让它判时序；时序只信 R0 的逐秒运动包络</td></tr>
<tr><td style="font-weight:600">E1 语义承载难自动</td><td style="color:var(--dim)">图文配对靠规则</td><td>规则 + R3 抽查，报"抽查一致率"</td></tr>
<tr><td style="font-weight:600">人类样本小</td><td style="color:var(--dim)">每场景 8 条 × 2 人</td><td>明确标 n，不给跨场景推广结论</td></tr>
</tbody></table>
</section></div>`;

/* ============ 写文件 ============ */
writeFileSync(join(HERE, 'index.html'), page({ title: '总览', path: 'index.html', body: indexBody, desc: '代码动画审美评测：13 个模型 × 12 个场景 × 2 套渲染栈。' }));
writeFileSync(join(HERE, 'leaderboard.html'), lbPage('pass_rate', '排行榜 · 按合格率', '默认排序键是<b>合格率</b>（层 A 全过且审美 ≥ 3.0），不是加权总分。同档模型 CI 重叠，档内不宣称高下。', 'leaderboard.html'));
writeFileSync(join(HERE, 'leaderboard-aesthetic.html'), lbPage('aesthetic', '排行榜 · 按审美', '按审美分排序。<b>审美只在执行成功的片子上算</b>——否则会把"崩掉的片子"当成"丑的片子"。', 'leaderboard-aesthetic.html'));
writeFileSync(join(HERE, 'leaderboard-cost.html'), lbPage('cost_per_pass', '排行榜 · 按 $/合格片', '最实际的成本列：分母只算合格片。跑不通、违规、审美不达标的都进不了分母。', 'leaderboard-cost.html'));
writeFileSync(join(HERE, 'watch.html'), page({ title: '看片', path: 'watch.html', body: watchBody, desc: '每个场景下 13 个模型 × 2 套栈的全部片子；分数仅供参考。' }));
writeFileSync(join(HERE, 'scenarios.html'), page({ title: '场景', path: 'scenarios.html', body: scenBody, desc: '12 个大众关注场景，含时长、任务与前三名模型。' }));
for (const s of SCEN) writeFileSync(join(HERE, `scenario-${s.id}.html`), scenarioPage(s));
writeFileSync(join(HERE, 'rubric.html'), page({ title: '打分口径', path: 'rubric.html', body: rubricBody, desc: '四个评审者、10 个可观察信号、场景权重、6 道证伪关卡。' }));
writeFileSync(join(HERE, 'runs.html'), page({ title: '作品墙', path: 'runs.html', body: runsBody, desc: '全部 run 的抽帧条。' }));
writeFileSync(join(HERE, 'fidelity.html'), page({ title: '保真度', path: 'fidelity.html', body: fidBody, desc: '六项模型保真度探针。' }));
writeFileSync(join(HERE, 'method.html'), page({ title: '方法', path: 'method.html', body: methodBody, desc: '四层指标、已定口径与局限。' }));
const pub = RUNS.filter((r) => (r.scenario.id === 'A' || r.scenario.id === 'H') && r.stack.id === 'S1');
for (const r of pub) writeFileSync(join(HERE, `run-${r.run_id}.html`), runPage(r));
console.log(JSON.stringify({ ok: true, pages: 10 + SCEN.length + pub.length }));
