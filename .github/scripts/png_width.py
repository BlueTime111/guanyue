#!/usr/bin/env python3
"""读 PNG IHDR，宽必须是 1080。"""
import struct
import sys

path = sys.argv[1]
with open(path, "rb") as handle:
    data = handle.read(24)
if len(data) < 24 or data[:8] != b"\x89PNG\r\n\x1a\n":
    print("不是 png")
    sys.exit(2)
width, height = struct.unpack(">II", data[16:24])
print(f"share-png {width}x{height}")
sys.exit(0 if width == 1080 and height > 0 else 3)
