"""Local, read-only four-format audit. Print counts only. Requires openpyxl."""
import csv
import json
import sys
from collections import Counter
from datetime import datetime, timezone, timedelta
from pathlib import Path
import openpyxl


def audit(root):
    def pick(ext):
        files = list(root.glob('*/*.' + ext))
        if len(files) != 1:
            raise ValueError('ambiguous')
        return files[0]

    main = pick('json')
    data = json.loads(main.read_bytes())
    rows = data['messages']
    reference = {str(row['server_id']): row for row in rows}
    tz = timezone(timedelta(hours=8))
    bad_time = sum(datetime.fromtimestamp(row['create_time'], tz).strftime('%Y-%m-%d %H:%M:%S')
                   != row['time_str'] for row in rows)
    print('JSON declared, rows, unique IDs, invalid timestamps:', data['count'], len(rows), len(reference), bad_time)
    print('system, outgoing, incoming:', sum(r['kind']=='system' for r in rows),
          *[sum(r['kind']!='system' and r['is_sender']==direction for r in rows) for direction in (True,False)])
    failed = not (data['count']==len(rows)==len(reference) and not bad_time)
    def compare(label, records):
        seen = set()
        errors = Counter()
        total = 0
        for mid, fields in records:
            total += 1
            key = str(mid)
            if key in seen:
                errors['duplicate'] += 1
            seen.add(key)
            if key not in reference:
                errors['unknown'] += 1
                continue
            for field, value in fields.items():
                if (reference[key].get(field) or '') != (value or ''):
                    errors[field] += 1
        errors['missing'] = len(reference.keys()-seen)
        print(label, total, dict(errors))
        return any(errors.values())

    with pick('csv').open(encoding='utf-8-sig',newline='') as handle:
        items = csv.reader(handle)
        next(items)
        failed |= compare('CSV', ((r[5],dict(time_str=r[0],sender=r[2],type_name=r[3])) for r in items))
    book = openpyxl.load_workbook(pick('xlsx'), read_only=True, data_only=True)
    failed |= compare('XLSX', ((r[6],dict(time_str=r[0],sender=r[2],sender_wxid=r[3],type_name=r[4]))
                              for r in book.active.iter_rows(min_row=2,values_only=True)))
    book.close()

    def html():
        for path in sorted(root.glob('*/*/c[0-9][0-9][0-9][0-9][0-9][0-9].js')):
            raw = path.read_text(encoding='utf-8-sig').strip()
            if not raw.startswith('window.__wxChunk='):
                raise ValueError('chunk')
            for row in json.loads(raw.split('=',1)[1].rstrip(';')):
                yield row['server_id'], {k:row.get(k) for k in ('create_time','time_str','sender_wxid','sender','kind','text')}
    failed |= compare('HTML',html())
    resources = Counter()
    base = main.parent.resolve()
    for row in rows:
        for resource in row.get('resources',[]):
            path = Path(resource.get('path') or '')
            if path.drive or path.root or '..' in path.parts:
                resources['unsafe'] += 1
                continue
            target = (base/path).resolve()
            if target.is_relative_to(base) and target.is_file():
                resources['found'] += 1
            else:
                resources['absent'] += 1
    print('resource references',dict(resources))
    return int(failed or resources['unsafe'] or resources['absent'])


if __name__=='__main__':
    try:
        sys.exit(audit(Path(sys.argv[1])))
    except Exception as exc:
        print('Audit interrupted:',type(exc).__name__)
        sys.exit(2)
