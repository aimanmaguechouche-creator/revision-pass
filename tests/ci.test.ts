import { execFileSync, execSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

// Choix de la branche de la version de test (scripts/ci/choisir-preview.sh) sur un petit dépôt fictif.
const script = resolve('scripts/ci/choisir-preview.sh');
const racine = mkdtempSync(join(tmpdir(), 'pass-ci-'));
const depot = join(racine, 'depot');
let horloge = 1_800_000_000;
const git = (cmd: string) =>
  execSync(`git ${cmd}`, { cwd: depot, stdio: 'pipe', env: { ...process.env, GIT_AUTHOR_DATE: `${horloge}`, GIT_COMMITTER_DATE: `${horloge}`, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' } }).toString();
const commit = (msg: string) => {
  horloge += 100;
  writeFileSync(join(depot, 'f.txt'), msg + horloge);
  git('add -A');
  git(`commit -q -m ${msg}`);
};
const choisir = () => execFileSync('bash', [script], { cwd: depot, encoding: 'utf8' }).trim();

describe('branche de la version de test', () => {
  afterAll(() => rmSync(racine, { recursive: true, force: true }));
  it('choisit main, puis la dernière branche qui contient main, jamais une branche plus ancienne que main', () => {
    execFileSync('git', ['init', '-q', '-b', 'main', depot]);
    commit('base');
    // Les « branches distantes » sont simulées par des références origin/…
    const publier = (nom: string) => git(`update-ref refs/remotes/origin/${nom} HEAD`);
    publier('main');
    expect(choisir()).toBe('main'); // aucune branche de travail

    git('checkout -q -b claude/a');
    commit('a1');
    publier('claude/a');
    expect(choisir()).toBe('claude/a');

    git('checkout -q main');
    git('checkout -q -b claude/b');
    commit('b1');
    publier('claude/b');
    expect(choisir()).toBe('claude/b'); // la plus récente

    // « Squash and merge » de b dans main : main avance, sans rattacher b ni a.
    git('checkout -q main');
    commit('squash-b');
    publier('main');
    expect(choisir()).toBe('main'); // a et b ne contiennent plus main : on ne revient jamais en arrière

    git('checkout -q -b claude/c');
    commit('c1');
    publier('claude/c');
    expect(choisir()).toBe('claude/c');
  });
});
