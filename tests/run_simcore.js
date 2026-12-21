// Ejecuta el motor del navegador (site/js/simcore.js) con parámetros recibidos por stdin (JSON)
// y devuelve el resumen por stdout. Lo usa tests/test_engines.py.
const path = require('path');
const SimCore = require(path.join(__dirname, '..', 'site', 'js', 'simcore.js'));
let buf = '';
process.stdin.on('data', d => { buf += d; });
process.stdin.on('end', () => {
  const a = JSON.parse(buf);
  const res = SimCore.run(a.params, a.hyper, a.forced || {}, a.n, a.seed, a.focus);
  process.stdout.write(JSON.stringify(res));
});
