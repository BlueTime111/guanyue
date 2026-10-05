"""Read a uiautomator dump.

  ui_dump.py <dump.xml> <needle>
      Print the center of the best matching node.

  ui_dump.py desc <dump.xml> <content-desc prefix>
      Print the center of the clickable node whose content-desc starts with the prefix.

  ui_dump.py row <dump.xml> <label>
      Print the center of the clickable row that owns this label.
      Directory grids put the name on a non-clickable TextView inside a clickable card.
      Exact text or content-desc wins; otherwise the label may be a prefix.

  ui_dump.py contains <dump.xml> <needle>...
      Exit 0 when every needle is an exact text or content-desc.
      Default is whole-string equality, so 保存 does not match 保存记录.
      A needle starting with ! must be absent as an exact value.
      Explicit substring mode: a needle starting with substr: must occur inside
      some text or content-desc (删除确认的句号和「N 条记录」前缀都靠这个).
      !substr: means that fragment must be absent.
      A leading * / !* is the same substring mode, kept as a short alias.
"""

import sys
import xml.etree.ElementTree as ET


def center(bounds: str):
    if not bounds.startswith('[') or '][' not in bounds:
        return None
    try:
        left, rest = bounds[1:].split('][', 1)
        right = rest[:-1]
        x1, y1 = (int(part) for part in left.split(','))
        x2, y2 = (int(part) for part in right.split(','))
    except ValueError:
        return None
    return (x1 + x2) // 2, (y1 + y2) // 2, abs(x2 - x1) * abs(y2 - y1)


def values(node):
    return node.attrib.get('text') or '', node.attrib.get('content-desc') or ''


def exact(node, needle: str) -> bool:
    text, desc = values(node)
    return needle in (text, desc)


def ranked(node, needle: str):
    text, desc = values(node)
    clickable = node.attrib.get('clickable') == 'true'
    point = center(node.attrib.get('bounds', ''))
    if point is None:
        return None
    if clickable and (text == needle or desc == needle or desc.startswith(needle)):
        rank = 0
    elif text == needle or desc == needle:
        rank = 1
    elif text.startswith(needle) or desc.startswith(needle):
        rank = 2
    else:
        return None
    return (rank, -point[2], point[0], point[1])


def load(path):
    try:
        return ET.parse(path)
    except (ET.ParseError, OSError):
        return None


def point_of(tree, needle: str, desc_only: bool = False):
    best = None
    for node in tree.iter('node'):
        if desc_only:
            desc = node.attrib.get('content-desc') or ''
            if node.attrib.get('clickable') != 'true' or not desc.startswith(needle):
                continue
            point = center(node.attrib.get('bounds', ''))
            if point is None:
                continue
            rank = (0, -point[2], point[0], point[1])
        else:
            rank = ranked(node, needle)
            if rank is None:
                continue
        if best is None or rank < best:
            best = rank
    if best is None:
        return None
    return best[2], best[3]


def row_point(tree, label: str):
    if not label:
        return None
    parent = {}
    for node in tree.iter():
        for child in list(node):
            parent[child] = node
    best = None
    for node in tree.iter('node'):
        text, desc = values(node)
        exact = label in (text, desc)
        prefixed = (text.startswith(label) or desc.startswith(label)) and (text or desc)
        if not exact and not prefixed:
            continue
        current = node
        while current is not None and current.attrib.get('clickable') != 'true':
            current = parent.get(current)
        if current is None:
            continue
        point = center(current.attrib.get('bounds', ''))
        if point is None:
            continue
        rank = (0 if exact else 1, point[1], point[0])
        if best is None or rank < best[0]:
            best = (rank, (point[0], point[1]))
    if best is None:
        return None
    return best[1]


def contains(tree, needles) -> list[str]:
    texts = []
    for node in tree.iter('node'):
        text, desc = values(node)
        if text:
            texts.append(text)
        if desc:
            texts.append(desc)
    present = set(texts)
    missing = []
    for needle in needles:
        if needle.startswith('!substr:'):
            fragment = needle[len('!substr:'):]
            if fragment and any(fragment in item for item in texts):
                missing.append(needle)
        elif needle.startswith('substr:'):
            fragment = needle[len('substr:'):]
            if not fragment or not any(fragment in item for item in texts):
                missing.append(needle)
        elif needle.startswith('!*'):
            fragment = needle[2:]
            if any(fragment in item for item in texts):
                missing.append(needle)
        elif needle.startswith('!'):
            if needle[1:] in present:
                missing.append(needle)
        elif needle.startswith('*'):
            fragment = needle[1:]
            if not fragment or not any(fragment in item for item in texts):
                missing.append(needle)
        elif needle not in present:
            missing.append(needle)
    return missing


def main() -> int:
    args = sys.argv[1:]
    if len(args) < 2:
        print('usage: ui_dump.py <dump.xml> <needle> | desc <dump.xml> <prefix> | row <dump.xml> <label> | contains <dump.xml> <needle>...', file=sys.stderr)
        return 2
    if args[0] == 'row':
        tree = load(args[1]) if len(args) == 3 else None
        if tree is None:
            return 1
        point = row_point(tree, args[2])
        if point is None:
            return 1
        print(f'{point[0]} {point[1]}')
        return 0
    if args[0] == 'contains':
        tree = load(args[1])
        if tree is None:
            print('dump unreadable', file=sys.stderr)
            return 1
        missing = contains(tree, args[2:])
        if missing:
            print('missing: ' + ', '.join(missing), file=sys.stderr)
            return 1
        return 0
    if args[0] == 'desc':
        tree = load(args[1])
        if tree is None or len(args) != 3:
            return 1
        point = point_of(tree, args[2], desc_only=True)
    else:
        tree = load(args[0])
        if tree is None or len(args) != 2:
            return 1
        point = point_of(tree, args[1])
    if point is None:
        return 1
    print(f'{point[0]} {point[1]}')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
