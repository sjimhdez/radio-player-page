#!/bin/bash

# Demo Environment
# Disposable wp-env site loaded with the demo snapshot in scripts/fixtures/demo/
# (database + uploads), reachable from other devices on the local network.
# Used for the wordpress.org screenshots. See scripts/fixtures/README.md.
#
# Usage: ./scripts/demo-env.sh start [--plugin trunk|<version>] [--port N]
#        ./scripts/demo-env.sh save | stop | destroy

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Get the plugin directory (parent of scripts/)
PLUGIN_DIR="$(cd "$(dirname "$0")/.." && pwd)"
DEMO_DIR="$PLUGIN_DIR/scripts/fixtures/demo"
ENV_DIR="$PLUGIN_DIR/.demo-env"
WP_ENV="$PLUGIN_DIR/node_modules/.bin/wp-env"

# Neutral site URL stored in demo.sql; swapped for the real one on load.
PLACEHOLDER_URL='http://rpp-demo.invalid'

if [ ! -x "$WP_ENV" ]; then
    echo -e "${RED}Error: wp-env not found. Run npm install in $PLUGIN_DIR.${NC}"
    exit 1
fi

COMMAND="${1:-}"
shift || true

PLUGIN='trunk'
PORT=8894
while [ $# -gt 0 ]; do
    case "$1" in
        --plugin) PLUGIN="$2"; shift 2 ;;
        --port) PORT="$2"; shift 2 ;;
        *) echo -e "${RED}Error: unknown option $1${NC}"; exit 1 ;;
    esac
done

# Runs a command in the wp-env CLI container of the demo environment.
run_cli() {
    (cd "$ENV_DIR" && "$WP_ENV" run cli "$@")
}

case "$COMMAND" in
    start)
        HOST="$(ipconfig getifaddr en0 2>/dev/null || true)"
        HOST="${HOST:-localhost}"
        SITE_URL="http://$HOST:$PORT"

        if [ "$PLUGIN" = 'trunk' ]; then
            PLUGIN_SOURCE="$PLUGIN_DIR"
        else
            PLUGIN_SOURCE="https://downloads.wordpress.org/plugin/radio-player-page.$PLUGIN.zip"
        fi

        mkdir -p "$ENV_DIR"
        cat > "$ENV_DIR/.wp-env.json" <<EOF
{
	"\$schema": "https://schemas.wp.org/trunk/wp-env.json",
	"core": null,
	"phpVersion": "8.4",
	"port": $PORT,
	"testsEnvironment": false,
	"plugins": [ "$PLUGIN_SOURCE" ],
	"mappings": {
		"wp-content/rpp-demo": "$DEMO_DIR"
	},
	"config": {
		"WP_HOME": "$SITE_URL",
		"WP_SITEURL": "$SITE_URL"
	}
}
EOF

        echo -e "${YELLOW}Starting the demo environment (plugin: $PLUGIN)...${NC}"
        (cd "$ENV_DIR" && "$WP_ENV" start)

        # Every start resets the site to the snapshot; use `save` first to keep changes.
        echo -e "${YELLOW}Loading the demo snapshot...${NC}"
        run_cli wp db import wp-content/rpp-demo/demo.sql
        run_cli wp search-replace "$PLACEHOLDER_URL" "$SITE_URL" --all-tables-with-prefix --quiet
        run_cli sh -c 'rm -rf wp-content/uploads && cp -r wp-content/rpp-demo/uploads wp-content/uploads'
        run_cli wp rewrite flush --hard

        echo -e "${GREEN}Demo ready at $SITE_URL (admin / password).${NC}"
        ;;
    save)
        SITE_URL="$(run_cli wp option get siteurl 2>/dev/null | tail -n 1)"
        echo -e "${YELLOW}Saving $SITE_URL to $DEMO_DIR...${NC}"
        run_cli wp search-replace "$SITE_URL" "$PLACEHOLDER_URL" --all-tables-with-prefix --quiet --export=wp-content/rpp-demo/demo.sql
        run_cli sh -c 'rm -rf wp-content/rpp-demo/uploads && cp -r wp-content/uploads wp-content/rpp-demo/uploads'
        echo -e "${GREEN}Snapshot saved.${NC}"
        ;;
    stop)
        (cd "$ENV_DIR" && "$WP_ENV" stop)
        ;;
    destroy)
        (cd "$ENV_DIR" && "$WP_ENV" destroy)
        rm -rf "$ENV_DIR"
        ;;
    *)
        echo "Usage: $0 start [--plugin trunk|<version>] [--port N] | save | stop | destroy"
        exit 1
        ;;
esac
