/* Interaktive Weltkugel mit echten Natural-Earth-Landformen; vollständig lokal. */
(function(){'use strict';
function init(){
  var svg=document.querySelector('[data-home-globe]');
  if(!svg||!window.d3||!d3.geoOrthographic)return;
  var en=(window.GK_LANG||document.documentElement.lang)==='en',cities=[
    {id:'lisbon',tz:"Europe/Lisbon",code:'PT',flag:'🇵🇹',city:en?'Lisbon':'Lissabon',country:'Portugal',currency:'EUR',capital:1,coord:[-9.1393,38.7223]},
    {id:'bangkok',tz:"Asia/Bangkok",code:'TH',flag:'🇹🇭',city:'Bangkok',country:'Thailand',currency:'THB',capital:1,coord:[100.5018,13.7563]},
    {id:'berlin',tz:"Europe/Berlin",code:'DE',flag:'🇩🇪',city:'Berlin',country:en?'Germany':'Deutschland',currency:'EUR',capital:1,coord:[13.405,52.52]},
    {id:'brussels',tz:"Europe/Brussels",code:'BE',flag:'🇧🇪',city:en?'Brussels':'Brüssel',country:en?'Belgium':'Belgien',currency:'EUR',capital:1,coord:[4.3517,50.8503]},
    {id:'ankara',tz:"Europe/Istanbul",code:'TR',flag:'🇹🇷',city:'Ankara',country:en?'Türkiye':'Türkei',currency:'TRY',capital:1,coord:[32.8597,39.9334]},
    {id:'london',tz:"Europe/London",code:'GB',flag:'🇬🇧',city:'London',country:en?'United Kingdom':'Vereinigtes Königreich',currency:'GBP',capital:1,coord:[-0.1276,51.5072]},
    {id:'paris',tz:"Europe/Paris",code:'FR',flag:'🇫🇷',city:'Paris',country:en?'France':'Frankreich',currency:'EUR',capital:1,coord:[2.3522,48.8566]},
    {id:'tokyo',tz:"Asia/Tokyo",code:'JP',flag:'🇯🇵',city:en?'Tokyo':'Tokio',country:'Japan',currency:'JPY',capital:1,coord:[139.6917,35.6895]},
    {id:'singapore',tz:"Asia/Singapore",code:'SG',flag:'🇸🇬',city:en?'Singapore':'Singapur',country:en?'Singapore':'Singapur',currency:'SGD',capital:1,coord:[103.8198,1.3521]},
    {id:'washington',tz:"America/New_York",code:'US',flag:'🇺🇸',city:'Washington, D.C.',country:en?'United States':'USA',currency:'USD',capital:1,coord:[-77.0369,38.9072]},
    {id:'new-york',tz:"America/New_York",code:'US',flag:'🇺🇸',city:'New York',country:en?'United States':'USA',currency:'USD',coord:[-74.006,40.7128]},
    {id:'istanbul',tz:"Europe/Istanbul",code:'TR',flag:'🇹🇷',city:'Istanbul',country:en?'Türkiye':'Türkei',currency:'TRY',coord:[28.9784,41.0082]},
    {id:'frankfurt',tz:"Europe/Berlin",code:'DE',flag:'🇩🇪',city:'Frankfurt',country:en?'Germany':'Deutschland',currency:'EUR',coord:[8.6821,50.1109]},
    {id:'antwerp',tz:"Europe/Brussels",code:'BE',flag:'🇧🇪',city:en?'Antwerp':'Antwerpen',country:en?'Belgium':'Belgien',currency:'EUR',coord:[4.4025,51.2194]},
    {id:'hong-kong',tz:"Asia/Hong_Kong",code:'HK',flag:'🇭🇰',city:'Hong Kong',country:en?'Hong Kong':'Hongkong',currency:'HKD',coord:[114.1694,22.3193]},
    {id:'dubai',tz:"Asia/Dubai",code:'AE',flag:'🇦🇪',city:'Dubai',country:en?'United Arab Emirates':'Vereinigte Arabische Emirate',currency:'AED',coord:[55.2708,25.2048]},
    {id:'johannesburg',tz:"Africa/Johannesburg",code:'ZA',flag:'🇿🇦',city:'Johannesburg',country:en?'South Africa':'Südafrika',currency:'ZAR',coord:[28.0473,-26.2041]},
    {id:'beijing',tz:"Asia/Shanghai",code:'CN',flag:'🇨🇳',city:en?'Beijing':'Peking',country:'China',currency:'CNY',capital:1,coord:[116.4074,39.9042]},
    {id:'nairobi',tz:"Africa/Nairobi",code:'KE',flag:'🇰🇪',city:'Nairobi',country:en?'Kenya':'Kenia',currency:'KES',capital:1,coord:[36.8219,-1.2921]},
    {id:'lagos',tz:"Africa/Lagos",code:'NG',flag:'🇳🇬',city:'Lagos',country:'Nigeria',currency:'NGN',coord:[3.3792,6.5244]},
    {id:'moscow',tz:"Europe/Moscow",code:'RU',flag:'🇷🇺',city:en?'Moscow':'Moskau',country:en?'Russia':'Russland',currency:'RUB',capital:1,coord:[37.6173,55.7558]},
    {id:'astana',tz:"Asia/Almaty",code:'KZ',flag:'🇰🇿',city:'Astana',country:en?'Kazakhstan':'Kasachstan',currency:'KZT',capital:1,coord:[71.4304,51.1694]},
    {id:'tbilisi',tz:"Asia/Tbilisi",code:'GE',flag:'🇬🇪',city:en?'Tbilisi':'Tiflis',country:en?'Georgia':'Georgien',currency:'GEL',capital:1,coord:[44.793,41.7151]},
    {id:'sydney',tz:"Australia/Sydney",code:'AU',flag:'🇦🇺',city:'Sydney',country:en?'Australia':'Australien',currency:'AUD',coord:[151.2093,-33.8688]},
    {id:'los-angeles',tz:"America/Los_Angeles",code:'US',flag:'🇺🇸',city:'Los Angeles',country:en?'United States':'USA',currency:'USD',coord:[-118.2437,34.0522]},
    {id:'zurich',tz:"Europe/Zurich",code:'CH',flag:'🇨🇭',city:en?'Zurich':'Zürich',country:en?'Switzerland':'Schweiz',currency:'CHF',coord:[8.5417,47.3769]},
    {id:'geneva',tz:"Europe/Zurich",code:'CH',flag:'🇨🇭',city:en?'Geneva':'Genf',country:en?'Switzerland':'Schweiz',currency:'CHF',coord:[6.1432,46.2044]},
    {id:'amsterdam',tz:"Europe/Amsterdam",code:'NL',flag:'🇳🇱',city:'Amsterdam',country:en?'Netherlands':'Niederlande',currency:'EUR',capital:1,coord:[4.9041,52.3676]},
    {id:'luxembourg',tz:"Europe/Luxembourg",code:'LU',flag:'🇱🇺',city:en?'Luxembourg':'Luxemburg',country:en?'Luxembourg':'Luxemburg',currency:'EUR',capital:1,coord:[6.1319,49.6116]},
    {id:'toronto',tz:"America/Toronto",code:'CA',flag:'🇨🇦',city:'Toronto',country:en?'Canada':'Kanada',currency:'CAD',coord:[-79.3832,43.6532]},
    {id:'chicago',tz:"America/Chicago",code:'US',flag:'🇺🇸',city:'Chicago',country:en?'United States':'USA',currency:'USD',coord:[-87.6298,41.8781]},
    {id:'san-francisco',tz:"America/Los_Angeles",code:'US',flag:'🇺🇸',city:'San Francisco',country:en?'United States':'USA',currency:'USD',coord:[-122.4194,37.7749]},
    {id:'shanghai',tz:"Asia/Shanghai",code:'CN',flag:'🇨🇳',city:'Shanghai',country:'China',currency:'CNY',coord:[121.4737,31.2304]},
    {id:'seoul',tz:"Asia/Seoul",code:'KR',flag:'🇰🇷',city:'Seoul',country:en?'South Korea':'Südkorea',currency:'KRW',capital:1,coord:[126.978,37.5665]},
    {id:'mumbai',tz:"Asia/Kolkata",code:'IN',flag:'🇮🇳',city:'Mumbai',country:en?'India':'Indien',currency:'INR',coord:[72.8777,19.076]},
    {id:'riyadh',tz:"Asia/Riyadh",code:'SA',flag:'🇸🇦',city:en?'Riyadh':'Riad',country:en?'Saudi Arabia':'Saudi-Arabien',currency:'SAR',capital:1,coord:[46.6753,24.7136]},
    {id:'abu-dhabi',tz:"Asia/Dubai",code:'AE',flag:'🇦🇪',city:'Abu Dhabi',country:en?'United Arab Emirates':'Vereinigte Arabische Emirate',currency:'AED',capital:1,coord:[54.3773,24.4539]},
    {id:'sao-paulo',tz:"America/Sao_Paulo",code:'BR',flag:'🇧🇷',city:'São Paulo',country:en?'Brazil':'Brasilien',currency:'BRL',coord:[-46.6333,-23.5505]},
    {id:'mexico-city',tz:"America/Mexico_City",code:'MX',flag:'🇲🇽',city:en?'Mexico City':'Mexiko-Stadt',country:en?'Mexico':'Mexiko',currency:'MXN',capital:1,coord:[-99.1332,19.4326]},
    {id:"canberra",code:"AU",flag:"🇦🇺",city:en?"Canberra":"Canberra",country:en?"Australia":"Australien",currency:"AUD",capital:1,coord:[149.13,-35.28],tz:"Australia/Sydney"},
    {id:"wellington",code:"NZ",flag:"🇳🇿",city:en?"Wellington":"Wellington",country:en?"New Zealand":"Neuseeland",currency:"NZD",capital:1,coord:[174.78,-41.29],tz:"Pacific/Auckland"},
    {id:"buenos-aires",code:"AR",flag:"🇦🇷",city:en?"Buenos Aires":"Buenos Aires",country:en?"Argentina":"Argentinien",currency:"ARS",capital:1,coord:[-58.38,-34.6],tz:"America/Argentina/Buenos_Aires"},
    {id:"rome",code:"IT",flag:"🇮🇹",city:en?"Rome":"Rom",country:en?"Italy":"Italien",currency:"EUR",capital:1,coord:[12.5,41.9],tz:"Europe/Rome"},
    {id:"kyiv",code:"UA",flag:"🇺🇦",city:en?"Kyiv":"Kyjiw",country:en?"Ukraine":"Ukraine",currency:"UAH",capital:1,coord:[30.52,50.45],tz:"Europe/Kyiv"},
    {id:"warsaw",code:"PL",flag:"🇵🇱",city:en?"Warsaw":"Warschau",country:en?"Poland":"Polen",currency:"PLN",capital:1,coord:[21.01,52.23],tz:"Europe/Warsaw"},
    {id:"kuala-lumpur",code:"MY",flag:"🇲🇾",city:en?"Kuala Lumpur":"Kuala Lumpur",country:en?"Malaysia":"Malaysia",currency:"MYR",capital:1,coord:[101.69,3.14],tz:"Asia/Kuala_Lumpur"},
    {id:"cape-town",code:"ZA",flag:"🇿🇦",city:en?"Cape Town":"Kapstadt",country:en?"South Africa":"Südafrika",currency:"ZAR",capital:1,coord:[18.42,-33.92],tz:"Africa/Johannesburg"},
    {id:"cairo",code:"EG",flag:"🇪🇬",city:en?"Cairo":"Kairo",country:en?"Egypt":"Ägypten",currency:"EGP",capital:1,coord:[31.24,30.04],tz:"Africa/Cairo"},
    {id:"casablanca",code:"MA",flag:"🇲🇦",city:en?"Casablanca":"Casablanca",country:en?"Morocco":"Marokko",currency:"MAD",capital:0,coord:[-7.59,33.57],tz:"Africa/Casablanca"},
    {id:"dakar",code:"SN",flag:"🇸🇳",city:en?"Dakar":"Dakar",country:en?"Senegal":"Senegal",currency:"XOF",capital:1,coord:[-17.45,14.69],tz:"Africa/Dakar"},
    {id:"accra",code:"GH",flag:"🇬🇭",city:en?"Accra":"Accra",country:en?"Ghana":"Ghana",currency:"GHS",capital:1,coord:[-0.19,5.6],tz:"Africa/Accra"},
    {id:"addis-ababa",code:"ET",flag:"🇪🇹",city:en?"Addis Ababa":"Addis Abeba",country:en?"Ethiopia":"Äthiopien",currency:"ETB",capital:1,coord:[38.76,9.03],tz:"Africa/Addis_Ababa"},
    {id:"kigali",code:"RW",flag:"🇷🇼",city:en?"Kigali":"Kigali",country:en?"Rwanda":"Ruanda",currency:"RWF",capital:1,coord:[30.06,-1.95],tz:"Africa/Kigali"},
    {id:"bogota",code:"CO",flag:"🇨🇴",city:en?"Bogotá":"Bogotá",country:en?"Colombia":"Kolumbien",currency:"COP",capital:1,coord:[-74.07,4.71],tz:"America/Bogota"},
    {id:"lima",code:"PE",flag:"🇵🇪",city:en?"Lima":"Lima",country:en?"Peru":"Peru",currency:"PEN",capital:1,coord:[-77.04,-12.05],tz:"America/Lima"},
    {id:"santiago",code:"CL",flag:"🇨🇱",city:en?"Santiago":"Santiago",country:en?"Chile":"Chile",currency:"CLP",capital:1,coord:[-70.67,-33.45],tz:"America/Santiago"},
    {id:"montevideo",code:"UY",flag:"🇺🇾",city:en?"Montevideo":"Montevideo",country:en?"Uruguay":"Uruguay",currency:"UYU",capital:1,coord:[-56.16,-34.9],tz:"America/Montevideo"},
    {id:"quito",code:"EC",flag:"🇪🇨",city:en?"Quito":"Quito",country:en?"Ecuador":"Ecuador",currency:"USD",capital:1,coord:[-78.47,-0.18],tz:"America/Guayaquil"},
    {id:"almaty",code:"KZ",flag:"🇰🇿",city:en?"Almaty":"Almaty",country:en?"Kazakhstan":"Kasachstan",currency:"KZT",capital:0,coord:[76.89,43.24],tz:"Asia/Almaty"},
    {id:"tashkent",code:"UZ",flag:"🇺🇿",city:en?"Tashkent":"Taschkent",country:en?"Uzbekistan":"Usbekistan",currency:"UZS",capital:1,coord:[69.24,41.31],tz:"Asia/Tashkent"},
    {id:"bishkek",code:"KG",flag:"🇰🇬",city:en?"Bishkek":"Bischkek",country:en?"Kyrgyzstan":"Kirgisistan",currency:"KGS",capital:1,coord:[74.57,42.87],tz:"Asia/Bishkek"},
    {id:"dushanbe",code:"TJ",flag:"🇹🇯",city:en?"Dushanbe":"Duschanbe",country:en?"Tajikistan":"Tadschikistan",currency:"TJS",capital:1,coord:[68.79,38.56],tz:"Asia/Dushanbe"},
    {id:"ashgabat",code:"TM",flag:"🇹🇲",city:en?"Ashgabat":"Aschgabat",country:en?"Turkmenistan":"Turkmenistan",currency:"TMT",capital:1,coord:[58.38,37.96],tz:"Asia/Ashgabat"}
  ],lon=10,lat=20,zoom=158,selected={id:''},land=null,drag=null,frame=0;
  var projection=d3.geoOrthographic().translate([300,199]).scale(158).clipAngle(90),path=d3.geoPath(projection),grid=d3.geoGraticule10(),landNode=svg.querySelector('[data-globe-land]'),gridNode=svg.querySelector('[data-globe-grid]'),routes=svg.querySelector('[data-globe-route]'),pins=svg.querySelector('[data-globe-pins]'),tabs=document.querySelector('[data-globe-tabs]');
  var zoomBox=document.createElement('div');zoomBox.className='globe-zoom';zoomBox.setAttribute('role','group');zoomBox.setAttribute('aria-label',en?'Zoom globe':'Weltkugel zoomen');zoomBox.innerHTML='<button type="button" data-globe-zoom="in" aria-label="'+(en?'Zoom in':'Vergrößern')+'">+</button><button type="button" data-globe-zoom="out" aria-label="'+(en?'Zoom out':'Verkleinern')+'" disabled>−</button><button type="button" data-globe-zoom="reset" aria-label="'+(en?'Show whole globe':'Gesamtansicht')+'">↺</button>';svg.parentNode.insertBefore(zoomBox,svg);
  if(en){var help=document.querySelector('.globe-help'),readLabels=document.querySelectorAll('[data-globe-readout] small');if(help)help.textContent='Drag the globe or choose a city marker.';if(tabs)tabs.setAttribute('aria-label','Choose a city');['City','Country','Currency'].forEach(function(t,i){if(readLabels[i])readLabels[i].textContent=t;});}

  var earth=window.GKEarthSurface, drawSurface=earth&&earth.create(svg,draw), clocks=new Map();
  function format(c, kind) {
    var key=c.tz+'/'+kind;
    if(!clocks.has(key)){
      var options=kind==='clock'?{hour:'2-digit',minute:'2-digit',hourCycle:'h23'}:{weekday:'short',day:'numeric',month:'short',year:'numeric',timeZoneName:'short'};
      clocks.set(key,new Intl.DateTimeFormat(en?'en-GB':'de-DE',Object.assign(options,{timeZone:c.tz})));
    }
    return clocks.get(key);
  }
  var detail=document.querySelector('[data-globe-details]'), homeLink=document.querySelector('[data-globe-more]');
  function updateTimes(){
    var now=new Date();
    document.querySelectorAll('[data-city-clock]').forEach(function(n){
      var city=cities.find(function(c){return c.id===n.dataset.cityClock;});
      if(city)n.textContent=format(city,'clock').format(now);
    });
    if(!detail||!selected.tz)return;
    detail.querySelector('[data-geo-clock]').textContent=format(selected,'clock').format(now);
    detail.querySelector('[data-geo-date]').textContent=format(selected,'detail').format(now);
    detail.querySelector('[data-geo-zone]').textContent=selected.tz;
    if(earth){
      var angle=earth.sunAltitude(now,selected.coord[0],selected.coord[1]);
      var state=angle>0?(en?'Daylight':'Tag'):angle>-6?(en?'Twilight':'Dämmerung'):(en?'Night':'Nacht');
      detail.querySelector('[data-geo-sun]').textContent=state+' · '+Math.round(angle)+'°';
      detail.querySelector('[data-geo-moon]').textContent='≈ '+Math.round(earth.moonIllumination(now))+' %';
    }
  }
  if(en)document.querySelectorAll('[data-earth-en]').forEach(function(n){n.textContent=n.dataset.earthEn;});
  if(en&&document.body.classList.contains('globe-full')){
    document.title='The Earth in real time · Money Compass Pro';
    var langLink=document.querySelector('[data-earth-language]');
    if(langLink){langLink.href='/globus/?lang=de';langLink.hreflang='de';langLink.textContent='Deutsch';}
    var homeAnchor=document.querySelector('[data-earth-home]');
    if(homeAnchor)homeAnchor.href='/?lang=en';
    document.querySelectorAll('[data-en-href]').forEach(function(a){a.href=a.getAttribute('data-en-href');});
  }
  if(homeLink){
    homeLink.href='/globus/?lang='+(en?'en':'de');
    homeLink.textContent=en?'Open full-screen globe':'Globus im Vollbild öffnen';
  }

  function cityButton(c){
    var b=document.createElement('button');
    b.type='button';
    b.dataset.globeCity=c.id;
    b.dataset.globeCountry=c.code;
    b.setAttribute('aria-pressed',String(c.id===selected.id));
    b.innerHTML='<span class="globe-flag" aria-hidden="true">'+c.flag+'</span>'+
      '<span class="globe-citywrap"><span class="globe-cityname">'+c.city+'</span>'+
      '<span class="globe-countrysub">'+c.country+'</span>'+
      (c.capital?'<small>'+(en?'Capital':'Hauptstadt')+'</small>':'')+
      '</span><span class="globe-curpill">'+c.currency+'</span>';
    var time=document.createElement('time');
    time.className='globe-clock';
    time.dataset.cityClock=c.id;
    b.appendChild(time);
    return b;
  }
  function normalizeCityQuery(value){
    return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ß/g,'ss').replace(/[^a-z0-9]+/g,' ').trim();
  }
  function buildTabs(){
    if(!tabs)return;
    tabs.replaceChildren();
    var entries=cities.map(function(c){
      var b=cityButton(c);
      tabs.appendChild(b);
      return {id:c.id,button:b,text:normalizeCityQuery([c.city,c.country,c.currency,c.id].join(' '))};
    });
    tabs.addEventListener('click',function(e){var b=e.target.closest('[data-globe-city]');if(b)choose(b.dataset.globeCity);});
    var search=document.getElementById('earth-city-search'),status=document.querySelector('[data-earth-search-status]');
    if(!search||!status)return;
    if(en)search.placeholder='e.g. Kuala Lumpur';
    var visible=entries;
    function filter(){
      var query=normalizeCityQuery(search.value),terms=query?query.split(' '):[];
      visible=entries.filter(function(entry){
        var match=terms.every(function(term){return entry.text.includes(term);});
        entry.button.hidden=!match;
        return match;
      });
      tabs.scrollTop=0;
      status.textContent=!query?'':!visible.length?(en?'No matching cities.':'Keine passenden Städte.'):(en?visible.length+(visible.length===1?' city found':' cities found'):visible.length+(visible.length===1?' Stadt gefunden':' Städte gefunden'));
    }
    search.addEventListener('input',filter);
    search.addEventListener('keydown',function(e){
      if(e.isComposing)return;
      if(e.key==='Enter'&&visible.length){
        e.preventDefault();choose(visible[0].id);visible[0].button.focus();
      }else if(e.key==='Escape'&&search.value){
        e.preventDefault();search.value='';filter();
      }
    });
    filter();
  }
  function draw(){
    if(drawSurface)drawSurface(lon,lat,zoom);
    projection.rotate([-lon,-lat]).scale(zoom);
    svg.dataset.rotation=lon.toFixed(1)+','+lat.toFixed(1);
    svg.dataset.zoom=Math.round(zoom);
    if(land)landNode.setAttribute('d',path(land)||'');
    gridNode.setAttribute('d',path(grid)||'');
    routes.setAttribute('d',path({type:'LineString',coordinates:cities.filter(function(c){return c.capital;}).map(function(c){return c.coord;})})||'');
    pins.replaceChildren();
    var realistic=svg.parentElement.classList.contains('earth-ready'),visibleAngle=realistic?Math.PI/2-0.04:Math.asin(Math.min(1,154/zoom));
    var now=new Date(),ordered=cities.slice().sort(function(a,b){return (a.id===selected.id)-(b.id===selected.id);});
    ordered.forEach(function(c){
      if(d3.geoDistance([lon,lat],c.coord)>=visibleAngle)return;
      var xy=projection(c.coord);
      if(xy[0]<8||xy[0]>592||xy[1]<8||xy[1]>392)return;
      var g=document.createElementNS('http://www.w3.org/2000/svg','g'),on=c.id===selected.id,title=document.createElementNS('http://www.w3.org/2000/svg','title');
      g.classList.add('globe-pin');if(on)g.classList.add('is-selected');
      g.dataset.globePin=c.id;g.setAttribute('role','button');g.setAttribute('tabindex','0');
      g.setAttribute('aria-label',c.city+', '+c.country+', '+c.currency);
      g.setAttribute('transform','translate('+xy[0].toFixed(2)+','+xy[1].toFixed(2)+')');
      title.textContent=c.city+', '+c.country+' ('+c.currency+')';
      g.appendChild(title);
      if(on){
        var halo=document.createElementNS('http://www.w3.org/2000/svg','circle');
        halo.setAttribute('r','14');halo.setAttribute('fill','#e3b55a');halo.setAttribute('opacity','.22');g.appendChild(halo);
        var ring=document.createElementNS('http://www.w3.org/2000/svg','circle');
        ring.setAttribute('r','8.5');ring.setAttribute('fill','none');ring.setAttribute('stroke','#f8e2a4');ring.setAttribute('stroke-width','1.15');ring.setAttribute('opacity','.85');g.appendChild(ring);
        var dot=document.createElementNS('http://www.w3.org/2000/svg','circle');
        dot.setAttribute('r','4.2');dot.setAttribute('fill','#fae29c');dot.setAttribute('stroke','#0a1428');dot.setAttribute('stroke-width','1.6');g.appendChild(dot);
        var labelStr=c.countryOnly?c.country:c.city+' · '+format(c,'clock').format(now);
        var bw=Math.max(76,labelStr.length*6.7+18),flip=xy[0]>415,bx=flip?-(bw+12):12,by=-12;
        var pill=document.createElementNS('http://www.w3.org/2000/svg','rect');
        pill.setAttribute('x',bx.toFixed(1));pill.setAttribute('y',by);pill.setAttribute('width',bw.toFixed(1));pill.setAttribute('height','24');pill.setAttribute('rx','7');
        pill.setAttribute('fill','rgba(11,20,42,.92)');pill.setAttribute('stroke','rgba(227,181,90,.72)');pill.setAttribute('stroke-width','1');g.appendChild(pill);
        var text=document.createElementNS('http://www.w3.org/2000/svg','text');
        text.setAttribute('x',(bx+bw/2).toFixed(1));text.setAttribute('y','3.5');text.setAttribute('text-anchor','middle');
        text.setAttribute('fill','#f8ebd0');text.setAttribute('font-size','11.2');text.setAttribute('font-weight','600');text.setAttribute('font-family','Figtree,sans-serif');
        text.textContent=labelStr;g.appendChild(text);
      }else{
        var hit=document.createElementNS('http://www.w3.org/2000/svg','circle');
        hit.setAttribute('r','7');hit.setAttribute('fill','transparent');g.appendChild(hit);
        var dot2=document.createElementNS('http://www.w3.org/2000/svg','circle');
        dot2.setAttribute('r',c.capital?'2.6':'2.0');
        dot2.setAttribute('fill',c.capital?'#f2d58f':'#d8e2f5');
        dot2.setAttribute('stroke','#091326');dot2.setAttribute('stroke-width','1.05');
        dot2.setAttribute('opacity',zoom>240?'.92':(c.capital?'.82':'.58'));
        g.appendChild(dot2);
      }
      pins.appendChild(g);
    });
  }
  function setZoom(value){zoom=Math.max(158,Math.min(880,value));draw();document.querySelectorAll('[data-globe-zoom]').forEach(function(b){if(b.dataset.globeZoom==='in')b.disabled=zoom>=880;if(b.dataset.globeZoom==='out')b.disabled=zoom<=158;});}

  const status=document.querySelector('[data-globe-location]');
  const temperature=document.querySelector('[data-geo-temp]');
  const globe=svg.closest('.lp-globe')||document.body;
  const weather=new Map();
  let interacted=false,weatherVersion=0;
  for(const type of ['pointerdown','keydown']){
    globe.addEventListener(type,e=>{
      if(e.target.closest('[data-home-globe],[data-globe-city],[data-globe-zoom],.earth-city-search'))interacted=true;
    },true);
  }
  async function request(url,format){
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),4500);
    try{
      const response=await fetch(url,{signal:controller.signal,credentials:'omit'});
      if(!response.ok)throw Error('Globe data unavailable');
      return await response[format]();
    }finally{clearTimeout(timer);}
  }
  async function updateWeather(city){
    if(!temperature)return;
    const version=++weatherVersion;
    temperature.textContent='—';
    if(city.countryOnly)return;
    try{
      let entry=weather.get(city.id);
      if(!entry||Date.now()-entry.at>1800000){
        const [lon,lat]=city.coord;
        const url='https://api.met.no/weatherapi/locationforecast/2.0/compact?lat='+lat.toFixed(4)+'&lon='+lon.toFixed(4);
        entry={at:Date.now(),value:request(url,'json').then(data=>{
          const unit=data.properties?.meta?.units?.air_temperature;
          const degrees=data.properties?.timeseries?.[0]?.data?.instant?.details?.air_temperature;
          if(unit!=='celsius'||!Number.isFinite(degrees))throw Error('Invalid temperature');
          return degrees;
        })};
        weather.set(city.id,entry);
      }
      const value=await entry.value;
      if(version===weatherVersion)temperature.textContent=new Intl.NumberFormat(en?'en-GB':'de-DE',{maximumFractionDigits:1}).format(value)+' °C';
    }catch(error){if(version===weatherVersion)temperature.textContent=en?'Unavailable':'Nicht verfügbar';}
  }
  function validCountry(value){
    return typeof value==='string'&&/^[A-Z]{2}$/.test(value)&&!['XX','EU'].includes(value);
  }
  async function detectCountry(){
    try{
      const trace=await request('/cdn-cgi/trace','text');
      const match=trace.match(/^loc=([A-Z]{2})\r?$/m);
      if(match&&validCountry(match[1]))return match[1];
    }catch(error){}
    try{
      const result=await request('https://api.country.is/','json');
      if(validCountry(result.country))return result.country;
    }catch(error){}
    return '';
  }
  async function focusCountry(){
    const code=await detectCountry();
    if(interacted)return;
    if(!code){
      if(status)status.textContent=en?'Choose a city on the globe.':'Wähle eine Stadt auf dem Globus.';
      return;
    }
    const zone=Intl.DateTimeFormat().resolvedOptions().timeZone;
    const matches=cities.filter(city=>city.code===code);
    const city=matches.find(city=>city.tz===zone)||matches.find(city=>city.capital)||matches[0];
    if(city)choose(city.id);
    else{
      try{
        const centres=await request('/data/globe-country-centres.json','json');
        if(interacted)return;
        const coord=centres[code];
        if(!Array.isArray(coord)||coord.length!==2||!coord.every(Number.isFinite))throw Error('Unknown country');
        const country=new Intl.DisplayNames(en?'en':'de',{type:'region'}).of(code);
        cities.push({id:'ip-country',code,city:'—',country,currency:'—',tz:'',coord,countryOnly:true});
        choose('ip-country');
      }catch(error){
        if(status)status.textContent=en?'Choose a city on the globe.':'Wähle eine Stadt auf dem Globus.';
        return;
      }
    }
    if(status)status.textContent=en?'Country from IP · approximate':'Land anhand der IP · ungefähr';
  }

  function choose(id){var city=cities.find(function(c){return c.id===id;});if(!city)return;selected=city;document.querySelectorAll('[data-globe-city]').forEach(function(b){b.setAttribute('aria-pressed',String(b.dataset.globeCity===id));});var read=document.querySelector('[data-globe-readout]');read.querySelector('[data-globe-city]').textContent=city.city;read.querySelector('[data-globe-country-name]').textContent=city.country;read.querySelector('[data-globe-currency]').textContent=city.currency;if(status)status.textContent='';if(city.countryOnly&&detail)detail.querySelectorAll('[data-geo-clock],[data-geo-date],[data-geo-zone],[data-geo-sun],[data-geo-moon]').forEach(node=>{node.textContent='—';});updateTimes();updateWeather(city);var a=lon,b=lat,end=city.coord[0],targetLat=Math.max(-78,Math.min(78,city.coord[1])),delta=((end-a+540)%360)-180,start=performance.now();cancelAnimationFrame(frame);if(matchMedia('(prefers-reduced-motion:reduce)').matches){lon=end;lat=targetLat;draw();return;}function tick(now){var t=Math.min(1,(now-start)/650),ease=1-Math.pow(1-t,3);lon=a+delta*ease;lat=b+(targetLat-b)*ease;draw();if(t<1)frame=requestAnimationFrame(tick);}frame=requestAnimationFrame(tick);}
  pins.addEventListener('click',function(e){var p=e.target.closest('[data-globe-pin]');if(p)choose(p.dataset.globePin);});
  pins.addEventListener('keydown',function(e){var p=e.target.closest('[data-globe-pin]');if(p&&(e.key==='Enter'||e.key===' ')){e.preventDefault();choose(p.dataset.globePin);}});
  document.querySelectorAll('[data-globe-zoom]').forEach(function(b){b.addEventListener('click',function(){var action=b.dataset.globeZoom;if(action==='in')setZoom(zoom*1.35);else if(action==='out')setZoom(zoom/1.35);else setZoom(158);});});
  svg.addEventListener('keydown',function(e){if(e.key==='+'||e.key==='='||e.key==='-'||e.key==='0'){e.preventDefault();setZoom(e.key==='0'?158:e.key==='-'?zoom/1.35:zoom*1.35);return;}if(e.target.closest&&e.target.closest('[data-globe-pin]'))return;var dx=e.key==='ArrowRight'?12:e.key==='ArrowLeft'?-12:0,dy=e.key==='ArrowUp'?8:e.key==='ArrowDown'?-8:0;if(!dx&&!dy)return;e.preventDefault();cancelAnimationFrame(frame);lon+=dx;lat=Math.max(-78,Math.min(78,lat+dy));draw();});
  var points=new Map(), pinch=null;
  function distance(){var all=[...points.values()];return Math.hypot(all[0].x-all[1].x,all[0].y-all[1].y);}
  svg.addEventListener('wheel',function(e){
    // Do not capture ordinary page scrolling on the landing page unless the globe is focused.
    if(!document.body.classList.contains('globe-full')&&document.activeElement!==svg)return;
    e.preventDefault();setZoom(zoom*Math.exp(-Math.max(-110,Math.min(110,e.deltaY))*.004));
  },{passive:false});
  svg.addEventListener('pointerdown',function(e){
    if(e.button>0||e.target.closest&&e.target.closest('[data-globe-pin]'))return;
    e.preventDefault();cancelAnimationFrame(frame);points.set(e.pointerId,{x:e.clientX,y:e.clientY});
    svg.setPointerCapture(e.pointerId);svg.focus({preventScroll:true});
    if(points.size===2){pinch={d:Math.max(1,distance()),zoom:zoom};drag=null;return;}
    if(points.size===1)drag={id:e.pointerId,x:e.clientX,y:e.clientY,lon:lon,lat:lat};
  });
  svg.addEventListener('pointermove',function(e){
    if(!points.has(e.pointerId))return;
    points.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pinch&&points.size===2){setZoom(pinch.zoom*distance()/pinch.d);return;}
    if(!drag||drag.id!==e.pointerId)return;
    var scale=600/svg.getBoundingClientRect().width*158/zoom;
    lon=drag.lon-(e.clientX-drag.x)*scale*.3;lat=Math.max(-78,Math.min(78,drag.lat+(e.clientY-drag.y)*scale*.2));draw();
  });
  function stop(e){
    if(!points.delete(e.pointerId))return;
    if(points.size<2)pinch=null;
    drag=null;
    if(points.size===1){var first=points.entries().next().value;drag={id:first[0],x:first[1].x,y:first[1].y,lon:lon,lat:lat};}
  }
  svg.addEventListener('pointerup',stop);svg.addEventListener('pointercancel',stop);svg.addEventListener('lostpointercapture',stop);
  svg.setAttribute('aria-label',en?'Rotate the globe by dragging or using the arrow keys. Zoom and select a visible city marker.':'Weltkugel durch Ziehen oder mit Pfeiltasten drehen, zoomen und einen sichtbaren Stadtpunkt auswählen.');buildTabs();updateTimes();focusCountry();setInterval(function(){updateTimes();if(drawSurface)drawSurface(lon,lat,zoom);},15000);setZoom(158);fetch('/data/land-110m.json').then(function(r){if(!r.ok)throw Error('land');return r.json();}).then(function(data){land=data;draw();svg.dataset.globeReady='true';}).catch(function(){svg.dataset.globeReady='fallback';var hint=document.querySelector('.globe-help');if(hint)hint.textContent=en?'Choose a city to explore its currency context.':'Wähle eine Stadt und entdecke die zugehörige Währung.';});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
