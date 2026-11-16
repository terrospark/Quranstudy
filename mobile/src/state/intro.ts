// In memory only: a fresh JS context (a cold start) shows the intro once; a remount
// of the root layout or a return from the background does not replay it.
let shown = false;

export const introShown = () => shown;
export const markIntroShown = () => {
  shown = true;
};
/** Tests run many cold starts in one module registry. */
export const resetIntroForTests = () => {
  shown = false;
};
