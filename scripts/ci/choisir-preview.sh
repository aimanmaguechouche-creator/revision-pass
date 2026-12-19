#!/bin/bash
# Affiche le nom de la branche dont le code donne la version de test (/preview/).
#   usage : choisir-preview.sh <branche qui a déclenché l'envoi>
# Règle : la branche envoyée si c'est une branche `claude/…` qui CONTIENT main (elle vient d'être vérifiée par ce même
# déroulé) ; sinon main. Un code non vérifié n'est donc jamais publié, et la version de test ne revient jamais à un code
# plus ancien que la version stable (par exemple une branche déjà fusionnée en « squash »).
set -eu
envoyee=${1:-main}
if [[ "$envoyee" == claude/* ]] && git merge-base --is-ancestor origin/main "origin/$envoyee" 2>/dev/null; then
  echo "$envoyee"
else
  echo main
fi
