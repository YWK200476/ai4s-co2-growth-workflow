# 数据来源与处理边界

## 原始记录

- **观测项目**：Scripps CO₂ Program，Mauna Loa Observatory, Hawaii。
- **推荐原始入口**：<https://scrippsco2.ucsd.edu/data/atmospheric_co2/primary_mlo_co2_record>
- **本次固定版本分发**：`vega-datasets@3.3.1` 中的 `data/co2-concentration.csv`。
- **数据文件**：`data/mauna-loa-co2-1958-2020.csv`
- **SHA-256**：`c1a4a970864145940a28225cae288618b156cb32f9a2a1b6606ba7124134febb`
- **许可**：Creative Commons Attribution 4.0 International（CC BY 4.0），见 <https://creativecommons.org/licenses/by/4.0/>。

`vega-datasets@3.3.1` 的数据说明指出：

1. 月值以 2012 SIO manometric mole-fraction scale 报告，单位为 ppm；
2. `adjusted CO2` 是源数据提供的季节调整值，使用带线性增益因子的四谐波拟合并从观测中扣除季节项得到；
3. 值调整到每月 15 日 24:00；
4. 分发文件只保留存在有效数据的月份。

该项目未修改原始数值。分析脚本不插值缺失月份，不从图像或其他二手资料补值。源数据从 1958-03 到 2020-04 应有 746 个月，文件实有 741 行；缺失的 5 个月由审计确定为 1958-06、1958-10、1964-02、1964-03 和 1964-04。

## 文献背景

Keeling, C. D., Bacastow, R. B., Bainbridge, A. E., Ekdahl, C. A., Guenther, P. R., Waterman, L. S., & Chin, J. F. S. (1976). Atmospheric carbon dioxide variations at Mauna Loa Observatory, Hawaii. *Tellus*, 28(6), 538–551. <https://doi.org/10.1111/j.2153-3490.1976.tb00701.x>

本网页的分析是对该观测记录的独立再分析，不复制原论文图表。论文用于说明 Mauna Loa 长期 CO₂ 观测与季节变化的研究背景；统计结果以仓库内固定数据文件和脚本计算为准。

## 再分发说明

代码采用 MIT License；数据集按 CC BY 4.0 再分发并保留上述署名。公开发布网页或报告时，应同时引用 Scripps CO₂ Program 与许可信息。

