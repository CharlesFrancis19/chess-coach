import { useCallback, useEffect, useMemo, useState } from "react";

import {
  claimLocalGames,
  loadLocalLibrary,
  syncLibrary,
  type LibraryDeps,
  type LibrarySnapshot,
} from "../../entities/sync/library-sync";
import { useAuth } from "../auth/auth-context";
import { gameRepository, LOCAL_OWNER, reportRepository, type SavedGame } from "../../shared/db";
import { pullGames, pullReport, pushGame, pushReport } from "../../shared/games-api";

/** Estado y sincronización de la biblioteca de partidas de la vista Analizar. */
export function useGameLibrary() {
  const { user } = useAuth();
  const ownerId = user?.id ?? LOCAL_OWNER;

  const [history, setHistory] = useState<SavedGame[]>([]);
  const [reportIds, setReportIds] = useState<Set<string>>(() => new Set());
  const [localCount, setLocalCount] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const deps = useMemo<LibraryDeps>(
    () => ({
      games: gameRepository,
      reports: reportRepository,
      api: { pushGame, pushReport, pullGames, pullReport },
    }),
    [],
  );

  const apply = useCallback((snapshot: LibrarySnapshot) => {
    setHistory(snapshot.history);
    setReportIds(snapshot.reportIds);
    setLocalCount(snapshot.localCount);
  }, []);

  useEffect(() => {
    let cancelled = false;

    const run = async (): Promise<void> => {
      const local = await loadLocalLibrary(deps, ownerId);
      if (cancelled) return;
      apply(local);

      if (!user) return;

      const result = await syncLibrary(deps, user.id);
      if (cancelled) return;
      apply(result.library);
      if (result.error) {
        setNotice(result.error);
      }
    };

    void run().catch(() => {
      if (!cancelled) setNotice("No se pudo leer el historial");
    });

    return () => {
      cancelled = true;
    };
  }, [deps, user, ownerId, apply]);

  const refresh = useCallback(async (): Promise<void> => {
    apply(await loadLocalLibrary(deps, ownerId));
  }, [deps, ownerId, apply]);

  const importLocal = useCallback(async (): Promise<void> => {
    if (!user || importing) return;
    setImporting(true);
    try {
      const claimed = await claimLocalGames(deps, user.id);
      await refresh();
      if (claimed > 0) {
        setNotice("Partidas locales importadas a tu cuenta.");
      }
    } finally {
      setImporting(false);
    }
  }, [deps, importing, refresh, user]);

  return {
    history,
    reportIds,
    localCount,
    notice,
    setNotice,
    setReportIds,
    importing,
    refresh,
    importLocal,
  };
}
