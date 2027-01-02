#!/usr/bin/env bash
# Builds a test app plus two updates for it: one good, one broken on purpose. Used by .github/workflows/phone-test.yml
set -euo pipefail
cd "$(dirname "$0")/.."; W=$PWD/test-phone/work; mkdir -p "$W/srv/app/update" "$W/srv/assets/js"
cp package.json "$W/package.json.bak"; cp capacitor.config.json "$W/cap.bak"
cp ../assets/js/menu-data.js "$W/srv/assets/js/"; cp web/wa/kitchen.json "$W/srv/app/"
pack() { # version, extra code
  node -e "const f=require('fs'),p=JSON.parse(f.readFileSync('package.json'));p.version='$1';f.writeFileSync('package.json',JSON.stringify(p,null,2))"
  node scripts/build.mjs --native --wa; node test-phone/patch.mjs "$1" "$2"
}
if [ -n "${REAL:-}" ]; then # an older app that must fetch the published update from GitHub itself
  node -e "const f=require('fs'),p=JSON.parse(f.readFileSync('package.json'));p.version='1.2.9';f.writeFileSync('package.json',JSON.stringify(p,null,2))"
  node scripts/build.mjs --native --wa
  node -e "const f=require('fs'),c=JSON.parse(f.readFileSync('capacitor.config.json'));c.android.webContentsDebuggingEnabled=true;f.writeFileSync('capacitor.config.json',JSON.stringify(c))"
  npx cap sync android; sed -i 's/versionName "[0-9.]*"/versionName "1.2.9"/' android/app/build.gradle
  (cd android && ./gradlew --no-daemon -q assembleDebug); cp android/app/build/outputs/apk/debug/app-debug.apk "$W/test.apk"; exit 0
fi
for v in 9.0.1 9.0.2; do
  x=""; if [ $v = 9.0.2 ]; then x='throw new Error("broken on purpose");'; fi
  pack $v "$x"; (cd dist/native && zip -qr9X "$W/srv/app/update/rangat-$v.zip" .)
  printf '{"version":"%s","url":"http://10.0.2.2:8300/app/update/rangat-%s.zip","checksum":"%s","needsApp":4}' $v $v "$(sha256sum "$W/srv/app/update/rangat-$v.zip" | cut -c1-64)" > "$W/feed-$v.json"
done
pack 9.0.0 ""
node -e "const f=require('fs'),c=JSON.parse(f.readFileSync('capacitor.config.json'));c.android={allowMixedContent:true,webContentsDebuggingEnabled:true};c.loggingBehavior='production';if(!process.env.CLOSED)c.plugins.CapacitorUpdater.httpsOnly=false;f.writeFileSync('capacitor.config.json',JSON.stringify(c))"
npx cap sync android; mkdir -p android/app/src/debug
echo '<manifest xmlns:android="http://schemas.android.com/apk/res/android"><application android:usesCleartextTraffic="true"/></manifest>' > android/app/src/debug/AndroidManifest.xml
sed -i 's/versionName "[0-9.]*"/versionName "9.0.0"/' android/app/build.gradle
(cd android && ./gradlew --no-daemon -q assembleDebug); cp android/app/build/outputs/apk/debug/app-debug.apk "$W/test.apk"
