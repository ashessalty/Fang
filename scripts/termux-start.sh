#!/bin/bash
# Termux auto-start: keeps the device awake, shows a 5s countdown (press any
# key to cancel) and starts Fang inside the Arch Linux container.
# Usage: bash scripts/termux-start.sh
termux-wake-lock

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

echo -e "${YELLOW}Press any key to cancel the automatic start...${NC}"

timeout=5

while [ $timeout -gt 0 ]; do
    echo -ne "${YELLOW}Starting in $timeout seconds...\r${NC}"

    read -t 1 -n 1 keypress

    if [ $? -eq 0 ]; then
        echo -e "\n${RED}Automatic start cancelled.${NC}"
        echo -e "${GREEN}You can keep using Termux normally.${NC}"
        echo -e "The bot runs in a container. Use ${YELLOW}proot-distro login archlinux${NC} to enter it."
        echo -e "${GREEN}Useful commands:${NC}"
        echo -e "${YELLOW}ls${NC} list files. ${YELLOW}cd${NC} change folder. ${YELLOW}nano${NC} text editor. ${YELLOW}mkdir${NC} create folders. ${YELLOW}rm${NC} delete files. Add ${YELLOW}--help${NC} to any of them for details."
        echo -e "${GREEN}Example:${NC}"
        echo -e "Go to the Fang folder: ${YELLOW}cd fang${NC}"
        echo -e "Edit the config: ${YELLOW}nano config.js${NC}  (Ctrl+O to save, Enter, Ctrl+X to exit)."
        exit 0
    fi

    timeout=$((timeout - 1))
done

echo -e "\n${GREEN}Starting Fang...${NC}"

proot-distro login archlinux -- /bin/bash -c 'cd fang && bash scripts/update.sh'
