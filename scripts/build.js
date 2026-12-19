const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const srcPath = path.join(root, 'src', 'info_ru.src.html');
const distDir = path.join(root, 'dist');
const outStaticPath = path.join(distDir, 'static_design_page.html');
const outInfoPath = path.join(distDir, 'info_ru.html');

const STATIC_URL = '/page/687/';
const MYSQL_TEXT_LIMIT = 65535;

function fnv1a(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

const src = fs.readFileSync(srcPath, 'utf8');
const firstCloseIdx = src.indexOf('</script>');
if (firstCloseIdx === -1) throw new Error('Missing first </script> (map block)');

// Preserve Script 1 (interactive Leaflet map) verbatim
const part1 = src.slice(0, firstCloseIdx + '</script>'.length);
const part2 = src.slice(firstCloseIdx + '</script>'.length);

const sm = part2.match(/<script[^>]*>([\s\S]*?)<\/script>/i);
if (!sm) throw new Error('Missing second <script> (redesign module)');
let js = sm[1];

// 1. Strip comments and join multiline string concatenations
js = js.replace(/\/\*[\s\S]*?\*\//g, '');
js = js.replace(/^[ \t]*\/\/.*$/gm, '');
js = js.replace(/'[ \t]*\+[ \t]*(?:\r?\n[ \t]*)+'/g, '');

// 2. Trim redundant fallback dictionary columns (DOM provides localized labels natively)
js = js.replace(/([a-z]{2}):'([^']+)'/g, (m, code, val) => {
  const parts = val.split('|');
  return parts.length >= 10 ? `${code}:'${parts.slice(0, 9).join('|')}'` : m;
});
js = js
  .replace(/\bT\[9\]/g, "'Editors:'")
  .replace(/\bT\[10\]/g, "'Comments:'")
  .replace(/\bT\[11\]/g, "'Random Photo'")
  .replace(/\bT\[12\]/g, "'Photo'")
  .replace(/\bT\[13\]/g, "'Author: '");

// 3. Lossless CSS variable shortening & macro compression with round-trip verification
const cssStartToken = "var modernCss = '<style id=\"modern-design-css\">";
const cssEndToken = "</style>';";
const cs = js.indexOf(cssStartToken);
const ce = js.indexOf(cssEndToken, cs);
if (cs === -1 || ce === -1) throw new Error('Could not locate modernCss');

let cssBody = js.slice(cs + cssStartToken.length, ce);
if (cssBody.includes("' +") || cssBody.includes("'+")) {
  throw new Error('modernCss string concatenations were not fully joined');
}

