// Permessi in base al ruolo utente (RentABike).
//
// Ruoli:
// - "admin": utente di location (cancano/arnoga/campo-sportivo), operazioni quotidiane.
// - "superadmin": il capo. È SOLO VISUALIZZATORE per tutto ciò che modifica dati,
//   TRANNE I PREZZI che può ancora modificare.
// - "sviluppatore": solo Nicolò, sopra superadmin. Può fare tutto, inclusa la
//   gestione degli utenti (credenziali comprese).
//
// ATTENZIONE: questi controlli servono solo a nascondere/disabilitare i pulsanti
// nel frontend. La sicurezza vera è nel backend, che risponde 403 ai ruoli
// non autorizzati.

/**
 * Può scrivere dati (creare, modificare, eliminare, chiudere contratti, ecc.)?
 * Vero per admin e sviluppatore, FALSO per superadmin (solo visualizzatore).
 */
export function canWrite(role) {
  return role === 'admin' || role === 'sviluppatore'
}

/**
 * Può modificare i prezzi?
 * Vero per admin, superadmin e sviluppatore.
 */
export function canEditPrices(role) {
  return role === 'admin' || role === 'superadmin' || role === 'sviluppatore'
}

/**
 * Può gestire gli utenti (vedere le pagine Gestione Utenti / Credenziali Utenti
 * e cambiare username e password)?
 * Vero SOLO per lo sviluppatore.
 */
export function canManageUsers(role) {
  return role === 'sviluppatore'
}

/**
 * Vero solo se il ruolo è quello dello sviluppatore (Nicolò).
 */
export function isSviluppatore(role) {
  return role === 'sviluppatore'
}
