#!/bin/bash
# Au démarrage d'une session cloud : installe les dépendances seulement si elles ont changé.
# Muet quand tout va bien (sa sortie serait ajoutée au contexte de Claude).
[ "$CLAUDE_CODE_REMOTE" = "true" ] || exit 0
cd "$CLAUDE_PROJECT_DIR" || exit 0
[ -f package.json ] || exit 0
empreinte=node_modules/.empreinte-installation
# Empreinte : ce script, package.json, package-lock.json s'il existe, et la version de Node.
calculer() { { cat scripts/installer.sh package.json package-lock.json 2>/dev/null; node -v 2>/dev/null; } | sha256sum; }
if [ "$(cat "$empreinte" 2>/dev/null)" != "$(calculer)" ]; then
  rm -f "$empreinte"
  # Versions figées : avec package-lock.json, seulement « npm ci », jamais de « npm install » de repli.
  if [ -f package-lock.json ]; then commande="npm ci"; else commande="npm install"; fi
  if $commande --no-audit --no-fund --loglevel=error >/tmp/installation.log 2>&1; then
    mkdir -p node_modules && calculer > "$empreinte"
  else
    echo "Installation des dépendances en échec : lire les 20 dernières lignes de /tmp/installation.log (si package-lock.json ne correspond plus à package.json, le mettre à jour avec npm install, puis le committer)."
  fi
fi
exit 0
