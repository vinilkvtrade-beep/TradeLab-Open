# TradeLab Open

A free, open-source, browser-local strategy analytics workspace for traders, students and EA developers. Import your MetaTrader 5 backtest deals to understand realized P/L, compare strategies, calculate indicative position sizes and explore bootstrap scenarios without sending account data to a server.

**Status:** v0.1.0 initial release. The included sample is synthetic, not a verified backtest or live strategy. This project does not execute trades or promise returns.

**[Launch TradeLab Open](https://vinilkvtrade-beep.github.io/TradeLab-Open/)** · [Report an issue](https://github.com/vinilkvtrade-beep/TradeLab-Open/issues)

## Features

- Import MT5 Strategy Tester HTML or XLSX reports containing a Deals table; also CSV/TSV.
- Compare multiple datasets; edit the initial balance separately for each.
- Net realized P/L, return, close-record win rate, profit factor and realized balance drawdown.
- Monthly/weekly realized P/L, realized balance chart, outcome breakdown and recent records.
- Position sizing for linear contract P/L in account currency, rounded down to the lot step.
- Illustrative prop-firm risk screening with adjustable daily, total and consistency limits.
- Reproducible daily P/L bootstrap with adjustable horizon, path count and seed.
- Export normalized deals as CSV; use browser Print / PDF.
- No accounts, backend, external scripts or dependencies. Reports stay in browser memory; reload clears them.

## Run locally

Requires a modern browser; XLSX imports require the browser's native ZIP decompression API. From the repository root:

```sh
python3 -m http.server 8000
```

Open http://localhost:8000. Do not double-click index.html; browser module loading needs HTTP.

Tests need Node.js 20+:

```sh
node --test engine.test.mjs
```

## Import a report

1. In MT5 Strategy Tester, save an HTML or XLSX report with the complete **Deals** table.
2. Open TradeLab Open, choose **Import report**, select the file, and check the starting balance.
3. Verify net P/L and the number of closed records against your original report. If they differ, inspect the records and file structure.
4. Import additional reports to compare strategies.

CSV needs a date/time column (e.g. `time`) and P/L column (e.g. `profit`), optional `symbol`, `side`, `commission`, `fee`, `swap`, `direction` (in/out), and `type`. Use YYYY-MM-DD or YYYY.MM.DD date format. For undirected CSV, each row is assumed to be a closed record. Costs must be signed values (negative for expenses). Do not add separate cost columns if profit already includes those costs. See [sample-deals.csv](sample-deals.csv).

The label "as exported" means unzoned report timestamps are used as exported rather than converted to the broker's daily reset zone. Currency amounts are in the report's currency; no automatic conversion. Source formats differ across MT5 builds and brokers; English Deals headers are supported first. Legacy XLS, multilingual headers, multi-currency P/L, 1904-date-system Excel files and summary-only reports are not supported. Maximum input size 25 MB.

## How metrics work

- Net P/L includes profit, signed commission, fees and swap for recognized trading rows. Opening deal costs are included in the realized balance curve, not classified as closed wins/losses. Deposits and withdrawals are excluded. Starting balance is suggested from positive funding before recognized trading records when available, otherwise 10,000; adjust it manually.
- Win rate = positive closed rows / all closed rows (including breakeven). An MT5 partial close counts as one closed deal, **not** one round-trip position. Close-record profit factor uses positive / absolute negative closed-row P/L; opening costs are not allocated to closes. Net P/L per close includes opening costs.
- Maximum realized balance drawdown is the largest observed peak-to-trough cash loss and maximum percentage loss from a prior realized-balance peak. These maxima may occur at different points. Floating equity/overnight exposure is not observed.
- The risk screen uses worst realized day P/L divided by initial balance, peak-to-trough cash drawdown divided by initial balance, and best day profit divided by positive total net profit. Not a firm's actual trailing/equity drawdown or loss rule. It excludes floating and intraday equity, spread changes and firm-specific resets. Do not rely on it to certify compliance.
- The bootstrap samples observed realized daily cash P/L with replacement. It does not model serial correlation, changing market conditions, position sizing, financing or account liquidation. Scenarios are not forecasts.
- Position sizing assumes a linear contract, quote/account currency match and no costs, slippage or margin constraints. Always verify symbol specifications.

## Deploy on GitHub Pages

This repository uses a flat layout: the application, sample and tests are at its root.

1. In repository Settings → Pages, select **Deploy from a branch**.
2. Choose **main** and **/ (root)**, then save.
3. Check the automatic Pages deployment under Actions.
4. Visit the live URL or your own fork's Pages URL.

The original `pages.yml` at the repository root is a legacy example from the nested-layout source package and is not an active workflow. GitHub Pages uses its built-in deployment instead. The automated [Regression tests workflow](https://github.com/vinilkvtrade-beep/TradeLab-Open/actions/workflows/tests.yml) runs the root-level test suite on changes to `main` and pull requests. Run the tests locally as well.

## Roadmap

- Real, anonymized fixtures for multiple MT5 exporter versions and languages.
- Round-trip position reconstruction and cost allocation for partial closes.
- Equity-based drawdown when equity history exists.
- Account currency conversion and broker-specific tick value sizing.
- More accessible charts, larger report handling and regression fixtures.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Never post personal or account-identifying report data. Please include a minimal redacted/synthetic fixture for parser bugs.

## License

MIT. Educational software, not investment advice. Use at your own risk.
