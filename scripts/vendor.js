import { copyFileSync } from 'node:fs';
const pkg = 'node_modules/lightweight-charts/';
copyFileSync(pkg + 'dist/lightweight-charts.standalone.production.mjs', 'docs/vendor/charts.mjs');
copyFileSync(pkg + 'LICENSE', 'docs/vendor/LICENSE');
