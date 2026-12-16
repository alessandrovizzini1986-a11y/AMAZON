/**
 * Colori dei grafici delle panoramiche: una serie sola, in ordine fisso, provata per chi non distingue i colori
 * (validata su fondo bianco: blu, arancio, verde acqua, giallo, rosa, verde). Il rosso è solo per i valori negativi,
 * il grigio per quello che fa da sfondo. File a parte (non «use client») perché lo leggono anche le pagine dal server.
 */
export const COLORI = { blu: "#257de0", arancio: "#f47230", acqua: "#00b894", giallo: "#f2a600", rosa: "#ee7fac", verde: "#008a17", rosso: "#ec4647", grigio: "#c5cbd3" } as const;
export const SERIE = [COLORI.blu, COLORI.arancio, COLORI.acqua, COLORI.giallo, COLORI.rosa, COLORI.verde];
