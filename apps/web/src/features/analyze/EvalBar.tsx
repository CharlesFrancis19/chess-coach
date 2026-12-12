import { whiteWinPercent } from "@hearty22/chess-core";

import { formatEvalCp } from "../../shared/format";
import styles from "./EvalBar.module.css";

export function EvalBar({ cp }: { cp: number }) {
  const white = Math.min(96, Math.max(4, whiteWinPercent(cp)));

  return (
    <div className={styles.wrap} aria-label={`Evaluación ${formatEvalCp(cp)}`}>
      <div className={styles.bar} role="img">
        <div className={styles.black} />
        <div className={styles.whiteLayer} style={{ height: `${white}%` }} />
        <span className={styles.zero} />
      </div>
    </div>
  );
}
