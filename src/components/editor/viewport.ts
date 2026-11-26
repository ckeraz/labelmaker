/**
 * Canvas viewport registry. The command palette's “Zoom to fit” must reach the
 * canvas without either side importing the other.
 *
 * Auto-fit: the canvas refits itself when its size or the label size changes,
 * until the user zooms by hand. `fitToScreen()` turns auto-fit back on.
 */
type FitFn = () => void;

let fitFn: FitFn | null = null;
let autoFit = true;

export function registerFitToScreen(fn: FitFn): () => void {
  fitFn = fn;
  return () => {
    if (fitFn === fn) fitFn = null;
  };
}

export function fitToScreen(): void {
  autoFit = true;
  fitFn?.();
}

/** Call before any manual zoom so the canvas stops refitting on resize. */
export function disableAutoFit(): void {
  autoFit = false;
}

export function isAutoFit(): boolean {
  return autoFit;
}
