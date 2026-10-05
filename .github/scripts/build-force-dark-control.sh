#!/usr/bin/env bash
# 最小浅色对照包：主题允许强制深色，用来证明模拟器开关真的生效。
set -euo pipefail

OUT_APK="${1:-}"
if [[ -z "$OUT_APK" ]]; then
  echo "usage: build-force-dark-control.sh <out.apk>" >&2
  exit 2
fi

SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
if [[ -z "$SDK" ]]; then
  echo "没有 ANDROID_HOME" >&2
  exit 1
fi
BT=$(find "$SDK/build-tools" -mindepth 1 -maxdepth 1 -type d | sort | tail -1)
PLATFORM=$(find "$SDK/platforms" -name android.jar | sort | tail -1)
if [[ -z "$BT" || -z "$PLATFORM" ]]; then
  echo "找不到 build-tools 或 android.jar" >&2
  exit 1
fi

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/src/com/leonxgp/forcedarkcontrol" "$work/classes" "$work/dex" "$work/res/values" "$work/compiled"

# forceDarkAllowed 是主题属性，不是 application 清单属性。对照主题显式打开，且不设 false。
cat >"$work/res/values/styles.xml" <<'XML'
<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="ControlTheme" parent="@android:style/Theme.Light">
        <item name="android:forceDarkAllowed">true</item>
        <item name="android:windowBackground">@android:color/white</item>
    </style>
</resources>
XML

cat >"$work/AndroidManifest.xml" <<'XML'
<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="com.leonxgp.forcedarkcontrol">
    <application android:label="ForceDarkControl" android:theme="@style/ControlTheme">
        <activity android:name=".MainActivity" android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>
XML

cat >"$work/src/com/leonxgp/forcedarkcontrol/MainActivity.java" <<'JAVA'
package com.leonxgp.forcedarkcontrol;
import android.app.Activity;
import android.graphics.Color;
import android.os.Bundle;
import android.view.Gravity;
import android.widget.TextView;
public class MainActivity extends Activity {
    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        TextView text = new TextView(this);
        text.setText("CONTROL");
        text.setTextSize(32);
        text.setGravity(Gravity.CENTER);
        text.setBackgroundColor(Color.WHITE);
        text.setTextColor(Color.BLACK);
        setContentView(text);
    }
}
JAVA

"$BT/aapt2" compile --dir "$work/res" -o "$work/compiled"
"$BT/aapt2" link -o "$work/base.apk" -I "$PLATFORM" --manifest "$work/AndroidManifest.xml" \
  --min-sdk-version 21 --target-sdk-version 28 \
  "$work/compiled"/*.flat
javac --release 8 -classpath "$PLATFORM" -d "$work/classes" \
  "$work/src/com/leonxgp/forcedarkcontrol/MainActivity.java"
"$BT/d8" --lib "$PLATFORM" --output "$work/dex" "$work/classes/com/leonxgp/forcedarkcontrol/"*.class
cp "$work/base.apk" "$work/unsigned.apk"
(cd "$work/dex" && zip -q -j "$work/unsigned.apk" classes.dex)
if [[ ! -f "$HOME/.android/debug.keystore" ]]; then
  mkdir -p "$HOME/.android"
  keytool -genkeypair -keystore "$HOME/.android/debug.keystore" -storepass android -keypass android \
    -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=Android Debug,O=Android,C=US"
fi
"$BT/apksigner" sign --ks "$HOME/.android/debug.keystore" --ks-pass pass:android --key-pass pass:android \
  --out "$OUT_APK" "$work/unsigned.apk"
