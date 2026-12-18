# 作业提交信息

| 字段 | 内容 |
| --- | --- |
| GitHub 用户名 | `YWK200476` |
| 仓库名称 | `ai4s-co2-growth-workflow` |
| 仓库链接 | <https://github.com/YWK200476/ai4s-co2-growth-workflow> |
| 公开访问链接 | <https://ywk200476.github.io/ai4s-co2-growth-workflow/> |

## SKILL 与项目说明（可直接用于提交）

本项目面向大气 CO₂ 长期变化的真实科研分析需求，复现 Scripps CO₂ Program 的 Mauna Loa 月度观测（1958–2020）中的基林曲线核心特征。自建 SKILL `co2-growth-dynamics` 将流程固化为输入校验、缺失月份审计、分窗 OLS 趋势、Newey–West HAC 不确定性、季节残差与峰谷振幅、12 个月增量、完整年份规则、图表输出和质量门禁；方法说明与可执行脚本均随仓库保存。调用该 SKILL 的 Node.js 脚本实际处理了 741 个月度观测：季节调整浓度累计上升 98.91 ppm，全记录趋势为 1.577 ppm/年（HAC 95%：1.524–1.629）；2000–2019 趋势为 2.194 ppm/年，比 1960–1979 的 1.052 ppm/年高 1.141 ppm/年；季节残差在 5 月最高、10 月最低，平均峰谷振幅 6.426 ppm。网页提供原始/季节调整切换、时间窗口探索、逐月悬停读数、分窗置信区间和年代季节循环交互，并完整披露 5 个缺失月份、2020 年端点不完整及单站点解释边界。仓库保留 SKILL 定义、代码、数据来源、调用清单、SHA-256、静态 SVG 和自动验证脚本；GitHub Actions 可复跑工作流并部署 GitHub Pages。

