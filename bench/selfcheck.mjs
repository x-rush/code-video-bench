#!/usr/bin/env node
// Code2Video 自测（R0 确定性部分）
// 用法：node bench/selfcheck.mjs path/to/video.mp4 [--scenario H | --duration 45] [--json]
//
// 它只做“事实”检查：规格、静止秒、逐秒运动、死帧。
// 不评价好看不好看，也不替代榜单的视觉信号（A1–A4 / E1–E3 / T1–T3）。
// 口径：按 2fps 抽 160×90 灰度帧，逐秒计算相邻帧差的平均绝对值（0–255）。
//   静止秒：该秒平均帧差 < 0.8；死帧：该帧平均亮度 < 8 或 > 247 且标准差 < 3。
//   阈值是启发式，我们会在真实跑批后按 R0 分布再校准；结果仅供参考。

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { basename } from 'node:path';

const argv = process.argv.slice(2);
if (!argv.length || argv.includes('--help') || argv.includes('-h')) {
  console.log(`Code2Video 自测（R0 确定性部分）

用法:
  node bench/selfcheck.mjs <video.mp4> [--scenario A|B|...|L] [--duration 150] [--json] [--out report.json]

  --scenario  取该场景的目标时长（见 bench/config/scenarios.json）
  --duration  直接指定目标时长（秒）
  --json      只输出 JSON
  --out       把 JSON 报告另存为文件

依赖: ffmpeg / ffprobe（macOS: brew install ffmpeg）
边界: 只查规格 / 静止秒 / 逐秒运动 / 死帧；不查 OCR、构图、配色，也不是榜单分数。`);
  process.exit(0);
}

const args = argv.filter((a) => !a.startsWith('--'));
const has = (f) => argv.includes(f);
const val = (f) => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : null; };
const video = args[0];
const asJson = has('--json');
const outFile = val('--out');

if (!video || !existsSync(video)) {
  console.error('找不到视频文件：' + (video || '(空)'));
  console.error('用法：node bench/selfcheck.mjs <video.mp4> [--scenario H]');
  process.exit(2);
}

