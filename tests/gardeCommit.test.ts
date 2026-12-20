// Garde-fou de commit (annexe C) : une clé Google, ancien (AIza…) ou nouveau format (AQ.…), bloque le commit.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const SCRIPT = resolve(__dirname, '../scripts/garde-commit.sh');
// Fausses clés construites à l'exécution : jamais une forme de clé entière dans un fichier.
const CLES = { standard: 'AIza' + 'x'.repeat(35), auth: 'AQ.' + 'Ab3_d-E'.repeat(7) + 'x' };

function essai(contenu: string): number {
  const d = mkdtempSync(join(tmpdir(), 'garde-'));
  execFileSync('git', ['init', '-q'], { cwd: d });
  writeFileSync(join(d, 'code.ts'), contenu);
  return spawnSync('bash', [SCRIPT], { cwd: d, env: { ...process.env, CLAUDE_PROJECT_DIR: d }, encoding: 'utf8' }).status ?? -1;
}

describe('garde-fou de commit', () => {
  it('bloque une clé Gemini, ancien et nouveau format', () => {
    expect(essai(`const cle = '${CLES.standard}';\n`)).toBe(2);
    expect(essai(`const cle = '${CLES.auth}';\n`)).toBe(2);
  });
  it('laisse passer du code ordinaire et une fausse clé construite à l\'exécution', () => {
    expect(essai("const cle = 'AQ.' + 'x'.repeat(40); // Fiche AQ. 3\n")).toBe(0);
  });
});
