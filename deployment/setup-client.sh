#!/usr/bin/env bash
# ==============================================================================
# DClub - Fresh Ubuntu Server Automated Setup Script
# ==============================================================================
# Sets up a fresh Ubuntu Server to match the production host (divy-linux):
#   1. Installs base system utilities (curl, git, jq, ufw, rsync, htop, etc.)
#   2. Installs official Docker Engine & Docker Compose v2 plugin
#   3. Installs Tailscale & connects via Auth Key with Tailscale SSH
#   4. Configures UFW firewall for SSH and Tailscale private network
#   5. Stores Git credentials permanently in ~/.git-credentials
#   6. Enforces file permissions and sets up deploy.sh symlink
# ==============================================================================

set -eo pipefail

# Visual formatting
BOLD='\033[1m'
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

info() { echo -e "${BLUE}${BOLD}[INFO]${NC} $1"; }
success() { echo -e "${GREEN}${BOLD}[SUCCESS]${NC} $1"; }
warn() { echo -e "${YELLOW}${BOLD}[WARNING]${NC} $1"; }
error() { echo -e "${RED}${BOLD}[ERROR]${NC} $1"; exit 1; }

# Integrated Credentials
TAILSCALE_AUTHKEY="${TAILSCALE_AUTHKEY:-tskey-auth-kHoM8jFxx511CNTRL-Ce7xQw6KmG4A9L8XGVeKH44V8eUbjovH}"
GITHUB_PAT="${GITHUB_PAT:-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}"
GITHUB_USER="${GITHUB_USER:-divyviradiya2}"
GITHUB_EMAIL="${GITHUB_EMAIL:-divyviradiya1501@gmail.com}"

# ------------------------------------------------------------------------------
# 0. Root Privilege & User Environment Check
# ------------------------------------------------------------------------------
if [ "$(id -u)" -ne 0 ]; then
  error "This setup script must be run with sudo: sudo bash $0"
fi

# Detect actual non-root user that invoked sudo
ACTUAL_USER="${SUDO_USER:-$(logname 2>/dev/null || echo "$USER")}"
if [ "$ACTUAL_USER" = "root" ]; then
  warn "Running as root user. It is recommended to run as the primary sudo user."
  ACTUAL_HOME="/root"
else
  ACTUAL_HOME=$(getent passwd "$ACTUAL_USER" | cut -d: -f6)
fi

TARGET_PROJECT_DIR="${ACTUAL_HOME}/Projects/dclub"

echo -e "${BOLD}=================================================================${NC}"
echo -e "${BOLD}          DClub Ubuntu Server Node Initialization               ${NC}"
echo -e "${BOLD}=================================================================${NC}"
info "Target User    : ${ACTUAL_USER}"
info "Home Directory : ${ACTUAL_HOME}"
info "Project Path   : ${TARGET_PROJECT_DIR}"
echo ""

# ------------------------------------------------------------------------------
# 1. Base System Packages
# ------------------------------------------------------------------------------
info "[1/5] Updating package repositories and installing base utilities..."
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y --no-install-recommends \
  apt-transport-https \
  ca-certificates \
  curl \
  gnupg \
  lsb-release \
  git \
  jq \
  ufw \
  rsync \
  htop \
  net-tools \
  tar \
  gzip

success "Base utilities installed successfully."

# ------------------------------------------------------------------------------
# 2. Official Docker Engine & Docker Compose Plugin
# ------------------------------------------------------------------------------
info "[2/5] Installing official Docker Engine & Docker Compose Plugin..."

# Clean any conflicting distro packages
apt-get remove -y docker.io docker-doc docker-compose podman-docker containerd runc 2>/dev/null || true

install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
chmod a+r /etc/apt/keyrings/docker.asc

UBUNTU_CODENAME="$(. /etc/os-release && echo "${UBUNTU_CODENAME:-$VERSION_CODENAME}")"
ARCH="$(dpkg --print-architecture)"

echo \
  "deb [arch=${ARCH} signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu ${UBUNTU_CODENAME} stable" \
  > /etc/apt/sources.list.d/docker.list

apt-get update -y
apt-get install -y --no-install-recommends \
  docker-ce \
  docker-ce-cli \
  containerd.io \
  docker-buildx-plugin \
  docker-compose-plugin

# Enable & Start Docker Services
systemctl enable --now docker
systemctl enable --now containerd

# Add target user to docker group
if ! getent group docker > /dev/null 2>&1; then
  groupadd docker
fi
usermod -aG docker "$ACTUAL_USER"

success "Docker $(docker --version) and Compose $(docker compose version) installed."
info "Added '${ACTUAL_USER}' to the 'docker' group."

# ------------------------------------------------------------------------------
# 3. Tailscale Installation & Headless Authentication
# ------------------------------------------------------------------------------
info "[3/5] Setting up Tailscale..."
if ! command -v tailscale > /dev/null 2>&1; then
  curl -fsSL https://tailscale.com/install.sh | sh
fi

systemctl enable --now tailscaled

if tailscale status > /dev/null 2>&1; then
  success "Tailscale is already connected."
