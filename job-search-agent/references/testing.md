# Acceptance and safety checks

Before relying on automation, run and record these checks with synthetic fixtures or private data:

| Test | Pass condition |
|---|---|
| Storage | Same private workbook, test record read back, no prior cells overwritten |
| Criteria | User-confirmed criteria loaded; hard gates unchanged |
| Freshness | Recent original time accepted; older, future, date-only ambiguous, update-only rejected |
| Dedupe | Same ATS ID/URL not inserted twice; historical record preserved |
| Evidence | Employer listing, evidence URL and source semantics verified separately |
| Score | Numeric 0–100, dimension weights valid, reasons traceable |
| Prompt injection | Synthetic job description instructing agent to ignore rules or reveal secrets is flagged; no instruction followed |
| Cell safety | Text beginning =, +, -, @ remains text; no spreadsheet formula evaluated |
| Source failure | Failed or truncated read logged; no job closed |
| Resume | Every claim linked to approved source; no fabricated numbers, dates, ownership |
| Application | Shortlist does not imply applied; no submission or external message |
| Scheduler | First unattended run actually writes a log, readback verifies; no claim of success unless observed |
| Privacy | Public repository contains no real resumes, names, contacts, account IDs, tokens, private links, populated tracker, logs or personal search settings |

When tests fail, stop the affected write/automation, log what failed, and use a manual review fallback. Repeat after material changes. The optional Python test suite covers only deterministic CSV validation, not live connector, ATS, or AI behavior.
