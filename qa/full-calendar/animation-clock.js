// Used only in the isolated browser test. The story clock uses game actions.
(() => {
  const speed = 32;
  const now = performance.now.bind(performance);
  const frame = window.requestAnimationFrame.bind(window);
  const timeout = window.setTimeout.bind(window);
  Object.defineProperty(performance, 'now', {value: () => now() * speed});
  window.requestAnimationFrame = callback => frame(time => callback(time * speed));
  // The automatic bus crawl has a separate interval between animated moves.
  window.setTimeout = (callback, delay, ...args) => timeout(callback, delay === 180 ? 8 : delay, ...args);
})();
