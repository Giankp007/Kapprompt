/* Film «Ich», Bild 7: Sonnenaufgang über dem Nebelmeer. Die Berge sind die amtlichen Höhen rund ums Matterhorn, am Gipfel alle zwei Meter ein Punkt.
   Himmel, Nebel, Schneefahne und Lawine sind gerechnet, alles in einem Shader. Einheit: Kilometer, Höhe 0 = 3000 m. */
import * as THREE from 'three';
import { Welt, textur } from '../core/welt.js';
import { hoehen, weit, gipfel, deckel } from '../core/gelaende.js';
import { rauschbild, RAUSCHEN, schwarm, kristalle } from '../core/flug.js';
import { VS, HIMMEL, tageslicht } from './abend.js';
import { clamp, lerp, smooth, mobile, reduce, luft } from '../core/util.js';

const ROSA = new THREE.Vector3(1.12, .90, 1.0), NEBEL = .13, G = [-1.646, .518], SONNE = 31.9 * Math.PI / 180; // Nebelgrenze, Gipfel, Himmelsrichtung der Wintersonne am Morgen
const WIND = new THREE.Vector3(.45, .07, -.89).normalize(),
  HANG = [G[0] + 1.0, G[1] - .12, 3.0],
  BANK = [G[0] + Math.cos(224 * Math.PI / 180) * 4.75, G[1] + Math.sin(224 * Math.PI / 180) * 4.75]; // Wind am Gipfel; Feld, in dem die Lawinen laufen: Mitte und Kantenlänge
