import { createRouter } from '@tanstack/react-router';
import { routeTree } from './routeTree.gen';

// A page opened again waits for its current data instead of first showing
// what it loaded last time. Screens such as the edit forms and practice
// sittings copy their data into state once, so data from the last visit
// would undo a saved edit or ask cards that are already answered.
export const getRouter = () =>
  createRouter({
    routeTree,
    scrollRestoration: true,
    defaultViewTransition: true,
    defaultStaleReloadMode: 'blocking',
  });
