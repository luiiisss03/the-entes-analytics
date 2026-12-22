importScripts('simcore.js' + self.location.search);
self.onmessage = function (e) {
  const { params, hyper, forced, n, seed, focus } = e.data;
  const res = SimCore.run(params, hyper, forced, n, seed, focus, p => self.postMessage({ progress: p }));
  self.postMessage({ done: true, result: res });
};
