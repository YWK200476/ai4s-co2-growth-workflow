# SKILL 调用记录

## 调用信息

- **调用日期**：2026-12-18（Asia/Shanghai）
- **SKILL**：`skills/co2-growth-dynamics/SKILL.md`
- **方法说明**：`skills/co2-growth-dynamics/references/methods.md`
- **执行入口**：`skills/co2-growth-dynamics/scripts/analyze.mjs`
- **输入**：`data/mauna-loa-co2-1958-2020.csv`
- **站点输出**：`site/data/analysis.json` 与 `site/figures/*.svg`
- **审计清单**：`workflow/run-manifest.json`

实际调用命令：

```powershell
node skills/co2-growth-dynamics/scripts/analyze.mjs `
  --input data/mauna-loa-co2-1958-2020.csv `
  --site site `
  --manifest workflow/run-manifest.json
npm run verify
```

## SKILL 如何约束本次执行

1. 先核验固定 CSV 的表头、月份唯一性、数值范围和日期顺序，并列出 5 个缺失月份；没有插值。
2. 用季节调整月值拟合全记录和三个 20 年窗口的 OLS 趋势，同时计算 Newey–West HAC 标准误及 95% 区间。
3. 用原始值减季节调整值得到季节残差；只使用 12 个月齐全的年份计算月气候态和峰谷振幅。
4. 自动拒绝不完整年份进入年度均值、年度 12 个月增量和季节气候态，并显式标记 2020 年。
5. 将数据审计、趋势窗口、季节循环、年度增量、质量检查和输出哈希写入 JSON 与调用清单。
6. 调用后检查行数、时间顺序、残差恒等式、HAC 区间、完整年份规则、静态 SVG、HTML/JavaScript 引用和文件哈希。

## 核心结果

| 指标 | 结果 |
| --- | ---: |
| 有效月值 | 741（应为 746，缺失 5） |
| 季节调整浓度累计升幅 | 98.91 ppm |
| 全记录趋势（1958–2020） | 1.577 ppm/年（HAC 95%：1.524–1.629） |
| 1960–1979 趋势 | 1.052 ppm/年（HAC 95%：1.008–1.096） |
| 1980–1999 趋势 | 1.528 ppm/年（HAC 95%：1.499–1.556） |
| 2000–2019 趋势 | 2.194 ppm/年（HAC 95%：2.157–2.230） |
| 晚近窗口减早期窗口 | 1.141 ppm/年（HAC 95%：1.084–1.199） |
| 全记录平均季节峰谷 | 5 月高、10 月低，振幅 6.426 ppm |

完整机器可读输出与 SHA-256 见 `workflow/run-manifest.json`。每次重跑都会重新核验哈希并刷新生成时间；输入和分析代码不变时，定量结果保持不变。