const BILD = /* glsl */`
varying vec3 vR; uniform sampler2D sky, rausch, fels, bahn; uniform highp sampler2D gW, gG, ob; uniform vec3 ro, licht, sonne, wl, wind, fG, hang; uniform vec4 law; uniform float hell, nacht, t, zieh, px, blitz, tag, spar;
${RAUSCHEN}
float rf(vec2 g){ vec2 d=min(g,1.-g); return smoothstep(0.,.06,min(d.x,d.y)); }
float H(vec2 p){ vec2 g=(p-fG.xy)/fG.z; float w=rf(g), h=0.; if(w<1.){ vec2 a=textureLod(gW,p/16.384+.5,0.).rg; h=a.r+a.g; } if(w>0.){ vec2 b=textureLod(gG,g,0.).rg; h=mix(h,b.r+b.g,w); } return mix(-1.6,h*.001-3.,smoothstep(8.1,6.4,max(abs(p.x),abs(p.y)))); }
vec3 nor(vec2 p, float e){ return normalize(vec3(H(p-vec2(e,0.))-H(p+vec2(e,0.)),2.*e,H(p-vec2(0.,e))-H(p+vec2(0.,e)))); }
vec3 himmelf(vec3 d){ float az=acos(clamp(dot(normalize(d.xz+1e-5),normalize(licht.xz)),-1.,1.))/3.14159; vec3 c=textureLod(sky,vec2(az,sqrt(asin(clamp(d.y,.0015,1.))/1.5708)),0.).rgb; c*=mix(vec3(1.),vec3(1.16,.88,1.30),smoothstep(.10,.65,az)*(1.-nacht)); /* der Sonne gegenüber wird der Himmel rosa */ float l=dot(c,vec3(.3,.55,.15)); c=mix(c,l*mix(mix(vec3(1.34,.92,.60),vec3(1.24,.86,1.02),smoothstep(.10,.55,az)),vec3(.62,.93,1.66),smoothstep(.0,.36,d.y)),tag*.68); return c*hell+vec3(.0068,.0145,.0390)*nacht*(1.-.55*smoothstep(0.,.8,d.y)); }
/* Oberfläche des Nebels: grosse Dünung, darauf runde Ballen in ${mobile ? 'vier' : 'sechs'} Grössen, die gegeneinander ziehen */
float nebel(vec2 p){ vec2 q=p*.62+vec2(zieh,zieh*.4); float s=.62*n2(q*.55+3.), a=.34; q+=vec2(n2(q*1.3),n2(q*1.3+7.))*.5; for(int i=0;i<${mobile ? 4 : 6};i++){ s+=a*abs(n2(q)*2.-1.); q=mat2(.8,.6,-.6,.8)*q*2.13+vec2(5.+zieh*.9,5.-zieh*.5); a*=.47; } vec2 b=p-vec2(${BANK[0].toFixed(3)},${BANK[1].toFixed(3)}); return ${NEBEL.toFixed(2)}+(s-.62)*.62+.30*exp(-dot(b,b)*2.2); } /* eine Wolke steht genau im Weg */
float schatten(vec3 p){ float s=1., d=.012; for(int i=0;i<${mobile ? 14 : 30};i++){ vec3 q=p+licht*d; float h=q.y-H(q.xz); s=min(s,.5+34.*h/d); if(s<0.||q.y>1.55) break; d+=clamp(h*.8,.010+d*.06,.7); } return smoothstep(0.,1.,s); }
/* Felsstruktur aus drei Richtungen: Rückgabe Helligkeit, dn = Neigung */
float rau(vec3 p, vec3 w, float s, float d, out vec3 dn){ float l=max(0.,log2(d*px*s*1024.)); vec3 a=textureLod(fels,p.zy*s,l).rgb-.5, b=textureLod(fels,p.xz*s,l).rgb-.5, c=textureLod(fels,p.xy*s,l).rgb-.5; dn=vec3(0.,a.b,a.g)*w.x+vec3(b.g,0.,b.b)*w.y+vec3(c.g,c.b,0.)*w.z; return a.r*w.x+b.r*w.y+c.r*w.z; }
vec3 boden(vec3 p, vec3 rd, float d, float mu){
  float e=max(mix(.012,.0024,rf((p.xz-fG.xy)/fG.z)),d*px*1.4); vec3 n=nor(p.xz,e), g=nor(p.xz,max(.026,e*2.)); float r=.06, mulde=(H(p.xz+vec2(r,0.))+H(p.xz-vec2(r,0.))+H(p.xz+vec2(0.,r))+H(p.xz-vec2(0.,r)))*.25-p.y, ao=clamp(1.-mulde*11.,.30,1.12);
  vec3 w=pow(abs(n),vec3(3.)); w/=w.x+w.y+w.z; vec3 d1,d2; float f1=rau(p,w,6.1,d,d1), f2=rau(p.zxy,w.zxy,41.,d,d2); d2=d2.yzx; float k=n2(p.xz*13.)*.6+n2(p.xz*43.+p.y*17.)*.4;
  /* Schnee bleibt liegen, wo es flach genug ist, sammelt sich in Rinnen und fehlt auf Kanten */
  float schnee=smoothstep(.40,.58,n.y*.72+g.y*.28+(k-.5)*.20+f1*.34+f2*.16+clamp(mulde*5.,-.16,.16)), band=n2(vec2(p.y*38.+k*2.5,dot(p.xz,vec2(1.7,1.1))));
  vec3 stein=mix(vec3(.060,.050,.046),vec3(.27,.215,.18),clamp(.42+f1*1.7+f2*.7+(band-.5)*.55,0.,1.)), a=mix(stein,vec3(.80,.85,.93)*(1.+f2*.14),schnee); vec2 wi=p.xz*mat2(.8,.6,-.6,.8)*vec2(150.,38.); float welle=n2(wi+k*3.)-n2(wi+vec2(.6,0.)+k*3.);
  n=normalize(n+(d1*1.5+d2*.9)*mix(1.,.16,schnee)+vec3(welle,0.,welle*.6)*.22*schnee*exp(-d*.7)); float l=max(0.,dot(n,licht)); l=mix(l,pow(l,.75),schnee); float sh=dot(g,licht)>-.35?schatten(p+vec3(0.,.004,0.)+g*.006):0.;
  vec3 am=(himmelf(normalize(vec3(n.x,.18+max(n.y,0.)*.9,n.z)))*.80+himmelf(vec3(0.,1.,0.))*.45+vec3(.016,.030,.062)*nacht)*ao+wl*.035*(1.-n.y); vec3 c=a*(wl*l*sh*1.75+am);
  c+=wl*pow(1.-max(0.,dot(n,-rd)),4.)*pow(mu,3.)*.40*sh; /* Schnee im Gegenlicht glüht am Rand */
  c+=wl*step(.05,sh)*step(.9965,h2(floor(p.xz*900.)))*schnee*sh*exp(-d*1.6)*2.2*pow(.5+.5*sin(t*3.+h2(floor(p.xz*900.)+9.)*60.+dot(rd,vec3(90.,40.,70.))),6.); return c; }
/* Schneefahne: Der Wind reisst Schnee vom Gipfel, je weiter weg, desto breiter und dünner */
vec4 fahne(vec3 rd, float tief, float j){ vec3 o=ro-vec3(${G[0].toFixed(3)},1.475,${G[1].toFixed(3)}), m=o-wind*.92; float b=dot(m,rd), q=b*b-dot(m,m)+1.05; if(q<0.) return vec4(0.); q=sqrt(q); float a=max(0.,-b-q), e=min(tief,-b+q); if(e<=a) return vec4(0.); int N=int(${mobile ? '14.' : '30.'}*spar); float dt=(e-a)/float(N), T=1., mu=max(0.,dot(rd,licht)); vec3 s=vec3(0.), am=himmelf(vec3(-licht.x*.4,.7,-licht.z*.4)); vec3 quer=normalize(cross(wind,vec3(0.,1.,0.)));
  for(int i=0;i<N;i++){ vec3 p=o+rd*(a+(float(i)+j)*dt); float x=dot(p,wind); if(x<-.10||x>1.9) continue; float y=p.y-wind.y*x-.05*sin(x*4.-t*1.3)*x, z=dot(p,quer)+.09*sin(x*2.7-t*.9)*x, r=.035+.20*max(x,0.); float q2=length(vec2(z/r,(y+.022-.01*x)/(r*.62))), form=smoothstep(1.,.0,q2)*smoothstep(-.10,.05,x); if(form<.01) continue; vec3 v=vec3(x*3.4-t*1.7,y*19.,z*19.)/(1.+x*.9); v.yz+=(vec2(n3(v*.8),n3(v*.8+9.))-.5)*2.2; float ra=n3(v)*.42+n3(v*vec3(2.1,2.6,2.6)+vec3(-t*1.6,3.,1.))*.30+n3(v*vec3(4.2,6.1,6.1)+vec3(-t*2.4,7.,2.))*.28, di=smoothstep(.40,.86,ra+form*.30)*form*smoothstep(1.35,.45,x)*(.12+1.5*exp(-x*3.4))*7.5; if(di<.01) continue; float w=1.-exp(-di*dt*2.6); s+=T*w*(mix(wl,vec3(dot(wl,vec3(.3,.55,.15))),.55)*(.42+1.5*pow(mu,9.))+am*.80); T*=1.-w; if(T<.03) break; } return vec4(s,1.-T); }
/* Lawine: Staubwolke entlang der steilsten Falllinie. law = Spitze und Dichte für zwei Bahnen */
vec4 lawine(vec3 rd, float ende, float j){ if(law.y+law.w<.004) return vec4(0.); vec3 m=ro-vec3(hang.x,.35,hang.y); float b=dot(m,rd), q=b*b-dot(m,m)+2.6; if(q<0.) return vec4(0.); q=sqrt(q); float a=max(max(0.,-b-q),ende-.75), e=min(ende,-b+q); if(e<=a) return vec4(0.); int N=int(${mobile ? '14.' : '34.'}*spar); float dt=(e-a)/float(N), T=1., mu=max(0.,dot(rd,licht)), sh=-1.; vec3 s=vec3(0.), am=himmelf(vec3(-licht.x*.4,.8,-licht.z*.4));
  for(int i=0;i<N;i++){ vec3 p=ro+rd*(a+(float(i)+j)*dt); vec4 f=textureLod(bahn,(p.xz-hang.xy)/hang.z+.5,0.); float di=0., hoch=p.y-H(p.xz); if(hoch>.20) continue; for(int k=0;k<2;k++){ vec2 g=k==0?f.xy:f.zw, l=k==0?law.xy:law.zw; float hinter=l.x-g.x; if(l.y<.004||hinter<-.03) continue; float br=.030+.13*sqrt(clamp(hinter*1.3,0.,1.)), ho=.022+.13*smoothstep(-.02,.34,hinter); vec3 v=p*vec3(17.,21.,17.)-vec3(0.,t*.5,0.)+l.x*2.; float ra=n3(v)*.44+n3(v*2.2+vec3(t*.7,-t*.9,2.))*.31+n3(v*4.7+vec3(0.,-t*1.6,0.))*.25; di+=max(0.,smoothstep(1.,.1,g.y/br)*smoothstep(1.,.05,hoch/ho)*smoothstep(-.03,.05,hinter)*mix(1.,.30,smoothstep(.2,1.3,hinter))*1.55+ra-1.)*l.y; }
    if(di<.01) continue; if(sh<0.) sh=schatten(p+vec3(0.,.03,0.)); vec3 v2=p*vec3(17.,21.,17.)-vec3(0.,t*.5,0.)+law.x*2.; float kn=n3(v2*1.6+licht*.55)-n3(v2*1.6), hl=clamp(.90-kn*1.1,.50,1.25); float w=1.-exp(-di*dt*300.); s+=T*w*(wl*sh*hl*(1.28+1.1*pow(mu,5.))*(.66+.34*clamp(hoch*16.,0.,1.))+am*(.60+.5*hl)); T*=1.-w; if(T<.03) break; } return vec4(s,1.-T); }
void main(){
  vec3 rd=normalize(vR); float mu=max(0.,dot(rd,licht)), j=korn(gl_FragCoord.xy,t); vec3 c=himmelf(vec3(rd.x,max(rd.y,.002),rd.z)); vec3 L0=licht;
  c+=sonne*(pow(mu,1400.)*1.2+pow(mu,90.)*.030+pow(mu,9.)*.010); c+=sonne*smoothstep(.99990,.99996,dot(rd,licht))*${mobile ? '8.' : '14.'};
  if(nacht>.01&&rd.y>0.){ for(int k=0;k<2;k++){ float s=k==0?110.:210.; vec3 q=rd*s, i=floor(q), f=fract(q)-.5; float h=h2(i.xy+i.z*17.+float(k)*31.); if(h>.972){ vec3 r=vec3(h2(i.xy+i.z*3.1),h2(i.yz+i.x*5.7),h2(i.zx+i.y*7.3))-.5; c+=vec3(.75,.86,1.)*pow(fract(h*937.),4.)*3.2*smoothstep(.17,.0,length(f-r*.5))*(.75+.25*sin(t*(1.+h*4.)+h*600.))*nacht*smoothstep(.0,.14,rd.y); } } }
  if(rd.y>.01){ vec2 q=rd.xz/(rd.y+.10)*vec2(.9,.55); q=mat2(.8,.6,-.6,.8)*q+zieh*.35; float f=n2(q*.8)*.5+n2(q*vec2(1.6,5.)+n2(q*2.)*2.)*.3+n2(q*vec2(3.5,13.)+n2(q*3.)*3.)*.2; c+=(wl*.16+sonne*pow(mu,10.)*.03)*smoothstep(.50,.86,f)*smoothstep(.01,.16,rd.y)*smoothstep(.95,.35,rd.y); } /* Federwolken */
  /* Gelände: am Strahl entlang. Hoch über dem Boden in Sprüngen, nahe dran in Schritten; wer nur knapp vorbeikommt, zählt anteilig, das glättet die Kanten */
  float d=.02+j*.012, tief=60., vor=0., beste=1e3, bd=60., rx=max(length(rd.xz),.05), deckt=1.; bool da=false;
  for(int i=0;i<${mobile ? 110 : 250};i++){ vec3 p=ro+rd*d; if((rd.y>0.&&p.y>1.49)||d>26.||p.y<-.75) break; float o=texelFetch(ob,ivec2(clamp((p.xz/16.384+.5)*64.,0.,63.)),0).r; if(p.y>o+.02){ float s=.256/rx; if(rd.y<0.) s=min(s,(p.y-o)/-rd.y+.001); vor=d; d+=s; continue; } float h=p.y-H(p.xz); if(h<0.){ da=true; break; } if(h<beste*d){ beste=h/d; bd=d; } vor=d; d+=clamp(h*mix(.5,.23,smoothstep(.15,.6,p.y)),.0010+px*d*.8,.5); }
  if(!da&&beste<px*1.3){ da=true; d=bd; deckt=1.-smoothstep(.1,1.3,beste/px); } else if(da){ float a=vor,b=d; for(int i=0;i<7;i++){ float m=(a+b)*.5; vec3 p=ro+rd*m; p.y<H(p.xz)?b=m:a=m; } d=b; }
  if(da){ tief=d; vec3 p=ro+rd*d; vec3 g=boden(p,rd,d,mu); float dunst=1.-exp(-d*.026); g=mix(g,himmelf(normalize(vec3(rd.x,.03,rd.z)))*.85+sonne*pow(mu,14.)*.012,dunst); c=mix(c,g,deckt); }
  /* Nebelmeer: weiche Schicht, von vorn nach hinten aufsummiert */
  float oben=${(NEBEL + .48).toFixed(2)}, unten=${(NEBEL - .34).toFixed(2)}, t0=ro.y>oben?(rd.y<-1e-4?(oben-ro.y)/rd.y:1e9):0., t1=rd.y<-1e-4?(unten-ro.y)/rd.y:rd.y>1e-4&&ro.y<oben?(oben-ro.y)/rd.y:1e9; t1=min(min(t1,tief),46.);
  vec4 fa=nacht<.97?fahne(rd,tief,j):vec4(0.), la=lawine(rd,da?tief:bd+.12,j); bool hinten=t0<=0.; if(hinten) c=c*(1.-fa.a)+fa.rgb; c=c*(1.-la.a)+la.rgb;
  vec3 amb=himmelf(vec3(-licht.x*.3,.8,-licht.z*.3))+himmelf(normalize(vec3(licht.x,.25,licht.z)))*.35+vec3(.016,.030,.062)*nacht;
  if(rd.y<0.&&!da) c=mix(c,himmelf(normalize(vec3(rd.x,.006,rd.z)))+sonne*pow(mu,14.)*.016,smoothstep(20.,40.,(ro.y-unten)/-rd.y));
  if(t1>t0){ float T=1.; vec3 s=vec3(0.); int N=int(${mobile ? '20.' : '44.'}*spar); float wo=0., sp=t1-t0, wx=mix(1.,3.,smoothstep(1.5,26.,sp)); vec2 lx=normalize(licht.xz); for(int i=0;i<N;i++){ float f0=float(i)/float(N), f1=(float(i)+1.)/float(N), a0=t0+sp*pow(f0,wx), a1=t0+sp*pow(f1,wx), dt=a1-a0, a=mix(a0,a1,j); vec3 p=ro+rd*a; float h=nebel(p.xz), u=h-p.y; if(u>0.){ float fein=n3(p*vec3(11.,16.,11.)+vec3(zieh*9.,-zieh*5.,0.)), dichte=1.-exp(-min(dt,.5)*smoothstep(0.,.15,u-(1.-fein)*.045)*28.); float r=nebel(p.xz+lx*.16)-h, r2=nebel(p.xz+lx*.045)-h, w=clamp(.60-r*3.6-r2*5.,0.,1.), hoch=smoothstep(-.16,.24,p.y-${NEBEL.toFixed(2)}); vec3 f=wl*(.04+1.05*w*w*(.30+.70*hoch))+amb*(.26+.55*hoch)+wl*pow(mu,5.)*.65*(1.-dichte*.6); s+=T*dichte*f; wo+=T*dichte*a; T*=1.-dichte; if(T<.02) break; } }
    float deck=1.-T; if(deck>.01){ float a=wo/deck; float sh=mix(1.,schatten(ro+rd*a+vec3(0.,.03,0.)),.80*exp(-a*.05)); s*=mix(vec3(.26,.32,.48),vec3(1.),sh); float dunst=max(1.-exp(-a*.036),smoothstep(20.,42.,a)); s=mix(s,(himmelf(normalize(vec3(rd.x,.012,rd.z)))*.92+sonne*pow(mu,14.)*.016)*deck,dunst); } c=c*T+s; }
  if(!hinten) c=c*(1.-fa.a)+fa.rgb;
  /* Gegenlicht im Objektiv: Strahlen und ein feiner waagrechter Streifen, nur wenn die Sonne frei steht */
  if(blitz>.01){ vec3 rx1=normalize(cross(vec3(0.,1.,0.),licht)), ry=cross(licht,rx1); vec2 q=vec2(dot(rd,rx1),dot(rd,ry)); float r=length(q)+1e-4, a=atan(q.y,q.x); float st=pow(abs(cos(a*4.+.35)),46.)*.55+pow(abs(cos(a*4.+1.135)),90.)*.35; c+=sonne*blitz*step(0.,dot(rd,licht))*(st*.0052/(r+.012)*smoothstep(.62,.0,r)+.020*exp(-abs(q.y)*230.)*exp(-abs(q.x)*3.4)); }
  c+=sonne*pow(mu,26.)*.020; gl_FragColor=vec4(min(max(c,0.),vec3(40.)),1.); }`;

