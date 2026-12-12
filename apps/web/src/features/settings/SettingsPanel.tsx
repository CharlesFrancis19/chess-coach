import { useEffect, useState } from "react";
import { ENGINE_LEVELS } from "@hearty22/chess-engine";
import type { Color } from "@hearty22/chess-core";

import { TIME_CONTROLS, type GameSettings } from "../../shared/settings";
import styles from "./SettingsPanel.module.css";

interface SettingsPanelProps {
  settings: GameSettings;
  onStart: (settings: GameSettings) => void;
}

export function SettingsPanel({ settings, onStart }: SettingsPanelProps) {
  const [draft, setDraft] = useState<GameSettings>(settings);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  return (
    <section className={styles.panel} aria-labelledby="settings-title">
      <header className={styles.header}>
        <p className={styles.kicker}>Nueva partida</p>
        <h2 id="settings-title" className={styles.title}>
          Mesa
        </h2>
      </header>

      <label className={styles.field}>
        <span>Nivel del motor</span>
        <select
          value={draft.levelId}
          onChange={(event) => setDraft({ ...draft, levelId: event.target.value })}
        >
          {ENGINE_LEVELS.map((level) => (
            <option key={level.id} value={level.id}>
              {level.label}
            </option>
          ))}
        </select>
      </label>

      <label className={styles.field}>
        <span>Control de tiempo</span>
        <select
          value={draft.timeControlId}
          onChange={(event) => setDraft({ ...draft, timeControlId: event.target.value })}
        >
          {TIME_CONTROLS.map((control) => (
            <option key={control.id} value={control.id}>
              {control.label}
            </option>
          ))}
        </select>
      </label>

      <label className={styles.field}>
        <span>Jugás con</span>
        <select
          value={draft.playerColor}
          onChange={(event) => setDraft({ ...draft, playerColor: event.target.value as Color })}
        >
          <option value="white">Blancas</option>
          <option value="black">Negras</option>
        </select>
      </label>

      <button type="button" className={styles.primary} onClick={() => onStart(draft)}>
        Empezar partida
      </button>
      <p className={styles.hint}>Los cambios se aplican al empezar una partida nueva.</p>
    </section>
  );
}
