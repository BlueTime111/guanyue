#!/usr/bin/env python3
"""A48: the release APK may only request the permissions vc5 already had."""

import sys

ALLOWED = {
    "android.permission.INTERNET",
    "android.permission.VIBRATE",
    "com.leonxgp.guanyue.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION",
}


def uses_permissions(text: str) -> list[str]:
    found = []
    for line in text.splitlines():
        line = line.strip()
        if "uses-permission" not in line:
            continue
        if "name='" in line:
            found.append(line.split("name='", 1)[1].split("'", 1)[0])
        elif "name=\"" in line:
            found.append(line.split("name=\"", 1)[1].split("\"", 1)[0])
        elif line.startswith("android.permission.") or line.startswith("com.leonxgp.guanyue."):
            found.append(line.split()[0])
    return found


def main() -> int:
    path = sys.argv[1]
    text = open(path, encoding="utf-8").read()
    found = uses_permissions(text)
    extra = [name for name in found if name not in ALLOWED]
    if extra or not found:
        print("A48 failed")
        print("found:", ", ".join(found) or "(none)")
        print("extra:", ", ".join(extra) or "(none)")
        return 1
    print("A48 ok:", ", ".join(found))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
