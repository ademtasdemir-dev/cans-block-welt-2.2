#!/bin/bash
# Baut die APK ohne Gradle: aapt2, javac, d8, zipalign, apksigner
set -e; cd "$(dirname "$0")"; SDK="${ANDROID_SDK_ROOT:?Bitte ANDROID_SDK_ROOT setzen}"; BT=$SDK/build-tools/35.0.0; AJ=$SDK/platforms/android-35/android.jar; export JAVA_TOOL_OPTIONS= _JAVA_OPTIONS=
python3 build.py >/dev/null; rm -rf apk/bau; mkdir -p apk/bau/kl apk/assets/musik schluessel
cp out/index.html apk/assets/
cp spiel/musik/* apk/assets/musik/; cp LIZENZEN.txt apk/assets/
rm -rf apk/assets/sprueche; [ -d spiel/sprueche ] && cp -r spiel/sprueche apk/assets/ || true
[ -f schluessel/cansblockwelt.jks ] || { P=$(python3 -c "import secrets;print(secrets.token_urlsafe(15))"); echo -n "$P" > schluessel/passwort.txt; keytool -genkeypair -keystore schluessel/cansblockwelt.jks -storepass "$P" -keypass "$P" -alias can -keyalg RSA -keysize 3072 -validity 12000 -dname "CN=Cans Block-Welt" 2>/dev/null; }
$BT/aapt2 compile --dir apk/res -o apk/bau/res.zip
DBG=""; [ "$1" = test ] && DBG="--debug-mode"
$BT/aapt2 link $DBG -o apk/bau/roh.apk -I $AJ --manifest apk/AndroidManifest.xml -A apk/assets -0 mp3 apk/bau/res.zip --auto-add-overlay
javac -nowarn -source 8 -target 8 -bootclasspath $AJ -d apk/bau/kl $(find apk/src -name '*.java') 2>&1 | grep -v warning || true
$BT/d8 --release --min-api 26 --lib $AJ --output apk/bau $(find apk/bau/kl -name '*.class')
(cd apk/bau && zip -q -j roh.apk classes.dex); $BT/zipalign -f -P 16 4 apk/bau/roh.apk apk/bau/al.apk
O=out/Cans_Block_Welt.apk; [ "$1" = test ] && O=out/test.apk
$BT/apksigner sign --ks schluessel/cansblockwelt.jks --ks-key-alias can --ks-pass file:schluessel/passwort.txt --min-sdk-version 26 --out $O apk/bau/al.apk; rm -f $O.idsig; ls -la $O
$BT/apksigner verify --verbose --min-sdk-version 26 $O | head -5
