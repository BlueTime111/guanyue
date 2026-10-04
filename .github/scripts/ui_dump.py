"""Read a uiautomator dump and print the center of a matching node."""

import re
import sys
import xml.etree.ElementTree as ET


def center(bounds: str):
    match = re.match(r'\[(\d+),(\d+)\]\[(\d+),(\d+)\]', bounds or '')
    if not match:
        return None
    x1, y1, x2, y2 = (int(part) for part in match.groups())
    return (x1 + x2) // 2, (y1 + y2) // 2


def matches(node, needle: str) -> bool:
    text = node.attrib.get('text') or ''
    desc = node.attrib.get('content-desc') or ''
    if needle in (text, desc):
        return True
    return text.startswith(needle) or desc.startswith(needle)


def main() -> int:
    if len(sys.argv) != 3:
        print('usage: ui_dump.py <dump.xml> <needle>', file=sys.stderr)
        return 2
    path, needle = sys.argv[1], sys.argv[2]
    try:
        tree = ET.parse(path)
    except (ET.ParseError, OSError):
        return 1
    for node in tree.iter('node'):
        if not matches(node, needle):
            continue
        point = center(node.attrib.get('bounds', ''))
        if point is None:
            continue
        print(f'{point[0]} {point[1]}')
        return 0
    return 1


if __name__ == '__main__':
    raise SystemExit(main())
