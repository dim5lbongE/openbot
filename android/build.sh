#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")"
: "${SDK:?Set SDK to the directory containing android-35, android-15 and ecj.jar}"
B="${TOOLS:-$SDK/android-15}"
J="$SDK/android-35/android.jar"
O="$(mktemp -d)"
trap 'rm -rf "$O"' EXIT
mkdir -p "$O/classes" "$O/test" ../downloads
java -jar "$SDK/ecj.jar" -source 1.8 -target 1.8 -proc:none -encoding UTF-8 -d "$O/test" src/Core.java test/CoreTest.java
java -cp "$O/test" kr.openbot.room.CoreTest
"$B/aapt2" compile --dir res -o "$O/res.zip"
"$B/aapt2" link -o "$O/base.apk" -I "$J" --manifest AndroidManifest.xml "$O/res.zip"
java -jar "$SDK/ecj.jar" -source 1.8 -target 1.8 -proc:none -encoding UTF-8 -bootclasspath "$J:$B/core-lambda-stubs.jar" -d "$O/classes" src/*.java
"$B/d8" --min-api 28 --lib "$J" --output "$O" "$O"/classes/kr/openbot/room/*.class
python3 - "$O" <<'PY'
import sys,zipfile
with zipfile.ZipFile(sys.argv[1]+'/base.apk','a') as z:z.write(sys.argv[1]+'/classes.dex','classes.dex',zipfile.ZIP_DEFLATED)
PY
"$B/zipalign" -f -p 4 "$O/base.apk" "$O/aligned.apk"
if [ -z "${KEYSTORE:-}" ]; then
 export KEYSTORE="$O/dev.jks" KEY_PASS="$(openssl rand -hex 24)"
 keytool -genkeypair -alias openbot -keystore "$KEYSTORE" -storepass:env KEY_PASS -keyalg RSA -keysize 3072 -validity 3650 -dname "CN=openbot local build" >/dev/null
fi
OUT=../downloads/openbot-3.6.0.apk
"$B/apksigner" sign --ks "$KEYSTORE" --ks-pass env:KEY_PASS --v4-signing-enabled false --out "$OUT" "$O/aligned.apk"
"$B/apksigner" verify --verbose "$OUT"
sha256sum "$OUT"
