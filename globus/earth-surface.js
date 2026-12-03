/* Satellite-textured orthographic Earth. No external runtime requests. */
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
    'precision mediump float;',
    'uniform vec2 shape, view; uniform float radius; uniform vec3 sun;',
    'uniform sampler2D dayMap, nightMap;',
    'void main(){',
    'vec2 p=(vec2(gl_FragCoord.x,gl_FragCoord.y)-(shape*vec2(.5,.5025)))/(shape.x*radius);',
    'float d=length(p); if(d>1.10){gl_FragColor=vec4(0.);return;}',
    'if(d>1.){gl_FragColor=vec4(.20,.57,1.,pow(max(0.,1.-(d-1.)/0.1),5.)*.55);return;}',
    'float z=sqrt(max(0.,1.-dot(p,p)));',
    'float cl=cos(view.x), sl=sin(view.x), cb=cos(view.y), sb=sin(view.y);',
    'vec3 normal=vec3(cb*cl,cb*sl,sb)*z + vec3(-sl,cl,0.)*p.x + vec3(-sb*cl,-sb*sl,cb)*p.y;',
    'vec2 uv=vec2(fract(.5+atan(normal.y,normal.x)/6.2831853),.5-asin(clamp(normal.z,-1.,1.))/3.14159265);',
    'float light=dot(normal,sun);',
    'vec3 dawn=texture2D(dayMap,uv).rgb; vec3 night=texture2D(nightMap,uv).rgb;',
    'float blend=smoothstep(-.115,.095,light);',
    'vec3 color=mix(night*.78 + dawn*.065, dawn*(.61+.39*max(light,0.)), blend);',
    'color+=vec3(.055,.145,.26)*pow(1.-z,3.)*(.23+.77*blend);',
    'gl_FragColor=vec4(color,1.);',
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
    Promise.all([load('earth-day.webp',0),load('earth-night.webp',1)]).then(()=>{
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
      const box=svg.getBoundingClientRect(),ratio=Math.min(2,devicePixelRatio||1);
      const width=Math.min(1800,Math.round(box.width*ratio)),height=Math.round(width*2/3);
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
