# Code Video Bench

**评测文本大模型"写代码生成短视频"的能力——重点不是对不对，是好不好看、像不像爆款、崩在第几秒。**

同一套题、同一套渲染管线、同一把尺子：13 个模型 × 12 个场景 × 2 套渲染栈，共 312 条片子（当前为 MOCK 数据，结构真实）。每条分数都能点回源工程、成片、抽帧、成本与崩溃位置。

## 文档

| 文档 | 内容 |
|---|---|
| [docs/01-需求.md](docs/01-需求.md) | 测什么、视频规格、3 套工程、12 场景、四层维度、已定口径、成本 |
| [docs/02-模型矩阵.md](docs/02-模型矩阵.md) | 13 个模型（2026-12 在架）、官方价、调用通道（内置 Agent Plan + OpenRouter，已免费校验 11/11） |
| [docs/03-执行计划.md](docs/03-执行计划.md) | DSH 提示词、看片方式、矩阵批次、跑法与目录、时间表 |
| [docs/04-场景调研.md](docs/04-场景调研.md) | 12 个大众场景、热度分与依据、60 道题、虚构原则、合规硬约束 |
| [docs/05-打分体系.md](docs/05-打分体系.md) | 谁打分（R0–R3）、10 个可观察信号与 1/3/5 锚点、场景权重、6 道证伪关卡 |
| [docs/06-网站设计.md](docs/06-网站设计.md) | 设计研究（如何让 AI 做的站点不像模板）、AA 式排行榜 IA、每页内容（含教程/工具）、视频托管契约、Signal & Ink 视觉系统、UX 清单 |

## 网站（静态，纯 HTML/CSS，无框架）

```bash
node bench/mock/gen.mjs          # 生成确定性 MOCK 数据
python3 bench/mock/strips.py     # 312 张单帧 + 312 条 5 帧条 + 12 张场景封面
python3 bench/mock/contact.py    # 26 张 12 帧 contact sheet
node site/build.mjs              # 清旧页并生成 352 个页面
cd site && python3 -m http.server 8820   # http://127.0.0.1:8820

# 自测任意一条视频（R0：规格 / 静止秒 / 帧差 / 死帧）
node bench/selfcheck.mjs my-video.mp4 --scenario H
```

**主入口**：

- `index.html` —— **排行榜**：暖墨 + 琥珀的编辑式页面；左上衬线大标题、右上「本场景领先」实时卡、三步读法；按外部热度切换 12 个场景；13 个模型可排序列（加权分 ±CI、审美、exec、合格率、$/合格片、$/条、迭代、耗时）；点行展开看两栈成片与 10 信号分项；右栏价格×交付象限与场景热度。深链 `?s=H&m=gpt-6.3-astra`。
- `scenarios.html` → `scenario-A..L.html` —— **场景页**：热度依据、四格权重条、26 条片子并排、参考排名、失败模式。
- `model-*.html` —— **模型页**：热门 6 场景 vs 全 12 场景、12 场景横条、10 信号、成本、失败清单、全部 24 条片子。
- `run-*.html` —— **证据页**（312 个）：成片/抽帧、崩点归因、12 帧 contact sheet、证据文件。
- `guide.html` —— **教程**：从 0 到 1 做一条 Code2Video（选题 / 六段 beat / 视觉语法 / 提示词 / 自检 10 条 / 常见翻车）。
- `tools.html` —— **开源工具与方法论**：渲染栈 · Agent 技能 · 学术基准（12 个条目，star 与许可实时读取）＋许可与坑。
- `method.html` —— 口径、锚点、权重、证伪关卡、保真度、局限。
- `starter.html` + `starter/` —— **5 分钟 Starter**：真实可跑的 45 秒工程（`index.html` + GSAP，渲染约 26 秒），含下载 zip、4 条命令、六段拆解、三条上手路径与报错速查。
- `prompts.html` + `bench/config/prompts.json` —— **60 题 Prompt 套件**：12 场景 × 5 题（钩子 / 必须讲清 / 观感参考 / 时长），每题可一键复制完整 prompt。
- `submit.html` + `bench/selfcheck.mjs` —— **自测与提交**：本地 R0 体检（规格 / 静止秒 / 死帧 / 黑屏）＋ GitHub issue 模板提交作品。
- `glossary.html` —— **术语表**：30 秒读懂一行榜单 + 30 个词条。
- `storyboard.html` —— **150s 分镜示例**：《傅里叶变换》17 镜逐镜分镜（时间 / 画面 / 中英字幕 / 运动 / 声音）。
- `faq.html` —— FAQ 与报错速查（字体、FFmpeg、black screen、tween 重叠、许可等）。
- `inspiration.html` —— **灵感墙**：拆片方法 + 7 条真实外部参考 + 站内示例。
- `data.html` —— 数据下载（runs.json / runs.csv / prompts.json…）＋字段速查＋BibTeX 引用。
- `changelog.html` —— 更新日志、路线图、已知问题。
- `estimate.html` —— **成本 / 时间估算器**：选模型 + token 量 → 单条/总成本、预计挂钟时间。
- `scenario-*` 页加了本场景 5 道题；`run-*` 页加了可复制的复跑命令与 run.json 示例；首页加了「我要做一条 / 缺个题 / 做完了 / 只想看片」四条分流。

