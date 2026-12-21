// Builds the self-contained story page: the template, plus the stats, the soundtrack and the sound effects inlined.
'use strict';

const fs = require('fs');
const path = require('path');

function buildPage(data) {
  const template = fs.readFileSync(path.join(__dirname, '..', 'template', 'wrapped.html'), 'utf8');
  const code = (file) => fs.readFileSync(path.join(__dirname, file), 'utf8').replace(/<\/script/gi, '<\\/script');
  const json = JSON.stringify(data).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, '');
  return template.replace('/*__MUSIC_ENGINE__*/', () => code('music.js')).replace('/*__SFX_ENGINE__*/', () => code('sfx.js')).replace('/*__WRAPPED_DATA__*/null', () => json);
}

module.exports = { buildPage };
