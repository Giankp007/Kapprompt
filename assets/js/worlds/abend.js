/* Film «Ich», Bild 6: Ein Sonnenuntergang aus fünf Zeilen. Zuerst nur Hilfslinien, dann schaltet jede Zeile einen Teil ein.
   Die gezeigten Zeilen sind keine Kulisse, sie stehen genau so in den Shadern unten. Nachts schreiben die Sterne die Antwort. */
import * as THREE from 'three';
import { Welt } from '../core/welt.js';
import { L, t as ue } from '../core/sprache.js';
import { schreibe, breite, backe, takte } from '../core/kreide.js';
import { rauschbild, RAUSCHEN, schwarm, kristalle } from '../core/flug.js';
import { clamp, lerp, smooth, damp, mobile, reduce, rng } from '../core/util.js';

const ZEILE = [
  'vec3 luft = vec3(5.8, 13.5, 33.1);',
  'c += sonne * pow(max(dot(blick, licht), 0.), 900.);',
  'float w = sin(dot(p, r) * k - t * sqrt(9.81 * k));',
  'float wolke = smoothstep(.42, .80, rauschen(q));',
  'float berg = kamm(blick.x / -blick.z) - hoehe;',
];
const ERKLAERT = [
  ['Luft', 'Die drei Zahlen stehen für Rot, Grün und Blau. Blau lenkt die Luft am stärksten ab, darum bleibt abends Rot übrig.'],
  ['Sonne', 'Je genauer ein Bildpunkt zur Sonne zeigt, desto heller wird er. Die 900 hält den Schein eng.'],
  ['Wellen', '«sin» geht auf und ab wie Wasser. 9.81 ist die Schwerkraft, sie gibt das Tempo vor.'],
  ['Wolken', 'Zufällige Flecken. Wo der Wert hoch ist, steht eine Wolke, sonst bleibt der Himmel frei.'],
  ['Berge', 'Eine gezackte Linie gibt die Höhe vor. Alles darunter wird Berg, alles darüber bleibt Himmel.'],
];
const ANTWORT = {
  de: ['Eure Sätze.', 'Und der nächste.'],
  en: ['Your sentences.', 'And the next one.'],
  fr: ['Vos phrases.', 'Et la suivante.'],
  el: ['Οι φράσεις σας.', 'Και η επόμενη.']
}[L];
const TOENE = {
  rot: [1.95, .50, .30],
  orange: [1.80, .82, .28],
  gold: [1.55, 1.05, .38],
  rosa: [1.62, .62, 1.02],
  violett: [1.10, .60, 1.75],
  blau: [.55, .88, 1.85],
  gruen: [.68, 1.32, .72],
  dunkel: [.74, .78, 1.02]
},
  NAME = { rot: 'rot', orange: 'orange', gold: 'golden', rosa: 'rosa', violett: 'violett', blau: 'blau', gruen: 'grün', dunkel: 'dunkel' };

export const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
/* Himmel: Licht, das an Luft und Dunst gestreut wird, für jede Blickrichtung aufsummiert */
export const HIMMEL = /* glsl */`varying vec2 vUv; uniform vec3 licht; const float RE=6360., RA=6460.;
float bis(vec3 o, vec3 d, float r){ float b=dot(o,d), h=b*b-dot(o,o)+r*r; return h<0.?-1.:-b+sqrt(h); }
void main(){
  ${ZEILE[0]}
  luft*=1e-3; const float dunst=3.4e-3; const vec3 ozon=vec3(.65e-3,1.881e-3,.085e-3); float e=vUv.y*vUv.y*1.5708, a=vUv.x*3.14159; vec3 rd=vec3(sin(a)*cos(e),sin(e),-cos(a)*cos(e)), ro=vec3(0.,RE+.4,0.); float tm=bis(ro,rd,RA), t0=0.; vec3 od=vec3(0.), R=vec3(0.), M=vec3(0.);
  for(int i=0;i<${mobile ? 14 : 20};i++){ float f=(float(i)+1.)/${mobile ? '14.' : '20.'}, t1=tm*f*f, dt=t1-t0; vec3 p=ro+rd*(t0+t1)*.5; t0=t1; float h=length(p)-RE; vec3 d=vec3(exp(-h/8.),exp(-h/1.2),max(0.,1.-abs(h-25.)/15.))*dt; od+=d; float b=dot(p,licht), q=b*b-dot(p,p)+(RE-1.)*(RE-1.); if(q>0.&&b<0.) continue; float s=bis(p,licht,RA)/7.; vec3 o=vec3(0.); for(int j=0;j<7;j++){ float g=length(p+licht*(float(j)+.5)*s)-RE; o+=vec3(exp(-g/8.),exp(-g/1.2),max(0.,1.-abs(g-25.)/15.))*s; } o+=od; vec3 x=exp(-(luft*o.x+dunst*1.1*o.y+ozon*1.4*o.z)); R+=x*d.x; M+=x*d.y; }
  float mu=dot(rd,licht), g=.78; vec3 c=(R*luft*.0597*(1.+mu*mu)+M*dunst*.1194*((1.-g*g)*(1.+mu*mu))/((2.+g*g)*pow(max(1e-4,1.+g*g-2.*g*mu),1.5)))*22.; c+=R*luft*.17; c.g-=max(0.,c.g-mix(c.r,c.b,.52))*.6; gl_FragColor=vec4(c,1.); }`;

const ZUFALL = 'uniform highp sampler2D rausch;' + RAUSCHEN;
/* Vier Bergkämme, einmal als Höhenlinien in eine Textur gezeichnet: Himmel, Spiegelung und Hilfslinien lesen dort nach */
const GRATE = /* glsl */`varying vec2 vUv; ${ZUFALL}float grat(float x, float s, float o){ float v=0.,a=.5; x=x*s+o; for(int i=0;i<8;i++){ float n=1.-abs(n2(vec2(x,o))*2.-1.); v+=n*n*a; x=x*2.07+3.1; a*=.47; } return v; }
void main(){ float x=(vUv.x-.5)*3.2; gl_FragColor=vec4((.040+.185*grat(x,1.6,4.7))*(.17+.83*smoothstep(.03,.62,abs(x-.10))),(.020+.150*grat(x,2.3,21.3))*(.10+.90*smoothstep(.05,.66,abs(x-.09))),(.008+.110*grat(x,2.9,33.9))*(.05+.95*smoothstep(.08,.72,abs(x-.08))),(.003+.070*grat(x,3.7,40.9))*smoothstep(.16,1.05,abs(x+.0)*1.2)); }`;
/* Wolken: Haufenwolken zwischen 1.1 und 4.6 km Höhe und darüber feine Federwolken, Schritt für Schritt durchquert, von der tiefen Sonne beleuchtet.
   Das Ergebnis liegt als Rundbild bereit (rechts/links × oben/unten), jedes Bild erneuert ein Viertel der Kacheln. */
