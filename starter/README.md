# NOVA 耳机 · 45 秒 Code2Video Starter

一条**真实可运行**的 Code2Video：45 秒、1920×1080、30fps、无旁白、中英双语字幕，
全部画面由一个 `index.html` + GSAP 时间线写出来。本机实测：渲染 25.9 秒。

对应评测场景：**H 营销广告（45s）**。品牌 NOVA 为虚构示例，不是真实产品。

## 1. 准备

- Node.js **≥ 22.19**
- FFmpeg（macOS：`brew install ffmpeg`）
- Python 不用装；站点自测脚本是纯 Node

```bash
node -v
ffmpeg -version
```

## 2. 跑起来

```bash
unzip nova-starter.zip && cd nova-starter   # 或直接在仓库的 starter/ 目录里
npm run check      # 可选：HyperFrames 静态检查（字体 / 时间线 / 重叠 tween）
npm run dev        # 浏览器预览
npm run render     # 渲染 MP4 → renders/starter_*.mp4
```

自测（需要本仓库的 `bench/selfcheck.mjs`）：

```bash
node ../bench/selfcheck.mjs renders/starter_*.mp4 --scenario H
```

预期：`层 A/B 通过`（45s / 1920×1080 / 30fps / 静止秒 20% / 无死帧 / 无黑屏）。
注意：`npm run check` 会有 1 条 `film_silent` 提醒——这条片子刻意没有音轨。

## 3. 文件

| 文件 | 作用 |
|---|---|
| `index.html` | 全片：HTML + CSS + GSAP 时间线（约 26 KB） |
| `package.json` | `check` / `dev` / `render` 三条命令，钉死 `hyperframes@0.10.43` |
| `hyperframes.json` | HyperFrames 工程配置 |
| `README.md` | 本文件 |

## 4. 这 45 秒怎么搭

| 段落 | 时间 | 画面 |
|---|---|---|
| 钩子 | 0:00–0:03 | 「世界，太吵了。」+ 声波条 |
| 锚点 | 0:03–0:10 | 地铁 85 dB + 噪声计 |
| 机制 | 0:10–0:19.5 | 声波收成一条线 + −42 dB |
| 转折 | 0:19.5–0:25 | 85 dB → 43 dB |
| 落点 | 0:25–0:32 | 「安静，但不隔绝」三个卖点 |
| 落点 | 0:32–0:40 | NOVA 耳机 + 参数 + 开售 |
| 引用 | 0:40–0:45 | 「让世界，小声一点。」+ 虚构声明 |

占比：6 / 16 / 33 / 17 / 16 / 12（与 150 秒版一致，只是缩放）。

## 5. 改成你自己的片子

- 开头 `:root` 里有 `--ground / --ink / --amber` 三个颜色；
- 文案都在各 `<section>` 里；
- 每个镜头是一段 `tl.fromTo(...)`，时间是绝对秒数（例如 `tl.fromTo(sel, {...}, {...}, 12.7)`）；
- 要加长：同时改根节点 `data-duration="45"` 和 timeline 里的时间点；
- 要加新场景：复制一个 `<section class="scene">`，加上 CSS 与 tween 即可。

## 6. 坑

- **字体**：HyperFrames 只自动映射一批字体。`PingFang SC` 不在列表里，会报
  `font_family_without_font_face`。请用 `Noto Sans SC`（会自动映射）或自带 `@font-face` 字体文件。
- **中文豆腐块**：渲染机没有中文字形。装 Noto Sans SC / 思源黑体，或把字体文件打包进工程。
- **画面全黑**：元素初始 `opacity: 0` 却忘了写进入 tween；或没注册 `window.__timelines["main"]`。
- **渲染超时**：第一次会下载 Chrome；之后 45 秒片大约 25–30 秒。
- **`overlapping_gsap_tweens`**：同一元素同一属性被两段 tween 重叠；缩短前一段或加 `overwrite: "auto"`。
- 更多见站点 `faq.html` 或 GitHub Issues。
