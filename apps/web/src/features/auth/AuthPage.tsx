import { useEffect, useState, type FormEvent } from "react";

import { navigate } from "../../shared/router";
import { useAuth } from "./auth-context";
import { fetchGithubEnabled, login, register, startGithubLogin } from "./auth-client";
import styles from "./AuthPage.module.css";

interface AuthPageProps {
  mode: "login" | "register";
}

const OAUTH_ERRORS: Record<string, string> = {
  state: "El inicio de sesión con GitHub expiró. Probá de nuevo.",
  github: "GitHub no pudo completar el inicio de sesión. Probá de nuevo.",
};

export function AuthPage({ mode }: AuthPageProps) {
  const { refresh } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [github, setGithub] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(() => {
    if (mode !== "login") return null;
    const code = new URLSearchParams(window.location.search).get("error");
    return code ? (OAUTH_ERRORS[code] ?? "No se pudo iniciar sesión con GitHub.") : null;
  });

  useEffect(() => {
    let active = true;
    fetchGithubEnabled().then((enabled) => {
      if (active) setGithub(enabled);
    });
    return () => {
      active = false;
    };
  }, []);

  const isRegister = mode === "register";

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (busy) return;

    if (isRegister && password !== confirm) {
      setError("Las contraseñas no coinciden");
      return;
    }

    setBusy(true);
    setError(null);

    try {
      if (isRegister) {
        await register(email.trim(), password);
      } else {
        await login(email.trim(), password);
      }
      await refresh();
      navigate("/");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo completar la operación");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className={styles.page}>
      <section className={styles.card} aria-labelledby="auth-title">
        <p className={styles.kicker}>Chess Coach</p>
        <h1 id="auth-title" className={styles.title}>
          {isRegister ? "Crear cuenta" : "Entrar"}
        </h1>
        <p className={styles.subtitle}>
          {isRegister
            ? "Tu cuenta guarda las partidas y los reportes en el servidor. La API key del coach nunca."
            : "Entrá para sincronizar tus partidas y tus preferencias del coach."}
        </p>

        <form className={styles.form} onSubmit={(event) => void submit(event)}>
          <label className={styles.field}>
            <span>Email</span>
            <input
              type="email"
              name="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>

          <label className={styles.field}>
            <span>Contraseña</span>
            <input
              type="password"
              name="password"
              autoComplete={isRegister ? "new-password" : "current-password"}
              required
              minLength={isRegister ? 10 : undefined}
              maxLength={128}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>

          {isRegister && (
            <label className={styles.field}>
              <span>Repetir contraseña</span>
              <input
                type="password"
                name="confirm"
                autoComplete="new-password"
                required
                minLength={10}
                maxLength={128}
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
              />
            </label>
          )}

          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}

          <button type="submit" className={styles.button} disabled={busy}>
            {busy ? "Un momento…" : isRegister ? "Crear cuenta" : "Entrar"}
          </button>
        </form>

        {github && (
          <>
            <div className={styles.divider}>o</div>
            <button type="button" className={styles.github} onClick={startGithubLogin}>
              Continuar con GitHub
            </button>
          </>
        )}

        {isRegister && (
          <p className={styles.hint}>
            No hay recuperación por email: si olvidás la contraseña y no vinculaste GitHub, la
            cuenta no se puede recuperar. Entrar con GitHub usando el mismo email la vincula.
          </p>
        )}

        <p className={styles.footer}>
          {isRegister ? "¿Ya tenés cuenta? " : "¿No tenés cuenta? "}
          <a
            href={isRegister ? "/login" : "/register"}
            onClick={(event) => {
              event.preventDefault();
              navigate(isRegister ? "/login" : "/register");
            }}
          >
            {isRegister ? "Entrá" : "Creá una"}
          </a>
        </p>
      </section>
    </main>
  );
}
