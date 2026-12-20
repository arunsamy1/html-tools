#!/usr/bin/env python3
"""Refresh the two reports embedded in combined_report_generator.html.

combined_report_generator.html is edited directly (tab bar, Open CSV, Export
HTML, Summary tab).  Each stand-alone report is embedded in it whole, as the
srcdoc of its <iframe id="f-...">, so its code runs exactly as on its own page.
After editing either stand-alone report, re-run:

    python3 merge_reports.py
"""
import html, pathlib, re, sys

HERE = pathlib.Path(__file__).resolve().parent
REPORTS = {  # iframe id -> stand-alone report it embeds
    "f-cash":   "cash_account_report_generator.html",
    "f-credit": "credit_card_report_generator.html",
}
COMBINED = HERE / "combined_report_generator.html"

page = COMBINED.read_text(encoding="utf-8")
for fid, src in REPORTS.items():
    body = html.escape((HERE / src).read_text(encoding="utf-8"), quote=True)
    pat = re.compile(r'(<iframe id="' + re.escape(fid) + r'"[^>]*?\ssrcdoc=")[^"]*(")')
    page, n = pat.subn(lambda m: m.group(1) + body + m.group(2), page, count=1)
    if n != 1:
        sys.exit(f'error: no <iframe id="{fid}" ... srcdoc="..."> found in {COMBINED.name}')

COMBINED.write_text(page, encoding="utf-8")
print(f"refreshed {', '.join(REPORTS.values())} in {COMBINED.name} ({COMBINED.stat().st_size:,} bytes)")
