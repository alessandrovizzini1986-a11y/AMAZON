#!/usr/bin/env bash
# Costruisce e firma l'app Android «FleetDSP Giro». Vedi LEGGIMI.md.
# Uso: android/giro/build.sh <cartella dell'SDK Android> <origine del sito> <chiave .p12> <file con la password> <versione, numero intero> <uscita.apk> [prova]
# «prova» = un'app con un altro nome, che si installa accanto a quella vera senza toccarla.
set -euo pipefail
if [ $# -lt 6 ]; then sed -n 2,4p "$0"; exit 1; fi
SDK=$1; ORIGINE=$2; CHIAVE=$3; PASS=$4; VERSIONE=$5; USCITA=$6; PROVA=${7:-}
QUI=$(cd "$(dirname "$0")" && pwd); RADICE=$(cd "$QUI/../.." && pwd); BT=$SDK/build-tools/35.0.0; B=$QUI/build/genera
rm -rf "$QUI/build"; mkdir -p "$B"
(cd "$RADICE" && npx tsx scripts/android-genera.mts "$ORIGINE" "$B" "$VERSIONE")
export ANDROID_HOME=$SDK GIRO_PASS; GIRO_PASS=$(cat "$PASS")
export GIRO_ALIAS; GIRO_ALIAS=$(keytool -list -keystore "$CHIAVE" -storetype PKCS12 -storepass:env GIRO_PASS 2>/dev/null | awk -F, '/PrivateKeyEntry/{print $1; exit}')
(cd "$QUI" && gradle -q --no-daemon assembleRelease -Pversione="$VERSIONE" -Pchiave="$(realpath "$CHIAVE")" ${PROVA:+-Pprova})
cp "$(find "$QUI/build/outputs/apk/release" -name '*.apk' | head -1)" "$USCITA"
"$BT/apksigner" verify --min-sdk-version 26 "$USCITA" && echo "firma: a posto"
"$BT/aapt2" dump badging "$USCITA" | grep -E "^package|^uses-permission|^application-label:"
ls -l "$USCITA" | awk '{print $5 " byte"}'
