# Code Video Bench

**评测文本大模型"写代码生成短视频"的能力——重点不是对不对，是好不好看、像不像爆款、崩在第几秒。**

同一套题、同一套渲染管线、同一套评测口径，让不同模型自己写代码、自己渲染，然后把每条片子的代码、成片、指标、失败位置全部公开。

## 现状

需求与方案阶段，尚未开跑。见：

| 文档 | 内容 |
|---|---|
| [docs/01-需求.md](docs/01-需求.md) | 测什么、目标视频规格、3 套工程、12 场景、四层维度、4 个实验因子、边界 |
| [docs/02-模型矩阵.md](docs/02-模型矩阵.md) | 在架模型（发布日 + 官方价）、13 个测试池、调用通道 |
| [docs/03-执行计划.md](docs/03-执行计划.md) | 脚手架、提示词、横屏对比、矩阵批次与成本、跑法、时间表 |
| [docs/06-打分体系.md](docs/06-打分体系.md) | 谁打分（4 类评审者）、10 个可观察信号与 1/3/5 分锚点、按场景权重、6 道证伪关卡 |
| [docs/04-场景调研.md](docs/04-场景调研.md) | 场景需求证据、12 个入选场景与 60 道题、虚构原则、扩展场景的三阶段安排 |

## 规模

12 个场景 × 5 题 = **60 题**；时长按场景分档 45 / 60 / 90 / 120 / 150 秒；统一 1920×1080 横屏。
首版 216 条（9 模型 × 2 栈 × 12 场景）≈ $125；完整套件 1080 条 ≈ $625。

## 和别人的区别

学术上已有 Code2Video（Manim 教学片）、DataMagic（数据视频）、FrontierVideo（专业品牌片交付）——都**不做审美主评**或**明确留给人工**。
本项目把审美做成主分（三源共识），并输出**"第 X 秒、哪个元素、出了什么问题"**的时序定位表，这是现有工作公认的空白。

## 站点（静态，纯 HTML/CSS，无框架）

```bash
node bench/mock/gen.mjs        # 生成 mock 数据（确定性）
python3 bench/mock/strips.py   # 生成抽帧条与场景封面
python3 bench/mock/contact.py  # 生成 12 帧 contact sheet
node site/build.mjs            # 生成 35 个页面
cd site && python3 -m http.server 8820
```

页面：`index` 总览 · `leaderboard` 排行榜（按合格率/审美/$合格片 三份静态变体）· `compare` 对比板（13 模型 × 2 栈）· `scenarios` 12 场景 · `runs` 作品墙 · `run-*` 证据页（结论→崩点→指标→12 帧 contact sheet→证据抽屉）· `fidelity` 保真度探针 · `method` 方法与口径。

**当前站内是 MOCK 数据**：所有分数与帧条由脚本绘制，页面上有黄色横幅标注，不代表任何真实模型表现。跑批后由 `bench/score.mjs` + `bench/aggregate.mjs` 产出同结构数据替换。

## 跑批脚手架（已就位，不需要 API key）

| 文件 | 作用 |
|---|---|
| `bench/config/models.json` | 13 个模型：档位、官方价、通道、发布日 |
| `bench/config/scenarios.json` | 12 个场景：时长、画幅、accents、任务、是否受管 |
| `bench/providers.yml` | DSH ACP 补丁：内置 Agent Plan（DeepSeek/Kimi）+ OpenRouter（其余 11）|
| `bench/fidelity.mjs` | 保真度探针；`--free` 不花钱校验在架与报价（已通过 11/11）|

## 交付形态（规划）

- 每条 run：源工程 + MP4 + script.md + run.json（prompt / 参数 / token / 成本 / 渲染日志）
- 每个任务：一张 6 模型 × 2 栈的**横屏对比板**（每格抽 5 帧）
- 每个指标：可复算脚本 + 抽帧证据

MIT
