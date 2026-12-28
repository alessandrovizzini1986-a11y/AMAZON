-- Il ruolo «Penali GLS» (28/12/2026): vede solo il controllo di ogni mattina, i file e le penali di GLS. Solo un'aggiunta.
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'GLS_PENALI';
