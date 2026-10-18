# Offline storefront fixture suite

This is the recovered Claude Playwright harness. It runs against a production build while intercepting every Supabase request. Fixture products are visibly prefixed `FIXTURE`; writes, checkout, contact submission, and any unmatched Supabase traffic are aborted.

The suite covers English and Arabic at 390 px and 1440 px, including server-provided browse data, failed-search honesty, exact hyphenated model search, bilingual name search, filters, cart and checkout totals, order-success guards, department availability, and basic admin states.

## Setup

```powershell
python -m pip install -r tests/lab/requirements.txt
python -m playwright install chromium
```

## Run

Build with the same fake environment values from `isoenv.sh` (or the PowerShell runner), then:

```powershell
.\tests\lab\run_fixture_suite.ps1
```

The runner starts `next start` on port 4000 with local-only credentials and always stops it. Results prove fixture UI behavior only; they do not verify a real Supabase project, live inventory, accounts, orders, or payments.
