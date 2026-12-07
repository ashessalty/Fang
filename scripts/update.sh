#!/bin/bash
# Pulls the latest Fang update and starts the bot.
# Usage: bash scripts/update.sh

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

cd "$(dirname "$0")/.." || { echo -e "${RED}######### Could not enter the Fang folder.${NC}"; exit 1; }

echo -e "${YELLOW}######### Checking for updates...${NC}"
before=$(git rev-parse HEAD 2>/dev/null) || { echo -e "${RED}######### Not a git repository.${NC}"; exit 1; }
git_output=$(git pull --ff-only 2>&1) || { echo -e "${RED}######### Git pull failed:${NC}\n$git_output"; exit 1; }

if [ "$(git rev-parse HEAD)" = "$before" ]; then
    echo -e "${GREEN}######### Already up to date.${NC}"
else
    echo -e "${YELLOW}######### Updating${NC}"
    npm install || { echo -e "${RED}######### npm install failed.${NC}"; exit 1; }
    echo -e "${GREEN}######### Update complete.${NC}"
fi

echo -e "${YELLOW}######### Starting Fang...${NC}"
exec node index.js "$@"