const WEITE = 2.3, HOEHE = 1.02;
const WOLKEN = /* glsl */`varying vec2 vUv; uniform sampler2D sky; uniform vec3 licht, wolkl, sonne, ton; uniform float t, nacht, hell, tonk, phase, weg, alles, spar; ${ZUFALL}
float rauschen(vec3 p){ float s=0.,a=.5; for(int i=0;i<${mobile ? 4 : 5};i++){ s+=a*n3(p); p=p*2.03+vec3(7.,3.,5.); a*=.5; } return s*1.02; }
vec3 himmelf(vec3 d){ vec2 u=vec2(acos(clamp(dot(normalize(vec2(d.x,-d.z)+1e-5),vec2(0.,1.)),-1.,1.))/3.14159,sqrt(asin(clamp(d.y,.0015,1.))/1.5708)); return textureLod(sky,u,0.).rgb*hell+vec3(.0068,.0145,.0390)*nacht; }
float dichte(vec3 p){ float h=(p.y-1.1)/3.5; if(h<0.||h>1.) return 0.; float wetter=n2(p.xz*.085+vec2(3.7,1.3))*.62+n2(p.xz*.21+9.)*.38; vec2 r=p.xz/length(p.xz)-licht.xz/length(licht.xz); float gasse=smoothstep(.02,.34,length(r)); /* zur Sonne hin bleibt eine Gasse frei */ float turm=mix(.16,1.,smoothstep(.40,.72,wetter)); vec3 q=p*vec3(.44,.62,.44)+vec3(t*.010,-t*.004,t*.006); ${ZEILE[3]}
  float form=smoothstep(.0,.05,h)*smoothstep(turm,turm*.35,h)*smoothstep(.36,.60,wetter)*gasse; return max(0.,wolke-(1.-form)*.92)*form; }
void main(){ vec2 k=floor(gl_FragCoord.xy/16.); if(alles<.5&&mod(k.x+k.y*2.,4.)!=phase) discard;
  float az=(vUv.x-.5)*${WEITE.toFixed(2)}, el=vUv.y*${HOEHE.toFixed(2)}; vec3 d=vec3(sin(az)*cos(el),sin(el),-cos(az)*cos(el)); float mu=dot(d,licht), j=korn(gl_FragCoord.xy,t*3.); vec3 s=vec3(0.); float T=1.;
  float e=max(d.y,.012), a=1.1/e, b=min(4.6/e,58.); float vor=.62*pow(max(mu,0.),7.)*1.9+.30, saum=pow(max(mu,0.),40.)*3.4; vec3 am=himmelf(vec3(-licht.x*.3,.75,.6))*.75+himmelf(vec3(d.x,.12,d.z))*.45;
  if(a<b){ int N=int(${mobile ? '22.' : '40.'}*spar); float dt=(b-a)/float(N); vec3 v0=vec3(0.,0.,-weg*.001); for(int i=0;i<N;i++){ float x=a+(float(i)+j)*dt; vec3 p=d*x+v0; float g=dichte(p); if(g<.004) continue; float od=0.; vec3 lr=normalize(licht+vec3(0.,.045,0.)); for(int m=0;m<4;m++){ float w=.16*pow(2.1,float(m)); od+=dichte(p+lr*w)*w*1.15; } float sch=max(exp(-od*3.1),.34*exp(-od*.62)), h=clamp((p.y-1.1)/3.5,0.,1.); vec3 f=wolkl*sch*(vor+saum*exp(-od*4.5))+am*(.34+.62*h); float w=1.-exp(-g*dt*3.4); float dunst=1.-exp(-x*.021); f=mix(f,himmelf(normalize(vec3(d.x,max(d.y,.02),d.z)))+wolkl*.05*pow(max(mu,0.),9.),dunst); s+=T*w*f; T*=1.-w; if(T<.02) break; } }
  /* Federwolken in 9 km Höhe: lange, vom Wind gekämmte Fasern. Sie leuchten am längsten nach */
  vec2 q=d.xz/(d.y+.085)*vec2(.55,.9)+vec2(t*.004,weg*.0006); q=mat2(.86,.5,-.5,.86)*q; q+=(vec2(n2(q*.9),n2(q*.9+9.))-.5)*.34; float fa=n2(q*vec2(1.1,3.2))*.40+n2(q*vec2(2.6,11.))*.27+n2(q*vec2(5.5,29.)+3.)*.19+n2(q*vec2(11.,63.))*.14, ci=smoothstep(.44,.80,fa)*smoothstep(.30,.62,n2(q*.55+4.))*smoothstep(.02,.14,d.y)*smoothstep(1.1,.5,d.y); s+=T*ci*.62*(wolkl*(.34+1.5*pow(max(mu,0.),10.))+am*.35); T*=1.-ci*.34;
  s=mix(s,dot(s,vec3(.3,.55,.15))*ton*1.25,tonk*.45); gl_FragColor=vec4(min(s,vec3(30.)),T); }`;
/* Alles über dem Horizont, einmal für den Blick und einmal für die Spiegelung. Die zweite Fassung kommt ohne Ableitungen aus:
   Sonst rollt der Übersetzer unter Windows alle Schleifen aus und braucht beim ersten Besuch acht Sekunden. */
