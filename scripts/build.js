'use strict';

const { mkdirSync, copyFileSync } = require('node:fs');

mkdirSync('dist/vendor', { recursive: true });
for (const file of ['index.html', 'styles.css', 'app.js']) copyFileSync('public/' + file, 'dist/' + file);
copyFileSync(require.resolve('html5-qrcode/html5-qrcode.min.js'), 'dist/vendor/html5-qrcode.min.js');
