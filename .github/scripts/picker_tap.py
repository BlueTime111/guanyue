#!/usr/bin/env python3
"""从系统相册选择器的 uiautomator dump 里选一个点。打印 "x y"。

多选时格子上的勾选文案是 Deselected / Selected。确认按钮是 Add 或 Add (N)。
「Deselected」里含有 select，不能把它当成确认。
已经有 Add (N) 时优先点确认；否则点未选中的勾选或缩略图。
"""
import re
import sys
import xml.etree.ElementTree as ET
from collections import namedtuple

path = sys.argv[1]
attempt = int(sys.argv[2]) if len(sys.argv) > 2 else 1
root = ET.parse(path).getroot()

Node = namedtuple("Node", "left top right bottom blob text desc package clickable")


def box_of(raw: str):
    match = re.match(r"\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]", raw or "")
    if not match:
        return None
    left, top, right, bottom = (int(match.group(i)) for i in range(1, 5))
    if right - left < 36 or bottom - top < 36:
        return None
    return left, top, right, bottom


nodes = []
for node in root.iter("node"):
    box = box_of(node.attrib.get("bounds") or "")
    if box is None:
        continue
    text = (node.attrib.get("text") or "").strip()
    desc = (node.attrib.get("content-desc") or "").strip()
    nodes.append(
        Node(
            *box,
            blob=f"{text} {desc}".lower(),
            text=text,
            desc=desc,
            package=node.attrib.get("package") or "",
            clickable=node.attrib.get("clickable") == "true",
        )
    )

foreign = [node for node in nodes if node.package and "guanyue" not in node.package]
pool = foreign or nodes


def center(node: Node):
    return (node.left + node.right) // 2, (node.top + node.bottom) // 2


def area(node: Node) -> int:
    return (node.right - node.left) * (node.bottom - node.top)


def is_toggle(node: Node) -> bool:
    return any(key in node.blob for key in ("deselected", "selected", "未选择", "已选择", "取消选择"))


def confirm_count(text: str) -> int:
    match = re.search(r"\((\d+)\)|（(\d+)）", text)
    if not match:
        return 0
    return int(next(group for group in match.groups() if group))


def is_confirm(node: Node) -> bool:
    if not node.clickable or is_toggle(node):
        return False
    if any(key in node.blob for key in ("取消", "cancel", "navigate", "返回")):
        return False
    if "使用此文件夹" in node.text or "use this folder" in node.blob:
        return True
    return re.match(r"^(add|done|select|添加|完成|选择)\b", node.text.lower()) is not None


def confirm_ready(node: Node) -> bool:
    text = node.text.strip()
    if confirm_count(text) >= 1:
        return True
    lowered = text.lower()
    if re.match(r"^(done|完成)\b", lowered):
        return True
    return attempt >= 2 and re.match(r"^(add|添加)$", lowered) is not None


def is_photo(node: Node) -> bool:
    if is_toggle(node) or is_confirm(node):
        return False
    if not any(key in node.blob for key in ("photo", "image", "jpg", "jpeg", "照片", "图片", "guanyue", "wide", "tall")):
        return False
    # 点开大图后的预览铺满屏幕，中心不是缩略图。
    if area(node) > 1080 * 2400 * 0.45:
        return False
    return True


toggles = [node for node in pool if node.clickable and is_toggle(node)]
photos = [node for node in pool if is_photo(node)]
confirms = [node for node in pool if is_confirm(node)]
to_select = [node for node in toggles if "deselected" in node.blob or "未选择" in node.blob]
ready = [node for node in confirms if confirm_ready(node)]

target = None
if ready:
    target = ready[0]
elif to_select:
    target = to_select[0]
elif photos:
    target = photos[(attempt - 1) % len(photos)]
elif confirms:
    target = confirms[0]
else:
    sized = [
        node
        for node in pool
        if node.clickable and area(node) >= 80 * 80 and "取消" not in node.blob and "navigate" not in node.blob and not is_toggle(node)
    ]
    sized.sort(key=area, reverse=True)
    if sized:
        target = sized[min(attempt - 1, len(sized) - 1)]

if target is None:
    sys.exit(1)
print(*center(target))
