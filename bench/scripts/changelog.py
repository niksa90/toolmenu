"""The CHANGELOG's entries, for compare-weeks.py and monthly-report.py. They load it with
runpy.run_path: both run under python3 -I, which keeps their own folder off the path.

entries(text) gives each bold-led entry ("- **Lead.** More text") as (lead, line). The
lead says whether an entry is new: it stays the same while the rest of the entry is
edited. The line is what a reader sees: the lead, and when the lead isn't a sentence of
its own (a rule id, "`init` pins … at v10.3.3"), the rest of the entry's first sentence,
so a new rule reads as more than its id.
"""
import re

# A sentence ends at . ! or ?, with any closing quote or bracket, before a space or the end.
SENTENCE = re.compile(r'(.*?[.!?]["\'”)\]]*)(?=\s|$)')


def entries(text):
    items, item = [], None
    for line in text.splitlines():
        if line.startswith('- '):
            if item is not None:
                items.append(item)
            item = line[2:]
        elif item is not None and line.startswith('  ') and line.strip():
            item += ' ' + line.strip()
        else:
            if item is not None:
                items.append(item)
            item = None
    if item is not None:
        items.append(item)
    out = []
    for i in items:
        if not i.startswith('**') or '**' not in i[2:]:
            continue
        end = i.index('**', 2)
        lead, rest = i[2:end], i[end + 2:]
        if re.search(r'[.!?]$', lead) or not rest.strip():
            out.append((lead, lead))
            continue
        m = SENTENCE.match(rest)
        out.append((lead, lead + (m.group(1) if m else rest)))
    return out