cssBody = cssBody.replace(/cubic-bezier\(\.16,1,\.3,1\)/g, 'var(--ae)');
cssBody = cssBody.replace(/:root\{/, ':root{--ae:cubic-bezier(.16,1,.3,1);');
cssBody = cssBody.replace(/#t-depots table,\.at-depots-tbl/g, '.at-depots-tbl');
cssBody = cssBody.replace(/#t-depots ([^,{]+),\.at-depots-tbl \1/g, '.at-depots-tbl $1');
cssBody = cssBody.replace(/#t-chrono table ([^,{]+),\.at-chrono-tbl \1/g, '.at-chrono-tbl $1');
cssBody = cssBody.replace(/#t-chrono ([^,{]+),\.at-chrono-tbl \1/g, '.at-chrono-tbl $1');

const varMap = [
  ['--at-rst-hbdr', '--r2'], ['--at-rst-hbg', '--r1'], ['--at-rst-ht', '--r3'],
  ['--at-hero-bdr', '--hb'], ['--at-bdg-bdr', '--b2'], ['--at-bdg-bg', '--b1'], ['--at-bdg-t', '--b3'],
  ['--at-inp-bdr', '--i2'], ['--at-inp-bg', '--i1'], ['--at-tbl-bg', '--tb'], ['--at-tbl-ev', '--te'],
  ['--at-tbl-hv', '--th'], ['--at-bar-bg', '--mb'], ['--at-bar-hv', '--mh'], ['--at-nav-bg', '--nv'],
  ['--at-glass-s', '--gs'], ['--at-pill-h', '--ph'], ['--at-arr-f', '--af'], ['--at-bdr-s', '--bs'],
  ['--at-glass', '--gl'], ['--at-mesh', '--ms'], ['--at-pill', '--pl'], ['--at-hero', '--hr'],
  ['--at-sh-h', '--s2'], ['--at-st-a-bg', '--a1'], ['--at-st-a-c', '--a2'], ['--at-st-p-bg', '--p1'],
  ['--at-st-p-c', '--p2'], ['--at-st-c-bg', '--c1'], ['--at-st-c-c', '--c2'], ['--at-st-z-bg', '--z1'],
  ['--at-st-z-c', '--z2'], ['--at-st-n-bg', '--n1'], ['--at-st-n-c', '--n2'], ['--at-hdr', '--hd'],
  ['--at-bdr', '--bd'], ['--at-sk1', '--k1'], ['--at-sk2', '--k2'], ['--at-sum', '--sm'],
  ['--at-ac2', '--c0'], ['--at-bg', '--bg'], ['--at-in', '--in'], ['--at-sh', '--s1'],
  ['--at-t1', '--t1'], ['--at-t2', '--t2'], ['--at-tm', '--tm'], ['--at-ac', '--ac'], ['--at-f', '--ff']
];

cssBody = cssBody.replace(/;\}/g, '}');
for (const [from, to] of varMap) cssBody = cssBody.split(from).join(to);

if (cssBody.replace(/!important/g, '').includes('!')) throw new Error('Stray ! in modernCss');
if (cssBody.includes('$')) throw new Error('Stray $ in modernCss');
const openB = (cssBody.match(/\{/g) || []).length;
const closeB = (cssBody.match(/\}/g) || []).length;
if (openB !== closeB) throw new Error(`CSS brace mismatch: {=${openB}, }=${closeB}`);

const cssDict = {
  a: 'border:none', b: 'background:', c: 'border-radius:', d: 'box-shadow:',
  e: 'display:inline-flex', f: 'align-items:center', g: 'text-decoration:none', h: 'transparent',
  i: 'transition:', j: 'font-size:', k: 'font-weight:', l: 'box-sizing:border-box',
  m: 'justify-content:', n: 'padding:', o: 'margin:', p: 'display:flex', q: 'display:block',
  r: 'border-bottom:1px solid var(--bs)', s: 'td.mm-bar ul.mm-level-1>li',
  t: 'rgba(255,255,255,', u: 'rgba(0,0,0,', v: '.at-depots-tbl', w: '.at-chrono-tbl',
  x: 'white-space:nowrap', y: 'overflow:hidden', z: 'vertical-align:middle',
  A: 'var(--', B: 'transform:', C: 'position:', D: 'max-width:', E: 'min-width:',
  F: 'line-height:', G: 'width:100%', H: 'height:auto', I: '.at-pane ', J: 'flex-wrap:',
  K: 'pointer-events:none', L: 'cursor:pointer', M: 'text-align:', N: '.at-segmented-nav',
  O: '.at-tab-item', P: '.at-btn-reset', Q: '.at-brand-inner', R: 'outline:none',
  S: 'border-top:1px solid var(--bs)', T: 'ul.mm-level-2'
};

let cssCompressed = cssBody.replace(/!important/g, '!');
for (const [k, full] of Object.entries(cssDict).sort((x, y) => y[1].length - x[1].length)) {
  cssCompressed = cssCompressed.split(full).join('$' + k);
}
const testExp = cssCompressed.replace(/\$([a-zA-Z])/g, (_, k) => cssDict[k]).replace(/!/g, '!important');
if (testExp !== cssBody) throw new Error('CSS round-trip mismatch!');

const expandChain = `.replace(/\\$([a-zA-Z])/g,function(_,k){return (${JSON.stringify(cssDict)})[k]}).replace(/!/g,'!important')`;
js = js.slice(0, cs + cssStartToken.length) + cssCompressed + "</style>'" + expandChain + ';' + js.slice(ce + cssEndToken.length);
for (const [from, to] of varMap) js = js.split(from).join(to);

// 4. Safe JS whitespace minifier outside string and regex literals
function minifyJsWhitespace(code) {
  let out = '', i = 0, n = code.length, state = 'code', reClass = false, prevNonWs = '';
  const isIdent = c => /[A-Za-z0-9_$]/.test(c);
  const reCanFollow = new Set(['', '(', '[', '{', ',', ';', ':', '=', '!', '?', '&', '|', '+', '-', '*', '%', '^', '~', '<', '>', '\n']);
  while (i < n) {
    const ch = code[i];
    if (state === 'sq' || state === 'dq') {
      out += ch;
      if (ch === '\\' && i + 1 < n) { out += code[i + 1]; i += 2; continue; }
      if ((state === 'sq' && ch === "'") || (state === 'dq' && ch === '"')) { state = 'code'; prevNonWs = ch; }
      i++; continue;
    }
    if (state === 're') {
      out += ch;
      if (ch === '\\' && i + 1 < n) { out += code[i + 1]; i += 2; continue; }
      if (ch === '[') reClass = true;
      else if (ch === ']') reClass = false;
      else if (ch === '/' && !reClass) { state = 'code'; prevNonWs = '/'; }
      i++; continue;
    }
    if (ch === "'") { state = 'sq'; out += ch; i++; continue; }
    if (ch === '"') { state = 'dq'; out += ch; i++; continue; }
    if (ch === '/' && (reCanFollow.has(prevNonWs) || /\b(?:return|else|case|in|of|typeof|void|delete|throw)\s*$/.test(out))) {
      state = 're'; reClass = false; out += ch; i++; continue;
    }
    if (ch === ' ' || ch === '\t') {
      while (i < n && (code[i] === ' ' || code[i] === '\t')) i++;
      const next = i < n ? code[i] : '';
      const last = out.length ? out[out.length - 1] : '';
      if ((isIdent(last) && isIdent(next)) || (last === '+' && next === '+') || (last === '-' && next === '-')) out += ' ';
      continue;
    }
    out += ch;
    if (ch !== '\r' && ch !== '\n') prevNonWs = ch;
    i++;
  }
  return out;
}

const jsLines = js.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
const compacted = [];
let buf = '';
for (const rawLine of jsLines) {
  const line = minifyJsWhitespace(rawLine);
  if (line.startsWith('var modernCss=')) {
    if (buf) { compacted.push(buf); buf = ''; }
    compacted.push(line);
  } else if (buf && (buf.length + line.length > 1500 || line.startsWith('?') || line.startsWith(':'))) {
    compacted.push(buf);
    buf = line;
  } else {
    buf = buf ? (buf + (/[;{},:?(]$/.test(buf) || /^[;{},:)?]/.test(line) ? '' : ' ') + line) : line;
  }
}
if (buf) compacted.push(buf);
const bundleJs = compacted.join('\n');

if (bundleJs.toLowerCase().includes('</script')) throw new Error('</script inside bundleJs');
const tmpBundle = path.join(os.tmpdir(), 'at_lg_bundle_check.js');
fs.writeFileSync(tmpBundle, bundleJs, 'utf8');
execFileSync(process.execPath, ['--check', tmpBundle]);
fs.unlinkSync(tmpBundle);

const staticHtml = `<div style="max-width:520px;margin:40px auto;padding:28px 24px;border-radius:20px;background:rgba(255,255,255,.88);box-shadow:0 10px 30px rgba(0,0,0,.08);text-align:center;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <h2 style="margin:0 0 10px;font-size:21px;color:#141414;">Харьков — модуль альтернативного дизайна</h2>
  <p style="margin:0 0 18px;font-size:14px;color:#555;line-height:1.5;">Служебная страница со стилями и скриптами Liquid Glass для страницы города Харьков.</p>
  <a href="/city/101/" style="display:inline-block;padding:10px 22px;border-radius:12px;background:#3b7dc1;color:#fff;font-weight:600;text-decoration:none;">Перейти на страницу Харькова →</a>
</div>
<script type="text/plain" id="at-lg-bundle">
${bundleJs}
</script>
`;

const loaderScript = `<script>
$(function(){
(function(){
  var lang=((document.documentElement.lang||'ru').toLowerCase().split('-')[0]);
  if(lang==='zh')lang='cn';
  var isDark=$('link[href*="dark.css"]').length>0||$('a[href*="dark=0"]').length>0;
  var B={ru:'Альтернативный дизайн',uk:'Альтернативний дизайн',en:'Alternative design',be:'Альтэрнатыўны дызайн',bg:'Алтернативен дизайн',kk:'Балама дизайн',pl:'Alternatywny wygląd',cs:'Alternativní vzhled',sk:'Alternatívny vzhľad',de:'Alternatives Design',fr:'Design alternatif',ro:'Design alternativ',et:'Alternatiivne disain',lt:'Alternatyvus dizainas',lv:'Alternatīvs dizains',hr:'Alternativni dizajn',hu:'Alternatív téma',ka:'ალტერნატიული დიზაინი',fi:'Vaihtoehtoinen tyyli',cn:'备选外观',es:'Diseño alternativo',tr:'Alternatif tasarım',az:'Alternativ dizayn',ca:'Disseny alternatiu',me:'Alternativni dizajn'};
  if(localStorage.getItem('use_modern_design')!=='1'){
    var $r=$('a[href*="/lk/ticket.php?action=add"]').closest('div');
    var st=isDark
      ?'display:inline-flex;align-items:center;color:#6ee7b7;font-weight:700;background:rgba(6,78,59,.68);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);padding:7px 18px;border-radius:30px;border:none;text-decoration:none;font-size:13px;white-space:nowrap;box-shadow:0 4px 18px rgba(16,185,129,.25),inset 0 1px 0 rgba(255,255,255,.18);transition:all .25s cubic-bezier(.16,1,.3,1);vertical-align:middle;'
      :'display:inline-flex;align-items:center;color:#047857;font-weight:700;background:rgba(209,250,229,.78);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);padding:7px 18px;border-radius:30px;border:none;text-decoration:none;font-size:13px;white-space:nowrap;box-shadow:0 4px 16px rgba(16,185,129,.2),inset 0 1px 0 #fff;transition:all .25s cubic-bezier(.16,1,.3,1);vertical-align:middle;';
    var lnk='<a href="#" id="enable-modern-design" style="'+st+'">'+(B[lang]||B.en)+'</a>';
    if($r.length)$r.css('position','relative').prepend('<div style="position:absolute;right:0;bottom:100%;margin-bottom:8px;white-space:nowrap;">'+lnk+'</div>');
    else $('h1').first().before('<div style="margin-bottom:8px;text-align:right;">'+lnk+'</div>');
    $('#enable-modern-design').hover(
      function(){$(this).css({transform:'translateY(-2px) scale(1.02)',boxShadow:'0 8px 24px rgba(16,185,129,.38)'});},
      function(){$(this).css({transform:'translateY(0) scale(1)',boxShadow:'0 4px 16px rgba(16,185,129,.22)'});}
    ).on('click',function(e){e.preventDefault();localStorage.setItem('use_modern_design','1');location.reload();});
    return;
  }
  var CK='at_lg_cache_687',ran=false;
  function run(code){if(ran||!code)return;ran=true;try{(new Function(code))();}catch(e){console.error('AT-LG:',e);}}
  function load(onOk,onErr){
    $.ajax({url:'${STATIC_URL}',dataType:'text',cache:false,success:function(html){
      var doc=new DOMParser().parseFromString(html,'text/html');
      var el=doc.getElementById('at-lg-bundle');
      var code=el?el.textContent.trim():'';
      if(code){
        try{localStorage.setItem(CK,JSON.stringify({ts:Date.now(),code:code}));}catch(e){}
        if(onOk)onOk(code);
      }else if(onErr)onErr();
    },error:function(){if(onErr)onErr();}});
  }
  var cached=null;
  try{cached=JSON.parse(localStorage.getItem(CK)||'null');}catch(e){}
  var isEd=$('.tools a').length>0;
  if(isEd){
    load(run,function(){if(cached&&cached.code)run(cached.code);});
  }else if(cached&&cached.code){
    run(cached.code);
    if(Date.now()-(cached.ts||0)>600000)setTimeout(function(){load();},1500);
  }else{
    load(run);
  }
})();
});
</script>`;

const infoHtml = part1 + '\n\n' + loaderScript + '\n';

const lm = loaderScript.match(/<script[^>]*>([\s\S]*?)<\/script>/i);
const tmpLoader = path.join(os.tmpdir(), 'at_lg_loader_check.js');
fs.writeFileSync(tmpLoader, lm[1], 'utf8');
execFileSync(process.execPath, ['--check', tmpLoader]);
fs.unlinkSync(tmpLoader);

fs.mkdirSync(distDir, { recursive: true });
for (const [label, txt, out] of [
  ['dist/static_design_page.html', staticHtml, outStaticPath],
  ['dist/info_ru.html', infoHtml, outInfoPath]
]) {
  let sur = 0;
  for (let i = 0; i < txt.length; i++) {
    const c = txt.charCodeAt(i);
    if (c >= 0xD800 && c <= 0xDFFF) sur++;
  }
  if (sur > 0) throw new Error(`${label} contains ${sur} UTF-16 surrogates (incompatible with 3-byte MySQL utf8)`);
  const ls = txt.split('\n');
  const utf8 = Buffer.byteLength(txt, 'utf8');
  const crlf = utf8 + ls.length - 1;
  if (crlf > MYSQL_TEXT_LIMIT) throw new Error(`${label} exceeds MySQL TEXT limit: ${crlf} > ${MYSQL_TEXT_LIMIT}`);
  fs.writeFileSync(out, txt, 'utf8');
  console.log(`${label}: chars=${txt.trim().length}, CRLF=${crlf}/${MYSQL_TEXT_LIMIT} (margin ${MYSQL_TEXT_LIMIT - crlf}), surrogates=0, fnv1a=${fnv1a(txt.trim())}`);
}
