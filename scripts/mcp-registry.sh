#!/bin/sh
# The official MCP Registry entry (api/server.json), listed under our domain.
# The registry reads https://botsmatter.live/.well-known/mcp-registry-auth, the
# public half of a key, and mcp-publisher signs in with the private half.
#
#   npm run mcp:key       once: make the key pair. Commit and deploy the public
#                         file; the private key stays here and is git-ignored.
#   npm run mcp:publish   list the deployed version. Bump "version" in
#                         api/server.json and deploy first; a listed version
#                         can't be changed.
#
# Lost the key? Delete mcp-registry-key.pem, make a new one, and deploy.
set -eu
cd "$(dirname "$0")/.."
KEY=mcp-registry-key.pem
PROOF=public/.well-known/mcp-registry-auth
# macOS's own openssl can't make Ed25519 keys.
OPENSSL=openssl
[ -x /opt/homebrew/opt/openssl@3/bin/openssl ] && OPENSSL=/opt/homebrew/opt/openssl@3/bin/openssl
proof() { echo "v=MCPv1; k=ed25519; p=$("$OPENSSL" pkey -in "$KEY" -pubout -outform DER | tail -c 32 | base64)"; }

case "${1:-}" in
  key)
    [ ! -e "$KEY" ] || { echo "$KEY already exists. Delete it first to make a new one."; exit 1; }
    (umask 077 && "$OPENSSL" genpkey -algorithm Ed25519 -out "$KEY")
    proof > "$PROOF"
    echo "Wrote $PROOF. Commit and deploy it, then: npm run mcp:publish"
    ;;
  publish)
    [ -e "$KEY" ] || { echo "No $KEY here. Run: npm run mcp:key"; exit 1; }
    [ "$(curl -fsS https://botsmatter.live/.well-known/mcp-registry-auth)" = "$(proof)" ] || { echo "The site isn't serving this key's proof yet. Deploy $PROOF first."; exit 1; }
    field() { node -p "const { name, version } = JSON.parse(require('fs').readFileSync(0, 'utf8')); name + ' ' + version"; }
    HERE=$(field < api/server.json)
    LIVE=$(curl -fsS https://botsmatter.live/mcp/server-card | field)
    [ "$HERE" = "$LIVE" ] || { echo "api/server.json is $HERE but the site runs $LIVE. Deploy first."; exit 1; }
    mcp-publisher login http --domain=botsmatter.live --private-key="$("$OPENSSL" pkey -in "$KEY" -outform DER | tail -c 32 | od -An -v -tx1 | tr -d ' \n')"
    cd api && mcp-publisher publish
    ;;
  *) echo "Usage: npm run mcp:key | npm run mcp:publish"; exit 1 ;;
esac
