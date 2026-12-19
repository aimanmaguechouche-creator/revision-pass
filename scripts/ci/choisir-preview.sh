#!/bin/bash
# Affiche le nom de la branche dont le code donne la version de test (/preview/).
# Règle : la branche `claude/…` la plus récente qui CONTIENT main ; sinon main. La version de test ne revient
# donc jamais à un code plus ancien que la version stable (par exemple une branche déjà fusionnée en « squash »).
set -eu
meilleure=main
meilleure_date=$(git log -1 --format=%ct origin/main)
for ref in $(git for-each-ref --format='%(refname:short)' 'refs/remotes/origin/claude/*'); do
  git merge-base --is-ancestor origin/main "$ref" || continue
  date=$(git log -1 --format=%ct "$ref")
  if [ "$date" -gt "$meilleure_date" ]; then
    meilleure=${ref#origin/}
    meilleure_date=$date
  fi
done
echo "$meilleure"
