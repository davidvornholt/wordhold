// Canary comment: exercises the 0.49.0 preview smoke hook. Not for merging.
import { createRouter } from '@tanstack/react-router';
import { routeTree } from './routeTree.gen';

export const getRouter = () =>
  createRouter({
    routeTree,
    scrollRestoration: true,
    defaultViewTransition: true,
  });