const OBEN = (name, fein) => /* glsl */`vec3 ${name}(vec3 blick){ const float fein=${fein ? '1.' : '0.'};
  float hoehe=blick.y/-min(blick.z,-.05), x=blick.x/-min(blick.z,-.05); vec3 roh=himmelf(blick), c=roh*an.x;
  vec3 o=c; c=vec3(0.); ${ZEILE[1]}
  float sch=smoothstep(1.-1e-4*gross,1.-(gross>1.01?.86e-4:.4e-4)*gross,dot(blick,licht)); c=o+(c*.35+sonne*sch*${mobile ? '9.' : '14.'}/(1.+(gross-1.)*.42))*an.y; float mu=max(dot(blick,licht),0.); 
  if(nacht>.01){ vec3 q; float k0; for(int k=0;k<2;k++){ float s=k==0?110.:210.; q=blick*s; vec3 i=floor(q), f=fract(q)-.5; float h=h2(i.xy+i.z*17.+float(k)*31.); if(h>.972){ vec3 r=vec3(h2(i.xy+i.z*3.1),h2(i.yz+i.x*5.7),h2(i.zx+i.y*7.3))-.5; k0=pow(fract(h*937.),4.); c+=vec3(.75,.86,1.)*k0*3.2*fein*smoothstep(.17,.0,length(f-r*.5))*(.75+.25*sin(t*(1.+h*4.)+h*600.))*nacht*smoothstep(.0,.14,blick.y)*(1.-satz*.55); } } }
  if(an.w>.002&&blick.y>.0){ vec4 w=wolken(blick); c=c*mix(1.,w.a,an.w)+w.rgb*an.w; ${fein ? `if(sonne.r>.05){ float z=0., jj=korn(gl_FragCoord.xy,t); vec2 a=wuv(blick), b=wuv(licht); for(int i=0;i<${mobile ? 6 : 12};i++) z+=textureLod(wolkt,mix(a,b,(float(i)+jj)/${mobile ? '6.' : '12.'}*.92),0.).a; z*=${mobile ? '1./6.' : '1./12.'}; c+=sonne*an.w*pow(mu,7.)*.030*z*z*smoothstep(.0,.05,licht.y+.03); } /* Strahlen: wie viel Sonne auf dem Weg hierher durch die Lücken kam */` : ''} }
  if(satz>.002){ vec2 u=(vec2(x,hoehe)-feld.xy)/(feld.zw-feld.xy); if(u.x>0.&&u.y>0.&&u.x<1.&&u.y<1.){ vec2 e=textureLod(schrift,u,0.).rg; float da=smoothstep(e.g+.02,e.g-.10,1.-pow(1.-satz,1.)*1.15); da=smoothstep(0.,.12,satz*1.15-e.g); float kern=smoothstep(.80,.97,e.r), hof=pow(e.r,3.2); if(fein<.5){ kern=smoothstep(.25,1.,e.r)*.55; hof=e.r*1.6; } c+=(vec3(1.05,1.0,.90)*kern*1.15+vec3(.42,.58,1.)*hof*.20)*da*(.9+.1*sin(t*1.7+x*30.)); } }
  if(berge>.002||linien>.002) for(int l=0;l<4;l++){ kammlage=float(l); ${ZEILE[4]} float f=${fein ? 'fwidth(hoehe)*1.2+1e-5' : '.0022'}, m=smoothstep(-f,f,berg)*berge; if(m<.001${fein ? '&&linien<.002' : ''}) continue; float luftig=l==0?.62:l==1?.40:l==2?.20:.05; vec3 rand=himmelf(normalize(vec3(blick.x,.014,blick.z))), kalt=himmelf(vec3(blick.x*.5,.55,-.8)); float g=dot(rand,vec3(.3,.55,.15)); rand=mix(rand,vec3(g)*vec3(1.10,.94,.98),.34);
    vec3 dunkel=kalt*mix(.075,.16,nacht)+vec3(.0008,.0012,.0024); ${fein ? `/* Rippen und Rinnen laufen vom Grat herunter, die der Sonne zugewandte Seite bekommt Licht */
    float s=l==0?9.:l==1?13.:l==2?19.:27., tief=max(berg,0.)*s; vec2 z=vec2(x*s+(n2(vec2(x*s*.7,tief*1.6))-.5)*(.5+tief*.9),tief*.55); float r0=1.-abs(n2(z+l2v(l))*2.-1.), r1=1.-abs(n2((z+vec2(.10*sign(licht.x-x),0.))+l2v(l))*2.-1.), r2=n2(z*vec2(3.7,2.6)+l2v(l)); float li=clamp(.5+(r0-r1)*2.2+(r2-.5)*.7,0.,1.); dunkel*=.35+1.3*li; dunkel+=wolkl*.034*li*li*(l==0?1.5:1.)*smoothstep(-.09,.05,licht.y)*(1.-nacht)*exp(-tief*.5); if(l>1) dunkel*=.72+.5*n2(vec2(x*s*9.,hoehe*s*14.));` : ''}
    vec3 b=mix(dunkel,rand*(l==0?.74:l==1?.62:.50),clamp(luftig*(.55+.80*exp(-max(hoehe,0.)*(l<2?22.:40.))),0.,.90)*(1.-nacht*.35))+sonne*.010*pow(mu,20.)*luftig;
    if(nacht>.01&&l>0){ vec2 z=vec2(x*(l==1?170.:l==2?130.:90.),hoehe*(l==1?230.:l==2?180.:140.)); vec2 i=floor(z); float h=h2(i+float(l)*71.); if(h>(l==1?.93:.92)&&hoehe<(l==1?.026:.018)){ float r=length(fract(z)-.5); b+=vec3(1.,.66,.30)*smoothstep(.42,.05,r)*smoothstep(h,h+.02,.90+nacht*.12)*(.5+h2(i+3.)*1.1)*(.85+.15*sin(t*1.3+h*90.)); } }
    c=mix(c,b,m); ${fein ? 'c+=vec3(.42,.55,.70)*.55*linie(berg)*linien*(1.-berge);' : ''} }
  /* Sternschnuppen, sobald es dunkel ist */
  ${fein ? 'if(nacht>.5) for(int i=0;i<2;i++){ float T=t*.23+float(i)*.47, n=floor(T), f=fract(T)*5.; vec2 a=vec2(h2(vec2(n,float(i)))*1.5-.75,.42+.34*h2(vec2(n,7.+float(i)))), r=normalize(vec2(h2(vec2(n,3.))-.5,-.34)); vec2 q=vec2(x,hoehe)-a-r*f*.42; float l=dot(q,-r), b=length(q+r*l); if(f<1.&&hoehe>.12) c+=vec3(.9,.95,1.)*nacht*1.7*smoothstep(.0028,.0,b)*smoothstep(-.003,.004,l)*exp(-max(l,0.)*15.)*sin(f*3.1416); }' : ''}
  return c; }
`;
const BILD = /* glsl */`
varying vec3 vR; uniform sampler2D sky, schrift, grate, wolkt; uniform vec3 licht, sonne, wolkl, ton; uniform vec4 feld, an; uniform float frei, berge, t, nacht, hell, linien, satz, px, tonk, weit, hoch, weg, gross;
${ZUFALL}float kammlage=0.;
float kamm(float x){ vec4 k=textureLod(grate,vec2(x/3.2+.5,.5),0.); return kammlage<.5?k.x:kammlage<1.5?k.y:kammlage<2.5?k.z:k.w; }
vec2 l2v(int l){ return vec2(float(l)*17.3,float(l)*5.1); }
vec2 wuv(vec3 d){ return vec2(atan(d.x,-d.z)/${WEITE.toFixed(2)}+.5,max(asin(clamp(d.y,-1.,1.)),.002)/${HOEHE.toFixed(2)}); }
vec4 wolken(vec3 d){ return textureLod(wolkt,wuv(d),0.); }
vec3 himmelf(vec3 d){ vec2 u=vec2(acos(clamp(dot(normalize(vec2(d.x,-d.z)+1e-5),vec2(0.,1.)),-1.,1.))/3.14159, sqrt(max(d.y,0.004)/1.)); u.y=sqrt(asin(clamp(d.y,.0015,1.))/1.5708); vec3 c=textureLod(sky,u,0.).rgb; float l=dot(c,vec3(.3,.55,.15)); return mix(c,l*ton*1.25,tonk*.55*smoothstep(-.1,.9,-d.z))*hell+vec3(.0068,.0145,.0390)*nacht*(1.-.55*smoothstep(0.,.8,d.y))*(1.+.9*exp(-max(d.y,0.)*9.)); }
float linie(float d){ return smoothstep(1.6,.2,abs(d)/max(fwidth(d),1e-6)); }
${OBEN('oben', true)}${OBEN('spiegel', false)}void main(){ vec3 blick=normalize(vR); vec3 c;
  if(blick.y>=0.){ c=oben(blick); float r=acos(clamp(dot(blick,licht),-1.,1.)); c+=vec3(.55,.62,.70)*(linie(r-.075)+.5*linie(r-.15)*step(.5,fract(atan(blick.x-licht.x,blick.y-licht.y)*9.)))*linien*(1.-an.y);
    float az=atan(blick.x,-blick.z)*7.6394, el=asin(blick.y)*11.459; c+=vec3(.20,.29,.40)*.26*(linie(fract(az+.5)-.5)+linie(fract(el+.5)-.5))*linien*(1.-an.x)*smoothstep(.75,.0,blick.y); }
  else { float d=hoch/max(-blick.y,1e-4); vec2 p=blick.xz*d+vec2(0.,-t*.05-weg); vec2 s=vec2(0.); float roh=0., wp=d*px/max(-blick.y,.02); /* Steigungen vieler Wellen; was kleiner als ein Bildpunkt ist, wird zu Rauheit */
    for(int i=0;i<${mobile ? 14 : 22};i++){ float f=float(i), k=.35*pow(1.34,f), wi=1.5708+(h2(vec2(f,3.))-.5)*2.4; vec2 r=vec2(cos(wi),sin(wi)); ${ZEILE[2]} float st=.030*pow(.985,f)*(.6+.8*h2(vec2(f,8.))), sicht=exp(-pow(k*wp*.45,2.)); s+=r*w*st*sicht; roh+=st*st*(1.-sicht)*.5; }
    float flaute=.55+.75*smoothstep(.35,.65,n2(p*vec2(.012,.05)+t*.01)); s*=flaute; float sig=sqrt(roh)*flaute*.85+.004; vec3 n=normalize(vec3(-s.x,1.,-s.y)); float F=.02+.98*pow(1.-clamp(dot(n,-blick),0.,1.),5.); F=min(F,.93); vec3 sp=vec3(0.); float j=h2(gl_FragCoord.xy); for(int i=0;i<${mobile ? 4 : 7};i++){ float o=(float(i)+j-${mobile ? '2.' : '3.5'})*sig*${mobile ? '1.25' : '.75'}; vec3 q=reflect(blick,normalize(n+vec3(0.,0.,o))); q.y=abs(q.y)+.0008; sp+=min(spiegel(normalize(q)),vec3(3.)); } sp*=${mobile ? '.25' : '1./7.'};
    vec3 H=normalize(licht-blick); vec2 hs=H.xz/max(H.y,.05)+s, sg=vec2(sig*.75+.012,sig*1.3+.016); float gl=exp(-.5*dot(hs/sg,hs/sg))/(6.283*sg.x*sg.y); vec3 tief=himmelf(vec3(0.,.7,-.7))*vec3(.05,.10,.11); vec3 wa=mix(tief,sp*vec3(.95,.97,1.),F)+sonne*gl*.012*F*an.y*frei;
    float dunstf=1.-exp(-d*.00035); wa=mix(wa,himmelf(normalize(vec3(blick.x,.01,blick.z)))*.6*max(an.x,0.),dunstf*.8*(1.-nacht*.7)); c=wa*an.z; vec2 gi=p*.5; float gl2=max(linie(fract(gi.x+.5)-.5),linie(fract(gi.y+.5)-.5)); c+=vec3(.20,.29,.40)*.65*gl2*exp(-d*.035)*linien*(1.-an.z); }
  c+=vec3(.55,.62,.70)*.8*linie(blick.y)*linien*(1.-berge); gl_FragColor=vec4(min(max(c,0.),vec3(40.)),1.); }`;