/* Dohlen: kreisen im Aufwind, jede auf ihrer eigenen Bahn. Einheit Meter, Kamera im Nullpunkt */
const DOHLE = 'vec3 ort(float t, vec4 a){ float w=t*(.22+.16*a.x)*(a.y>.35?1.:-1.)+a.z*6.283, r=14.+38.*a.w; vec3 m=mitte+vec3(sin(t*.09+a.x*4.)*16.,sin(t*.13+a.y*7.)*7.+(a.y-.5)*26.,cos(t*.08+a.z*5.)*16.); return m+vec3(cos(w)*r,sin(w*1.7+a.x*9.)*4.+sin(w*.6)*3.,sin(w)*r*.8); }';
const SCHLAG = 'float schlag(float t, vec4 a){ float g=smoothstep(.35,.62,.5+.5*sin(t*(.5+a.x*.4)+a.w*30.)); return mix(.16+.05*sin(t*1.7+a.y*9.),sin(t*(13.+4.*a.z)+a.x*20.)*.85+.1,g); }';

export class Morgen extends Welt {
  async init() {
    this.film = true;
    this.zug = 0;
    this.look = { exposure: 1, bloom: .42, radius: .9, threshold: .85, vig: .32, ca: .0015, grain: .04, sat: 1.12 };
    const S = this.scene, C = this.camera;
    C.fov = 40;
    C.near = .1;
    C.far = 900;
    S.background = null;
    const [[hW], [W], [Gi, gh, gS], ob, fels] = await Promise.all([hoehen(), weit(), gipfel(), deckel(), textur('alps-fels.webp')]);
    fels.wrapS = fels.wrapT = THREE.RepeatWrapping;
    fels.generateMipmaps = true;
    fels.minFilter = THREE.LinearMipmapLinearFilter;
    fels.anisotropy = 4;
    const fG = this.fG = new THREE.Vector3(4748 / 1000 - 8.192, 6412 / 1000 - 8.192, 4.096);
    this.h = (x, z) => {
      const u = (x - fG.x) / 4.096, v = (z - fG.y) / 4.096;
      return (u > .03 && u < .97 && v > .03 && v < .97 ? gh[((v * gS) | 0) * gS + ((u * gS) | 0)] / 1000 : hW(clamp(x, -8, 8), clamp(z, -8, 8))) - 3;
    };
    this.rt = new THREE.WebGLRenderTarget(mobile ? 96 : 160, mobile ? 64 : 112, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.mH = new THREE.ShaderMaterial({
      uniforms: { licht: { value: new THREE.Vector3(0, .1, -1) } },
      vertexShader: VS,
      fragmentShader: HIMMEL,
      depthTest: false,
      depthWrite: false
    });
    this.elAlt = 99;
    this.u = {
      spar: this.stage.uSpar,
      sky: { value: this.rt.texture },
      rausch: { value: rauschbild() },
      fels: { value: fels },
      bahn: { value: await this.bahnen() },
      gW: { value: W },
      gG: { value: Gi },
      ob: { value: ob },
      fG: { value: fG },
      hang: { value: new THREE.Vector3(...HANG) },
      law: { value: new THREE.Vector4() },
      wind: { value: WIND },
      px: { value: .001 },
      blitz: { value: 0 },
      tag: { value: 0 },
      ro: { value: new THREE.Vector3() },
      licht: { value: new THREE.Vector3() },
      sonne: { value: new THREE.Vector3() },
      wl: { value: new THREE.Vector3() },
      hell: { value: 1 },
      nacht: { value: 1 },
      t: { value: 0 },
      zieh: { value: 0 }
    };
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: this.u,
      depthTest: false,
      depthWrite: false,
      vertexShader: 'varying vec3 vR; void main(){ vec4 v=inverse(projectionMatrix)*vec4(position.xy,1.,1.); vR=transpose(mat3(viewMatrix))*(v.xyz/v.w); gl_Position=vec4(position.xy,1.,1.); }',
      fragmentShader: BILD
    }));
    q.frustumCulled = false;
    q.renderOrder = -5;
    S.add(q);
    this.au = new THREE.Vector3();
    this.bl = new THREE.Vector3();
    this.alt = new THREE.Vector3();
    this.weg = new THREE.Vector3();
    this.tempo = 0;
    this.vo = schwarm(mobile ? 9 : 18, 'uniform vec3 mitte; ' + DOHLE, SCHLAG, { spann: 1.5, saat: 9 });
    this.mitte = this.vo.userData.u.mitte = { value: new THREE.Vector3(0, 0, -90) };
    this.vo.renderOrder = 4;
    S.add(this.vo);
    this.kr = kristalle(mobile ? 260 : 620, 46, { saat: 8, dicke: .9 });
    this.kr.renderOrder = 5;
    S.add(this.kr);
    this.fov = 40;
  }
  /* Zwei Lawinenbahnen: der steilsten Falllinie nach, dann für jeden Punkt im Feld Weglänge und Abstand zur Bahn */
  async bahnen() {
    const N = mobile ? 128 : 256,
      D = new Uint16Array(N * N * 4),
      F = THREE.DataUtils.toHalfFloat,
      L = [[.20, -.12], [.52, -.30]].map(([dx, dz]) => {
        let x = G[0] + dx, z = G[1] + dz, vx = 0, vz = 0, s = 0;
        const l = [[x, z, 0]];
        for (let i = 0; i < 420 && s < 1.9; i++) {
          const e = .03,
            gx = (this.h(x + e, z) - this.h(x - e, z)) / (2 * e),
            gz = (this.h(x, z + e) - this.h(x, z - e)) / (2 * e);
          vx = vx * .86 - gx * .14;
          vz = vz * .86 - gz * .14;
          const v = Math.hypot(vx, vz) || 1;
          x += vx / v * .008;
          z += vz / v * .008;
          s += .008;
          if (i % 6 === 5) l.push([x, z, s]);
        }
        return l;
      });
    this.spur = L;
    for (let j = 0; j < N; j++) {
      await luft();
      for (let i = 0; i < N; i++) {
        const x = HANG[0] + ((i + .5) / N - .5) * HANG[2], z = HANG[1] + ((j + .5) / N - .5) * HANG[2];
        L.forEach((l, k) => {
          let b = 9, s = 9;
          for (let a = 1; a < l.length; a++) {
            const [x0, z0, s0] = l[a - 1],
              [x1, z1, s1] = l[a],
              ex = x1 - x0,
              ez = z1 - z0,
              f = clamp(((x - x0) * ex + (z - z0) * ez) / (ex * ex + ez * ez)),
              d = Math.hypot(x - x0 - ex * f, z - z0 - ez * f);
            if (d < b) {
              b = d;
              s = lerp(s0, s1, f);
            }
          }
          const o = (j * N + i) * 4 + k * 2;
          D[o] = F(s);
          D[o + 1] = F(b);
        });
      }
    }
    const t = new THREE.DataTexture(D, N, N, THREE.RGBAFormat, THREE.HalfFloatType);
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  }
  resize(w, h, s) {
    super.resize(w, h, s);
    this.fov = this.breit ? 40 : 58;
    this.hoehePx = h * (s || 1);
  }
  update({ p, dt, t, pointer, stage, vis }) {
    const u = this.u,
      C = this.camera,
      br = this.breit,
      z = reduce ? 4 : t,
      K = (l) => {
        let i = 0;
        while (i < l.length - 2 && p > l[i + 1][0]) i++;
        const f = clamp((p - l[i][0]) / (l[i + 1][0] - l[i][0]));
        return l[i].slice(1).map((v, k) => lerp(v, l[i + 1][k + 1], f));
      };
    /* Sonne: steigt hinter den Walliser Alpen auf und erwischt zuerst die Spitze */
    const [el] = K([[0, -11], [.14, -6.5], [.30, -1], [.40, 3.4], [.52, 4.4], [.86, 5.8], [1, 6.6]]),
      er = el * Math.PI / 180;
    u.licht.value.set(Math.cos(SONNE) * Math.cos(er), Math.sin(er), Math.sin(SONNE) * Math.cos(er));
    if (Math.abs(el - this.elAlt) > .02) {
      this.elAlt = el;
      this.mH.uniforms.licht.value.set(0, Math.sin(er), -Math.cos(er));
      stage.blit(this.mH, this.rt);
    }
    const T = tageslicht(el - 1.6);
    u.sonne.value.set(...T.sonne).multiplyScalar(11 * smooth(-1.6, 1.2, el));
    u.wl.value.set(...tageslicht(el - 2.6).wolke).multiplyScalar(lerp(3.3, 2.05, smooth(.40, .80, p)) * smooth(-4, 3, el));
    u.hell.value = tageslicht(el).hell * (1 + .5 * smooth(.42, .70, p));
    u.wl.value.multiply(ROSA);
    u.nacht.value = 1 - smooth(.10, .30, p);
    u.tag.value = smooth(1, 5, el);
    u.t.value = z;
    u.zieh.value = z * .030;
    /* Flug: tief über den Nebel, knapp über einen Grat, durch die Wolke hindurch, dann im Steilflug an der Nordwand vorbei und hinaus */
    const W = [[0, 226, 9.6, .52, .1, .60], [.12, 226, 8.0, .44, .1, .56], [.20, 226, 6.7, .72, .2, .56], [.265, 225, 5.5, .40, .25, .62], [.315, 223, 4.8, .27, .3, .72], [.37, 220, 4.0, .70, .42, .84], [.46, 232, 2.9, 1.0, .10, .98], [.56, 258, 2.25, 1.20, 0, 1.0], [.66, 292, 1.62, 1.40, -.1, 1.12], [.76, 318, 1.85, 1.62, -.15, 1.06], [.88, 336, 3.0, 1.44, -.45, .90], [1, 350, 5.2, 1.26, -.7, .80]],
      i0 = (() => {
        let i = 0;
        while (i < W.length - 2 && p > W[i + 1][0]) i++;
        return i;
      })(),
      f = clamp((p - W[i0][0]) / (W[i0 + 1][0] - W[i0][0]));
    const cr = (k) => {
      const w = (j) => W[clamp(j, 0, W.length - 1)],
        a = w(i0 - 1),
        b = w(i0),
        c = w(i0 + 1),
        d = w(i0 + 2),
        h = c[0] - b[0],
        m0 = i0 ? (c[k] - a[k]) / (c[0] - a[0]) * h : c[k] - b[k],
        m1 = d !== c ? (d[k] - b[k]) / (d[0] - b[0]) * h : c[k] - b[k],
        f2 = f * f,
        f3 = f2 * f;
      return (2 * f3 - 3 * f2 + 1) * b[k] + (f3 - 2 * f2 + f) * m0 + (3 * f2 - 2 * f3) * c[k] + (f3 - f2) * m1;
    };
    const ruht = reduce ? 0 : 1,
      ph = (cr(1) + Math.sin(t * .085) * 2.4 * ruht * smooth(.36, .5, p)) * Math.PI / 180,
      r = cr(2) * (br ? 1 : 1.18),
      x = G[0] + Math.cos(ph) * r,
      zz = G[1] + Math.sin(ph) * r;
    let y = cr(3);
    y = Math.max(y, this.h(x, zz) + .09);
    const seit = cr(4) * (br ? 1 : .2) + (br ? .42 * Math.min(1, r / 3.4) : 0),
      qx = -Math.sin(ph),
      qz = Math.cos(ph),
      auf = p > .5 && !reduce ? 1 - vis : 0;
    const A = new THREE.Vector3(x, y + auf * auf * 1.2, zz),
      B = new THREE.Vector3(G[0] - qx * seit, cr(5) - (br ? 0 : .10) + auf * auf * 9, G[1] - qz * seit),
      k = !this.erst || reduce ? 1 : 1 - Math.exp(-6 * dt);
    if (!this.erst) this.alt.copy(A);
    this.erst = true;
    this.au.lerp(A, k);
    this.bl.lerp(B, k);
    const v = this.au.clone().sub(this.alt), tp = v.length() / Math.max(dt, .004);
    this.alt.copy(this.au);
    this.tempo += (Math.min(tp, 2.5) - this.tempo) * (1 - Math.exp(-5 * dt));
    const wol = smooth(.27, .315, p) * smooth(.385, .345, p),
      ru = ruht * (.0006 + Math.min(.004, this.tempo * .0022) + wol * .0035);
    C.position.set(0, 0, 0);
    u.ro.value.copy(this.au);
    u.ro.value.x += Math.sin(t * .21) * .012 * ruht;
    u.ro.value.y += Math.sin(t * .33) * .008 * ruht + pointer.y * .05;
    const b = this.bl.clone().sub(this.au);
    b.x += -qx * pointer.x * .12;
    b.z += -qz * pointer.x * .12;
    C.up.set(0, 1, 0);
    C.lookAt(b);
    const roll = reduce ? 0 : (smooth(.38, .50, p) - smooth(.70, .88, p)) * .10 - (smooth(.14, .20, p) - smooth(.22, .29, p)) * .09;
    C.rotateZ(roll + Math.sin(t * .27) * .008 * ruht);
    C.rotateX((Math.sin(t * 17.3) + Math.sin(t * 29.1) * .6) * ru);
    C.rotateY((Math.sin(t * 19.7 + 2) + Math.sin(t * 31.3) * .6) * ru);
    const F = this.fov + (reduce ? 0 : Math.min(15, this.tempo * 9));
    if (Math.abs(F - C.fov) > .02) {
      C.fov = F;
      C.updateProjectionMatrix();
    }
    u.px.value = 2 * Math.tan(C.fov * Math.PI / 360) / (this.hoehePx || 900);
    /* Lawinen: abwechselnd auf zwei Bahnen, ab dem Moment, in dem die Wand Licht hat */
    const la = (vs, d) => {
      const s = (z + vs) % d, da = smooth(.40, .46, p);
      return [Math.min(1.75, Math.pow(s / 8.5, 1.25) * 1.5), da * smooth(0, .8, s) * smooth(17, 9, s)];
    };
    const [a0, a1] = reduce ? [.9, smooth(.40, .46, p)] : la(13, 21), [b0, b1] = reduce ? [0, 0] : la(2.5, 21);
    u.law.value.set(a0, a1, b0, b1);
    /* Steht die Sonne frei? Dann blendet sie */
    let frei = el > -.4 ? 1 : 0;
    if (frei) for (let d = .1; d < 9 && frei > 0; d += Math.max(.03, d * .04)) {
      const X = u.ro.value,
        h = X.y + u.licht.value.y * d - this.h(X.x + u.licht.value.x * d, X.z + u.licht.value.z * d);
      frei = Math.min(frei, clamp(.5 + h / d * 160));
    }
    u.blitz.value += (frei * smooth(-.4, 1.5, el) - u.blitz.value) * (1 - Math.exp(-9 * dt));
    /* Dohlen und Schneekristalle */
    const vu = this.vo.userData.u,
      ri = new THREE.Vector3(br ? 16 : 3, br ? 13 : 20, -112).applyQuaternion(C.quaternion);
    vu.t.value = z;
    vu.da.value = smooth(.375, .44, p);
    this.vo.visible = vu.da.value > .01;
    this.mitte.value.lerp(ri, this.vf ? 1 - Math.exp(-1.6 * dt) : 1);
    this.vf = 1;
    vu.farbe.value.set(.020, .018, .022).multiplyScalar(1 + u.hell.value);
    vu.durch.value.copy(u.wl.value).multiplyScalar(.045);
    const ku = this.kr.userData.u;
    this.weg.addScaledVector(v, 1000).addScaledVector(WIND, -9 * dt * ruht);
    ['x', 'y', 'z'].forEach((q) => {
      this.weg[q] = ((this.weg[q] % 46) + 46) % 46;
    });
    ku.weg.value.copy(this.weg);
    ku.zug.value.copy(v).multiplyScalar(1000 / Math.max(dt, .004) * .018).addScaledVector(WIND, -9 * .018).clampLength(0, 5);
    ku.t.value = z;
    ku.asp.value = C.aspect;
    ku.px.value = 1 / (this.hoehePx || 900);
    ku.da.value = lerp(.05, .55, smooth(.12, .36, p)) * (.55 + Math.min(1.2, this.tempo));
    ku.farbe.value.copy(u.wl.value).multiplyScalar(.75).addScalar(.05);
  }
}
