// Build the portable Layout Lab file without a package install or a network connection.
const fs = require('node:fs');
const path = require('node:path');
const output = process.argv[2];
if (!output || !path.isAbsolute(output) || !/\.html$/i.test(output)) {
  throw new Error('Usage: node build-offline.cjs /absolute/path.html');
}
const local = name => path.join(__dirname, name);
if (['index.html', 'nine-court.html'].some(name => local(name) === path.resolve(output))) {
  throw new Error('Choose an output file other than the source HTML files.');
}
const read = name => fs.readFileSync(local(name), 'utf8');
const encode = name => fs.readFileSync(local(name)).toString('base64');
const escapeScript = source => source.replace(/<\/script/gi, match => '<\\/' + match.slice(2));
const inline = source => '<script>\n' + escapeScript(source) + '\n</script>';
const practice = 'data:image/svg+xml;base64,' + encode('practice.svg');
const classic = 'data:text/html;base64,' + encode('nine-court.html');
const decoders = fs.readdirSync(local('vendor/wasm')).sort();
const embedded = {
  lib: encode('vendor/pdf.min.mjs'),
  worker: encode('vendor/pdf.worker.min.mjs'),
  wasm: Object.fromEntries(decoders.filter(name => name.endsWith('.wasm'))
    .map(name => [name, encode('vendor/wasm/' + name)]))
};
const licenses = ['vendor/LICENSE', ...decoders.filter(name => name.startsWith('LICENSE_'))
  .map(name => 'vendor/wasm/' + name)];
const notices = licenses.map(name => name + '\n' + read(name)).join('\n\n');
const scripts = [
  '<script type="text/plain" id="third-party-licenses">\n' + escapeScript(notices) + '\n</script>',
  inline('window.practiceImage = ' + JSON.stringify(practice) + ';\nwindow.embeddedPDF = ' +
    JSON.stringify(embedded) + ';')
];

// Inline scripts do not support defer. Place each one after the markup in the
// same order as the online entry point. Use callbacks to preserve literal $ in JS.
let html = read('index.html').replace(/<script\s+defer\s+src="([\w.-]+\.js)"\s*><\/script>/g,
  (_, name) => {
    scripts.push(inline(read(name)));
    return '';
  });
function substitute(pattern, replacement) {
  if (!pattern.test(html)) throw new Error('Expected an HTML element matching ' + pattern);
  html = html.replace(pattern, () => replacement);
}
substitute(/<link rel="stylesheet" href="style\.css"\s*\/?\s*>/, '<style>\n' + read('style.css') + '\n</style>');
substitute(/src="practice\.svg"/g, 'src="' + practice + '"');
substitute(/<a [^>]*href="nine-court\.html"[^>]*>[^<]*<\/a>/,
  '<a href="' + classic + '" download="nine-court.html" id="classic">Download the original nine-court demo ↓</a>');
if (scripts.length === 2 || /<script\b[^>]*\bsrc=|<link\b[^>]*\brel="stylesheet"/i.test(html)) {
  throw new Error('Review the script or stylesheet tags in index.html before building offline.');
}
substitute(/<\/body>/, scripts.join('\n') + '\n</body>');
fs.writeFileSync(output, html);
console.log('Built ' + output + ' (' + Buffer.byteLength(html) + ' bytes)');
