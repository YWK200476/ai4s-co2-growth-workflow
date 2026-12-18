# Methods and Reporting Rules

## Record and Missingness

The observation unit is a valid calendar month. Dates are not imputed and observations are not interpolated. The audit constructs the expected calendar-month sequence from the first through the last valid row and lists every absent month. A year is complete only when all 12 monthly rows are present.

The Mauna Loa CSV supplied with this project contains monthly Scripps CO₂ measurements on the 2012 SIO manometric mole-fraction scale. `adjusted CO2` is the source's seasonally adjusted series, not the output of a smoother fitted in this project.

## Trend Model

For a selected window, regress the seasonally adjusted monthly concentration \(y_t\) on calendar time:

\[
y_t = \beta_0 + \beta_1 x_t + \varepsilon_t
\]

Here \(x_t\) is decimal year. The slope \(\beta_1\) is reported in ppm/year and multiplied by 10 for ppm/decade. The model deliberately omits a seasonal term because the response is already seasonally adjusted.

Ordinary least squares estimates the slope. Newey–West HAC covariance uses Bartlett weights and lag length

\[
L = \left\lfloor 4(T/100)^{2/9} \right\rfloor
\]

where \(T\) is the number of months in the window. The reported interval is \(b_1 \pm 1.96\,SE_{HAC}(b_1)\). It accounts for serial correlation and heteroskedasticity in the residual under the stated model and large-sample normal approximation. It does not include structural-model uncertainty, measurement error, or uncertainty in the seasonal adjustment.

The analysis windows are:

- full record: 1958-03 through 2020-04;
- 1960–1979;
- 1980–1999;
- 2000–2019.

Equal-length windows use complete calendar years. Their difference, late minus early, has standard error \(\sqrt{SE_{late}^2+SE_{early}^2}\) because the windows are disjoint. This contrast is descriptive acceleration evidence, not a formal breakpoint test.

## Seasonal Cycle

Define the residual:

\[
r_t = \mathrm{CO2}_t - \mathrm{adjusted\ CO2}_t
\]

For every calendar month, average the residual across complete years. Also report standard deviation, minimum, maximum, and observation count. Seasonal amplitude is the largest monthly mean minus the smallest monthly mean. The peak-to-trough amplitude is not half-amplitude.

Repeat this calculation separately within the three complete-year analysis windows to compare cycle amplitude over time. Because the source provides its seasonally adjusted series using a fitted seasonal model, residual amplitude reflects that adjustment definition and should be described as a measured seasonal residual rather than an independently estimated physical forcing.

## Growth Differences

For each month having a valid observation exactly 12 calendar months earlier, calculate:

\[
\Delta_{12} y_t = y_t - y_{t-12}
\]

Annual growth uses the mean of the 12 monthly differences in a complete calendar year. Partial endpoint years are displayed with the monthly series but excluded from annual summaries.

## Required Interpretation

Lead with observed change and uncertainty. Interpret long-term Mauna Loa trends in the context of one monitoring record and do not generalize them to the entire atmosphere without spatial data. Do not attribute the trend causally from time series alone, extrapolate it as a forecast, or turn a confidence interval into a probability statement.

Cite the measurement record and the classic description of the curve. The source package identifies the Scripps CO₂ Program; the foundational paper is:

Keeling, C. D., Bacastow, R. B., Bainbridge, A. E., Ekdahl, C. A., Guenther, P. R., Waterman, L. S., & Chin, J. F. S. (1976). Atmospheric carbon dioxide variations at Mauna Loa Observatory, Hawaii. *Tellus*, 28(6), 538–551. https://doi.org/10.1111/j.2153-3490.1976.tb00701.x