`docs/screenshots/` 有当前页面截图。**MOCK 横幅**在每页顶部，真实跑批后替换 `site/data/*.json` 与 `assets/` 即可，页面代码不变。

## 跑批脚手架（已就位，不需要 API key）

| 文件 | 作用 |
|---|---|
| `bench/config/models.json` | 13 个模型：档位、官方价、通道、发布日 |
| `bench/config/scenarios.json` | 12 个场景：时长、画幅、accent、任务、热度分、是否受管 |
| `bench/config/scoring.json` | 10 信号、1/3/5 锚点、场景权重、合格线、校验阈值（唯一真源） |
| `bench/config/tools.json` | 工具页数据：三组 12 个开源项目、star、许可、安装命令、注意事项 |
| `bench/providers.yml` | DSH ACP 补丁：内置 Agent Plan（DeepSeek/Kimi）+ OpenRouter（其余 11） |
| `bench/config/prompts.json` | 60 道题 + 系统提示 + 任务模板（Prompt 套件的唯一真源） |
| `bench/selfcheck.mjs` | R0 自测脚本：ffprobe 规格 + 2fps 帧差（静止秒 / 死帧 / 黑屏） |
| `bench/fidelity.mjs` | 保真度探针；`--free` 校验在架与报价（已通过 11/11） |
| `starter/` | 可运行的 45 秒 HyperFrames 工程（`index.html` / `package.json` / `README.md`） |
| `.github/ISSUE_TEMPLATE/` | 作品提交 / 推荐工具的表单模板 |

## 现状

- **P0 尚未开跑**：榜单与场景分数仍为 MOCK 数据，用于评审 UI 与口径。
- 已花钱：0（只用免费接口校验了 OpenRouter 在架与价格）。
- 已新增并实测：Starter 45 秒成片（HyperFrames 0.10.43，渲染 25.9s，check 0 error，自测层 A/B 通过）、60 题、R0 自测脚本、提交入口与全部 P1/P2 页面。
- 下一步：P0 冒烟 8 条（4 模型 × 2 栈 × A 首题，约 $5.6），需 OpenRouter key + 少量充值。
- 部署：GitHub Pages（`https://x-rush.github.io/code-video-bench/`），自定义子域名 `code2video.x-rush.ai`；见 [docs/07-部署.md](docs/07-部署.md)。
- 视频托管：B站 / YouTube，`run.json` 带 `video{provider,id}`，iframe 懒加载（见 06）。

MIT
