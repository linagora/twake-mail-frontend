# Starred grouped by conversation

With conversations on, Starred, the labels and Action required show one row
per conversation (`VirtualViewList`): every page of these views now also reads
the members of its threads (`Thread/get` and `Email/get` by back-reference in
the same request, as the folders and the search with conversations on).
`PERF-08` (`e2e/perf/starred.perf.ts`) measures what it costs.

Measured on 2026-12-22: production build, end-to-end stack (memory image,
tmail-backend 1.0.24.1), perf user seeded with `PERF_THREADS=1` (5 000 emails
in the Inbox, 500 in a folder, about 8 % starred, 30 % replies), conversations
on, 7 runs, median (p95). "Before" is `main` at 1d20b2d8, one row per starred
email; "after", the change. Same stack and user for both.

| Measure | Before | After |
|---|---|---|
| Click → first row (ms) | 104.8 (110.4) | 97.8 (133.9) |
| First page: JMAP requests | 1 | 1 |
| First page: JMAP time (ms) | 26.7 (29.0) | 42.6 (72.0) |
| First page: response (kB) | 21.8 | 70.8 |
| Whole list: rows | 417 | 409 |
| Whole list: JMAP requests | 13 | 15 |
| Whole list: JMAP time, summed (ms) | 384.5 (395.3) | 598.4 (875.4) |
| Whole list: response (kB) | 280.7 | 803.7 |

The first row shows as fast: the members come in the same request as the
page. Each page weighs about three times more (the members' list properties)
and the server takes about 60 % longer to answer it, the cost the folders
already pay with conversations on. The whole list has fewer rows: the
conversations with several starred emails are one row, and the Trash and the
Spam are left out.

```bash
cd e2e && PERF_THREADS=1 npx playwright test -c playwright.perf.config.ts perf/starred.perf.ts
```
