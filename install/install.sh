#!/usr/bin/env bash
# Installation de LUX sur macOS et Linux.
#   curl -fsSL https://raw.githubusercontent.com/TOUFATECH/lux/main/install/install.sh | bash -s -- mon-site
# 1. Vérifie Node.js (22 minimum, 26 LTS conseillé) et propose de l'installer s'il manque.
# 2. Crée le projet avec « npm create @toufatech/lux@latest » (options transmises telles quelles).
set -euo pipefail

NODE_MIN=22
NODE_CONSEILLE=26

vert() { printf '\033[32m%s\033[0m\n' "$*"; }
rouge() { printf '\033[31m%s\033[0m\n' "$*" >&2; }
gris() { printf '\033[90m%s\033[0m\n' "$*"; }

echo
printf '  \033[1;35mLUX\033[0m — installation (%s %s)\n\n' "$(uname -s)" "$(uname -m)"

# Version majeure de Node installée (0 si absent).
node_major() { command -v node >/dev/null 2>&1 && node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0; }

# Question oui/non lue au clavier, même quand le script arrive par « curl | bash ».
demander() {
  local reponse=""
  if [ -r /dev/tty ] && [ -z "${CI:-}" ]; then
    printf '  %s (o/n) ' "$1" > /dev/tty
    read -r reponse < /dev/tty || true
  fi
  [[ "$reponse" =~ ^[oOyY] ]]
}

installer_node() {
  # fnm : gestionnaire de versions de Node recommandé par nodejs.org, sans droits administrateur.
  gris "  → installation de fnm puis de Node.js $NODE_CONSEILLE (dans ton dossier personnel)…"
  curl -fsSL https://fnm.vercel.app/install | bash -s -- --skip-shell
  export PATH="$HOME/.local/share/fnm:$HOME/.fnm:$PATH"
  eval "$(fnm env --shell bash)"
  fnm install "$NODE_CONSEILLE"
  fnm use "$NODE_CONSEILLE"
  fnm default "$NODE_CONSEILLE"
  echo
  gris "  Pour que Node.js reste disponible dans tes prochains terminaux, ajoute à ~/.bashrc ou ~/.zshrc :"
  gris "    eval \"\$(fnm env --use-on-cd)\""
}

MAJOR=$(node_major)
if [ "$MAJOR" -lt "$NODE_MIN" ]; then
  if [ "$MAJOR" -eq 0 ]; then rouge "  ✗ Node.js n'est pas installé."; else rouge "  ✗ Node.js $(node -v) est trop ancien (minimum $NODE_MIN)."; fi
  if demander "Installer Node.js $NODE_CONSEILLE LTS maintenant ?"; then
    installer_node
  else
    echo
    echo "  Installe Node.js $NODE_CONSEILLE LTS puis relance ce script :"
    if [ "$(uname -s)" = "Darwin" ]; then echo "    brew install node@$NODE_CONSEILLE"; fi
    echo "    curl -fsSL https://fnm.vercel.app/install | bash && fnm install $NODE_CONSEILLE"
    echo "    ou https://nodejs.org"
    echo
    exit 1
  fi
fi
vert "  ✓ Node.js $(node -v) — npm $(npm -v)"
if [ "$(node_major)" -lt "$NODE_CONSEILLE" ]; then gris "    (conseillé : Node.js $NODE_CONSEILLE LTS)"; fi

# Création du projet (LUX_CREATE_PACKAGE : paquet local, pour les tests).
if [ -n "${LUX_CREATE_PACKAGE:-}" ]; then
  exec npm exec --yes --package="$LUX_CREATE_PACKAGE" -- create-lux "$@"
else
  exec npm create @toufatech/lux@latest -- "$@"
fi
