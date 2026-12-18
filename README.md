# AI4S CO₂ Growth Dynamics

面向真实观测数据的可复现 AI for Science 项目：先用自定义 SKILL 固化分析流程，再调用该 SKILL 处理 Scripps CO₂ Program 的 Mauna Loa 月度记录，量化 1958–2020 年的长期趋势、增速变化与季节循环，并生成可交互网页。

**在线报告**：<https://ywk200476.github.io/ai4s-co2-growth-workflow/>  
**公开仓库**：<https://github.com/YWK200476/ai4s-co2-growth-workflow>

> **一句话结论**：在 741 个有效月份中，季节调整 CO₂ 浓度累计升高 **98.91 ppm**；全记录线性趋势为 **1.577 ppm/年**，而 2000–2019 的年增速 **2.194 ppm/年** 比 1960–1979 高 **1.141 ppm/年**。

## 科研需求与来源

Mauna Loa 的长期 CO₂ 观测是理解人为温室气体累积的经典证据之一。本项目不满足于画一条上升曲线，而是建立一个可重跑的分析单元：保留数据缺口、给出趋势不确定性、比较等长窗口、从原始序列的季节残差中估计周期，并明确单站点观测和外推的解释边界。

数据来自 Scripps CO₂ Program，固定分发版本为 `vega-datasets@3.3.1`，许可为 CC BY 4.0。经典研究背景见 Keeling et al. (1976), *Tellus* 28(6), 538–551，<https://doi.org/10.1111/j.2153-3490.1976.tb00701.x>。数据出处、哈希、缺失月份和再分发要求见 [`data/PROVENANCE.md`](data/PROVENANCE.md)。

## 核心结果

趋势单位为季节调整浓度的 ppm/年；括号内为 Newey–West HAC 95% 区间。

| 窗口 | 有效月数 | 趋势 | 跨窗口变化 | R² |
| --- | ---: | ---: | ---: | ---: |
| 全记录 1958–2020 | 741 | 1.577（1.524–1.629） | +97.9 ppm | 0.982 |
| 1960–1979 | 237 | 1.052（1.008–1.096） | +21.0 ppm | 0.984 |
| 1980–1999 | 240 | 1.528（1.499–1.556） | +30.4 ppm | 0.995 |
| 2000–2019 | 240 | 2.194（2.157–2.230） | +43.7 ppm | 0.997 |

2000–2019 相对 1960–1979 的趋势增量为 **1.141 ppm/年**（HAC 95%：1.084–1.199），约增加 108.5%。数据应有 746 个月，实有 741 个月；缺失的 5 个月未插值。季节残差在完整年份中平均为 **5 月峰、10 月谷**，峰谷振幅 **6.426 ppm**；三个窗口的振幅由 6.022 ppm 增至 6.839 ppm。

这些结果描述一个站点的时间序列及其模型内统计不确定性，不构成全球空间代表性、因果归因或未来预测。

## 自建 SKILL

入口：[`skills/co2-growth-dynamics/SKILL.md`](skills/co2-growth-dynamics/SKILL.md)

SKILL 规定了：

- 输入三列表结构和数值范围，拒绝重复、非有限及越界值，不填补缺失月份；
- 全记录与三个完整 20 年窗口；OLS 斜率、Newey–West HAC 标准误和区间；
- 原始值减季节调整值的残差定义，只用完整日历年计算季节气候态；
- 12 个月差分、年度增量、端点不完整年份规则和禁止过度解释的语言；
- JSON、三张 SVG、调用清单和可交互网页必须满足的输出契约；
- 行数、时间顺序、残差恒等式、区间、输出哈希和无外部渲染依赖等质量门禁。

统计公式、滞后选择和解释边界在 [`references/methods.md`](skills/co2-growth-dynamics/references/methods.md) 中单列；可执行实现位于 [`scripts/analyze.mjs`](skills/co2-growth-dynamics/scripts/analyze.mjs)。调用记录与调用清单见 [`workflow/INVOCATION.md`](workflow/INVOCATION.md) 和 [`workflow/run-manifest.json`](workflow/run-manifest.json)。

## 复现

需要 Node.js 20 或更高版本，不需要安装第三方包。

```powershell
npm run analyze
npm run verify
npm run serve
```

打开 <http://127.0.0.1:4173/>。`npm run check` 可依次重跑分析和验证。分析脚本也可直接调用：

```powershell
node skills/co2-growth-dynamics/scripts/analyze.mjs `
  --input data/mauna-loa-co2-1958-2020.csv `
  --site site `
  --manifest workflow/run-manifest.json
```

## 项目结构

```text
.
├─ .github/workflows/pages.yml        GitHub Pages 自动部署
├─ data/
│  ├─ mauna-loa-co2-1958-2020.csv     固定观测数据
│  └─ PROVENANCE.md                   来源、许可与哈希
├─ skills/co2-growth-dynamics/
│  ├─ SKILL.md                        自建分析 SKILL
│  ├─ references/methods.md           统计模型与解释规则
│  └─ scripts/analyze.mjs             可执行分析与制图
├─ scripts/
│  ├─ verify.mjs                      自动质量门禁
│  └─ serve.mjs                       零依赖本地静态服务器
├─ site/
│  ├─ index.html / styles.css / app.js  交互报告
│  ├─ data/analysis.json              机器可读分析结果
│  └─ figures/*.svg                   可独立下载的静态图
└─ workflow/
   ├─ INVOCATION.md                   调用记录
   └─ run-manifest.json               输入/输出哈希与运行摘要
```

## 网页与发布

网页包含：可切换原始/季节调整模式的时间窗口探索、逐月悬停读数、可切换窗口的 HAC 趋势图、年度 12 个月增量图和按年代切换的季节循环图。所有渲染均使用本地文件，无 CDN 或第三方脚本。

`.github/workflows/pages.yml` 会在推送到 `main` 后重新运行 SKILL 与验证，并把 `site/` 作为 Pages 制品发布。仓库管理员还需在 GitHub 仓库的 **Settings → Pages → Build and deployment** 中选择 **GitHub Actions**。

## 许可

代码与文档采用 MIT License；观测数据依其来源按 CC BY 4.0 再分发，详见 [`data/PROVENANCE.md`](data/PROVENANCE.md)。

