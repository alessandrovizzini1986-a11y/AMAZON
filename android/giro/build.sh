#!/usr/bin/env bash
# Costruisce e firma l'app Android «FleetDSP Giro». Vedi LEGGIMI.md.
# Uso: android/giro/build.sh <cartella dell'SDK Android> <origine del sito> <chiave .p12> <file con la password> <versione, numero intero> <uscita.apk>
set -euo pipefail
if [ $# -ne 6 ]; then sed -n 2,3p "$0"; exit 1; fi
SDK=$1; ORIGINE=$2; CHIAVE=$3; PASS=$4; VERSIONE=$5; USCITA=$6
QUI=$(cd "$(dirname "$0")" && pwd); RADICE=$(cd "$QUI/../.." && pwd)
BT=$SDK/build-tools/35.0.0; JAR=$SDK/platforms/android-34/android.jar
B=$QUI/build; rm -rf "$B"; mkdir -p "$B/classi" "$B/dex"

(cd "$RADICE" && npx tsx scripts/android-genera.mts "$ORIGINE" "$B" "$VERSIONE")
"$BT/aapt2" compile --dir "$QUI/res" -o "$B/res.zip"
"$BT/aapt2" link -o "$B/base.apk" -I "$JAR" --manifest "$QUI/AndroidManifest.xml" -A "$B/assets" --java "$B/gen" \
  --min-sdk-version 26 --target-sdk-version 34 --version-code "$VERSIONE" --version-name "$VERSIONE" "$B/res.zip"
javac -source 8 -target 8 -Xlint:-options -bootclasspath "$JAR" -classpath "$JAR" -d "$B/classi" $(find "$QUI/src" "$B/gen" -name '*.java')
"$BT/d8" --release --min-api 26 --lib "$JAR" --output "$B/dex" $(find "$B/classi" -name '*.class')
(cd "$B/dex" && zip -q -j ../base.apk classes.dex)
"$BT/zipalign" -f 4 "$B/base.apk" "$B/allineata.apk"
"$BT/apksigner" sign --ks "$CHIAVE" --ks-pass "file:$PASS" --min-sdk-version 26 --out "$USCITA" "$B/allineata.apk"
"$BT/apksigner" verify --min-sdk-version 26 "$USCITA" && echo "firma: a posto"
"$BT/aapt2" dump badging "$USCITA" | sed -n 1,3p
ls -l "$USCITA" | awk '{print $5 " byte"}'
