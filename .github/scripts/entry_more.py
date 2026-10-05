#!/usr/bin/env python3
"""点开某条记录自己的「记录操作」，而不是详情里排在最上面的那一颗。

10 月 15 日那条是把时钟拨到未来存的，按时间会排在后来的记录前面。
打印离正文节点最近、且属于同一张票根的更多按钮中心 "x y"。
"""
import sys
import xml.etree.ElementTree as ET

path = sys.argv[1]
needle = sys.argv[2]


def center(bounds: str):
    if not bounds.startswith("[") or "][" not in bounds:
        return None
    try:
        left, rest = bounds[1:].split("][", 1)
        right = rest[:-1]
        x1, y1 = (int(part) for part in left.split(","))
        x2, y2 = (int(part) for part in right.split(","))
    except ValueError:
        return None
    return (x1 + x2) // 2, (y1 + y2) // 2, y1, y2


root = ET.parse(path).getroot()
notes = []
mores = []
for node in root.iter("node"):
    point = center(node.attrib.get("bounds") or "")
    if point is None:
        continue
    text = node.attrib.get("text") or ""
    desc = node.attrib.get("content-desc") or ""
    if needle in text or needle in desc:
        notes.append(point)
    if node.attrib.get("clickable") == "true" and desc.startswith("记录操作"):
        mores.append(point)

if not notes or not mores:
    sys.exit(1)

note_top = min(note[2] for note in notes)
best = None
best_key = None
for more in mores:
    more_y = more[1]
    # 更多按钮在票根右上角，可以压住第一行，但不会落到正文底下很远，也不会属于上一张。
    if more_y > note_top + 160:
        continue
    if note_top - more_y > 720:
        continue
    key = abs(note_top - more_y)
    if best_key is None or key < best_key:
        best_key = key
        best = more

if best is None:
    sys.exit(1)
print(best[0], best[1])
