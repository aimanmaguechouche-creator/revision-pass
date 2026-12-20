#!/bin/bash
# Avant chaque « git commit » : bloque un PDF, un fichier de test privé ou une clé Google.
# Regarde les fichiers indexés, modifiés et nouveaux (un « git add -A && git commit » n'a encore rien indexé).
cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0
nouveaux=$(git ls-files --others --exclude-standard 2>/dev/null)
noms=$( { git diff --cached --name-only; git diff --name-only; echo "$nouveaux"; } 2>/dev/null | sort -u )
if grep -qiE '(\.pdf$|^\.tmp-tests/)' <<<"$noms"; then
  echo "Commit bloqué : un PDF ou un fichier de test privé serait envoyé dans le dépôt public (section 2.2 bis). Retire-le du commit." >&2
  exit 2
fi
# Seules les lignes ajoutées comptent (retirer une clé déjà présente doit rester possible).
if { { git diff --cached -U0; git diff -U0; } | grep -aE '^\+'; [ -n "$nouveaux" ] && git ls-files --others --exclude-standard -z | xargs -0 -r cat; } 2>/dev/null \
   | grep -qaE '(AIza[0-9A-Za-z_-]{35}|AQ\.[0-9A-Za-z_-][0-9A-Za-z_.-]{29,}|GOCSPX-[0-9A-Za-z_-]{20,}|ghp_[0-9A-Za-z]{30,}|github_pat_[0-9A-Za-z_]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)'; then
  echo "Commit bloqué : une clé ou un secret (clé Google AIza… ou AQ.…, secret OAuth, jeton GitHub, clé privée) apparaît dans les lignes ajoutées. Elle ne doit jamais être dans le code (section 2.2). Pour un test, construire la fausse clé à l'exécution, par exemple 'AIza' + 'x'.repeat(35) ou 'AQ.' + 'x'.repeat(40)." >&2
  exit 2
fi
exit 0