/* Farbe von Sonne und Wolkenlicht für einen Sonnenstand, dazu die Belichtung, mit der man noch etwas sieht */
export function tageslicht(el) {
  const luft = (g) => {
    const s = Math.sin(Math.max(g, -1.2) * Math.PI / 180),
      m = 1 / (Math.max(s, 0) + .15 * (Math.max(g, -.45) + 3.885) ** -1.253);
    return [.0464, .108, .265].map((b) => Math.exp(-b * m * .92 - .010 * m));
  };
  return {
    sonne: luft(el),
    wolke: luft(el + 1.6),
    hell: lerp(lerp(.36, 1.75, smooth(6, -.6, el)), 5.2, smooth(-.2, -7, el)) * (1 - smooth(-7, -14, el) * .45)
  };
}
/* Segelboote: Rumpf, Mast, zwei Segel, jedes Boot eine Instanz. Einheit Meter, Wasserlinie bei y = 0. art: 0 Rumpf, 1 Segel, 2 Mast, 3 Licht */
function boote(liste, u) {
  const P = [],
    A = [],
    tri = (k, ...p) => {
      P.push(...p.flat());
      for (let i = 0; i < p.length; i++) A.push(k);
    },
    vier = (k, a, b, c, d) => tri(k, a, b, c, a, c, d);
  const R = [[-4.2, .75, .85], [-2.4, 1.15, .8], [0, 1.35, .82], [2.4, .95, .95], [4.7, .04, 1.2]];
  for (let i = 0; i < 4; i++) for (const s of [1, -1]) {
    const [x0, b0, h0] = R[i], [x1, b1, h1] = R[i + 1];
    vier(0, [x0, h0, b0 * s], [x1, h1, b1 * s], [x1, -.2, b1 * .55 * s], [x0, -.2, b0 * .6 * s]);
    tri(0, [x0, h0, b0 * s], [x1, h1, b1 * s], [x1, h1, 0]);
    tri(0, [x0, h0, b0 * s], [x1, h1, 0], [x0, h0, 0]);
  }
  vier(0, [-4.2, .85, .75], [-4.2, .85, -.75], [-4.2, -.2, -.45], [-4.2, -.2, .45]);
  vier(0, [-1.8, 1.35, .6], [1.4, 1.45, .5], [1.6, .9, .6], [-2, .85, .7]);
  vier(0, [-1.8, 1.35, -.6], [1.4, 1.45, -.5], [1.6, .9, -.6], [-2, .85, -.7]);
  vier(0, [-1.8, 1.35, .6], [1.4, 1.45, .5], [1.4, 1.45, -.5], [-1.8, 1.35, -.6]);
  for (const [x, z] of [[.07, 0], [0, .07]]) vier(2, [.7 - x, .8, -z], [.7 + x, .8, z], [.7 + x * .6, 12.2, z * .6], [.7 - x * .6, 12.2, -z * .6]);
  vier(2, [.7, 1.75, .05], [-3.9, 1.6, .05], [-3.9, 1.48, -.05], [.7, 1.6, -.05]);
  const segel = (f) => {
    const n = 9;
    for (let i = 0; i < n; i++) for (let j = 0; j < 5; j++) vier(1, f(i / n, j / 5), f((i + 1) / n, j / 5), f((i + 1) / n, (j + 1) / 5), f(i / n, (j + 1) / 5));
  };
  segel((h, b) => {
    const w = 4.5 * (1 - h) ** .82 + .12, k = b * w;
    return [.55 - k, 1.9 + h * 10, Math.sin(b * 2.6) * .55 * (1 - h * .6)];
  });
  segel((h, b) => {
    const x0 = 4.5 - 3.7 * h, w = 4.3 * (1 - h);
    return [x0 - b * w * .95, 1.35 + h * 9.4 + b * .5 * (1 - h), Math.sin(b * 2.5) * .7 * (1 - h * .7)];
  });
  vier(3, [.55, 12.2, 0], [.85, 12.2, 0], [.85, 12.5, 0], [.55, 12.5, 0]);
  vier(3, [.7, 12.2, -.15], [.7, 12.2, .15], [.7, 12.5, .15], [.7, 12.5, -.15]);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3));
  g.setAttribute('art', new THREE.BufferAttribute(new Float32Array(A), 1));
  g.setAttribute('b', new THREE.InstancedBufferAttribute(new Float32Array(liste.flat()), 4));
  g.instanceCount = liste.length;
  const bau = (sp) => {
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: u,
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: !sp,
      vertexShader: `attribute float art; attribute vec4 b; uniform float t, weg, hoch; varying float k, tief; varying vec3 p0; varying vec3 ort; void main(){ k=art; p0=position; vec3 p=position; float n=.13+.035*sin(t*.9+b.x), m=.02*sin(t*1.3+b.y); p.yz=mat2(cos(n),sin(n),-sin(n),cos(n))*p.yz; p.xy=mat2(cos(m),-sin(m),sin(m),cos(m))*p.xy; p.y+=.07*sin(t*1.1+b.x*3.); p.xz=mat2(cos(b.w),-sin(b.w),sin(b.w),cos(b.w))*p.xz; p*=b.z; ${sp ? 'p.x+=(sin(p.y*2.1+t*2.4)*.13+sin(p.y*5.3-t*3.1)*.06)*(.4+p.y*.22); p.y=-p.y*1.04;' : ''} p+=vec3(b.x+2.*sin(t*.07+b.y),-hoch,-b.y+weg); ort=p; tief=length(p); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: `uniform vec3 licht, wolkl, sonne, rand, kalt; uniform float nacht, da; varying float k, tief; varying vec3 p0, ort; void main(){ if(ort.z>-.6) discard; vec3 v=normalize(ort); float mu=max(0.,dot(v,licht)); vec3 c; if(k<.5) c=kalt*(.10+.10*smoothstep(.2,1.2,p0.y))+wolkl*.010; else if(k<1.5){ float naht=smoothstep(.0,.06,abs(fract(p0.y*.62)-.5)*.5); c=kalt*.55+wolkl*(.16+.62*pow(mu,5.)+.5*pow(mu,40.))*vec3(1.,.90,.76); c*=mix(.80,1.,naht)*(.80+.28*smoothstep(-3.6,4.2,p0.x)+.10*sin(p0.x*2.1+p0.y*.55)); /* Bahnen, Bauch und feine Falten */ } else if(k<2.5) c=kalt*.12; else c=mix(kalt*.2,vec3(3.2,2.3,1.2),nacht); float dunst=1.-exp(-tief*.0011); c=mix(c,rand*.8,dunst); float a=da*smoothstep(1500.,1100.,tief); ${sp ? 'a*=.50*exp(-p0.y*.10); c*=.62;' : ''} gl_FragColor=vec4(c,a); }`
    }));
    m.frustumCulled = false;
    m.renderOrder = sp ? 0 : 1;
    return m;
  };
  return [bau(true), bau(false)];
}
/* Gänse im Keil; tt ist die jetzige Zeit, dadurch zeigt der Unterschied zweier Zeitpunkte nur die Flugrichtung */
const KEIL = 'vec3 ort(float t, vec4 a){ float s=mod(nr,2.)<.5?1.:-1., k=floor((nr+1.)*.5); return lage+vec3(s*k*1.25+sin(t*.7+a.x*20.)*.16,-k*.10+sin(t*1.1+a.y*20.)*.14,k*1.15+sin(t*.6+a.z*20.)*.2)+kurs*(t-tt); }',
  FLUEGEL = 'float schlag(float t, vec4 a){ return sin(t*8.2-nr*.55+a.w*1.4)*.62+.08; }';
export class Abend extends Welt {
  async init() {
    this.film = true;
    this.zug = 0;
    this.look = { exposure: 1, bloom: .34, radius: .85, threshold: .9, vig: .35, ca: .0015, grain: .045, sat: 1.06 };
    const S = this.scene, C = this.camera, R = this.stage.renderer;
    C.fov = 46;
    C.near = .1;
    C.far = 3000;
    S.background = null;
    const e = this.el;
    this.rt = new THREE.WebGLRenderTarget(mobile ? 96 : 160, mobile ? 64 : 112, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    const rg = new THREE.WebGLRenderTarget(4096, 1, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.stage.blit(new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: GRATE, uniforms: { rausch: { value: rauschbild() } }, depthTest: false, depthWrite: false }), rg);
    this.mH = new THREE.ShaderMaterial({
      uniforms: { licht: { value: new THREE.Vector3(0, .1, -1) } },
      vertexShader: VS,
      fragmentShader: HIMMEL,
      depthTest: false,
      depthWrite: false
    });
    this.elAlt = 99;
    /* Antwort als Schriftzug; breit eine Zeile, hochkant zwei */
    const bau = (zeilen, h) => {
      const z = [];
      zeilen.forEach((s, i) => z.push(...schreibe(s, -breite(s, h) / 2, -i * h * 1.55, h, { saat: 5 + i })));
      return z;
    },
      eine = [ANTWORT.join(' ')],
      H1 = 1,
      b1 = breite(eine[0], 1),
      b2 = Math.max(...ANTWORT.map((s) => breite(s, 1)));
    this.fassung = [[eine, b1], [ANTWORT, b2]].map(([z, b]) => {
      const zu = bau(z, H1),
        n = z.length,
        F = [-b / 2 - .5, -.75 - (n - 1) * 1.55, b / 2 + .5, 1.45],
        W = mobile ? 1024 : 2048;
      return { F, b, rt: backe(R, takte(zu, 0, 1, .3), F, W, Math.round(W * (F[3] - F[1]) / (F[2] - F[0])), .30), zu };
    });
    this.u = {
      sky: { value: this.rt.texture },
      grate: { value: rg.texture },
      rausch: { value: rauschbild() },
      wolkt: { value: null },
      schrift: { value: this.fassung[0].rt.texture },
      licht: { value: this.mH.uniforms.licht.value },
      sonne: { value: new THREE.Vector3() },
      wolkl: { value: new THREE.Vector3() },
      ton: { value: new THREE.Vector3(1, 1, 1) },
      tonk: { value: 0 },
      feld: { value: new THREE.Vector4() },
      an: { value: new THREE.Vector4() },
      berge: { value: 0 },
      t: { value: 0 },
      nacht: { value: 0 },
      hell: { value: 1 },
      linien: { value: 1 },
      satz: { value: 0 },
      px: { value: .001 },
      weit: { value: 1 },
      hoch: { value: 1.7 },
      weg: { value: 0 },
      frei: { value: 1 },
      gross: { value: 1 }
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
    /* Wolken als Rundbild, jedes Mal ein Viertel neu und weich über das alte gelegt */
    this.rw = new THREE.WebGLRenderTarget(mobile ? 640 : 1536, mobile ? 256 : 576, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.u.wolkt.value = this.rw.texture;
    this.mW = new THREE.ShaderMaterial({
      uniforms: {
        spar: this.stage.uSpar,
        ...Object.fromEntries(['sky', 'rausch', 'licht', 'sonne', 'wolkl', 'ton', 'tonk', 't', 'nacht', 'hell', 'weg'].map((k) => [k, this.u[k]])),
        phase: { value: 0 },
        alles: { value: 1 }
      },
      vertexShader: VS,
      fragmentShader: WOLKEN,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      blending: THREE.CustomBlending,
      blendSrc: THREE.ConstantAlphaFactor,
      blendDst: THREE.OneMinusConstantAlphaFactor,
      blendAlpha: 1
    });
    this.wn = 0;
    this.wel = 99;
    /* Boote, Gänse, Gischt */
    const uB = this.uB = {
      licht: this.u.licht,
      wolkl: this.u.wolkl,
      sonne: this.u.sonne,
      nacht: this.u.nacht,
      t: this.u.t,
      weg: this.u.weg,
      hoch: this.u.hoch,
      rand: { value: new THREE.Vector3() },
      kalt: { value: new THREE.Vector3() },
      da: { value: 0 }
    };
    this.bo = boote([[30, 118, 1, .5], [-34, 205, 1.05, 2.6], [21, 330, .95, 2.9], [-58, 420, 1.1, .2], [-20, 560, 1, .7], [44, 690, 1.15, 2.4], [-24, 905, 1, 2.8], [19, 1040, 1, .35], [66, 1190, 1.2, 2.7], [-70, 1500, 1.2, .5], [92, 1760, 1.2, 2.6], [-150, 1980, 1.3, .3]], uB);
    S.add(...this.bo);
    this.ga = schwarm(mobile ? 9 : 13, 'uniform vec3 lage, kurs; uniform float tt; ' + KEIL, FLUEGEL, { spann: 1.7, saat: 4 });
    const ug = this.ug = this.ga.material.uniforms;
    ug.lage = { value: new THREE.Vector3(0, 0, -60) };
    ug.kurs = { value: new THREE.Vector3(0, 0, -9) };
    ug.tt = { value: 0 };
    this.ga.renderOrder = 2;
    S.add(this.ga);
    this.gi = kristalle(mobile ? 160 : 420, 16, { saat: 6, dicke: .8 });
    this.gi.renderOrder = 2;
    S.add(this.gi);
    /* Sterne, die sich zur Schrift sammeln, und ihr Spiegelbild */
    const N = mobile ? 1300 : 3000,
      r = rng(12),
      P = new Float32Array(N * 3),
      Z = [new Float32Array(N * 3), new Float32Array(N * 3)];
    for (let i = 0; i < N; i++) {
      const a = (r() - .5) * 2.3, el = .02 + r() ** .8 * .95;
      P.set([Math.tan(a * .55) * 1.05, Math.tan(el * .75), r()], i * 3);
    }
    this.fassung.forEach((f, v) => {
      const L2 = [];
      let ges = 0;
      for (const z of f.zu) for (let i = 1; i < z.length; i++) {
        const d = Math.hypot(z[i][0] - z[i - 1][0], z[i][1] - z[i - 1][1]);
        ges += d;
        L2.push([ges, z[i - 1], z[i]]);
      }
      for (let i = 0; i < N; i++) {
        const s = (i + r()) / N * ges;
        let a = 0, b = L2.length - 1;
        while (a < b) {
          const m = (a + b) >> 1;
          L2[m][0] < s ? (a = m + 1) : (b = m);
        }
        const u = r();
        Z[v].set([lerp(L2[a][1][0], L2[a][2][0], u) + (r() - .5) * .07, lerp(L2[a][1][1], L2[a][2][1], u) + (r() - .5) * .07, i / N], i * 3);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setAttribute('z0', new THREE.BufferAttribute(Z[0], 3));
    g.setAttribute('z1', new THREE.BufferAttribute(Z[1], 3));
    this.uP = {
      t: this.u.t,
      auf: { value: 0 },
      da: { value: 0 },
      zwei: { value: 0 },
      lage: { value: new THREE.Vector3() },
      h: { value: 900 },
      glanz: { value: 1 }
    };
    const pm = (sp) => {
      const m = new THREE.Points(g, new THREE.ShaderMaterial({
        uniforms: this.uP,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `attribute vec3 z0,z1; uniform float t,auf,da,zwei,h; uniform vec3 lage; varying float a; void main(){ vec3 z=mix(z0,z1,zwei); vec2 ziel=lage.xy+z.xy*lage.z; float e=smoothstep(z.z*.62,z.z*.62+.38,auf); vec2 p=mix(position.xy,ziel,e); vec2 q=ziel-position.xy; p+=vec2(-q.y,q.x)*sin(e*3.1416)*(position.z-.35)*.55; float fl=.72+.28*sin(t*(1.+position.z*3.)+position.z*70.); vec3 d=vec3(p,-1.); ${sp ? 'd.y=-d.y; d.x+=sin(d.y*190.+t*2.2+position.z*9.)*.0035*(1.+4.*abs(d.y)); d.y*=1.+(position.z-.5)*.22;' : ''} gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*d*100.,1.); gl_PointSize=h*(.0016+.0030*pow(position.z,5.)+.0012*sin(e*3.1416))*${sp ? '1.5' : '1.'}; a=da*fl*mix(.35+.65*position.z,.80,e)*${sp ? '.16' : '1.'}; }`,
        fragmentShader: 'varying float a; void main(){ float d=length(gl_PointCoord-.5)*2.; float g=exp(-d*d*4.)-.018; if(g<0.) discard; gl_FragColor=vec4(vec3(.92,.95,1.)*g*a*1.5,1.); }'
      }));
      m.frustumCulled = false;
      m.renderOrder = 3;
      S.add(m);
      return m;
    };
    this.st = [pm(false), pm(true)];
    /* Programmzeilen */
    const c = e.querySelector('[data-code]');
    this.zl = ZEILE.map((z, i) => {
      const s = document.createElement('li');
      s.innerHTML = '<p><b></b> <span></span></p><code></code>';
      s.querySelector('b').textContent = ue(ERKLAERT[i][0]);
      s.querySelector('span').textContent = ue(ERKLAERT[i][1]);
      s.lastElementChild.textContent = z;
      c.append(s);
      return s;
    });
    this.ct = e.querySelector('[data-codetext]');
    this.nr = -2;
    this.ph = 0;
  }
  resize(w, h, s) {
    super.resize(w, h, s);
    if (!this.u) return;
    const br = this.breit, f = this.fassung[br ? 0 : 1], C = this.camera;
    C.fov = br ? 46 : 62;
    C.updateProjectionMatrix();
    const tan = Math.tan(C.fov * Math.PI / 360),
      hw = tan * w / h,
      m = Math.min((br ? 1.46 : 1.72) * hw / f.b, br ? .17 : .2),
      y = br ? .285 : .50;
    this.uP.lage.value.set(0, y, m);
    this.u.feld.value.set(f.F[0] * m, y + f.F[1] * m, f.F[2] * m, y + f.F[3] * m);
    this.u.schrift.value = f.rt.texture;
    this.uP.zwei.value = br ? 0 : 1;
    this.uP.h.value = h * (this.stage.scale || 1);
    this.u.px.value = 2 * tan / (h * (this.stage.scale || 1));
  }
  texturen = [];
  update({ p, dt, t, pointer, stage }) {
    const u = this.u,
      C = this.camera,
      br = this.breit,
      f = (a, b) => smooth(a, b, p),
      an = (i) => f(.228 + i * .068, .278 + i * .068);
    u.t.value = reduce ? 6 : t;
    u.an.value.set(an(0), an(1), an(2), an(3));
    u.berge.value = an(4);
    u.linien.value = f(-.02, .05) * (1 - f(.50, .57));
    /* Sonnenstand über den Scroll */
    const K = [[0, 6], [.24, 6], [.56, 4.4], [.66, 2.5], [.74, -.3], [.80, -4.6], [.88, -12], [1, -15]];
    let i = 0;
    while (i < K.length - 2 && p > K[i + 1][0]) i++;
    const el = lerp(K[i][1], K[i + 1][1], clamp((p - K[i][0]) / (K[i + 1][0] - K[i][0]))),
      er = el * Math.PI / 180,
      l = this.mH.uniforms.licht.value.set(Math.sin(.10) * Math.cos(er), Math.sin(er), -Math.cos(.10) * Math.cos(er));
    if (Math.abs(el - this.elAlt) > .02) {
      this.elAlt = el;
      stage.blit(this.mH, this.rt);
    }
    const tele = f(.56, .66),
      { sonne: S } = tageslicht(el - 2.0 * tele),
      { wolke: W } = tageslicht(el - 1.4 * tele),
      hell = tageslicht(el).hell * (1 - .22 * tele * smooth(-.5, 1.5, el)),
      sicht = smooth(-1.1, .1, el),
      wi = smooth(-6.5, -.5, el);
    u.frei.value = lerp(smooth(-1.2, .2, el), smooth(.6, 2.2, el), u.berge.value);
    u.sonne.value.set(...S).multiplyScalar(11 * sicht);
    u.wolkl.value.set(...W).multiplyScalar(5.2 * wi);
    u.hell.value = hell;
    u.nacht.value = f(.79, .89);
    const w = stage.himmelwort, T = TOENE[w] || [1, 1, 1], k = reduce ? 1 : 1 - Math.exp(-3 * dt);
    u.ton.value.lerp(new THREE.Vector3(...T), k);
    u.tonk.value += ((w ? 1 : 0) - u.tonk.value) * k;
    /* Sterne sammeln sich */
    this.uP.da.value = f(.80, .87);
    this.uP.auf.value = f(.835, .955);
    u.satz.value = f(.90, .985);
    const sch = reduce ? 0 : 1,
      ho = (br ? .075 : .10 - .17 * f(.17, .22) * (1 - f(.53, .60))) /* hochkant steht der Text unten, also rückt die Sonne darüber */ + f(.80, .93) * (br ? .045 : .13);
    C.position.set(0, 0, 0);
    C.rotation.set(0, 0, 0);
    /* Tiefflug: übers Wasser der Sonne nach, erst weit und schnell, dann mit langer Brennweite, bis sie riesig am Horizont steht */
    const flug = f(.52, .75), zoom = f(.58, .66) * (1 - f(.735, .80));
    u.weg.value = 1500 * flug;
    u.hoch.value = lerp(lerp(1.7, .75, f(.51, .57)), 3.2, f(.60, .74));
    u.gross.value = 1 + 13 * f(.545, .65);
    const F0 = br ? 46 : 62, F1 = F0 + (br ? 16 : 10) * f(.51, .57) * (1 - f(.57, .64)) - (br ? 22 : 28) * zoom;
    if (Math.abs(C.fov - F1) > .01) {
      C.fov = F1;
      C.updateProjectionMatrix();
      u.px.value = 2 * Math.tan(F1 * Math.PI / 360) / (stage.h * (stage.scale || 1));
    }
    C.lookAt((br ? -.02 : 0) + zoom * (br ? .055 : .09) + pointer.x * .035 + Math.sin(t * .11) * .008 * sch, ho + pointer.y * .012 + Math.sin(t * .37) * .0025 * sch - zoom * (br ? .035 : .06), -1);
    if (!reduce) C.rotateZ(Math.sin(flug * 6.28) * .05);
    /* Wolken nachführen */
    const mW = this.mW, neu = Math.abs(el - this.wel) > .8 || this.wn < 2;
    mW.uniforms.alles.value = neu ? 1 : 0;
    mW.uniforms.phase.value = this.wn++ % 4;
    mW.blendAlpha = neu ? 1 : .42;
    this.wel = neu ? el : lerp(this.wel, el, .2);
    if (u.an.value.w > .002 || this.wn < 3) {
      const R = stage.renderer, ac = R.autoClear;
      R.autoClear = false;
      stage.blit(mW, this.rw);
      R.autoClear = ac;
    }
    /* Boote stehen da, sobald es Wasser und Berge gibt; Gänse überholen im Tiefflug und ziehen vor der Sonne durch */
    const uB = this.uB;
    uB.da.value = f(.47, .53);
    for (const b of this.bo) b.visible = uB.da.value > .01;
    const T1 = tageslicht(el), g0 = .30 * wi + .02;
    uB.rand.value.set(...T1.wolke).multiplyScalar(1.3 * g0 * hell).addScalar(.004);
    uB.kalt.value.set(.42, .52, .78).multiplyScalar(.55 * wi + .012);
    const ug = this.ug, fl = clamp((p - .545) / .20);
    ug.t.value = ug.tt.value = u.t.value;
    ug.da.value = smooth(0, .03, fl) * smooth(1, .9, fl);
    this.ga.visible = ug.da.value > .01;
    const gz = lerp(-14, -66, smooth(0, .62, fl)),
      gx = lerp(br ? 15 : 6, br ? 5 : 3, smooth(0, .55, fl)) - smooth(.5, 1, fl) * (br ? 17 : 9);
    ug.lage.value.set(gx, lerp(3.2, br ? 9.5 : 11, smooth(.05, .8, fl)), gz);
    ug.kurs.value.set(-2.5, .5, -9);
    ug.farbe.value.set(.010, .009, .012);
    ug.durch.value.set(...W).multiplyScalar(.10 * wi);
    const ui = this.gi.material.uniforms,
      dw = Math.min(40, Math.max(-40, u.weg.value - (this.wAlt ?? u.weg.value)));
    this.wAlt = u.weg.value;
    this.gw = (((this.gw || 0) - dw) % 16 + 16) % 16;
    this.wt = lerp(this.wt || 0, dw / Math.max(dt, .004), 1 - Math.exp(-8 * dt));
    ui.t.value = u.t.value;
    ui.weg.value.set(0, 0, this.gw);
    ui.zug.value.set(0, 0, -Math.min(2.2, Math.abs(this.wt) * .010));
    ui.asp.value = C.aspect;
    ui.px.value = 1 / (stage.h * (stage.scale || 1));
    ui.da.value = smooth(20, 160, Math.abs(this.wt)) * smooth(2.6, .9, u.hoch.value) * wi;
    ui.farbe.value.set(...W).multiplyScalar(1.5);
    this.gi.visible = ui.da.value > .01;
    /* Zeile und Erklärung */
    let n = -1;
    for (let j = 0; j < 5; j++) if (p > .222 + j * .068) n = j;
    if (n !== this.nr || w !== this.wa) {
      this.nr = n;
      this.wa = w;
      this.zl.forEach((s, j) => {
        s.classList.toggle('an', j === n);
        s.classList.toggle('war', j < n);
      });
      this.ct.textContent = w ? ue('Die Farbe dazu hast du vorhin gewählt: {0}.', ue(NAME[w])) : '';
      if (n >= 0) stage.ton?.ping?.([392, 440, 523, 587, 659][n], 1.4, .05);
    }
  }
}
