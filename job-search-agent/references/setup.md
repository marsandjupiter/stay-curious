# Onboarding and setup

Ask about the following only when unknown. Allow flexible/unset values, but never silently relax a confirmed hard constraint.

1. Target titles, levels and career tracks; adjacent roles worth considering; exclusions.
2. Geographic areas, willingness to relocate, remote eligibility, hybrid commute, work authorization where relevant, employment type.
3. Minimum compensation (or flexible), what to do if salary is absent, currency; deal-breakers.
4. Target employers/industries; roles or organizations to exclude.
5. Posting lookback in hours, schedule cadence, time zone, preferred delivery time, maximum results (not a quota).
6. Private resume sources, preferred resume length/format, confidentiality constraints, contact fields.
7. Private tracker location; connector availability; optional local storage; approval for scheduled searches.

## Capability tests

- Verify the user can access their own tracker. Read its metadata, then a bounded range. With consent, write a test record to the run log and read it back. Never claim it worked without a successful readback.
- Test web discovery and direct employer verification on a real job, without storing personal data publicly.
- Test resume output (Word/PDF if desired); verify file exists and is readable. Do not claim format support from an untested plan.
- Test a single unattended scheduled run against the same private workbook. Verify a log record and data write. If scheduled connection fails, stop automatic writes and offer manual updates. A cloud scheduler may run while devices are off, but local agents may require a powered-on machine.
- Only then enable recurring operation or label it explicitly as a pilot. Never promise full automation or background work without a configured scheduler.

## Recommended sequence

Create/reuse tracker → approve criteria → build facts → test target company feeds → manual discovery → validate results → schedule pilot → enable recurring search → shortlist and prepare applications → report funnel metrics.

For automation: copy `templates/automation-prompt.md` into a scheduling request, replace placeholders privately, and specify the user's confirmed cadence and timezone. Read live criteria each time. Keep schedule and tracker criteria synchronized on change; never hardcode a person's settings into this package.
