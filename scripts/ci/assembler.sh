#!/bin/bash
# Construit la version stable (racine) et la version de test (/preview/) et les assemble dans un seul dossier.
#   usage : assembler.sh <dossier du code de main> <dossier du code de la version de test> <dossier de sortie>
# La racine vient toujours du code de main. Un code sans package.json (tout premier envoi) donne une page d'attente.
set -eu
stable=$(realpath "$1")
test_src=$(realpath "$2")
sortie=$(realpath -m "$3")
depot=${GITHUB_REPOSITORY:-compte/revision-pass}

construire() { # <dossier source> <stable|preview> <dossier de sortie>
  local src=$1 mode=$2 out=$3
  mkdir -p "$out"
  if [ ! -f "$src/package.json" ]; then
    printf '<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Révision PASS</title><body style="background:#121417;color:#d9dce1;font-family:sans-serif;padding:2rem"><p>Cette version n’est pas encore publiée.</p></body></html>' > "$out/index.html"
    return
  fi
  (
    cd "$src"
    npm ci --no-audit --no-fund --loglevel=error
    PASS_MODE=$mode PASS_BUILD=$(git rev-parse --short=10 HEAD) GITHUB_REPOSITORY=$depot npx vite build --outDir "$out" --emptyOutDir
  )
}

rm -rf "$sortie"
construire "$stable" stable "$sortie"
construire "$test_src" preview "$sortie/preview"
touch "$sortie/.nojekyll"
echo "Assemblé dans $sortie : racine (stable) et preview/ (test)."
