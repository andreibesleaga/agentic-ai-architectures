#!/usr/bin/env bash
# Install kind + kubectl into ./bin/ if they are not already on PATH.
# Idempotent: re-running this script after a successful install is a no-op.
set -euo pipefail

cd "$(dirname "$0")/../.."
BIN="$(pwd)/bin"
mkdir -p "$BIN"

KIND_VERSION="${KIND_VERSION:-v0.24.0}"
KUBECTL_VERSION="${KUBECTL_VERSION:-v1.31.0}"

arch() {
  case "$(uname -m)" in
    x86_64|amd64) echo "amd64" ;;
    aarch64|arm64) echo "arm64" ;;
    *) echo "unknown" ;;
  esac
}

os() {
  case "$(uname -s)" in
    Linux) echo "linux" ;;
    Darwin) echo "darwin" ;;
    *) echo "unknown" ;;
  esac
}

OS="$(os)"
ARCH="$(arch)"

if ! command -v docker >/dev/null 2>&1; then
  echo "FATAL: docker is required but not on PATH." >&2
  echo "Install Docker Engine first: https://docs.docker.com/engine/install/" >&2
  exit 1
fi

# kind
if command -v kind >/dev/null 2>&1; then
  echo "[install] kind already on PATH: $(kind version 2>&1 | head -1)"
elif [ -x "$BIN/kind" ]; then
  echo "[install] kind already at $BIN/kind"
else
  echo "[install] downloading kind ${KIND_VERSION} for ${OS}/${ARCH}"
  curl -fsSL -o "$BIN/kind" \
    "https://kind.sigs.k8s.io/dl/${KIND_VERSION}/kind-${OS}-${ARCH}"
  chmod +x "$BIN/kind"
fi

# kubectl
if command -v kubectl >/dev/null 2>&1; then
  echo "[install] kubectl already on PATH: $(kubectl version --client=true 2>&1 | head -1)"
elif [ -x "$BIN/kubectl" ]; then
  echo "[install] kubectl already at $BIN/kubectl"
else
  echo "[install] downloading kubectl ${KUBECTL_VERSION} for ${OS}/${ARCH}"
  curl -fsSL -o "$BIN/kubectl" \
    "https://dl.k8s.io/release/${KUBECTL_VERSION}/bin/${OS}/${ARCH}/kubectl"
  chmod +x "$BIN/kubectl"
fi

echo ""
echo "[install] done. To use the locally-installed tools:"
echo "    export PATH=\"$BIN:\$PATH\""