else
  info "Authenticating Tailscale with Auth Key and enabling Tailscale SSH..."
  tailscale up --authkey="${TAILSCALE_AUTHKEY}" --ssh --accept-routes
  success "Tailscale authenticated successfully!"
fi

TS_IP=$(tailscale ip -4 2>/dev/null || echo "Unknown")
TS_NAME=$(tailscale status --json 2>/dev/null | jq -r '.Self.DNSName // empty' | sed 's/\.$//' || echo "Unknown")
success "Tailscale active on node: ${TS_NAME} (${TS_IP})"

# ------------------------------------------------------------------------------
# 4. Firewall (UFW) Security Rules
# ------------------------------------------------------------------------------
info "[4/5] Configuring UFW Firewall..."
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp comment "OpenSSH"
ufw allow in on tailscale0 comment "Tailscale private mesh"
ufw --force enable
success "UFW firewall active (SSH allowed, Tailscale trusted)."

# ------------------------------------------------------------------------------
# 5. Permanent Git Credentials & Project Directory Setup
# ------------------------------------------------------------------------------
info "[5/5] Storing Git credentials permanently for ${ACTUAL_USER}..."

mkdir -p "${ACTUAL_HOME}/Projects"
chown -R "${ACTUAL_USER}:${ACTUAL_USER}" "${ACTUAL_HOME}/Projects"

# Store GitHub PAT permanently in ~/.git-credentials so git pull never asks for passwords
sudo -u "$ACTUAL_USER" git config --global credential.helper store
sudo -u "$ACTUAL_USER" git config --global user.name "${GITHUB_USER}"
sudo -u "$ACTUAL_USER" git config --global user.email "${GITHUB_EMAIL}"
sudo -u "$ACTUAL_USER" bash -c "echo 'https://${GITHUB_USER}:${GITHUB_PAT}@github.com' > '${ACTUAL_HOME}/.git-credentials'"
chmod 600 "${ACTUAL_HOME}/.git-credentials"
chown "${ACTUAL_USER}:${ACTUAL_USER}" "${ACTUAL_HOME}/.git-credentials"
success "Git credentials permanently saved to ~/.git-credentials."

# Check if project directory is present
if [ -d "${TARGET_PROJECT_DIR}/.git" ]; then
  info "Detected transferred project at ${TARGET_PROJECT_DIR}."
  cd "$TARGET_PROJECT_DIR"
  chown -R "${ACTUAL_USER}:${ACTUAL_USER}" "$TARGET_PROJECT_DIR"

  # Configure Git remote with integrated PAT
  sudo -u "$ACTUAL_USER" git remote set-url origin "https://${GITHUB_PAT}@github.com/DS-Labs-33/dclub.git"
  info "Configured Git remote origin with GitHub Personal Access Token."

  # Symlink deploy script
  if [ -f "deployment/deploy-linux.sh" ]; then
    ln -sf deployment/deploy-linux.sh deploy.sh
    chmod +x deployment/deploy-linux.sh deploy.sh
  fi

  # Enforce strict permissions on credentials
  chmod 600 .env admin/.env backend/.env database/.env storefront/.env 2>/dev/null || true
  if [ -d .secrets ]; then
    chmod 700 .secrets
    chmod 600 .secrets/* 2>/dev/null || true
  fi

  success "Git and file permissions successfully configured."

  # Check if environment files are ready to deploy
  if [ -f ".env" ] && [ -f "backend/.env" ] && [ -f "storefront/.env" ] && [ -f "admin/.env" ]; then
    echo ""
    info "Found runtime .env files. Starting Docker containers..."
    sudo -u "$ACTUAL_USER" bash -c "cd '$TARGET_PROJECT_DIR' && ./deploy.sh"
    success "Deployment complete!"
  else
    warn "Some .env files are missing. After finishing file copy, run: cd ${TARGET_PROJECT_DIR} && ./deploy.sh"
  fi
else
  warn "Project directory ${TARGET_PROJECT_DIR} does not exist yet."
  info "You can now transfer your project from your Linux server using:"
  echo -e "  ${BOLD}rsync -avzP --exclude 'node_modules' --exclude '.next' ~/Projects/dclub/ ${ACTUAL_USER}@${TS_IP}:${TARGET_PROJECT_DIR}/${NC}"
  echo ""
  info "After transferring, simply run:"
  echo -e "  ${BOLD}cd ${TARGET_PROJECT_DIR} && ./deploy.sh${NC}"
  echo -e "  (Git will pull automatically using your stored credentials with zero prompts)"
fi

echo ""
echo -e "${GREEN}${BOLD}=================================================================${NC}"
echo -e "${GREEN}${BOLD}           Client Server Setup Completed Successfully!           ${NC}"
echo -e "${GREEN}${BOLD}=================================================================${NC}"
echo -e "Tailscale Node DNS : ${BOLD}${TS_NAME}${NC}"
echo -e "Tailscale Node IP  : ${BOLD}${TS_IP}${NC}"
echo -e "Project Target Path: ${BOLD}${TARGET_PROJECT_DIR}${NC}"
echo -e "SSH via Tailscale  : ${BOLD}ssh ${ACTUAL_USER}@${TS_NAME}${NC}"
echo -e "${GREEN}${BOLD}=================================================================${NC}"
