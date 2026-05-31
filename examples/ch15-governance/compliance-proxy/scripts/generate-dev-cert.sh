#!/usr/bin/env bash

set -euo pipefail

if ! command -v openssl >/dev/null 2>&1; then
  echo "openssl is required to generate development certificates" >&2
  exit 1
fi

SCRIPT_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
PROJECT_ROOT=$(cd -- "$SCRIPT_DIR/.." && pwd)
CERT_DIR=${1:-"$PROJECT_ROOT/certs"}
KEY_FILE="$CERT_DIR/dev-key.pem"
CERT_FILE="$CERT_DIR/dev-cert.pem"
VALID_DAYS=${VALID_DAYS:-7}
SUBJECT=${SUBJECT:-/CN=localhost}

mkdir -p "$CERT_DIR"

openssl req \
  -x509 \
  -newkey rsa:2048 \
  -nodes \
  -keyout "$KEY_FILE" \
  -out "$CERT_FILE" \
  -days "$VALID_DAYS" \
  -subj "$SUBJECT" \
  -addext "subjectAltName=DNS:localhost,IP:127.0.0.1" \
  -addext "basicConstraints=CA:FALSE" \
  -addext "keyUsage=digitalSignature,keyEncipherment" \
  -addext "extendedKeyUsage=serverAuth"

chmod 600 "$KEY_FILE"
chmod 644 "$CERT_FILE"

cat <<EOF
Generated development TLS files:
  key:  $KEY_FILE
  cert: $CERT_FILE

To enable the native HTTPS listener:
  TLS_KEY_FILE=${KEY_FILE#"$PROJECT_ROOT/"}
  TLS_CERT_FILE=${CERT_FILE#"$PROJECT_ROOT/"}
EOF