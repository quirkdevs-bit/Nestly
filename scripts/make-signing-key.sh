#!/bin/sh
# Makes the key that signs Nestly's app file, once. Run it yourself: sh scripts/make-signing-key.sh
# Whoever has this folder can make an app that phones accept as Nestly. Without it, nobody can ever update the app.
set -eu
umask 077
folder="${NESTLY_KEY_DIR:-$HOME/Nestly-key}"
if [ -e "$folder" ]; then
  echo "$folder is there already. Nothing was changed."
  exit 1
fi
keytool="${JAVA_HOME:-/opt/homebrew/opt/openjdk@17}/bin/keytool"
[ -x "$keytool" ] || { echo "Java was not found. Set JAVA_HOME first."; exit 1; }
mkdir -p "$folder"
KEY_PASSWORD="$(openssl rand -hex 24)"
export KEY_PASSWORD
"$keytool" -genkeypair -storetype PKCS12 -keystore "$folder/nestly.p12" -alias nestly -keyalg RSA -keysize 4096 -validity 10950 -dname "CN=Nestly" -storepass:env KEY_PASSWORD
printf 'file=nestly.p12\nalias=nestly\npassword=%s\n' "$KEY_PASSWORD" > "$folder/signing.properties"
echo "The key is in $folder."
echo "Copy the whole folder to two safe places now, such as a password manager and a USB stick kept locked away."
echo "Never send it to anyone, and never put it in the code."
