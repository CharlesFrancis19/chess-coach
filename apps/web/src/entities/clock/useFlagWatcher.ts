import { useEffect, useRef } from "react";
import { isFlagged, type ClockState } from "@hearty22/chess-core";

/**
 * Vigila la bandera sin re-renderizar la app. Usa un intervalo propio y avisa
 * una sola vez cuando un lado se queda sin tiempo.
 */
export function useFlagWatcher(
  clock: ClockState | null,
  active: boolean,
  onFlag: (side: "white" | "black") => void,
): void {
  const callback = useRef(onFlag);
  callback.current = onFlag;

  useEffect(() => {
    if (!clock || !active || !clock.running) {
      return;
    }
    const side = clock.running;
    let notified = false;
    const check = () => {
      if (notified || !isFlagged(clock, side, Date.now())) {
        return;
      }
      notified = true;
      callback.current(side);
    };
    check();
    const timer = window.setInterval(check, 200);
    return () => window.clearInterval(timer);
  }, [clock, active]);
}
