// Loads the failed page again: invalidating the router runs the loader that
// failed once more, and the page replaces this one once it has loaded.
// Resetting the error boundary alone would show the same failure again.
export const retryRoute = (invalidate: () => Promise<void>): void => {
  invalidate().catch(() => undefined);
};
