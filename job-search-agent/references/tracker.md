# Private tracker

Use one workbook for all runs, not a new file every day. Reuse existing data or initialize tabs from the CSV headers in `templates/`. The user owns the workbook. Use raw string cell values for external text (escape formula-like text in spreadsheet imports). Freeze headers, filter listings, wrap long text, apply dropdown validation for statuses. Avoid altering unrelated sheets. Verify writes with readback.

| Tab | Template | Owner |
|---|---|---|
| Job Listings | job_listings.csv | Agent/collector |
| Applications | applications.csv | User decisions; agent assists |
| Search Criteria | search_criteria.csv | User |
| Target Companies | target_companies.csv | User/collector |
| Career Facts | career_facts.csv | User approval |
| Interview Prep | interview_prep.csv | User/agent |
| Contacts | contacts.csv | User/agent |
| Search Runs | search_runs.csv | Collector/agent |
| Improvement Backlog | improvement_backlog.csv | User/agent |
| Dashboard | dashboard.csv | Derived calculations |

Use immutable record IDs. Prefer canonical key `ats:board:requisition_id`; fallback to a normalized direct employer URL. Preserve a crosswalk of aliases. Track original publication, first seen and last verified separately in UTC ISO 8601. Keep evidence URL and date semantics. `Eligible` means verified within the configured window at the most recent verification, not permanently fresh. Display current fresh jobs using verified timestamp and current time; keep historical listings. Never overwrite a user's decisions or duplicate a record. Separate application status from listing status.

Applications: Review, Shortlist, Applied, Interviewing, Offer, Rejected, Withdrawn, Pass. `Applied` requires user confirmation; store actual submission timestamp. Materials-ready status may be represented by next action without implying submission. Save all generated files in a private application folder, linked by record ID. Keep historical versions.

Career Facts: Pending review, Approved, Words only, Do not use. Store exact source, disclosure constraints and unresolved conflicts. A placeholder is never a usable claim even if acknowledged.

Search Runs: use an immutable run ID, start/end timestamps, actual window, counts, sources attempted/succeeded, errors, validation/write result. Record zero-result and failed runs. Avoid marking closure after incomplete reads. For a dashboard, compute tracked count, currently eligible count (timestamp-filtered), confirmed applications, interviews, offers and conversion rates with denominators. Avoid double counting stage transitions.

All templates are empty intentionally. Never publish populated copies.
