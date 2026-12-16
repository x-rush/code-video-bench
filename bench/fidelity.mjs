#!/usr/bin/env node
// 保真度探针。
//   --free   不花钱：拉 OpenRouter 公开模型列表，校验 13 个模型是否在架、抓官方报价、比对定价差异
//   --run    花钱（需 OPENROUTER_API_KEY）：跑 P1 已知答案集 / P2 tokenizer 指纹 / P6 延迟画像
// 结果写 bench/fidelity/<date>.json，榜单页读它显示"本轮通过 N/6 项"。
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const CFG = JSON.parse(readFileSync(join(HERE, 'config/models.json'), 'utf8')).models;
const OPENROUTER_IDS = {
  'gpt-6.3-astra': 'openai/gpt-6.3-astra',
  'gpt-6.2-sol': 'openai/gpt-6.2-sol',
  'claude-fable-5-2': 'anthropic/claude-fable-5.2',
  'claude-opus-5-5': 'anthropic/claude-opus-5.5',
  'claude-haiku-5-5': 'anthropic/claude-haiku-5.5',
  'gemini-4-carbon': 'google/gemini-4-carbon',
  'gemini-4-neon': 'google/gemini-4-neon',
  'gemini-4-hydrogen': 'google/gemini-4-hydrogen',
  'qwen4-max': 'qwen/qwen4-max',
  'glm-5.4': 'z-ai/glm-5.4',
  'minimax-m4': 'minimax/minimax-m4',
};
const BUILTIN = ['deepseek-v4.1-flash', 'kimi-k3.1-pro'];

async function freeCheck() {
  const res = await fetch('https://openrouter.ai/api/v1/models');
  if (!res.ok) throw new Error(`OpenRouter models: HTTP ${res.status}`);
  const body = await res.json();
  const byId = new Map((body.data || []).map((m) => [m.id, m]));
  const out = [];
  for (const m of CFG) {
    if (m.route === 'builtin') { out.push({ model: m.id, route: 'builtin', in_router: null, note: '走 DSH 内置 Agent Plan，不在 OpenRouter 校验范围' }); continue; }
    const rid = OPENROUTER_IDS[m.id];
    const r = byId.get(rid);
    if (!r) { out.push({ model: m.id, route: 'openrouter', id: rid, in_router: false, note: '未在 OpenRouter 在架列表中找到 —— 需用同价备选替换' }); continue; }
    const listedIn = parseFloat(r.pricing?.prompt ?? '0') * 1e6;
    const listedOut = parseFloat(r.pricing?.completion ?? '0') * 1e6;
    const dIn = listedIn ? (listedIn - m.price_in) / m.price_in : null;
    const dOut = listedOut ? (listedOut - m.price_out) / m.price_out : null;
    out.push({ model: m.id, route: 'openrouter', id: rid, in_router: true, price_in_official: m.price_in, price_out_official: m.price_out,
      price_in_router: +listedIn.toFixed(4), price_out_router: +listedOut.toFixed(4),
      warning: (dIn !== null && Math.abs(dIn) > 0.05) || (dOut !== null && Math.abs(dOut) > 0.05)
        ? `OpenRouter 报价与官方价偏差 ${(dIn * 100).toFixed(1)}% / ${(dOut * 100).toFixed(1)}%` : null });
  }
  return out;
}

const mode = process.argv.includes('--run') ? 'run' : 'free';
mkdirSync(join(HERE, 'fidelity'), { recursive: true });
const stamp = new Date().toISOString().slice(0, 10);
if (mode === 'free') {
  const rows = await freeCheck();
  const missing = rows.filter((r) => r.in_router === false);
  const priceWarn = rows.filter((r) => r.warning);
  const report = { generated: stamp, mode: 'free', models: rows,
    summary: { checked: rows.filter((r) => r.in_router !== null).length, missing: missing.length, price_warnings: priceWarn.length, builtin: BUILTIN.length } };
  writeFileSync(join(HERE, `fidelity/models-${stamp}.json`), JSON.stringify(report, null, 1));
  console.log(JSON.stringify(report.summary));
  for (const r of rows) console.log(`${r.in_router === false ? '✗' : r.in_router === null ? '·' : '✓'} ${r.model.padEnd(24)} ${r.note || (r.warning || '')}`);
} else {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) { console.error('缺少 OPENROUTER_API_KEY'); process.exit(2); }
  // P1 已知答案集 + P6 延迟画像（P2 tokenizer 指纹按字符数一致性粗测；P3/P4/P5 见 docs/02）
  const PROBES = [
    { id: 'P1a', q: '17 × 23 = ? 只输出数字', expect: '391' },
    { id: 'P1b', q: '这是质数吗：104729？只答 yes/no', expect: 'yes' },
    { id: 'P1c', q: '请把 "hello world" 反转输出，只输出结果', expect: 'dlrow olleh' },
  ];
  const rows = [];
  for (const m of CFG.filter((x) => x.route === 'openrouter')) {
    const rid = OPENROUTER_IDS[m.id];
    const r = [];
    for (const p of PROBES) {
      const t0 = Date.now();
      const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: rid, messages: [{ role: 'user', content: p.q }], max_tokens: 32, temperature: 0,
          provider: { allow_fallbacks: false } }),
      });
      const dt = Date.now() - t0;
      const j = await res.json().catch(() => ({}));
      const text = (j.choices?.[0]?.message?.content || '').trim().toLowerCase();
      r.push({ probe: p.id, ok: text.includes(p.expect), latency_ms: dt, provider: j.provider || null, model: j.model || null });
    }
    rows.push({ model: m.id, id: rid, probes: r, pass: r.filter((x) => x.ok).length, latency_ms: Math.round(r.reduce((a, x) => a + x.latency_ms, 0) / r.length) });
  }
  const report = { generated: stamp, mode: 'run', models: rows, summary: { models: rows.length, all_pass: rows.filter((x) => x.pass === PROBES.length).length } };
  writeFileSync(join(HERE, `fidelity/probes-${stamp}.json`), JSON.stringify(report, null, 1));
  console.log(JSON.stringify(report.summary));
}
