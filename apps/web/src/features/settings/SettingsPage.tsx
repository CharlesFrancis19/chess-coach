import { useEffect, useState } from "react";

import { navigate } from "../../shared/router";
import { useAuth } from "../auth/auth-context";
import { fetchCoachConfig, type CoachConfig } from "../coach/coach-client";
import { useCoachKeys } from "../coach/coach-key-context";
import { useCoachSettings } from "../coach/use-coach-settings";
import styles from "./SettingsPage.module.css";

export function SettingsPage({ embedded = false }: { embedded?: boolean }) {
  const { user, loading, logout } = useAuth();
  const { provider, model, reasoning, setProvider, setModel, setReasoning } = useCoachSettings();
  const { getKey, setKey, clearKey } = useCoachKeys();
  const [config, setConfig] = useState<CoachConfig | null>(null);
  const [configError, setConfigError] = useState<string | null>(null);
  const apiKey = getKey(provider);
  const providerConfig = config?.providers.find((entry) => entry.id === provider);
  const models = providerConfig?.models ?? [];

  useEffect(() => {
    const controller = new AbortController();
    fetchCoachConfig(controller.signal)
      .then(setConfig)
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setConfigError(cause instanceof Error ? cause.message : "API no disponible");
        }
      });
    return () => controller.abort();
  }, []);

  function changeProvider(next: string): void {
    setProvider(next);
    const definition = config?.providers.find((entry) => entry.id === next);
    const nextModel =
      definition?.models.find((entry) => entry.recommended) ?? definition?.models[0];
    if (nextModel) {
      setModel(nextModel.id);
    }
  }

  async function handleLogout(): Promise<void> {
    await logout();
    navigate("/login");
  }

  return (
    <section className={embedded ? styles.embedded : styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.kicker}>{embedded ? "Ajustes" : "Chess Coach"}</p>
          <h1 className={styles.title}>Configuración</h1>
        </div>
        {!embedded && (
          <button type="button" className={styles.back} onClick={() => navigate("/")}>
            Volver al tablero
          </button>
        )}
      </header>

      <div className={styles.grid}>
        <section className={styles.card} aria-labelledby="coach-settings-title">
          <h2 id="coach-settings-title" className={styles.cardTitle}>
            Coach
          </h2>
          <p className={styles.hint}>
            El proveedor, el modelo y el razonamiento se guardan con tu cuenta. La API key no.
          </p>

          {configError && <p className={styles.error}>{configError}</p>}

          <label className={styles.field}>
            <span>Proveedor</span>
            <select value={provider} onChange={(event) => changeProvider(event.target.value)}>
              {(config?.providers ?? [{ id: provider, label: provider }]).map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.label}
                </option>
              ))}
            </select>
          </label>

          <label className={styles.field}>
            <span>Modelo</span>
            <input
              list="settings-models"
              value={model}
              onChange={(event) => setModel(event.target.value)}
            />
            <datalist id="settings-models">
              {models.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.label}
                </option>
              ))}
            </datalist>
          </label>

          <label className={styles.field}>
            <span>Razonamiento</span>
            <select value={reasoning} onChange={(event) => setReasoning(event.target.value)}>
              {(providerConfig?.reasoning ?? ["low", "medium", "high"]).map((level) => (
                <option key={level} value={level}>
                  {level === "low" ? "Bajo" : level === "high" ? "Alto" : "Medio"}
                </option>
              ))}
            </select>
          </label>

          {config?.mode === "byok" ? (
            <div className={styles.field}>
              <span>API key de {providerConfig?.label ?? provider}</span>
              <div className={styles.keyRow}>
                <input
                  type="password"
                  value={apiKey}
                  placeholder="sk-..."
                  autoComplete="off"
                  spellCheck={false}
                  onChange={(event) => setKey(provider, event.target.value)}
                />
                {apiKey.length > 0 && (
                  <button
                    type="button"
                    className={styles.forget}
                    onClick={() => clearKey(provider)}
                  >
                    Olvidar
                  </button>
                )}
              </div>
              <p className={styles.hint}>
                Vive solo en esta pestaña. Al recargar o cerrar sesión tenés que pegarla de nuevo.
              </p>
            </div>
          ) : (
            <p className={styles.note}>La API key la provee el servidor.</p>
          )}

          {models.length > 0 && (
            <p className={styles.hint}>
              Sugerencias: {models.map((entry) => entry.label).join(", ")}. También podés escribir
              otro ID.
            </p>
          )}
        </section>

        <section className={styles.card} aria-labelledby="account-title">
          <h2 id="account-title" className={styles.cardTitle}>
            Cuenta
          </h2>

          {loading ? (
            <p className={styles.hint}>Cargando…</p>
          ) : user ? (
            <>
              <p className={styles.email}>{user.email}</p>
              <p className={styles.hint}>
                Tus partidas, reportes y preferencias del coach se sincronizan con esta cuenta. La
                API key no se sincroniza.
              </p>
              <button type="button" className={styles.danger} onClick={() => void handleLogout()}>
                Cerrar sesión
              </button>
            </>
          ) : (
            <>
              <p className={styles.hint}>
                No hay sesión. Las partidas y preferencias quedan solo en este navegador.
              </p>
              <div className={styles.authLinks}>
                <button type="button" className={styles.primary} onClick={() => navigate("/login")}>
                  Iniciar sesión
                </button>
                <button
                  type="button"
                  className={styles.secondary}
                  onClick={() => navigate("/register")}
                >
                  Crear cuenta
                </button>
              </div>
            </>
          )}
        </section>

        <section className={`${styles.card} ${styles.cardWide}`} aria-labelledby="privacy-title">
          <h2 id="privacy-title" className={styles.cardTitle}>
            Privacidad
          </h2>
          <ul className={styles.privacyList}>
            <li>La API key vive solo en memoria. No se escribe en IndexedDB ni en el servidor.</li>
            <li>Las partidas y reportes se guardan en IndexedDB y, con sesión, en Postgres.</li>
            <li>El chat del coach no se guarda: el servidor recibe el turno y lo descarta.</li>
            <li>Cerrar sesión limpia la key; el proveedor, modelo y razonamiento se mantienen.</li>
          </ul>
        </section>
      </div>
    </section>
  );
}
