"""Read-only HAVA privacy preflight. Never print matching personal data."""
from pathlib import Path
import hashlib
import html
import re
import unicodedata

ROOT = Path(__file__).resolve().parents[1]
FILES = ('chinese.html', 'data/content.js')
RULES = {
    'identity number': r'(?<![A-Za-z0-9])[A-Za-z]{1,2}\s*\d{6}\s*\([0-9Aa]\)',
    'email': r'[\w.+-]{1,64}@[\w.-]{1,255}\.[a-zA-Z]{2,}',
    'unredacted party': r'\(2\)\s*[A-Z]{2,}\s+[A-Z]{2,}.{0,120}(?:首位受[讓让]人|both of)',
    'specific address': r'第\s*[0-9]+[AB]?\s*座\s*\d+\s*[樓楼]\s*的?\s*[A-Z]\s*[單单]位',
    'first assignee share': r'首位受[讓让]人的[單单]位」\s*指所有\s*\d',
    'English address': r'(?i:flat|unit)\s+[A-Z]\s+(?:on\s+)?\d+(?:th|st|rd|nd)?\s*(?i:floor|/F)\s+(?:of\s+)?(?i:tower)',
}
def scan(root=ROOT):
    errors = []
    worker = (root/'service-worker.js').read_text(encoding='utf-8')
    for name in FILES:
        data = (root/name).read_bytes()
        digest = hashlib.sha256(data).hexdigest()
        if f"'{name}':'{digest}'" not in worker:
            errors.append(name+' needs independent review and updated SHA-256 pin')
        text = data.decode('utf-8')
        for marker, count in [('已隱藏本項內容', 2 if name.endswith('html') else 1),
                              ('已隐藏本项内容', 1), ('已隱藏具體單位及不分割份數', 1),
                              ('已隐藏具体单位及不分割份数', 1)]:
            if text.count(marker) != count:
                errors.append(name+' incomplete redactions')
    for path in root.rglob('*'):
        rel = path.relative_to(root)
        if '.git' in rel.parts or '__pycache__' in rel.parts or path.is_dir():
            continue
        if path.suffix.lower() in ('.jpg', '.webp', '.png'):
            continue
        if path.is_symlink() or path.suffix.lower() in ('.pdf','.zip','.tar','.gz'):
            errors.append(str(rel)+' requires manual review')
            continue
        try:
            raw = path.read_text(encoding='utf-8')
        except UnicodeDecodeError:
            errors.append(str(rel)+' unreviewed binary')
            continue
        text = unicodedata.normalize('NFKC', html.unescape(raw)).replace('\\n',' ').replace('\\r',' ')
        for label, pattern in RULES.items():
            if re.search(pattern,text,re.S):
                errors.append(str(rel)+' '+label)
    if errors:
        raise SystemExit('\n'.join(sorted(set(errors))))
    print('HAVA privacy preflight passed')

if __name__ == '__main__':
    scan()