function probe(file) {
  const out = execFileSync('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file], { maxBuffer: 1024 * 1024 * 8 });
  const j = JSON.parse(out.toString());
  const v = (j.streams || []).find((s) => s.codec_type === 'video') || {};
  const [n, d] = String(v.r_frame_rate || '0/1').split('/').map(Number);
  const fps = d ? n / d : 0;
  return {
    duration: Number(j.format?.duration || v.duration || 0),
    width: v.width || 0, height: v.height || 0, fps,
    codec: v.codec_name || '?', pix_fmt: v.pix_fmt || '?',
    bitrate: Math.round(Number(j.format?.bit_rate || 0) / 1000),
    hasAudio: (j.streams || []).some((s) => s.codec_type === 'audio'),
  };
}

function targetFor() {
  let target = null, scen = null;
  const sc = val('--scenario');
  if (sc) {
    try {
      const cfg = JSON.parse(readFileSync(new URL('./config/scenarios.json', import.meta.url), 'utf8'));
      const s = cfg.scenarios.find((x) => x.id === sc.toUpperCase());
      if (s) { target = s.duration; scen = s.id + ' ' + s.name; }
    } catch (e) { /* ignore */ }
  }
  if (val('--duration')) target = Number(val('--duration'));
  return { target, scen };
}

function analyze(file, duration) {
  const W = 160, H = 90, FPS = 2, N = W * H;
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', `fps=${FPS},scale=${W}:${H},format=gray`, '-f', 'rawvideo', '-'], { maxBuffer: 1024 * 1024 * 256 });
  const frames = Math.floor(raw.length / N);
  if (!frames) throw new Error('无法解码视频帧');
  const luma = [], stds = [];
  for (let i = 0; i < frames; i++) {
    let s = 0, s2 = 0;
    for (let j = 0; j < N; j++) { const v = raw[i * N + j]; s += v; s2 += v * v; }
    const m = s / N;
    luma.push(m);
    stds.push(Math.sqrt(Math.max(0, s2 / N - m * m)));
  }
  const diffs = [];
  for (let i = 1; i < frames; i++) {
    let s = 0;
    const a = (i - 1) * N, b = i * N;
    for (let j = 0; j < N; j++) s += Math.abs(raw[b + j] - raw[a + j]);
    diffs.push(s / N);
  }
  const secs = [];
  const perSec = FPS;
  for (let s = 0; s < Math.floor(duration); s++) {
    const seg = diffs.slice(s * perSec, s * perSec + perSec);
    secs.push(seg.length ? seg.reduce((x, y) => x + y, 0) / seg.length : 0);
  }
  const meanDiff = diffs.reduce((x, y) => x + y, 0) / Math.max(1, diffs.length);
  const sd = Math.sqrt(diffs.reduce((x, y) => x + (y - meanDiff) ** 2, 0) / Math.max(1, diffs.length));
  const staticSecs = secs.filter((x) => x < 0.8).length;
  const dead = luma.filter((m, i) => (m < 8 || m > 247) && stds[i] < 3).length;
  const black = luma.filter((m) => m < 8).length;
  return {
    frames, meanDiff: +meanDiff.toFixed(2), cv: +(sd / Math.max(0.001, meanDiff)).toFixed(2),
    staticSecs, seconds: secs.length, staticRatio: +(staticSecs / Math.max(1, secs.length)).toFixed(3),
    deadFrames: dead, deadRate: +(dead / frames).toFixed(4), blackFrames: black,
    peakDiff: +Math.max(...diffs).toFixed(2),
    perSec: secs.map((x) => +x.toFixed(1)),
  };
}

const info = probe(video);
const { target, scen } = targetFor();
const targetDuration = target || info.duration;
const motion = analyze(video, info.duration);

const checks = [];
const add = (id, label, state, detail) => checks.push({ id, label, state, detail });
add('A', '有片子、能解码', 'pass', `${info.codec} · ${info.width}×${info.height} · ${info.duration.toFixed(1)}s`);
add('A', '规格 1920×1080', info.width === 1920 && info.height === 1080 ? 'pass' : 'fail', `${info.width}×${info.height}`);
add('A', '帧率 30fps', info.fps > 29.5 && info.fps < 30.5 ? 'pass' : 'fail', `${info.fps.toFixed(2)} fps`);
add('A', `时长 ${targetDuration}s ±3s`, Math.abs(info.duration - targetDuration) <= 3 ? 'pass' : 'fail', `${info.duration.toFixed(2)}s（偏差 ${(info.duration - targetDuration).toFixed(2)}s）`);
add('B', '静止秒 < 25%', motion.staticRatio < 0.25 ? 'pass' : 'warn', `${(motion.staticRatio * 100).toFixed(0)}%（${motion.staticSecs}/${motion.seconds} 秒帧差 < 0.8）`);
add('B', '无死帧', motion.deadFrames === 0 ? 'pass' : 'warn', `${motion.deadFrames} / ${motion.frames} 帧`);
add('B', '全片无黑屏', motion.blackFrames === 0 ? 'pass' : 'warn', `${motion.blackFrames} 帧平均亮度 < 8`);

const passed = checks.filter((c) => c.state === 'pass').length;
const failed = checks.filter((c) => c.state === 'fail').length;
const warned = checks.filter((c) => c.state === 'warn').length;
const report = {
  tool: 'code2video-selfcheck', version: 1, generatedAt: new Date().toISOString(),
  file: basename(video), scenario: scen, targetDuration,
  spec: info, motion,
  checks, summary: { passed, warned, failed, ok: failed === 0 },
  limits: ['仅覆盖 R0 规格 / 运动 / 死帧 / 黑屏', '不含 OCR、配色、构图、审美与合规', '阈值为启发式，最终以榜单口径为准'],
};

if (outFile) writeFileSync(outFile, JSON.stringify(report, null, 2) + '\n');
if (asJson) { console.log(JSON.stringify(report, null, 2)); process.exit(failed ? 1 : 0); }

const mark = { pass: '✓', warn: '!', fail: '✗' };
console.log('');
console.log('  Code2Video 自测 · ' + basename(video));
console.log('  ' + (scen ? `场景 ${scen} · ` : '') + `目标 ${targetDuration}s · ${info.duration.toFixed(2)}s · ${info.width}×${info.height} · ${info.fps.toFixed(2)}fps · ${info.codec}`);
console.log('  ' + '─'.repeat(58));
for (const c of checks) console.log(`  ${mark[c.state]} ${c.label.padEnd(20)} ${c.detail}`);
console.log('  ' + '─'.repeat(58));
console.log(`  逐秒帧差均值 ${motion.meanDiff}（0–255）· 运动包络 CV ${motion.cv} · 峰值 ${motion.peakDiff}`);
console.log(`  结果：${failed === 0 ? '层 A/B 通过' : '有 ' + failed + ' 项硬性未过'}${warned ? ` · ${warned} 项提醒` : ''}`);
console.log('  边界：只查 R0 事实，不评审美，也不是榜单分数。');
if (failed) console.log('  → 层 A 不通过：没有合格的成片，不能进入审美比较。');
if (motion.staticRatio >= 0.25) console.log('  → 静止秒偏高：给每个 beat 加一个持续运动的主体（生长 / 流动 / 变形），而不是只加闪烁。');
console.log('');
process.exit(failed ? 1 : 0);
