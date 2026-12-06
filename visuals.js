/* Original Geld-Kompass symbols and chart artwork. No external requests or data writes. */
(function(root){'use strict';
var P={
hourglass:'<path d="M7 3h18M7 29h18M9 3v7l7 6-7 6v7m14-26v7l-7 6 7 6v7M12 7h8M12 25h8"/>',
external:'<path d="M6 11v15h15M13 6h13v13M9 23 26 6"/>',
briefcase:'<rect x="5" y="10" width="22" height="16" rx="3"/><path d="M11 10V7h10v3M5 16l11 4 11-4M14 17h4v5h-4z"/>',
health:'<path d="M16 27S4 20 4 12a6 6 0 0 1 12-2 6 6 0 0 1 12 2c0 8-12 15-12 15Z"/><path d="M8 17h5l2-6 3 11 2-5h5"/>',
fall:'<path d="M5 6v21h23M9 10l6 5 5-2 8 10M22 23h6v-6"/><path class="gkv-fill" d="M9 23v-8h3v8m5 0v-5h3v5"/>',
bars:'<path d="M4 27h24M7 23v-8h4v8m4 0V7h4v16m4 0V11h4v12"/><path d="M5 9l7-5 6 3 9-4"/>',
flame:'<path d="M18 3c2 8-4 9-1 14 2-1 4-4 4-7 8 9 6 18-5 19C4 29 2 17 10 10c-1 5 1 6 2 7 0-6 6-8 6-14Z"/><path d="M17 20c5 5 1 10-3 7-3-2-1-5 3-7Z"/>',
house:'<path d="m3 15 13-11 13 11M7 13v15h18V13M13 28V18h6v10M22 5v5"/><path class="gkv-fill" d="M11 12h10v2H11z"/>',
repair:'<path d="M27 4a8 8 0 0 1-9 11L8 27a3 3 0 0 1-4-4l12-10a8 8 0 0 1 9-9l-5 5 3 3 5-5Z"/><circle cx="6.5" cy="24.5" r=".8"/>',
box:'<path d="m4 9 12-5 12 5v16l-12 5-12-5V9Zm0 0 12 5 12-5M16 14v16M10 6l12 5v7l-4-1"/>',
broken:'<path d="M14 8C7 0 0 10 6 17l8 9m5 0 7-9C33 9 23 1 19 8M17 5l-4 8 6 3-4 6 2 7"/>',
care:'<path d="M4 19h6l5 5h7l6-5M4 25h5l7 4h8l5-6M17 17s-8-4-8-9a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 5-8 9-8 9Z"/>',
baby:'<path d="M9 7c-7 5-6 16 0 20 4 3 12 3 16-2 6-6 3-16-3-18M13 5c5-5 8 1 3 4"/><circle cx="11" cy="16" r="1"/><circle cx="22" cy="16" r="1"/><path d="M12 22q5 4 9-1"/>',
bank:'<path d="M3 11 16 4l13 7H3Zm2 16h22M4 30h24M8 14v10m8-10v10m8-10v10"/><circle cx="16" cy="9" r="1"/>',
receipt:'<path d="M7 3h18v26l-3-2-3 2-3-2-3 2-3-2-3 2V3ZM11 9h10m-10 5h10m-10 5h4"/><path d="m19 21 2 2 4-5"/>',
globe:'<circle cx="16" cy="16" r="12"/><ellipse cx="16" cy="16" rx="5" ry="12"/><path d="M5 11h22M5 21h22M4 16h24"/>',
scales:'<path d="M16 4v24M10 28h12M5 10h22M4 20l4-10 4 10m8 0 4-10 4 10M3 20q5 7 10 0m6 0q5 7 10 0"/><circle cx="16" cy="8" r="2"/>',
fortress:'<path d="M3 11V5h4v4h4V5h4v7m2 0V5h4v4h4V5h4v23H3V11m8 17V15h10v13m-6 0v-6a2 2 0 0 1 4 0v6"/>',
brick:'<path d="M3 6h26v20H3V6Zm0 10h26M15 6v10M9 16v10m13-10v10"/>',
coin:'<ellipse cx="16" cy="16" rx="11" ry="13"/><ellipse cx="16" cy="16" rx="7" ry="9"/><path d="M16 10v12m3-10h-5a2 2 0 0 0 0 4h4a2 2 0 0 1 0 4h-5"/>',
lifebuoy:'<circle cx="16" cy="16" r="12"/><circle cx="16" cy="16" r="5"/><path d="m7 7 5 5m8 8 5 5M7 25l5-5m8-8 5-5"/>',
scissors:'<circle cx="8" cy="23" r="4"/><circle cx="24" cy="23" r="4"/><path d="M11 20 25 3M21 20 7 3m9 11 2 3"/>',
target:'<circle cx="15" cy="17" r="11"/><circle cx="15" cy="17" r="6"/><path d="m15 17 12-12m-1-2v5h5"/>',
warning:'<path d="M13 5a3 3 0 0 1 5 0l12 20a2 2 0 0 1-2 3H4a2 2 0 0 1-2-3L13 5Z"/><path d="M16 12v8m0 4v1"/>',
lock:'<rect x="6" y="13" width="20" height="15" rx="3"/><path d="M10 13V9a6 6 0 0 1 12 0v4M16 19v4"/>',
folder:'<path d="M3 9V6h10l3 4h13v17H3V9Zm0 3h26M15 17v7m-4-3h8"/>',
card:'<rect x="3" y="7" width="26" height="19" rx="3"/><path d="M3 13h26M7 20h6m4 0h3"/>',
basket:'<path d="M4 14h24l-3 14H7L4 14ZM9 14l5-10m9 10L18 4M11 18v6m5-6v6m5-6v6"/>',
rise:'<path d="M4 26V5m0 21h25M8 21l7-8 5 3 8-10M22 6h6v6"/>',
rocket:'<path d="M12 20c-2-7 4-15 15-17 0 11-6 19-13 18l-2-1Zm0-5-7 1-2 7 9-3m6 1-1 7-6 1 2-8M9 24l-4 5"/><circle cx="21" cy="10" r="3"/>',
panic:'<path d="M5 12a11 11 0 0 1 22 0v12a3 3 0 0 1-5 3l-3-1-3 3-3-3-3 1a3 3 0 0 1-5-3V12Z"/><path d="m9 12 4 2m10-2-4 2"/><ellipse cx="16" cy="21" rx="3" ry="4"/>',
anchor:'<circle cx="16" cy="6" r="3"/><path d="M16 9v19M10 13h12M4 20c0 11 24 11 24 0m-25 0 2 5 4-3m20-2-2 5-4-3"/>',
repeat:'<path d="M6 11a10 10 0 0 1 18-4l3 4M27 4v7h-7M26 21A10 10 0 0 1 8 25l-3-4M5 28v-7h7"/>',
calendar:'<rect x="4" y="7" width="24" height="22" rx="3"/><path d="M4 13h24M10 3v8M22 3v8m-13 8h3m5 0h3m-11 5h3m5 0h3"/>',
calm:'<circle cx="16" cy="7" r="3"/><path d="m10 15 6-3 6 3 3 5m-15-5-3 5m9-7v9m0 0c-10-8-17 4-6 5h12c10-1 4-13-6-5Z"/>',
compass:'<circle cx="16" cy="16" r="13"/><path d="m20 8-2 11-10 5 5-11 7-5Z"/><circle cx="16" cy="16" r="1.5"/><path d="M16 3v3m13 10h-3M16 29v-3M3 16h3"/>',
bulb:'<path d="M10 21a10 10 0 1 1 12 0l-1 5H11l-1-5Zm3 9h6M16 4v2m-8-1-1-2m18 3 2-2M13 19l3 4 3-4m-3 4v3"/>',
crown:'<path d="m3 9 7 5 6-9 6 9 7-5-4 17H7L3 9Zm4 12h18M9 29h14"/><circle cx="3" cy="8" r="1"/><circle cx="16" cy="4" r="1"/><circle cx="29" cy="8" r="1"/>',
medal:'<path d="m7 3 4 11m14-11-4 11M7 3h6l3 8 3-8h6"/><circle cx="16" cy="21" r="9"/><path d="m16 16 1.5 3 3.5.5-2.5 2.5.5 3.5-3-1.5-3 1.5.5-3.5-2.5-2.5 3.5-.5Z"/>',
bell:'<path d="M6 23h20l-3-5v-6a7 7 0 0 0-14 0v6l-3 5Zm7 4a3 3 0 0 0 6 0M16 3V1"/>',
check:'<path d="m6 17 7 7L27 8"/>',
plus:'<path d="M16 5v22M5 16h22"/>',
close:'<path d="m8 8 16 16M24 8 8 24"/>',
menu:'<path d="M5 8h22M5 16h16M5 24h22"/>'
};
var MAP={'⏳':'hourglass','↗':'external','💼':'briefcase','🤒':'health','📉':'fall','📊':'bars','🔥':'flame','🏠':'house','🔧':'repair','📦':'box','💔':'broken','👵':'care','👶':'baby','🏦':'bank','🧾':'receipt','🌍':'globe','⚖':'scales','🏰':'fortress','🧱':'brick','🪙':'coin','🛟':'lifebuoy','✂':'scissors','🎯':'target','⚠':'warning','🔐':'lock','📁':'folder','💳':'card','🧺':'basket','📈':'rise','🚀':'rocket','😱':'panic','⚓':'anchor','🔁':'repeat','📅':'calendar','🧘':'calm','🧭':'compass','💡':'bulb','👑':'crown','🏅':'medal','🔔':'bell','✓':'check','✔':'check','➕':'plus','✕':'close','✖':'close','☰':'menu'};
var RE=/([\u{1F1E6}-\u{1F1FF}]{2}|[\u{1F300}-\u{1FAFF}\u2600-\u27bf\u23F3\u2197])\uFE0F?/gu;
function icon(key){key=String(key||'compass');if(!Object.prototype.hasOwnProperty.call(P,key)&&!/^flag-[A-Z]{2}$/.test(key))key='compass';var flag=/^flag-([A-Z]{2})$/.exec(key),body=P[key];if(flag)body='<path d="M5 28V5m1 1c8-5 13 5 21 0v16c-8 5-13-5-21 0"/><text x="17" y="17" text-anchor="middle" stroke="none" fill="currentColor" font-size="8" font-family="Arial,sans-serif" font-weight="700">'+flag[1]+'</text>';return '<svg class="gkv-symbol" data-gk-symbol="'+key+'" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round">'+(body||'<path d="m16 3 13 13-13 13L3 16 16 3Z"/><circle cx="16" cy="16" r="4"/>')+'</g></svg>';}
function key(glyph){glyph=glyph.replace(/\uFE0F/g,'');if(Array.from(glyph).length===2&&Array.from(glyph).every(function(c){return c.codePointAt(0)>=127462&&c.codePointAt(0)<=127487;}))return 'flag-'+Array.from(glyph).map(function(c){return String.fromCharCode(c.codePointAt(0)-127397);}).join('');return MAP[glyph]||'compass';}
function replaceText(n){var text=n.nodeValue;RE.lastIndex=0;if(!RE.test(text))return;RE.lastIndex=0;if(!Array.from(text.matchAll(RE)).some(function(m){return !/^flag-/.test(key(m[0]));}))return;var par=n.parentElement;if(!par||par.closest('svg,script,style,textarea,pre,code,[contenteditable],.gkv-symbol'))return;if(par.closest('option')){n.nodeValue=text.replace(RE,function(g){return /^flag-/.test(key(g))?g:'';}).trim();return;}var frag=document.createDocumentFragment(),last=0;RE.lastIndex=0;var m;while((m=RE.exec(text))){frag.appendChild(document.createTextNode(text.slice(last,m.index)));if(/^flag-/.test(key(m[0])))frag.appendChild(document.createTextNode(m[0]));else{var box=document.createElement('span');box.innerHTML=icon(key(m[0]));frag.appendChild(box.firstChild);}last=RE.lastIndex;}frag.appendChild(document.createTextNode(text.slice(last)));n.replaceWith(frag);}
function cashflowIcons(node){if(!node||node.nodeType!==1)return;var list=node.closest&&node.closest('.cfdet')?Array.from(node.querySelectorAll('.ent')):Array.from(node.querySelectorAll('.cfdet .ent'));if(node.matches&&node.matches('.ent')&&node.closest('.cfdet'))list.unshift(node);list.forEach(function(ent){if(ent.querySelector(':scope > i, :scope > .ent-sym'))return;var txt=ent.textContent||'',k=/miete|wohnung|immobilie|haus|rent|property|apartment|real estate/i.test(txt)?'house':/zins|interest|tagesgeld|bank|konto|saving/i.test(txt)?'bank':'coin';var ic=document.createElement('i');ic.className='ent-sym';ic.setAttribute('aria-hidden','true');ic.innerHTML=icon(k);ent.insertBefore(ic,ent.firstChild);});}
function scan(node){if(node.nodeType===3)return replaceText(node);if(node.nodeType!==1||node.closest('svg,script,style,textarea,pre,code,[contenteditable]'))return;var w=document.createTreeWalker(node,NodeFilter.SHOW_TEXT),all=[],n;while((n=w.nextNode()))all.push(n);all.forEach(replaceText);cashflowIcons(node);inspectSetup(node);}
/* Direkte Werteauswahl auch per Touch und Tastatur. Dekorative Symbole bleiben ruhig. */
function inspectLabel(el){if(el.dataset.gkInfo)return el.dataset.gkInfo;if(el.classList.contains('cal')){var row=el.closest('tr'),name=row&&row.querySelector('td b'),months=Array.from(el.querySelectorAll('.on')).map(function(m){return m.title;});return (name?name.textContent+' · ':'')+(root.GK_LANG==='en'?'Payment months: ':'Zahlungsmonate: ')+months.join(', ');}if(el.classList.contains('track')||el.classList.contains('kmtrack')){var td=el.closest('td'),row=el.closest('tr'),context=el.closest('.goal-row')||el.parentElement;return td&&row?(row.cells[0].innerText+': '+td.innerText):context.innerText;}if(el.closest('.stwall'))return (root.GK_LANG==='en'?'Month ':'Monat ')+el.textContent.trim()+': '+(parseFloat(el.style.getPropertyValue('--f'))||0)+' % '+(root.GK_LANG==='en'?'covered':'gedeckt');var title=el.querySelector&&el.querySelector('title');if(title)return title.textContent;var card=el.closest('.card');if(el.classList.contains('mrgrade'))return el.textContent.trim()+' · '+(root.GK_LANG==='en'?'Model score: savings rate contributes up to60 points, non-negative surplus20, spending trend up to20. No income:0 points.':'Modellwert: Sparquote bis zu60 Punkte, nicht negativer Überschuss20, Ausgabenentwicklung bis zu20. Ohne Einkommen:0 Punkte.');if(el.classList.contains('fmwrap')){var lead=card&&card.querySelector('.fmlead');return el.textContent.trim()+(lead?' · '+lead.textContent.trim():'');}if(el.classList.contains('kmdial')){var stats=card&&card.querySelector('.kmstats');return el.textContent.trim()+(stats?' · '+stats.textContent.trim():'');}return el.textContent.trim().replace(/\s+/g,' ');}
function inspectSetup(node){if(!node||node.nodeType!==1)return;var selector='.cal,.goal-row .track,.kmtrack,#nomadOut .track,.brow,.mrgrade,.fmwrap,.stscore,.kmdial,.stflow>div,.stdr,.stwall>i,[data-gk-info],svg rect';var els=Array.from(node.querySelectorAll(selector));if(node.matches(selector))els.unshift(node);els.forEach(function(el){if(el.hasAttribute('data-km-dial')||el.hasAttribute('data-gk-inspect')||el.closest('button,a,[data-di],[data-aud],[data-gk-history]'))return;if(el.tagName.toLowerCase()==='rect'&&!el.querySelector('title'))return;if(el.classList.contains('stscore')&&!el.textContent.trim())return;if(el.closest('svg')){var svg=el.closest('svg');if(svg.getAttribute('role')==='img')svg.setAttribute('role','group');}el.dataset.gkInspect='';el.removeAttribute('aria-hidden');el.setAttribute('tabindex','0');el.setAttribute('role','button');el.setAttribute('aria-label',inspectLabel(el));});}
function inspectSelect(el){if(!el)return;var box=el.classList.contains('cal')?el.closest('td'):el.closest('.wealth-chart,.card,.tool,.calc')||el.closest('svg')&&el.closest('svg').parentElement||el.parentElement;if(!box||box.namespaceURI==='http://www.w3.org/2000/svg')return;var out=Array.from(box.children).find(function(e){return e.classList.contains('gk-reading');});if(!out){out=document.createElement('output');out.className='gk-reading';out.setAttribute('role','status');out.setAttribute('aria-live','polite');box.appendChild(out);}box.querySelectorAll('.gk-picked').forEach(function(e){e.classList.remove('gk-picked');});el.classList.add('gk-picked');var text=inspectLabel(el);if(el.closest('.stwall')){var num=el.textContent.trim(),full=el.classList.contains('full'),fraction=parseFloat(el.style.getPropertyValue('--f'))||0;text=(root.GK_LANG==='en'?'Month ':'Monat ')+num+': '+fraction+' % '+(root.GK_LANG==='en'?'covered':'gedeckt');}out.textContent=text;el.setAttribute('aria-label',text);}
document.addEventListener('click',function(e){var n=e.target.closest&&e.target.closest('[data-gk-inspect]');if(n)inspectSelect(n);});document.addEventListener('focusin',function(e){if(e.target.matches&&e.target.matches('[data-gk-inspect]'))inspectSelect(e.target);});document.addEventListener('keydown',function(e){if((e.key==='Enter'||e.key===' ')&&e.target.matches('[data-gk-inspect]')){e.preventDefault();inspectSelect(e.target);}var stage=e.target.closest&&e.target.closest('svg [data-stage]');if(stage&&(e.key==='Enter'||e.key===' ')){e.preventDefault();stage.dispatchEvent(new MouseEvent('click',{bubbles:true}));}});

function start(){document.querySelectorAll('table.dt').forEach(function(table){table.setAttribute('role','table');var labels=Array.from(table.querySelectorAll('thead th')).map(function(h){return h.textContent.trim();});table.querySelectorAll('tbody tr').forEach(function(row){row.setAttribute('role','row');Array.from(row.children).forEach(function(cell,i){cell.setAttribute('role','cell');if(labels[i])cell.dataset.label=labels[i];});});});scan(document.body);document.documentElement.dataset.gkVisualsReady="true";new MutationObserver(function(records){records.forEach(function(r){if(r.type==='characterData')replaceText(r.target);else r.addedNodes.forEach(scan);});}).observe(document.body,{childList:true,subtree:true,characterData:true});}
function escapeText(s){return String(s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
var artSeq=0;
function gauge(p,color,cls){p=Math.max(0,Math.min(1,p));var id='gkv-gauge-'+(++artSeq),circ=2*Math.PI*50,ticks='';for(var i=0;i<48;i++){var a=(i*7.5-90)*Math.PI/180,r=i%4?58:56;ticks+='<line x1="'+(64+Math.cos(a)*r).toFixed(2)+'" y1="'+(64+Math.sin(a)*r).toFixed(2)+'" x2="'+(64+Math.cos(a)*61).toFixed(2)+'" y2="'+(64+Math.sin(a)*61).toFixed(2)+'" stroke="currentColor" opacity="'+(i%4?'.18':'.42')+'"/>';}
return '<svg class="'+cls+'" viewBox="0 0 128 128" aria-hidden="true"><defs><linearGradient id="'+id+'" x1="0" x2="1" y1="0" y2="1"><stop stop-color="#f8df9e"/><stop offset="1" stop-color="'+color+'"/></linearGradient></defs>'+ticks+'<circle cx="64" cy="64" r="50" fill="none" stroke="currentColor" stroke-opacity=".08" stroke-width="7"/><circle cx="64" cy="64" r="50" fill="none" stroke="url(#'+id+')" stroke-width="7" stroke-linecap="round" stroke-dasharray="'+(circ*p).toFixed(2)+' '+circ.toFixed(2)+'" transform="rotate(-90 64 64)"/><circle cx="64" cy="64" r="42" fill="none" stroke="currentColor" stroke-opacity=".09"/></svg>';}
function fortress(pillars,coverage,en){var id='gkv-fort-'+(++artSeq),keys=['lifebuoy','health','scales','basket','folder'],xs=[50,145,240,335,430],ground=214;
var towers=pillars.map(function(p,i){var x=xs[i],top=i===2?42:i%2?76:60,w=54,h=ground-top;return '<g data-gk-info="'+escapeText(p.label+': '+(p.on?(en?'criterion met':'Kriterium erfüllt'):(en?'criterion not met':'Kriterium nicht erfüllt'))) +'" class="'+(p.on?'on':'')+'"><path class="gkv-tower" d="M'+(x-w/2)+' '+ground+'V'+top+'h10v11h9V'+top+'h16v11h9V'+top+'h10v'+h+'Z"/><path d="M'+(x+19)+' '+(top+12)+'v'+(h-12)+'h8V'+top+'h-8Z" fill="#0e1730" opacity=".22"/>'+[0,1,2,3].map(function(r){return '<path class="gkv-stone" d="M'+(x-26)+' '+(top+35+r*25)+'h52m-39-12v12m26-12v12" fill="none"/>';}).join('')+'<path class="gkv-window" d="M'+(x-5)+' '+(top+23)+'a5 5 0 0 1 10 0v13h-10Z"/><circle cx="'+x+'" cy="'+(top+65)+'" r="17" fill="'+(p.on?'#1e2c40':'#182439')+'" stroke="'+(p.on?'#e3b55a':'#7183a6')+'" stroke-opacity=".8"/><g transform="translate('+(x-11)+' '+(top+54)+') scale(.6875)" fill="none" stroke="'+(p.on?'#f5d58f':'#98a8c7')+'" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+P[keys[i]]+'</g></g>';}).join('');
var html='<svg style="--fort-stone:url(#'+id+'-stone);--fort-gold:url(#'+id+'-gold)" class="castle gkv-fortress" viewBox="0 0 480 245" role="img" aria-label="'+(en?'Your financial fortress. Five pillars shown below.':'Deine finanzielle Festung. Die fünf Säulen stehen darunter.')+'"><defs><linearGradient id="'+id+'-stone" x1="0" x2="1"><stop stop-color="#1d3154"/><stop offset=".5" stop-color="#30466b"/><stop offset="1" stop-color="#182b4b"/></linearGradient><linearGradient id="'+id+'-gold" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f2d391"/><stop offset=".4" stop-color="#d7ae59"/><stop offset="1" stop-color="#846024"/></linearGradient><radialGradient id="'+id+'-sky"><stop stop-color="#e3b55a" stop-opacity=".12"/><stop offset="1" stop-color="#e3b55a" stop-opacity="0"/></radialGradient><clipPath id="'+id+'-cover"><rect x="25" y="146" width="'+(430*Math.max(0,Math.min(1,coverage))).toFixed(1)+'" height="68"/></clipPath></defs><ellipse cx="240" cy="149" rx="222" ry="124" fill="url(#'+id+'-sky)"/><path d="M13 226h454M47 234h386" stroke="currentColor" opacity=".13"/><path d="M25 214v-68h430v68" fill="url(#'+id+'-stone)" stroke="#7183a6" stroke-opacity=".4"/><path d="M25 214v-68h430v68" fill="url(#'+id+'-gold)" clip-path="url(#'+id+'-cover)" opacity=".75"/>'+[158,177,196].map(function(y){return '<path d="M25 '+y+'h430" class="gkv-stone"/>';}).join('')+'<path d="M220 214v-27a20 20 0 0 1 40 0v27" fill="#0e1730" stroke="#d6ac56"/>'+towers+'<path d="m222 216-14 12h64l-14-12" fill="#465472" stroke="#7183a6" stroke-opacity=".4"/></svg>';
return html.replace(/url\(#gkv-stone\)/g,'url(#'+id+'-stone)').replace(/url\(#gkv-gold-stone\)/g,'url(#'+id+'-gold)');}
function dial(angle,on,en){var id='gkv-dial-'+(++artSeq),ticks='',rose='';for(var i=0;i<60;i++){var a=(i*6-90)*Math.PI/180,r=i%5?107:101;ticks+='<line x1="'+(120+Math.cos(a)*r).toFixed(2)+'" y1="'+(120+Math.sin(a)*r).toFixed(2)+'" x2="'+(120+Math.cos(a)*111).toFixed(2)+'" y2="'+(120+Math.sin(a)*111).toFixed(2)+'" opacity="'+(i%5?'.3':'.7')+'"/>';}
for(var j=0;j<8;j++)rose+='<path d="M120 63 125 115 120 120 115 115Z" transform="rotate('+j*45+' 120 120)" fill="'+(j%2?'#465878':'#bfa56b')+'" opacity=".18"/>';
return '<svg viewBox="0 0 240 240" aria-hidden="true"><defs><radialGradient id="'+id+'"><stop stop-color="#283e64"/><stop offset="1" stop-color="#101d35"/></radialGradient></defs><circle cx="120" cy="120" r="117" fill="url(#'+id+')" stroke="#bc9144"/><circle cx="120" cy="120" r="114" fill="none" stroke="#f5d58f" stroke-opacity=".35"/><g stroke="#e3b55a" stroke-width="1">'+ticks+'</g><circle cx="120" cy="120" r="95" fill="none" stroke="#e3b55a" stroke-opacity=".17"/>'+rose+['N',en?'E':'O','S','W'].map(function(t,i){var a=(i*90-90)*Math.PI/180;return '<text x="'+(120+Math.cos(a)*80)+'" y="'+(125+Math.sin(a)*80)+'" text-anchor="middle" style="fill:'+(i?'#9babc7':'#f5d58f')+';font-size:13px">'+t+'</text>';}).join('')+'<path d="m120 17 4 10h-8Z" fill="'+(on?'#6fcf97':'#e3b55a')+'"/><g class="kmneedle" style="transform-origin:120px 120px;transform:rotate('+angle.toFixed(1)+'deg)"><path d="m120 52 9 68-9 10-9-10Z" fill="#f5d58f"/><path d="m120 52 9 68-9 10Z" fill="#bd8f38"/><path d="m120 188 9-68-9-10-9 10Z" fill="#52688b"/><path d="m120 188 9-68-9-10Z" fill="#273b5c"/></g><circle cx="120" cy="120" r="8" fill="#d8b564" stroke="#f5d58f"/><circle cx="120" cy="120" r="3" fill="#172944"/></svg>';}
function historyPlot(values,dates,format,en){var mobile=root.innerWidth<600,W=mobile?360:640,H=220,L=mobile?86:90,R=20,T=24,B=34,min=Math.min.apply(null,values),max=Math.max.apply(null,values),span=max-min||Math.max(1,max*.01),low=min-span*.12,high=max+span*.12,id='gkv-history-'+(++artSeq),up=values[values.length-1]>=values[0],col=up?'#4fc1b2':'#ec9a94';function x(i){return L+(W-L-R)*i/(values.length-1);}function y(v){return T+(H-T-B)*(1-(v-low)/(high-low));}var path=values.map(function(v,i){return(i?'L':'M')+x(i).toFixed(2)+' '+y(v).toFixed(2);}).join(' '),grid=[0,.5,1].map(function(a){var v=low+(high-low)*a,Y=y(v);return '<line x1="'+L+'" y1="'+Y+'" x2="'+(W-R)+'" y2="'+Y+'" stroke="currentColor" opacity=".12" stroke-dasharray="2 5"/><text x="'+(L-10)+'" y="'+(Y+4)+'" text-anchor="end" fill="currentColor" font-size="'+(mobile?14:12)+'">'+escapeText(format(v))+'</text>';}).join('');return '<svg class="histsvg" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+(en?'Recorded portfolio value':'Gespeicherter Depotwert')+'"><defs><linearGradient id="'+id+'" x1="0" x2="0" y1="0" y2="1"><stop stop-color="'+col+'" stop-opacity=".23"/><stop offset="1" stop-color="'+col+'" stop-opacity=".01"/></linearGradient></defs>'+grid+'<path d="'+path+'L'+x(values.length-1)+' '+(H-B)+'H'+L+'Z" fill="url(#'+id+')"/><path d="'+path+'" fill="none" stroke="'+col+'" stroke-width="2.5" stroke-linejoin="round"/><circle cx="'+x(values.length-1)+'" cy="'+y(values[values.length-1])+'" r="4" fill="'+col+'"/><text x="'+L+'" y="'+(H-10)+'" fill="currentColor" font-size="12">'+escapeText(dates[0])+'</text><text x="'+(W-R)+'" y="'+(H-10)+'" text-anchor="end" fill="currentColor" font-size="12">'+escapeText(dates[dates.length-1])+'</text></svg>';}

function moneyTree(selected,en){
 var id='gkv-tree-'+(++artSeq),sel=Math.min(7,Math.max(1,Number(selected)||1));
 /* Layered botanical canopy: [x, y, rot, scale, layer(0=back teal, 1=mid gold, 2=front bright)] */
 var foliage=[
  [112,172,-62,1.02,0],[90,148,-46,1.08,0],[96,112,-34,1.05,0],[124,84,-18,1.12,0],[156,66,-6,1.10,0],
  [184,60,6,1.14,0],[216,70,22,1.10,0],[246,90,38,1.08,0],[266,120,52,1.04,0],[264,154,68,1.02,0],
  [244,178,76,.96,0],[138,154,-38,1.00,0],[220,152,42,1.00,0],[178,108,8,1.06,0],
  [82,134,-54,.92,1],[104,100,-28,.96,1],[136,78,-12,.98,1],[176,56,4,1.02,1],[210,68,18,.98,1],
  [240,88,34,.96,1],[258,122,50,.94,1],[246,158,64,.90,1],[118,160,-52,.88,1],[148,122,-22,.94,1],
  [184,92,12,.96,1],[214,118,30,.92,1],[162,144,-14,.86,1],[200,146,24,.88,1],
  [102,126,-40,.78,2],[132,96,-18,.80,2],[168,78,-4,.84,2],[202,84,16,.82,2],
  [234,108,34,.80,2],[242,142,54,.76,2],[152,114,-10,.76,2],[196,114,20,.78,2]
 ];
 var leaves=foliage.map(function(l){
  var fill=l[4]===0?'url(#'+id+'-leafD)':l[4]===1?'url(#'+id+'-leafM)':'url(#'+id+'-leafL)';
  var op=l[4]===0?'.72':l[4]===1?'.92':'1';
  var vein=l[4]===0?'#0a1529':'#5a3c10';
  return '<g transform="translate('+l[0]+' '+l[1]+') rotate('+l[2]+') scale('+l[3]+')" opacity="'+op+'">'+
   '<path d="M0 10C-11 2-12-13 0-24C12-13 11 2 0 10Z" fill="'+fill+'"/>'+
   '<path d="M0 8V-20M0-3L-5-9M0-8L5-13" fill="none" stroke="'+vein+'" stroke-opacity=".34" stroke-width="1" stroke-linecap="round"/></g>';
 }).join('');
 var fruits=[[136,128],[226,118],[186,86]].map(function(f,idx){
  var active=sel===6,r=idx===1?10.5:8.5;
  return '<g class="gt-fruit'+(active?' on':'')+'">'+
   (active?'<circle cx="'+f[0]+'" cy="'+f[1]+'" r="'+(r+7)+'" fill="url(#'+id+'-aura)" opacity=".9"/>':'')+
   '<circle cx="'+f[0]+'" cy="'+f[1]+'" r="'+r+'" fill="url(#'+id+'-coin)" stroke="#fff0c0" stroke-width="1.2"/>'+
   '<circle cx="'+f[0]+'" cy="'+f[1]+'" r="'+(r-3.4)+'" fill="none" stroke="#6f4c13" stroke-opacity=".55" stroke-width=".9"/>'+
   '<path d="M'+(f[0]-2.2)+' '+(f[1]-2.2)+'L'+(f[0]+2.2)+' '+(f[1]+2.2)+'" stroke="#fff7dc" stroke-opacity=".65" stroke-width="1" stroke-linecap="round"/></g>';
 }).join('');
 var names=en?['Soil','Seed','Roots','Trunk','Branches','Fruits','New Seeds']:['Boden','Samen','Wurzeln','Stamm','Äste','Früchte','Neue Samen'];
 var stages=[[100,352],[180,334],[126,294],[180,232],[112,154],[228,118],[272,286]];
 var dots=stages.map(function(p,i){
  var n=i+1,on=n===sel,past=n<sel;
  return '<g class="gt-node'+(on?' on':past?' past':'')+'" data-stage="'+n+'" role="button" tabindex="0" aria-pressed="'+on+'" aria-label="'+escapeText((en?'Stage ':'Stufe ')+n+': '+names[i])+'">'+
   (on?'<circle cx="'+p[0]+'" cy="'+p[1]+'" r="21" class="gt-halo"/>':'')+
   '<circle cx="'+p[0]+'" cy="'+p[1]+'" r="'+(on?14.5:11.5)+'" class="gt-badge"/>'+
   '<text x="'+p[0]+'" y="'+(p[1]+(on?4.5:3.8))+'" text-anchor="middle" class="gt-num">'+n+'</text></g>';
 }).join('');
 var ticks='';
 for(var i=0;i<36;i++){var a=(i*10-90)*Math.PI/180,maj=i%9===0,r1=maj?150:153,r2=158;ticks+='<line x1="'+(180+Math.cos(a)*r1).toFixed(1)+'" y1="'+(174+Math.sin(a)*r1).toFixed(1)+'" x2="'+(180+Math.cos(a)*r2).toFixed(1)+'" y2="'+(174+Math.sin(a)*r2).toFixed(1)+'" opacity="'+(maj?'.55':'.18')+'"/>';}
 return '<svg class="way-tree gkv-tree" viewBox="0 0 360 392" role="group" aria-label="'+escapeText((en?'Money tree, selected stage ':'Geldbaum, ausgewählte Stufe ')+sel+': '+names[sel-1])+'">'+
  '<defs>'+
   '<radialGradient id="'+id+'-aura" cx="50%" cy="44%" r="52%"><stop stop-color="#f7dc94" stop-opacity=".24"/><stop offset=".52" stop-color="#3bc5b0" stop-opacity=".08"/><stop offset="1" stop-color="#e3b55a" stop-opacity="0"/></radialGradient>'+
   '<linearGradient id="'+id+'-trunk" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f9e3a4"/><stop offset=".42" stop-color="#d4a347"/><stop offset="1" stop-color="#7c561d"/></linearGradient>'+
   '<linearGradient id="'+id+'-branch" x1="0" y1="1" x2="1" y2="0"><stop stop-color="#c4943a"/><stop offset=".55" stop-color="#ecc770"/><stop offset="1" stop-color="#9e7429"/></linearGradient>'+
   '<linearGradient id="'+id+'-root" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#d9ab51"/><stop offset="1" stop-color="#7d5c26" stop-opacity=".55"/></linearGradient>'+
   '<linearGradient id="'+id+'-leafL" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff0c1"/><stop offset=".55" stop-color="#e5b85c"/><stop offset="1" stop-color="#a87929"/></linearGradient>'+
   '<linearGradient id="'+id+'-leafM" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#e8c36f"/><stop offset=".6" stop-color="#b88936"/><stop offset="1" stop-color="#72521d"/></linearGradient>'+
   '<linearGradient id="'+id+'-leafD" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#4bbca8"/><stop offset=".6" stop-color="#22666b"/><stop offset="1" stop-color="#143a49"/></linearGradient>'+
   '<linearGradient id="'+id+'-soil" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#c99b43" stop-opacity=".22"/><stop offset="1" stop-color="#111d38" stop-opacity=".04"/></linearGradient>'+
   '<radialGradient id="'+id+'-coin" cx="35%" cy="30%" r="70%"><stop stop-color="#fff5cf"/><stop offset=".5" stop-color="#e5b656"/><stop offset="1" stop-color="#966a1f"/></radialGradient>'+
  '</defs>'+
  '<circle cx="180" cy="174" r="160" fill="url(#'+id+'-aura)"/>'+
  '<circle cx="180" cy="174" r="158" class="gt-ring-out"/>'+
  '<circle cx="180" cy="174" r="144" class="gt-ring-in"/>'+
  '<g class="gt-ticks" stroke-width="1.2" stroke-linecap="round">'+ticks+'</g>'+
  /* Soil strata (Stage 1: Boden) */
  '<g class="gt-soil'+(sel===1?' on':'')+'">'+
   '<path d="M36 286Q180 268 324 286L310 348Q180 374 50 348Z" fill="url(#'+id+'-soil)"/>'+
   '<path d="M34 286Q180 268 326 286" fill="none" class="gt-horizon" stroke-width="1.6"/>'+
   '<path d="M52 308Q180 294 308 308" fill="none" class="gt-strata" stroke-width="1"/>'+
   '<path d="M68 332Q180 322 292 332" fill="none" class="gt-strata" stroke-width="1" stroke-dasharray="3 5"/>'+
  '</g>'+
  /* Deep root system (Stage 3: Wurzeln) */
  '<g class="gt-roots'+(sel===3?' on':'')+'" fill="none" stroke="url(#'+id+'-root)" stroke-linecap="round">'+
   '<path d="M174 280C156 296 128 300 98 322M128 304C114 316 106 328 96 342" stroke-width="3.2"/>'+
   '<path d="M177 282C168 306 154 328 142 358M162 318C152 332 140 342 126 350" stroke-width="2.6"/>'+
   '<path d="M183 282C192 308 204 330 214 360M198 322C210 334 222 344 236 352" stroke-width="2.6"/>'+
   '<path d="M186 280C206 296 232 302 258 324M224 306C236 316 244 326 250 338" stroke-width="3.2"/>'+
   '<path d="M180 284C179 312 181 338 179 364" stroke-width="2" opacity=".7"/>'+
  '</g>'+
  /* Germinating seed (Stage 2: Samen) */
  '<g class="gt-seed'+(sel===2?' on':'')+'">'+
   '<path d="M180 318C171 324 171 338 180 344C189 338 189 324 180 318Z" fill="url(#'+id+'-coin)" stroke="#fff0c0" stroke-width="1"/>'+
   '<path d="M180 321V340" stroke="#7c561d" stroke-opacity=".45" stroke-width="1"/>'+
  '</g>'+
  /* Tapered trunk & primary boughs (Stages 4 & 5: Stamm & Äste) */
  '<g class="gt-trunk'+(sel===4?' on':'')+'">'+
   '<path d="M156 285C166 266 171 232 172 192C172 170 169 152 162 136C169 144 174 148 177 148C178 140 179 132 180 124C181 132 182 140 183 148C186 148 191 144 198 136C191 152 188 170 188 192C189 232 194 266 204 285C192 281 186 280 180 280C174 280 168 281 156 285Z" fill="url(#'+id+'-trunk)"/>'+
   '<path d="M175 272C177 240 177 206 177 162M184 268C183 238 183 206 184 166" fill="none" stroke="#fff2c8" stroke-opacity=".3" stroke-width="1.1" stroke-linecap="round"/>'+
  '</g>'+
  '<g class="gt-branches'+(sel===5?' on':'')+'" fill="none" stroke="url(#'+id+'-branch)" stroke-linecap="round" stroke-linejoin="round">'+
   '<path d="M174 202C146 188 118 168 96 142M126 174C112 174 102 170 92 162M142 184C132 162 126 142 124 120" stroke-width="5.2"/>'+
   '<path d="M186 196C214 182 242 162 260 132M230 166C244 166 254 160 264 150M218 176C228 152 234 132 238 110" stroke-width="5.2"/>'+
   '<path d="M176 164C156 142 136 118 122 92M152 134C144 114 142 96 146 78" stroke-width="4.2"/>'+
   '<path d="M184 160C202 138 220 112 234 86M206 128C214 108 216 90 212 72" stroke-width="4.2"/>'+
   '<path d="M180 152C178 122 179 94 180 68M180 108C168 94 160 82 156 70M180 104C192 92 200 80 206 68" stroke-width="3.6"/>'+
  '</g>'+
  /* Rich botanical foliage & fruits */
  '<g class="gt-foliage">'+leaves+'</g>'+
  fruits+
  /* Drifting seed & new golden sprout (Stage 7: Neue Samen) */
  '<g class="gt-sprout'+(sel===7?' on':'')+'">'+
   '<path d="M242 142Q272 198 272 268" fill="none" stroke="#e3b55a" stroke-opacity=".35" stroke-width="1.2" stroke-dasharray="3 5"/>'+
   '<path d="M272 288V268M272 274C263 271 260 263 267 259C271 263 272 269 272 274ZM272 271C281 268 285 260 278 256C273 260 272 266 272 271Z" fill="url(#'+id+'-leafL)" stroke="#f8e1a2" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/>'+
  '</g>'+
  dots+
  '</svg>';
}

function seal(){var beads='';for(var i=0;i<48;i++){var a=i*Math.PI/24;beads+='<circle cx="'+(60+Math.cos(a)*54).toFixed(2)+'" cy="'+(60+Math.sin(a)*54).toFixed(2)+'" r=".8" fill="#e3b55a" opacity=".65"/>';}return '<svg class="gkv-seal" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="58" fill="currentColor" fill-opacity=".04" stroke="#b89148" stroke-width="1"/>'+beads+'<circle cx="60" cy="60" r="50" fill="currentColor" fill-opacity=".04" stroke="#f5d58f" stroke-opacity=".55"/><circle cx="60" cy="60" r="44" fill="none" stroke="currentColor" stroke-opacity=".3"/><path d="m60 5 2 6 6 2-6 2-2 6-2-6-6-2 6-2Z" fill="#e3b55a"/><g stroke="#e3b55a" stroke-opacity=".6" stroke-width=".8" fill="none"><path d="M28 80q10 17 26 18m38-18q-10 17-26 18M30 82l-6-2m9 7-8 0m13 5-9 2m15 2-7 4m53-18 6-2m-9 7 8 0m-13 5 9 2m-15 2 7 4"/></g></svg>';}
function auditRadar(scores,dims,selected,known){
 var id='gkv-audit-'+(++artSeq),cx=286,cy=214,R=112;function value(k){var raw=known&&known[k]===false?0:Number(scores[k]);return isFinite(raw)?Math.max(0,Math.min(100,raw)):0;}
 function point(i,v){var a=-Math.PI/2+i*Math.PI*2/5;return[cx+Math.cos(a)*R*v/100,cy+Math.sin(a)*R*v/100];}
 function xy(p){return p.map(function(v){return v.toFixed(2);}).join(',');}
 function polygon(v){return dims.map(function(_,i){return xy(point(i,v));}).join(' ');}
 var badgePos=[[286,36],[489,172],[426,374],[146,374],[83,172]],bw=146,bh=56,barW=112;
 var bands='',grid='',rays='',ticks='',diamonds='',facets='',axes='',activeBeam='',scaleMarks='';
 [100,80,60,40,20].forEach(function(level,idx){
  bands+='<polygon points="'+polygon(level)+'" class="au-band '+(idx%2?'au-band-b':'au-band-a')+'"/>';
  grid+='<polygon points="'+polygon(level)+'" class="au-grid'+(level===100?' au-grid-outer':'')+'"/>';
 });
 [40,70,100].forEach(function(lv){
  var pt=point(0,lv);
  scaleMarks+='<text x="'+(pt[0]+6).toFixed(1)+'" y="'+(pt[1]+4).toFixed(1)+'" class="au-scale">'+lv+'</text>';
 });
 for(var i=0;i<60;i++){
  var a=(i*6-90)*Math.PI/180,major=i%5===0,r1=major?125:129,r2=134;
  ticks+='<path d="M'+(cx+Math.cos(a)*r1).toFixed(2)+' '+(cy+Math.sin(a)*r1).toFixed(2)+'L'+(cx+Math.cos(a)*r2).toFixed(2)+' '+(cy+Math.sin(a)*r2).toFixed(2)+'" opacity="'+(major?'.75':'.24')+'"/>';
 }
 dims.forEach(function(d,i){
  var v=value(d[0]),available=!known||known[d[0]]!==false,shown=available?Math.round(v):'–',p=point(i,v),edge=point(i,100),outer=point(i,112),next=point((i+1)%5,value(dims[(i+1)%5][0])),on=d[0]===selected;
  rays+='<path d="M'+cx+' '+cy+'L'+xy(edge)+'" class="au-ray"/>';
  var dAngle=-Math.PI/2+i*Math.PI*2/5,dx=cx+Math.cos(dAngle)*140,dy=cy+Math.sin(dAngle)*140;
  diamonds+='<path d="M'+dx.toFixed(1)+' '+(dy-4).toFixed(1)+'L'+(dx+3.5).toFixed(1)+' '+dy.toFixed(1)+'L'+dx.toFixed(1)+' '+(dy+4).toFixed(1)+'L'+(dx-3.5).toFixed(1)+' '+dy.toFixed(1)+'Z" class="au-diamond'+(on?' on':'')+'"/>';
  facets+='<path d="M'+cx+' '+cy+'L'+xy(p)+'L'+xy(next)+'Z" fill="url(#'+id+'-facet'+(i%2?'B':'A')+')" class="au-facet"/>';
  if(on)activeBeam='<line x1="'+cx+'" y1="'+cy+'" x2="'+p[0].toFixed(2)+'" y2="'+p[1].toFixed(2)+'" class="au-beam"/>';
  var bp=badgePos[i]||[cx,cy],bx=bp[0],by=bp[1],rx=(bx-bw/2).toFixed(1),ry=(by-bh/2).toFixed(1);
  var tone=!available?'muted':v>=70?'good':v>=45?'warn':'bad';
  var fillW=available?Math.max(4,barW*v/100):0;
  var lx1=outer[0].toFixed(1),ly1=outer[1].toFixed(1);
  var lx2=(i===0?bx:i===1?bx-bw/2:i===4?bx+bw/2:i===2?bx-bw/2+18:bx+bw/2-18).toFixed(1);
  var ly2=(i===0?by+bh/2:i===1||i===4?by:by-bh/2).toFixed(1);
  axes+='<g class="rax'+(on?' on':'')+'" data-aud="'+d[0]+'" tabindex="0" role="button" aria-label="'+escapeText(d[1]+' '+(available?Math.round(v)+' / 100':(root.GK_LANG==='en'?'Data missing':'Angaben fehlen')))+'" aria-pressed="'+on+'">'+
   '<line x1="'+lx1+'" y1="'+ly1+'" x2="'+lx2+'" y2="'+ly2+'" class="au-leader"/>'+
   '<rect x="'+rx+'" y="'+ry+'" width="'+bw+'" height="'+bh+'" rx="14" class="rhit"/>'+
   '<text x="'+bx.toFixed(1)+'" y="'+(by-10).toFixed(1)+'" text-anchor="middle" class="au-axis-label">'+escapeText(d[1])+'</text>'+
   '<text x="'+bx.toFixed(1)+'" y="'+(by+11).toFixed(1)+'" text-anchor="middle" class="rv">'+shown+'<tspan class="au-outof"> / 100</tspan></text>'+
   '<rect x="'+(bx-barW/2).toFixed(1)+'" y="'+(by+18).toFixed(1)+'" width="'+barW+'" height="4" rx="2" class="au-pill-track"/>'+
   (available?'<rect x="'+(bx-barW/2).toFixed(1)+'" y="'+(by+18).toFixed(1)+'" width="'+fillW.toFixed(1)+'" height="4" rx="2" class="au-pill-fill '+tone+'"/>':'')+
   (on?'<circle cx="'+p[0].toFixed(2)+'" cy="'+p[1].toFixed(2)+'" r="12" class="au-node-halo"/>':'')+
   '<circle cx="'+p[0].toFixed(2)+'" cy="'+p[1].toFixed(2)+'" r="'+(on?6.5:4.5)+'" class="au-node '+tone+'"/>'+
   (on?'<circle cx="'+p[0].toFixed(2)+'" cy="'+p[1].toFixed(2)+'" r="2.2" class="au-node-core"/>':'')+
   '</g>';
 });
 var pts=dims.map(function(d,i){return xy(point(i,value(d[0])));}).join(' ');
 var refLabel=root.GK_LANG==='en'?'Reference line: 70 / 100':'Orientierungslinie: 70 / 100';
 return '<svg class="auradar au-radar-pro" viewBox="0 0 572 456" role="group" aria-label="'+escapeText(root.GK_LANG==='en'?'Your behaviour profile':'Dein Verhaltensprofil')+'">'+
  '<defs>'+
   '<radialGradient id="'+id+'-halo" cx="50%" cy="47%" r="52%"><stop stop-color="#e3b55a" stop-opacity=".15"/><stop offset=".55" stop-color="#35d2bc" stop-opacity=".08"/><stop offset="1" stop-color="#35d2bc" stop-opacity="0"/></radialGradient>'+
   '<linearGradient id="'+id+'-facetA" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f6d88b" stop-opacity=".36"/><stop offset=".55" stop-color="#43c9b3" stop-opacity=".30"/><stop offset="1" stop-color="#196b75" stop-opacity=".14"/></linearGradient>'+
   '<linearGradient id="'+id+'-facetB" x1="1" y1="0" x2="0" y2="1"><stop stop-color="#43c9b3" stop-opacity=".34"/><stop offset=".6" stop-color="#22868c" stop-opacity=".20"/><stop offset="1" stop-color="#e3b55a" stop-opacity=".18"/></linearGradient>'+
   '<linearGradient id="'+id+'-stroke" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f8e1a0"/><stop offset=".5" stop-color="#58dfc7"/><stop offset="1" stop-color="#e3b55a"/></linearGradient>'+
   '<linearGradient id="'+id+'-edge" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f8e6b1"/><stop offset=".5" stop-color="#d8a84a"/><stop offset="1" stop-color="#8b6220"/></linearGradient>'+
   '<filter id="'+id+'-glow" x="-25%" y="-25%" width="150%" height="150%"><feGaussianBlur stdDeviation="3.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>'+
  '</defs>'+
  '<circle cx="'+cx+'" cy="'+cy+'" r="168" fill="url(#'+id+'-halo)"/>'+
  '<circle cx="'+cx+'" cy="'+cy+'" r="140" class="au-bezel-outer"/>'+
  '<circle cx="'+cx+'" cy="'+cy+'" r="122" class="au-bezel-inner"/>'+
  '<g stroke="url(#'+id+'-edge)" stroke-width="1.35" stroke-linecap="round">'+ticks+'</g>'+
  diamonds+bands+grid+rays+
  '<polygon points="'+polygon(70)+'" class="au-target"/>'+
  facets+
  '<polygon points="'+pts+'" class="au-outline" stroke="url(#'+id+'-stroke)" filter="url(#'+id+'-glow)"/>'+
  activeBeam+
  '<circle cx="'+cx+'" cy="'+cy+'" r="4.5" class="au-center-dot"/>'+
  '<path d="M'+(cx-8)+' '+cy+'h16M'+cx+' '+(cy-8)+'v16" class="au-center-cross"/>'+
  scaleMarks+axes+
  '<g class="au-legend-pill"><rect x="176" y="420" width="220" height="28" rx="14" class="au-legend-bg"/><path d="M196 434h22" class="au-target"/><text x="226" y="438" class="au-legend">'+refLabel+'</text></g>'+
  '</svg>';
}
function auditShield(score){var id='gkv-shield-'+(++artSeq);return '<svg class="au-shield" viewBox="0 0 260 292" data-gk-info="'+escapeText((root.GK_LANG==='en'?'Behaviour score: ':'Verhaltens-Wert: ')+Math.round(score)+(root.GK_LANG==='en'?' /100. Rounded average of the five attribute scores. A model, not a scientific test.':' /100. Gerundeter Durchschnitt der fünf Attributwerte. Ein Modell, kein wissenschaftlicher Test.'))+'"><defs><linearGradient id="'+id+'-metal" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff0c2"/><stop offset=".25" stop-color="#bd8f37"/><stop offset=".48" stop-color="#fae0a0"/><stop offset=".7" stop-color="#896028"/><stop offset="1" stop-color="#e4b760"/></linearGradient><linearGradient id="'+id+'-in" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#263c60"/><stop offset=".55" stop-color="#0c1c35"/><stop offset="1" stop-color="#194447"/></linearGradient><clipPath id="'+id+'-cut"><path d="M130 17 234 48v126q-10 57-104 99Q36 231 26 174V48Z"/></clipPath></defs><path d="M130 6 246 40v136q-13 66-116 110Q27 242 14 176V40Z" fill="url(#'+id+'-metal)"/><path d="M130 17 234 48v126q-10 57-104 99Q36 231 26 174V48Z" fill="url(#'+id+'-in)" stroke="#efd293" stroke-opacity=".6"/><g clip-path="url(#'+id+'-cut)" fill="none" stroke="#81e4d3" stroke-opacity=".08">'+[0,1,2,3,4,5,6,7].map(function(i){return '<path d="M0 '+(80+i*24)+'l260 -120"/>';}).join('')+'</g><path d="M130 31 221 58v114q-11 47-91 86-80-39-91-86V58Z" fill="none" stroke="#e5be70" stroke-opacity=".34"/><path d="m130 49 5 12 13 2-10 9 3 13-11-7-11 7 3-13-10-9 13-2Z" fill="url(#'+id+'-metal)"/><text x="130" y="172" text-anchor="middle" fill="#f6dfaa" font-family="Figtree,sans-serif" font-weight="800" font-size="80" letter-spacing="-5">'+Math.round(score)+'</text><text x="130" y="199" text-anchor="middle" fill="#b4c7dc" font-family="Figtree,sans-serif" font-size="14">/ 100</text><path d="M91 224h78m-69 5h60" stroke="#e5be70" opacity=".7"/></svg>';}

root.GKVisuals=Object.freeze({icon:icon,symbols:Object.keys(P),scan:scan,gauge:gauge,fortress:fortress,dial:dial,historyPlot:historyPlot,tree:moneyTree,seal:seal,auditRadar:auditRadar,auditShield:auditShield});if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
try{var __s=document.createElement('script');__s.src='/account-chip.js?v20261205a';__s.defer=true;document.head.appendChild(__s);}catch(e){}
})(window);
