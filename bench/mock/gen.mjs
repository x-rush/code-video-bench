// 生成 mock 数据（离线、确定性）。真实跑批后由 bench/score.mjs + aggregate.mjs 产出同结构数据替换。
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('../..', import.meta.url).pathname;
const MODELS = JSON.parse(readFileSync(join(ROOT, 'bench/config/models.json'), 'utf8')).models;
const SCEN = JSON.parse(readFileSync(join(ROOT, 'bench/config/scenarios.json'), 'utf8')).scenarios;
const STACKS = [
  { id: 'S1', name: 'HTML / GSAP', short: 'HTML' },
  { id: 'S2', name: 'React / Remotion', short: 'Remotion' },
];

// 确定性伪随机
function h(s) { let x = 2166136261; for (const c of s) { x ^= c.charCodeAt(0); x = Math.imul(x, 16777619); } return x >>> 0; }
function rnd(seed, i) { const x = (h(seed + '#' + i) + 0x9e3779b9) >>> 0; let y = (x ^ (x >>> 15)) >>> 0; return (y % 100000) / 100000; }

const TIER = { T1: { exec: 0.96, aes: 4.05, motion: 3.9 }, T2: { exec: 0.93, aes: 3.72, motion: 3.6 }, T3: { exec: 0.88, aes: 3.35, motion: 3.2 } };
const STACK = { S1: { exec: 0.97, aes: 0.05, motion: 0.1 }, S2: { exec: 0.88, aes: 0.12, motion: 0.35 } };

const runs = [];
for (const m of MODELS) {
  for (const s of SCEN) {
    for (const st of STACKS) {
      const id = `p1-${s.id}-${st.id}-${m.id}-raw-1`;
      const t = TIER[m.tier];
      const execOk = rnd(id, 1) < t.exec * STACK[st.id].exec;
      const durDev = (rnd(id, 2) - 0.5) * 0.06;              // ±3%
      const staticRatio = execOk ? Math.max(0.03, 0.42 - t.motion * 0.06 + (rnd(id, 3) - 0.5) * 0.16) : 1;
      const motion = execOk ? t.motion + STACK[st.id].motion + (rnd(id, 4) - 0.5) * 0.7 : 0;
      const dead = execOk ? Math.max(0, (rnd(id, 5) - 0.7) * 12) : 100;
      const ocr = execOk ? Math.min(1, 0.88 + t.aes * 0.02 + (rnd(id, 6) - 0.5) * 0.14) : 0;
      const aes = execOk ? Math.max(1.2, Math.min(5, t.aes + STACK[st.id].aes + (rnd(id, 7) - 0.5) * 0.9)) : 1.0;
      const compliant = !s.regulated || rnd(id, 8) > 0.12;
      const iters = execOk ? 1 + Math.floor(rnd(id, 9) * 4) : 5;
      const tin = 40 + Math.floor(rnd(id, 10) * 120);      // 千 token
      const tout = 25 + Math.floor(rnd(id, 11) * 60);
      const cost = (tin * m.price_in + tout * m.price_out) / 1000;
      const dur = s.duration * (1 + durDev);
      const latency = 240 + Math.floor(rnd(id, 12) * 700);
      const pass = execOk && compliant && aes >= 3.0;
      runs.push({
        run_id: id, mock: true,
        model: m, stack: st, scenario: { id: s.id, name: s.name, duration: s.duration, accent: s.accent, regulated: s.regulated },
        task: s.task,
        metrics: {
          exec_ok: execOk, spec_ok: execOk && Math.abs(durDev) < 0.03, rebuild_ok: execOk && rnd(id, 13) > 0.12,
          duration_s: +dur.toFixed(2), duration_dev: +durDev.toFixed(4),
          static_second_ratio: +staticRatio.toFixed(3), motion_density: +motion.toFixed(2),
          dead_frame_rate: +dead.toFixed(2), ocr_coverage: +ocr.toFixed(3),
          aesthetic: +aes.toFixed(2), compliant, iterations_to_first_render: iters,
          latency_s: latency,
        },
        tokens: { in_k: tin, out_k: tout },
        cost_usd: +cost.toFixed(4),
        pass,
        failure: !execOk ? 'render_failed' : !compliant ? 'compliance_violation' : aes < 3.0 ? 'aesthetic_floor' : null,
        strip: `assets/strips/${id}.jpg`,
        frames: 5,
      });
    }
  }
}

mkdirSync(join(ROOT, 'site/data'), { recursive: true });
writeFileSync(join(ROOT, 'site/data/runs.json'), JSON.stringify({ mock: true, generated: '2026-12-16', runs }, null, 1));

// 聚合：模型 × 场景
const byModel = MODELS.map((m) => {
  const rs = runs.filter((r) => r.model.id === m.id);
  const ok = rs.filter((r) => r.metrics.exec_ok);
  const avg = (f, arr = ok) => arr.length ? arr.reduce((a, r) => a + f(r), 0) / arr.length : 0;
  return {
    id: m.id, label: m.label, vendor: m.vendor, tier: m.tier, route: m.route, price_in: m.price_in, price_out: m.price_out,
    runs: rs.length,
    exec_rate: +(rs.filter((r) => r.metrics.exec_ok).length / rs.length).toFixed(3),
    rebuild_rate: +(ok.filter((r) => r.metrics.rebuild_ok).length / Math.max(1, ok.length)).toFixed(3),
    compliance_rate: +(rs.filter((r) => r.metrics.compliant).length / rs.length).toFixed(3),
    aesthetic: +avg((r) => r.metrics.aesthetic).toFixed(2),
    motion_density: +avg((r) => r.metrics.motion_density).toFixed(2),
    static_second_ratio: +avg((r) => r.metrics.static_second_ratio).toFixed(3),
    dead_frame_rate: +avg((r) => r.metrics.dead_frame_rate).toFixed(2),
    ocr_coverage: +avg((r) => r.metrics.ocr_coverage).toFixed(3),
    pass_rate: +(rs.filter((r) => r.pass).length / rs.length).toFixed(3),
    cost_per_run: +(rs.reduce((a, r) => a + r.cost_usd, 0) / rs.length).toFixed(4),
    cost_per_pass: +(rs.reduce((a, r) => a + r.cost_usd, 0) / Math.max(1, rs.filter((r) => r.pass).length)).toFixed(4),
    latency_s: Math.round(avg((r) => r.metrics.latency_s)),
    iterations: +avg((r) => r.metrics.iterations_to_first_render).toFixed(2),
  };
});

// 场景 × 模型 热力（审美分）
const matrix = SCEN.map((s) => ({
  scenario: s,
  cells: MODELS.map((m) => {
    const rs = runs.filter((r) => r.model.id === m.id && r.scenario.id === s.id);
    return { model: m.id, aesthetic: +(rs.reduce((a, r) => a + r.metrics.aesthetic, 0) / rs.length).toFixed(2), pass: rs.filter((r) => r.pass).length, n: rs.length };
  }),
}));

writeFileSync(join(ROOT, 'site/data/summary.json'), JSON.stringify({ mock: true, generated: '2026-12-16', models: byModel, matrix, scenarios: SCEN, stacks: STACKS }, null, 1));
console.log(JSON.stringify({ ok: true, runs: runs.length, models: byModel.length }));
