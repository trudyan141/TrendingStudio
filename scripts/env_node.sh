#!/usr/bin/env bash
# Lock native arm64 Node (>= v20) from nvm ahead of Rosetta/Homebrew x64 binaries.
set -euo pipefail

NVM_NODE_DIR="${NVM_DIR:-$HOME/.nvm}/versions/node"
ARM64_BIN=""

# Prefer known clean arm64 versions first, then scan newest v20+ arm64
for candidate in v23.11.0 v24.14.1 v22.22.3 v22.14.0 v22.11.0 v20.19.0 v20.18.1 v20.17.0 v20.11.0; do
  node_bin="$NVM_NODE_DIR/$candidate/bin/node"
  if [ -x "$node_bin" ] && file "$node_bin" | grep -q "arm64"; then
    ARM64_BIN="$NVM_NODE_DIR/$candidate/bin"
    break
  fi
done

if [ -z "$ARM64_BIN" ] && [ -d "$NVM_NODE_DIR" ]; then
  for d in $(ls -1r "$NVM_NODE_DIR" | grep -E '^v(2[0-9]|3[0-9])\.'); do
    node_bin="$NVM_NODE_DIR/$d/bin/node"
    if [ -x "$node_bin" ] && file "$node_bin" | grep -q "arm64"; then
      ARM64_BIN="$NVM_NODE_DIR/$d/bin"
      break
    fi
  done
fi

if [ -z "$ARM64_BIN" ]; then
  echo "ERROR: No arm64 Node >= v20 found under $NVM_NODE_DIR" >&2
  exit 1
fi

export PATH="$ARM64_BIN:$HOME/.cargo/bin:/usr/local/bin:/opt/homebrew/bin:$PATH"

if [ "$#" -gt 0 ]; then
  exec "$@"
fi
