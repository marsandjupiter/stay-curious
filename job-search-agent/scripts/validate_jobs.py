#!/usr/bin/env python3
"""Validate proposed eligible job rows. Does not perform live verification."""
import argparse
import csv
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

REQUIRED = {'record_id','ats','board','requisition_id','company','title','application_url','original_published_at','publication_evidence_url','publication_evidence_kind','listing_status','eligibility','fit_score'}

def timestamp(value):
    dt = datetime.fromisoformat(value.replace('Z', '+00:00'))
    if dt.tzinfo is None or dt.utcoffset() is None:
        raise ValueError('timestamp must include a timezone')
    return dt.astimezone(timezone.utc)

def valid_url(value):
    try:
        p = urlsplit(value)
        return p.scheme == 'https' and bool(p.hostname) and not p.username and not p.password and not any(c.isspace() for c in value)
    except ValueError:
        return False

def canonical_url(value):
    p = urlsplit(value)
    ignore = {'utm_source','utm_medium','utm_campaign','utm_content','utm_term','gclid','fbclid'}
    query = urlencode(sorted((k,v) for k,v in parse_qsl(p.query,keep_blank_values=True) if k.lower() not in ignore))
    return urlunsplit((p.scheme.lower(),p.netloc.lower(),p.path.rstrip('/') or '/',query,''))

def keys(row):
    vals = [row.get(k,'').strip().lower() for k in ('ats','board','requisition_id')]
    k = {('id',row.get('record_id','').strip().lower())} if row.get('record_id','').strip() else set()
    if all(vals): k.add(('ats',*vals))
    if valid_url(row.get('application_url','')): k.add(('url',canonical_url(row['application_url'])))
    return k

def validate(rows, hours, now, existing=()):
    if hours <= 0 or now.tzinfo is None: raise ValueError('positive lookback and timezone-aware clock required')
    seen = set().union(*(keys(r) for r in existing)) if existing else set()
    errors=[]
    for n,row in enumerate(rows,2):
        problems=[]
        for k in ('record_id','company','title'):
            if not row.get(k,'').strip(): problems.append(f'missing {k}')
        for k in ('application_url','publication_evidence_url'):
            if not valid_url(row.get(k,'')): problems.append(f'invalid {k}')
        if row.get('publication_evidence_kind') != 'verified_original': problems.append('original publication evidence required')
        try:
            posted=timestamp(row.get('original_published_at',''))
            if not now-timedelta(hours=hours) <= posted <= now: problems.append('posting outside lookback')
        except (ValueError,TypeError): problems.append('invalid or ambiguous publication timestamp')
        if row.get('listing_status') != 'Open' or row.get('eligibility') != 'Eligible': problems.append('not an open eligible listing')
        try:
            score=float(row.get('fit_score',''))
            if not 0 <= score <= 100: raise ValueError()
        except (ValueError,TypeError): problems.append('score must be finite and within 0–100')
        k=keys(row)
        if k & seen: problems.append('duplicate record, ATS ID or URL')
        seen.update(k)
        if problems: errors.append((n,problems))
    return errors

def load(path):
    with Path(path).open(encoding='utf-8-sig',newline='') as f:
        reader=csv.DictReader(f)
        missing=REQUIRED-set(reader.fieldnames or [])
        if missing: raise ValueError('missing columns: '+', '.join(sorted(missing)))
        if len(reader.fieldnames)!=len(set(reader.fieldnames)): raise ValueError('duplicate column names')
        return list(reader)

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('proposed'); p.add_argument('--existing'); p.add_argument('--lookback-hours',type=float,required=True); p.add_argument('--now',help='ISO 8601 with timezone; defaults to UTC now')
    a=p.parse_args()
    try:
        errors=validate(load(a.proposed),a.lookback_hours,timestamp(a.now) if a.now else datetime.now(timezone.utc),load(a.existing) if a.existing else [])
    except (OSError,ValueError,TypeError) as e:
        print('Validation blocked:',e);return 2
    for line,problems in errors: print(f'Row {line}: '+ '; '.join(problems))
    if errors: return 1
    print('Structural validation passed. Live source evidence still requires verification.');return 0

if __name__=='__main__': raise SystemExit(main())
