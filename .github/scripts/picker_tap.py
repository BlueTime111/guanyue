#!/usr/bin/env python3
"""从 uiautomator dump 里挑相册里的一张图，或确认按钮。打印 "x y"。"""
import re
import sys
import xml.etree.ElementTree as ET

path = sys.argv[1]
attempt = int(sys.argv[2]) if len(sys.argv) > 2 else 1
root = ET.parse(path).getroot()
nodes = []
for node in root.iter("node"):
    if node.attrib.get("clickable") != "true":
        continue
    bounds = node.attrib.get("bounds") or ""
    match = re.match(r"\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]", bounds)
    if not match:
        continue
    left, top, right, bottom = (int(match.group(i)) for i in range(1, 5))
    if right - left < 36 or bottom - top < 36:
        continue
    text = (node.attrib.get("text") or "").strip()
    desc = (node.attrib.get("content-desc") or "").strip()
    package = node.attrib.get("package") or ""
    nodes.append((left, top, right, bottom, f"{text} {desc}".lower(), text, desc, package))

foreign = [node for node in nodes if node[7] and "guanyue" not in node[7]]
pool = foreign or nodes
photo_keys = ("photo", "image", "jpg", "jpeg", "照片", "图片", "guanyue", "wide", "tall")
confirm_keys = ("add", "done", "select", "添加", "完成", "选择", "使用此文件夹", "use this folder")
photos = [node for node in pool if any(key in node[4] for key in photo_keys)]
buttons = [node for node in pool if any(key in node[4] for key in confirm_keys) and "取消" not in node[4] and "cancel" not in node[4]]
target = None
if attempt % 3 == 0 and buttons:
    target = buttons[0]
elif photos:
    target = photos[(attempt - 1) % len(photos)]
elif buttons:
    target = buttons[0]
else:
    sized = [node for node in pool if (node[2] - node[0]) >= 80 and (node[3] - node[1]) >= 80 and "取消" not in node[4]]
    sized.sort(key=lambda node: (node[2] - node[0]) * (node[3] - node[1]), reverse=True)
    if sized:
        target = sized[min(attempt - 1, len(sized) - 1)]
if target is None:
    sys.exit(1)
print((target[0] + target[2]) // 2, (target[1] + target[3]) // 2)
