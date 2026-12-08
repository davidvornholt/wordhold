// biome-ignore-all lint/style/noDefaultExport: experiment, to be reverted
export default () => {
  throw new Error('Experiment: fail so Turbo prints the suite output.');
};
