/* Satellite-textured orthographic Earth with realistic atmosphere, ocean glint and live day/night terminator. No external runtime requests. */
(function () {
  'use strict';
  const rad = Math.PI / 180, tau = Math.PI * 2;
  function earthSun(date) {
    // Low-precision geometric solar position from Julian centuries (UTC).
    const jd = date.getTime() / 86400000 + 2440587.5;
    const t = (jd - 2451545) / 36525, d = jd - 2451545;
    const mean = (357.52911 + 35999.05029*t)*rad;
    const lambda = ((280.46646 + 36000.76983*t)%360)*rad +
      ((1.914602-.004817*t)*Math.sin(mean)+.019993*Math.sin(2*mean)+.000289*Math.sin(3*mean))*rad;
    const obl = (23.439291 - .0130042*t)*rad;
    const a = Math.atan2(Math.cos(obl)*Math.sin(lambda),Math.cos(lambda));
    const dec = Math.asin(Math.sin(obl)*Math.sin(lambda));
    const lng = a - ((280.46061837 + 360.98564736629*d)%360)*rad;
    return [Math.cos(dec)*Math.cos(lng), Math.cos(dec)*Math.sin(lng), Math.sin(dec)];
  }
  function sunAltitude(date, lon, lat) {
    const s = earthSun(date), l=lon*rad, b=lat*rad;
    return Math.asin(Math.max(-1,Math.min(1,s[0]*Math.cos(b)*Math.cos(l)+s[1]*Math.cos(b)*Math.sin(l)+s[2]*Math.sin(b))))/rad;
  }
  function moonIllumination(date) {
    const days=(date.getTime()-Date.UTC(2000,0,6,18,14))/86400000;
    return (1-Math.cos(tau*days/29.530588853))*50;
  }
  const vs='attribute vec2 pos; void main(){gl_Position=vec4(pos,0.,1.);}';
  const fs=[
    'precision highp float;',
    'uniform vec2 shape, view; uniform float radius; uniform vec3 sun;',
    'uniform sampler2D dayMap, nightMap;',
    'void main(){',
    '  vec2 p=(vec2(gl_FragCoord.x,gl_FragCoord.y)-(shape*vec2(.5,.5025)))/(shape.x*radius);',
    '  float d=length(p);',
    '  if(d>1.14){gl_FragColor=vec4(0.);return;}',
    '  float cl=cos(view.x), sl=sin(view.x), cb=cos(view.y), sb=sin(view.y);',
    '  vec3 fwd=vec3(cb*cl,cb*sl,sb);',
    '  vec3 right=vec3(-sl,cl,0.);',
    '  vec3 up=vec3(-sb*cl,-sb*sl,cb);',
    '  vec2 limbDir=d>0.0001?p/d:vec2(0.,1.);',
    '  vec3 limbN=right*limbDir.x + up*limbDir.y;',
    '  float sunRim=0.28 + 0.72*smoothstep(-0.35,0.65,dot(limbN,sun));',
    '  float outerGlow=pow(max(0.,1.-max(0.,d-0.995)/0.145),4.2);',
    '  vec3 haloCol=mix(vec3(.13,.27,.52),vec3(.30,.62,.96),sunRim);',
    '  vec4 atmo=vec4(haloCol, outerGlow*0.48*sunRim);',
    '  if(d>1.004){gl_FragColor=atmo;return;}',
    '  float z=sqrt(max(0.,1.-min(1.,dot(p,p))));',
    '  vec3 normal=normalize(fwd*z + right*p.x + up*p.y);',
    '  float lonA=atan(normal.y,normal.x);',
    '  float latA=asin(clamp(normal.z,-1.,1.));',
    '  vec2 uv=vec2(fract(.5+lonA/6.2831853),.5-latA/3.14159265);',
    '  vec3 rawDay=texture2D(dayMap,uv).rgb;',
    '  vec3 rawNight=texture2D(nightMap,uv).rgb;',
    '  /* Separate dark NASA ocean vs landmass for rich sapphire waters & solar specular glint */',
    '  float lum=dot(rawDay,vec3(0.299,0.587,0.114));',
    '  float waterMask=smoothstep(0.11,0.045,lum)*smoothstep(-0.015,0.025,rawDay.b - rawDay.r);',
    '  vec3 landCol=pow(max(rawDay,vec3(0.001)),vec3(0.88))*vec3(1.12,1.08,0.98);',
    '  vec3 oceanCol=mix(vec3(0.055,0.155,0.315),vec3(0.085,0.22,0.42),smoothstep(0.0,0.85,max(dot(normal,sun),0.)));',
    '  vec3 surfaceDay=mix(landCol,oceanCol,waterMask);',
    '  float light=dot(normal,sun);',
    '  float dayMix=smoothstep(-0.09,0.11,light);',
    '  float diffuse=0.28 + 0.82*pow(max(light,0.),0.68);',
    '  vec3 H=normalize(sun + fwd);',
    '  float spec=pow(max(dot(normal,H),0.),24.0)*waterMask*smoothstep(0.0,0.22,light)*0.36;',
    '  vec3 litDay=surfaceDay*diffuse + vec3(1.0,0.96,0.86)*spec;',
    '  /* Rich velvety night side with sparkling warm golden city lights */',
    '  vec3 nightBase=mix(vec3(0.022,0.044,0.098),vec3(0.012,0.026,0.062),waterMask) + rawDay*0.04;',
    '  vec3 cityLights=pow(max(rawNight,vec3(0.)),vec3(0.85))*vec3(1.38,1.12,0.74)*1.35;',
    '  vec3 litNight=nightBase + cityLights*(1.0 - dayMix*0.88);',
    '  /* Subtle warm sunset amber scatter right along the day-night terminator */',
    '  float twilight=exp(-pow((light + 0.01)/0.065,2.0));',
    '  vec3 sunset=vec3(0.28,0.12,0.035)*twilight*(0.35 + 0.65*(1.0-z));',
    '  vec3 color=mix(litNight,litDay,dayMix) + sunset;',
    '  /* Delicate 15-degree geographic graticule hairlines curving naturally around the sphere */',
    '  float gLon=abs(fract(lonA/(6.2831853/24.0)+0.5)-0.5);',
    '  float gLat=abs(fract(latA/(3.14159265/12.0)+0.5)-0.5);',
    '  float gridLine=max(smoothstep(0.016,0.0,gLon*cos(latA)),smoothstep(0.014,0.0,gLat));',
    '  color=mix(color,vec3(0.89,0.71,0.35),gridLine*0.045*smoothstep(0.08,0.35,z));',
    '  /* Inner Rayleigh atmospheric Fresnel limb */',
    '  float fresnel=pow(1.0-z,3.0);',
    '  vec3 innerRim=mix(vec3(0.08,0.19,0.40),vec3(0.36,0.68,1.0),dayMix);',
    '  color+=innerRim*fresnel*(0.28 + 0.62*dayMix);',
    '  /* Subtle warm gold horizon reflection */',
    '  color+=vec3(0.89,0.71,0.35)*pow(1.0-z,5.5)*0.12;',
    '  float edge=smoothstep(1.004,0.991,d);',
    '  vec3 outCol=mix(atmo.rgb,color,edge);',
    '  float outA=max(edge,atmo.a);',
    '  gl_FragColor=vec4(outCol,outA);',
    '}'
  ].join('\n');
  function create(svg, redraw) {
    const canvas = document.createElement('canvas');
    canvas.className = 'earth-surface';
    canvas.setAttribute('aria-hidden','true');
    let gl;
    try { gl = canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:false}); }
    catch (_) { return null; }
    if (!gl) return null;
    function shader(type, value) {
      const s=gl.createShader(type); gl.shaderSource(s,value); gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw Error('Earth shader');
      return s;
    }
    const p=gl.createProgram();
    try {
      gl.attachShader(p,shader(gl.VERTEX_SHADER,vs)); gl.attachShader(p,shader(gl.FRAGMENT_SHADER,fs));
      gl.linkProgram(p); if (!gl.getProgramParameter(p,gl.LINK_STATUS)) return null;
    } catch (_) { return null; }
    const keys=['shape','view','radius','sun','dayMap','nightMap'];
    gl.useProgram(p);
    const loc=Object.fromEntries(keys.map(k=>[k,gl.getUniformLocation(p,k)]));
    const b=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,b);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
    const a=gl.getAttribLocation(p,'pos'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);
    let ready=false,lost=false,resize=null;
    function load(file,index) {
      return new Promise((ok,no)=>{
        const img=new Image();
        img.onload=function(){
          if(lost){no();return;}
          const t=gl.createTexture(); gl.activeTexture(gl.TEXTURE0+index); gl.bindTexture(gl.TEXTURE_2D,t);
          gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
          gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img); ok();
        };
        img.onerror=no;
        img.src='/globus/'+file;
      });
    }
    svg.before(canvas);
    function useFallback(){
      if(lost)return;
      lost=true; ready=false;
      if(resize)resize.disconnect();
      canvas.remove();
      svg.parentElement.classList.remove('earth-ready');
      redraw();
    }
    canvas.addEventListener('webglcontextlost',useFallback,{once:true});
    Promise.all([load('earth-day.webp?v2',0),load('earth-night.webp?v2',1)]).then(()=>{
      if(lost)return;
      gl.uniform1i(loc.dayMap,0);gl.uniform1i(loc.nightMap,1);
      ready=true; svg.parentElement.classList.add('earth-ready'); redraw();
    }).catch(useFallback);
    if(window.ResizeObserver){
      resize=new ResizeObserver(()=>redraw());
      resize.observe(svg);
    }
    return function draw(lon,lat,zoom) {
      if(!ready)return;
      const box=svg.getBoundingClientRect(),ratio=Math.min(2.5,devicePixelRatio||1);
      const width=Math.min(2200,Math.round(box.width*ratio)),height=Math.round(width*2/3);
      if(width<1)return;
      if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
      gl.viewport(0,0,width,height);
      gl.uniform2f(loc.shape,width,height);gl.uniform2f(loc.view,lon*rad,lat*rad);gl.uniform1f(loc.radius,zoom/600);
      gl.uniform3fv(loc.sun,earthSun(new Date()));gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    };
  }
  if(typeof module!=='undefined'&&module.exports)module.exports={earthSun,sunAltitude,moonIllumination};
  if(typeof window!=='undefined')window.GKEarthSurface={create,sunAltitude,moonIllumination};
})();
