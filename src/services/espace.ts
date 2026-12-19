// L'espace de cette version (stable ou test), fixé à la construction.
import { espaceDe, type Edition } from '../domain/espace';
import { EST_TEST } from './version';

export const EDITION: Edition = EST_TEST ? 'test' : 'stable';
export const ESPACE = espaceDe(EDITION);
// Toute clé du stockage local passe par ici : la version de test ne lit ni n'écrit jamais celles de la version stable.
export const cleLocale = (nom: string): string => ESPACE.prefixe + nom;
