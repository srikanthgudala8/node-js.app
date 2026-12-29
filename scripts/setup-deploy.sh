#!/bin/bash
# One-time setup on the EC2 server. Run as root:
#   bash scripts/setup-deploy.sh
#
# It creates a deploy command and an SSH key for GitHub Actions. The key can
# only run that one command; it cannot open a shell on the server.
# Running this script again replaces the old key.
set -euo pipefail

APP_NAME="node-app"
LOGIN_USER="ec2-user"
KEY_COMMENT="github-actions-node-app"
DEPLOY_CMD="/usr/local/bin/deploy-node-app"
APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"

if [ "$(id -u)" -ne 0 ]; then
  echo "Please run this as root." >&2
  exit 1
fi
if ! pm2 describe "$APP_NAME" > /dev/null 2>&1; then
  echo "PM2 is not running '$APP_NAME' for root. Start it first:" >&2
  echo "  cd $APP_DIR && pm2 start app.js --name $APP_NAME" >&2
  exit 1
fi

# 1. The command that GitHub Actions runs
cat > "$DEPLOY_CMD" <<EOF
#!/bin/bash
set -euo pipefail
export HOME=/root
export PATH="$(dirname "$(command -v pm2)"):$(dirname "$(command -v node)"):/usr/local/bin:/usr/bin:/bin"
cd "$APP_DIR"
git pull --ff-only
npm ci
pm2 restart "$APP_NAME"
for i in {1..15}; do
  if curl -fsS http://localhost:3000/health; then
    echo
    echo "Deployed version \$(node -p 'require("./package.json").version')"
    exit 0
  fi
  sleep 1
done
echo "The app did not answer after the restart" >&2
exit 1
EOF
chmod 755 "$DEPLOY_CMD"

# 2. A key that may only run that command
KEY_DIR="$(mktemp -d)"
trap 'rm -rf "$KEY_DIR"' EXIT
ssh-keygen -q -t ed25519 -N "" -C "$KEY_COMMENT" -f "$KEY_DIR/key"

SSH_DIR="$(getent passwd "$LOGIN_USER" | cut -d: -f6)/.ssh"
AUTH_FILE="$SSH_DIR/authorized_keys"
install -d -m 700 -o "$LOGIN_USER" -g "$LOGIN_USER" "$SSH_DIR"
touch "$AUTH_FILE"
sed -i "/ $KEY_COMMENT\$/d" "$AUTH_FILE"
# Make sure the file ends with a newline before adding a line
if [ -s "$AUTH_FILE" ] && [ -n "$(tail -c 1 "$AUTH_FILE")" ]; then
  echo >> "$AUTH_FILE"
fi
echo "command=\"sudo $DEPLOY_CMD\",restrict $(cat "$KEY_DIR/key.pub")" >> "$AUTH_FILE"
chown "$LOGIN_USER:$LOGIN_USER" "$AUTH_FILE"
chmod 600 "$AUTH_FILE"

echo
echo "Setup finished. Copy everything below, including the BEGIN and END lines,"
echo "into a GitHub secret named EC2_SSH_KEY. Do not share it anywhere else."
echo
cat "$KEY_DIR/key"
