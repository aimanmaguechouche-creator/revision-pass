// Adresses appelées par les services du site. Le test « politique de sécurité » vérifie que chacune est autorisée
// dans index.html : toute nouvelle adresse ajoutée à un service doit s'ajouter ici (section 2.4).
export const ADRESSES_SERVICES: { service: string; directive: 'connect-src' | 'script-src' | 'frame-src'; adresse: string }[] = [
  { service: 'Google Drive', directive: 'connect-src', adresse: 'https://www.googleapis.com/drive/v3/files' },
  { service: 'Google Drive (identité du compte)', directive: 'connect-src', adresse: 'https://www.googleapis.com/drive/v3/about' },
  { service: 'Google Drive (envoi des sauvegardes)', directive: 'connect-src', adresse: 'https://www.googleapis.com/upload/drive/v3/files' },
  { service: 'Google Drive (envoi par morceaux)', directive: 'connect-src', adresse: 'https://www.googleapis.com/upload/session/abc' },
  { service: 'Google Agenda', directive: 'connect-src', adresse: 'https://www.googleapis.com/calendar/v3/calendars' },
  { service: 'Google Agenda (liste de mes agendas)', directive: 'connect-src', adresse: 'https://www.googleapis.com/calendar/v3/users/me/calendarList' },
  { service: 'Gemini', directive: 'connect-src', adresse: 'https://generativelanguage.googleapis.com/v1beta/models' },
  { service: 'Gemini, connexion en direct (Explique-le)', directive: 'connect-src', adresse: 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent' },
  { service: 'Google Identity Services (script)', directive: 'script-src', adresse: 'https://accounts.google.com/gsi/client' },
  { service: 'Google Identity Services (fenêtre de connexion)', directive: 'frame-src', adresse: 'https://accounts.google.com/gsi/' },
  { service: 'Google, jeton OAuth', directive: 'connect-src', adresse: 'https://oauth2.googleapis.com/token' },
];
