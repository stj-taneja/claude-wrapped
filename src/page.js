// Builds the self-contained story page: the template, plus the stats and the soundtrack engine inlined.
'use strict';

const fs = require('fs');
const path = require('path');

function buildPage(data) {
  const template = fs.readFileSync(path.join(__dirname, '..', 'template', 'wrapped.html'), 'utf8');
  const engine = fs.readFileSync(path.join(__dirname, 'music.js'), 'utf8').replace(/<\/script/gi, '<\\/script');
  const json = JSON.stringify(data).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, '');
  return template.replace('/*__MUSIC_ENGINE__*/', () => engine).replace('/*__WRAPPED_DATA__*/null', () => json);
}

module.exports = { buildPage };
