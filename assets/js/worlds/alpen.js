/* 08 Kino: 24 Stunden am Matterhorn. Gelände aus amtlichen Höhendaten, Licht und Wolken gerechnet.
   Einheit: Kilometer. x = Osten, z = Süden, Ursprung in der Kartenmitte. */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { Welt, textur } from '../core/welt.js';
import { t as ue } from '../core/sprache.js';
import { karte, weit, gipfel } from '../core/gelaende.js';
import { json, url, rng, smooth, lerp, clamp, mobile, damp, noise, reduce, luft } from '../core/util.js';

const G_HIMMEL = /* glsl */`
vec2 skyUV(vec3 d){ float e = asin(clamp(d.y,-1.,1.))/1.5707963; return vec2(atan(d.x,-d.z)/6.2831853+.5, .5+.5*sign(e)*sqrt(abs(e))); }
vec3 ruhig(vec3 c){ c.g-=max(0.,c.g-mix(c.r,c.b,.52))*.72; return c; }`;
const G_GEL = /* glsl */`
uniform highp sampler2D hW, hG, hS; uniform sampler2D cW, cG, cS, lW, lG, lS; uniform vec3 fG, fS;
float rf(vec2 g, float e){ vec2 d = min(g, 1.-g); return smoothstep(0., e, min(d.x, d.y)); }
vec2 uW(vec2 p){ return p/16.384+.5; }
float hoehe(vec2 p){ vec2 a = textureLod(hW,uW(p),0.).rg; float h = a.r+a.g; vec2 g=(p-fG.xy)/fG.z; float w=rf(g,.06); if(w>0.){ vec2 b=textureLod(hG,g,0.).rg; h=mix(h,b.r+b.g,w);} g=(p-fS.xy)/fS.z; w=rf(g,.08); if(w>0.){ vec2 b=textureLod(hS,g,0.).rg; h=mix(h,b.r+b.g,w);} return h*.001; }
vec3 normale(vec2 p, float e){ return normalize(vec3(hoehe(p-vec2(e,0.))-hoehe(p+vec2(e,0.)), 2.*e, hoehe(p-vec2(0.,e))-hoehe(p+vec2(0.,e)))); }
vec3 farbe(vec2 p){ vec3 c=texture2D(cW,uW(p)).rgb; vec2 g=(p-fG.xy)/fG.z; float w=rf(g,.06); if(w>0.) c=mix(c,texture2D(cG,g).rgb,w); g=(p-fS.xy)/fS.z; w=rf(g,.08); if(w>0.) c=mix(c,texture2D(cS,g).rgb,w); return c; }
vec3 lichtk(vec2 p){ vec3 c=texture2D(lW,uW(p)).rgb; c.rg=mix(vec2(0.,1.),c.rg,rf(uW(p),.05)); /* ausserhalb der Karte steht nichts im Weg der Sonne */ vec2 g=(p-fG.xy)/fG.z; float w=rf(g,.06); if(w>0.) c=mix(c,texture2D(lG,g).rgb,w); g=(p-fS.xy)/fS.z; w=rf(g,.08); if(w>0.) c=mix(c,texture2D(lS,g).rgb,w); return c; }
float hs(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float ns(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 p){ return ns(p)*.5+ns(p*2.03+7.1)*.27+ns(p*4.1+3.3)*.15+ns(p*8.3+1.7)*.08; }`;
const G_LICHT = /* glsl */`
uniform sampler2D sky; uniform vec3 sonne, sfarbe, mond, mfarbe; uniform float T, schneeg, dunst, tag, fd, pxw; uniform sampler2D fels;
float besonnt(vec3 l){ float r=l.r*255., s=l.g*255., d=1.6; return smoothstep(r-d,r+d,T)*(1.-smoothstep(s-d,s+d,T))*step(.004,abs(l.r-l.g)+step(l.r,.99)); }
vec3 himmel(vec3 d){ return ruhig(textureLod(sky, skyUV(d), 0.).rgb); }
/* Felsstruktur aus drei Richtungen: r = Helligkeit, gb = Normale */
vec3 rau(vec3 p, vec3 w, float s, float dist, out vec3 dn){ float l=max(0.,log2(dist*pxw*s*1024.)); vec3 a=textureLod(fels,p.zy*s,l).rgb-.5, b=textureLod(fels,p.xz*s,l).rgb-.5, c=textureLod(fels,p.xy*s,l).rgb-.5; dn=vec3(0.,a.b,a.g)*w.x+vec3(b.g,0.,b.b)*w.y+vec3(c.g,c.b,0.)*w.z; return a*w.x+b*w.y+c*w.z; }
vec3 schatte(vec3 p, vec3 V, float dist){
  float im = rf((p.xz-fG.xy)/fG.z,.06)*fd, e = mix(max(.004, dist*.0011), max(.0017, dist*.00040), im); vec3 n = normale(p.xz, e), g = n; float senk = 0.; if (im > .01 && n.y < .55) { g = normale(p.xz, .0085); senk = smoothstep(.46,.24,min(n.y,g.y))*im; n = normalize(mix(n,g,senk*.85)); } vec3 L = lichtk(p.xz); vec3 c = farbe(p.xz); float steil=smoothstep(.55,.28,n.y); if(steil>.01) L=mix(L, textureLod(lW,uW(p.xz),1.6).rgb, steil*(1.-im*.8));
  float nah = 1.-smoothstep(.3,3.2,dist); float k = fb(p.xz*31.+p.y*19.), k2 = fb(vec2(p.x+p.z,p.y*2.6)*46.);
  vec3 w = pow(abs(n),vec3(3.)); w /= w.x+w.y+w.z; vec3 d1, d2; float h1 = rau(p,w,9.3,dist,d1).r, h2 = rau(p.zxy,w.zxy,61.,dist,d2).r; d2 = d2.yzx;
  float st = smoothstep(.62,.30,g.y); c *= mix(mix(1., .62+.76*mix(k,k2,1.-n.y), .75), 1., im);
  if (nah*(1.-im)>.004) { float f1=fb(p.xz*420.), f2=fb(p.xz*2600.); c *= 1.+((f1-.5)*.9+(f2-.5)*.7)*nah*(1.-im); float dn=.0004; vec2 q=p.xz; float a=fb(q*900.), b=fb((q+vec2(dn,0.))*900.), d=fb((q+vec2(0.,dn))*900.); n=normalize(n+vec3(a-b,0.,a-d)*1.5*nah*(1.-im)); }
  float ban = clamp(.5+h1*1.5+(k-.5)*.6,0.,1.); vec3 wand = mix(vec3(.085,.074,.066), vec3(.30,.255,.21), ban); c = mix(c, wand*(1.+.35*im), max(st*mix(.88,.30,im), senk*.96));
  float weiss = smoothstep(.34,.58,dot(c,vec3(.3,.55,.15)))*im*(1.-senk);
  float grenze = mix(3.05, 1.35, schneeg) + (k-.5)*.5; float sn = smoothstep(grenze-.12, grenze+.35, p.y + (g.y-.72)*.9) * smoothstep(.44,.68,g.y+(k2-.5)*.24+h1*.55) * mix(1.,mix(.16,1.,schneeg),im);
  float fr = (1.-max(sn,weiss))*mix(st*.8+.2,1.,im); c *= 1.+(h1*1.9+h2*1.2)*fr;
  c = mix(c*vec3(.92,.95,1.), vec3(.74,.79,.86)*(1.+h2*.12), sn*.95); n = normalize(n+(d1*(1.25+1.1*senk)+d2*(.85+.7*senk))*(fr*.9+.10));
  float so = besonnt(L)*clamp(dot(n,sonne)*1.15+.04,0.,1.); float ao = L.b*L.b*(1.+min(0.,h1*1.3)*fr);
  vec3 am = (himmel(normalize(vec3(n.x,.35,n.z)))*.55+himmel(vec3(0.,1.,0.))*.75)*mix(ao,sqrt(ao),.55*im)*(.62+.38*n.y)*(1.+.45*im*tag); am = mix(am, vec3(dot(am,vec3(.3,.5,.2))), .22*tag);
  vec3 r = c*(sfarbe*so*.135 + am*1.35 + mfarbe*max(0.,dot(n,mond)*.85+.15)*mix(ao,sqrt(L.b),.5));
  r += c*sfarbe*.007*tag*ao; return r;
}
vec3 luft(vec3 c, vec3 ro, vec3 rd, float t){
  float hm = max(0., ro.y+rd.y*t*.5-1.4); float d = (1.-exp(-t*(.010+dunst*.42)*exp(-hm*mix(.55,.12,dunst))));
  vec3 s = himmel(normalize(vec3(rd.x,max(rd.y,.03),rd.z))); float g=max(0.,dot(rd,sonne)); s += sfarbe*pow(g,8.)*.012*tag; s = mix(s, vec3(dot(s,vec3(.3,.5,.2)))*.8, dunst*.9); return mix(c, s, d);
}`;

const SKYF = /* glsl */`
varying vec2 vUv; uniform vec3 sonne; const float RG=6360., RT=6460.;
vec2 rs(vec3 o, vec3 d, float r){ float b=dot(o,d), c=dot(o,o)-r*r, h=b*b-c; if(h<0.) return vec2(1e9,-1e9); h=sqrt(h); return vec2(-b-h,-b+h); }
vec3 dich(float h){ return vec3(exp(-h/8.), exp(-h/1.2), max(0.,1.-abs(h-25.)/15.)); }
const vec3 BR=vec3(5.8e-3,13.5e-3,33.1e-3), BO=vec3(.65e-3,1.881e-3,.085e-3); const float BM=3.2e-3;
vec3 ext(vec3 d){ return exp(-(BR*d.x+BM*1.1*d.y+BO*1.4*d.z)); }
void main(){
  float e=(vUv.y-.5)*2.; e=sign(e)*e*e*1.5707963; float a=(vUv.x-.5)*6.2831853; vec3 rd=vec3(sin(a)*cos(e),sin(e),-cos(a)*cos(e)); vec3 ro=vec3(0.,RG+3.,0.);
  vec2 q=rs(ro,rd,RT), g=rs(ro,rd,RG); float tm=q.y; if(g.x>0.) tm=min(tm,g.x);
  float mu=dot(rd,sonne), pr=.0597*(1.+mu*mu), gg=.78, pm=.1194*((1.-gg*gg)*(1.+mu*mu))/((2.+gg*gg)*pow(max(1e-4,1.+gg*gg-2.*gg*mu),1.5));
  vec3 od=vec3(0.), R=vec3(0.), M=vec3(0.), D2=vec3(0.); float t0=0.;
  for(int i=0;i<22;i++){ float f=(float(i)+1.)/22., t1=tm*f*f, dt=t1-t0; vec3 p=ro+rd*(t0+t1)*.5; t0=t1; float h=length(p)-RG; vec3 d=dich(h)*dt; od+=d; D2+=ext(od)*d.x;
    vec2 s=rs(p,sonne,RT), sg=rs(p,sonne,RG-2.); if(sg.x>0.&&sg.y>0.) continue; vec3 os=vec3(0.); float ds=s.y/9.; for(int j=0;j<9;j++) os+=dich(length(p+sonne*(float(j)+.5)*ds)-RG)*ds;
    vec3 x=ext(od+os); R+=x*d.x; M+=x*d.y; }
  vec3 c=(R*BR*pr+M*BM*pm)*22.; c += R*BR*.165; float dm=smoothstep(-.24,.30,sonne.y); float gr=dot(c,vec3(.3,.5,.2)); c = mix(c, gr*vec3(.86,.96,1.22), .42*(1.-smoothstep(-.02,.22,sonne.y))); c += D2*BR*vec3(1.,.95,.9)*.62*dm*dm; 
  if(g.x>0.) c*=mix(1.,.55,smoothstep(0.,.15,-rd.y));
  c += vec3(.00042,.00066,.00118)*(1.+1.2*exp(-max(rd.y,0.)*5.));
  gl_FragColor=vec4(c,1.);
}`;
const SKYDRAW = /* glsl */`
varying vec3 vD; uniform sampler2D sky; uniform vec3 sonne, sfarbe, mond; uniform mat3 sternm; uniform float nacht, t, dunst, wolk; ${G_HIMMEL}
float hs(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(hs(i),hs(i+vec3(1,0,0)),f.x),mix(hs(i+vec3(0,1,0)),hs(i+vec3(1,1,0)),f.x),f.y),mix(mix(hs(i+vec3(0,0,1)),hs(i+vec3(1,0,1)),f.x),mix(hs(i+vec3(0,1,1)),hs(i+vec3(1,1,1)),f.x),f.y),f.z); }
float f3(vec3 p){ return n3(p)*.5+n3(p*2.1)*.27+n3(p*4.3)*.15+n3(p*8.7)*.08; }
vec3 sterne(vec3 d){ vec3 o=vec3(0.); for(int k=0;k<3;k++){ float s=k==0?90.:k==1?170.:300.; vec3 q=d*s, i=floor(q), f=fract(q)-.5; float h=hs(i+float(k)*31.); if(h>(k==0?.988:k==1?.984:.978)){ vec3 r=vec3(hs(i+1.3),hs(i+2.7),hs(i+5.1))-.5; float l=length(f-r*.5); float m=pow(fract(h*937.),5.)*2.4+.18; float tw=.82+.18*sin(t*(2.+h*5.)+h*600.); o+=mix(vec3(.72,.84,1.),vec3(1.,.82,.62),fract(h*517.))*m*tw*smoothstep(k==0?.10:k==1?.13:.2,0.,l); } }
  vec3 ax=normalize(vec3(.42,.36,.83)); float b=dot(d,ax); float band=exp(-b*b*14.), n=f3(d*4.+2.), n2=f3(d*11.+5.); float staub=smoothstep(.42,.66,f3(d*6.5+9.))*exp(-b*b*60.); o+=vec3(.52,.62,.86)*band*(.05+n*n*.34)*(1.-staub*.85)*(.6+n2*.8)+vec3(.9,.62,.42)*exp(-b*b*40.)*n*n*.15*(1.-staub); return o; }
void main(){ vec3 d=normalize(vD); vec3 c=ruhig(texture2D(sky,skyUV(normalize(vec3(d.x,max(d.y,.014),d.z)))).rgb)*mix(1.,.66,smoothstep(.0,-.22,d.y)); float mu=dot(d,sonne); c+=sfarbe*(smoothstep(.99994,.99998,mu)*30.+pow(max(mu,0.),900.)*.35)*step(-.02,d.y);
  if(nacht>.01){ c+=sterne(sternm*d)*nacht*.040*smoothstep(-.02,.22,d.y); }
  if(d.y>.02){ vec2 q=d.xz/(d.y+.09); float w=f3(vec3(q*vec2(.55,1.5)+vec2(t*.004,0.),1.))*.65+f3(vec3(q*vec2(1.6,5.),4.))*.35; float a=smoothstep(.47,.74,w)*wolk*smoothstep(.02,.2,d.y); vec3 l=himmelw(d); c=mix(c,l,a*.62); }
  c=mix(c,vec3(dot(texture2D(sky,skyUV(normalize(vec3(d.x,.12,d.z)))).rgb,vec3(.3,.5,.2)))*.8,dunst*1.6); gl_FragColor=vec4(c,1.); }`
  .replace('void main(){ vec3 d=normalize(vD);', 'vec3 himmelw(vec3 d){ float g=max(0.,dot(d,sonne)); return ruhig(texture2D(sky,skyUV(normalize(vec3(d.x,.08,d.z)))).rgb)*.9 + sfarbe*(.035+.10*pow(g,5.)); }\nvoid main(){ vec3 d=normalize(vD);');

const NEBEL = /* glsl */`
precision highp sampler3D; varying vec2 vUv; uniform sampler2D tz; uniform sampler3D n3; uniform mat4 iv, ip; uniform vec3 ro, gipfel; uniform float t, meer, fahne, jit; ${G_HIMMEL}${G_GEL}${G_LICHT}
float N(vec3 p){ return textureLod(n3,p,0.).r; }
float top(vec2 p, float lod){ float a=N(vec3(p*.10+t*.0016,.13)), b=N(vec3(p*.31-t*.0022,.57)); float h=mix(1.30,2.36,meer)+(a-.5)*.44+(b-.5)*.20; if(lod>0.) h+=(N(vec3(p*1.1+t*.004,.3))-.5)*.10+(N(vec3(p*3.4,.8+t*.002))-.5)*.034*lod; return h; }
void main(){
  float d=texture2D(tz,vUv).x; vec4 q=ip*vec4(vUv*2.-1.,d*2.-1.,1.); q.xyz/=q.w; vec3 rd=normalize(mat3(iv)*q.xyz); float tm=length(q.xyz); if(d>=.99999) tm=26.;
  float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+jit); vec3 col=vec3(0.); float tr=1.; 
  if(meer>.01){ float ho=2.75, s=0., e=tm; if(ro.y>ho){ if(rd.y>=0.) e=-1.; else s=(ho-ro.y)/rd.y; } else if(rd.y>0.) e=min(e,(ho-ro.y)/rd.y); 
    if(rd.y<0.) e=min(e,(1.25-ro.y)/rd.y); float x=s+.01+j*.03;
    for(int i=0;i<64;i++){ if(x>e||tr<.02) break; vec3 p=ro+rd*x; float lod=1.-smoothstep(2.,9.,x), h=top(p.xz,lod), dy=p.y-h; float st;
      if(dy>0.){ st=max(dy*.85/max(.12,abs(rd.y)+.10),.012+x*.006); st=min(st,1.4); }
      else { float si=mix(26.,9.,smoothstep(3.,12.,x)); st=.02+x*.008; float a=1.-exp(-si*smoothstep(0.,.10,-dy)*st*1.4); vec2 g=vec2(top(p.xz+vec2(.05,0.),lod)-h,top(p.xz+vec2(0.,.05),lod)-h)/.05; vec3 n=normalize(vec3(-g.x*1.25,1.,-g.y*1.25)); vec3 L=textureLod(lW,uW(p.xz),4.5).rgb; L.rg=mix(vec2(0.,1.),L.rg,rf(uW(p.xz),.14)); L.r-=.030; float so=besonnt(L); float w=clamp(dot(n,sonne)*.72+.28,0.,1.); float mu=max(0.,dot(rd,sonne));
        vec3 l=sfarbe*so*(w*.085+pow(mu,6.)*.055)+(himmel(vec3(0.,1.,0.))+himmel(normalize(vec3(n.x,.25,n.z))))*.72*(.72+.28*smoothstep(-.12,.0,dy))+mfarbe*(.5+.5*dot(n,mond))*.8; col+=tr*a*luft(l,ro,rd,x); tr*=1.-a; }
      x+=st; } }
  if(fahne>.01){ vec3 ce=gipfel+vec3(.62,-.02,.10), r=vec3(.92,.30,.42); vec3 o=(ro-ce)/r, v=rd/r; float A=dot(v,v),B=dot(o,v),C=dot(o,o)-1.,D=B*B-A*C; if(D>0.){ D=sqrt(D); float a=max(0.,(-B-D)/A), b=min(tm,(-B+D)/A); if(b>a){ float st=(b-a)/26.; vec3 cc=vec3(0.); float k=1.; for(int i=0;i<26;i++){ vec3 p=ro+rd*(a+(float(i)+j)*st); vec3 l=(p-ce)/r; vec3 w=p*vec3(.9,1.5,1.3)-vec3(t*.05,0.,0.); float den=N(w*.55)*.62+N(w*1.7)*.28+N(w*4.6)*.13; float lang=(p.x-gipfel.x)/1.5; float form=(1.-dot(l,l))*.62+.10-abs(p.y-gipfel.y+.03-lang*.10)*(1.9-lang); den=clamp((den-.63+form*.50)*3.0,0.,1.)*smoothstep(-.03,.10,p.x-gipfel.x+.02); if(den>0.){ float s2=N((p+sonne*.09)*vec3(.9,1.5,1.3)*.55-vec3(t*.0275,0.,0.)); float al=1.-exp(-den*st*15.); vec3 li=sfarbe*smoothstep(3.,14.,T)*(1.-smoothstep(243.,253.,T))*(.022+.11*(1.-s2)*(1.-s2))*(1.+1.4*pow(max(0.,dot(rd,sonne)),5.))+himmel(vec3(0.,1.,0.))*1.1+mfarbe*.5; cc+=k*al*li; k*=1.-al; } } float f=fahne; col+=tr*cc*f; tr*=1.-(1.-k)*f; } } }
  gl_FragColor=vec4(col,1.-tr);
}`;
const KOMP = /* glsl */`
varying vec2 vUv; uniform sampler2D a,z,n,nz; uniform vec2 px; uniform float schneit,t,asp,hell;
float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){ vec3 c=texture2D(a,vUv).rgb; vec4 s=vec4(0.); float w=0., d0=texture2D(z,vUv).x; for(int i=0;i<5;i++){ vec2 o=i==0?vec2(0.):vec2(i<3?float(i*2-3):0.,i<3?0.:float(i*2-7)); vec2 u=vUv+o*px*1.5; float g=exp(-abs(texture2D(z,u).x-d0)*6000.)*(i==0?1.2:1.); s+=texture2D(n,u)*g; w+=g; } s/=w; c=c*(1.-s.a)+s.rgb;
  if(schneit>.01){ float f=0.; for(int k=0;k<5;k++){ float q=float(k), sc=5.+q*5.5; vec2 u=vUv*vec2(asp,1.)*sc; u.y+=t*(1.5+q*.35); u.x+=sin(t*.5+q*2.+vUv.y*4.)*.5+t*.45; vec2 i=floor(u), g=fract(u)-.5; float r=h1(i+q*17.); vec2 o=vec2(h1(i+3.1),h1(i+7.7))-.5; f+=smoothstep(.10+.05*r,.0,length(g-o*.7))*step(.45,r)*(.95-q*.13); } c+=vec3(.9,.95,1.)*f*hell*schneit; }
  gl_FragColor=vec4(c,1.); }`;

/* Drehbuch: Anteil, Uhrzeit, Kameraort (x,y,z), Blickziel, senkrechter Bildwinkel */
const G = [-1.646, 4.477, .518];
const PLAN = [
  [0.00, 4.05, 6.432, 2.7586, -.296, -1.646, 3.86, .52, 29],
  [0.10, 4.15, 6.431, 2.7583, -.296, -1.646, 3.78, .52, 27],
  [0.17, 4.50, 3.10, 3.42, -1.75, -.95, 3.86, .20, 21],
  [0.235, 5.05, 2.55, 3.46, -1.62, -.98, 3.92, .22, 20],
  [0.27, 5.45, 6.431, 2.7583, -.296, -1.646, 3.42, .52, 31],
  [0.36, 6.32, 6.428, 2.7581, -.296, -1.646, 3.40, .52, 30],
  [0.40, 6.62, 6.42, 2.80, -.30, -1.646, 3.50, .52, 31],
  [0.47, 7.10, 5.70, 3.25, -1.30, -1.40, 3.30, .10, 40],
  [0.55, 8.40, 3.60, 3.55, -2.20, -1.55, 3.62, .35, 40],
  [0.63, 10.6, 1.10, 3.98, -1.45, -1.60, 4.02, .46, 40],
  [0.70, 13.0, -.28, 4.62, -.86, -1.62, 4.26, .48, 41],
  [0.77, 15.6, -1.42, 4.84, -1.35, -1.66, 4.22, .52, 40],
  [0.84, 17.72, -3.62, 4.55, -1.62, -1.60, 4.08, .50, 34],
  [0.885, 18.35, -4.10, 4.42, -1.30, -1.50, 4.02, .50, 34],
  [0.915, 19.0, 7.35, 3.10, -5.95, 3.35, 2.30, -2.95, 40],
  [1.00, 22.6, 7.62, 3.22, -6.35, 2.55, 2.95, -2.35, 44],
];
const SCHNITT = [[.10, .17], [.235, .27], [.885, .915]]; // Schwarzblende zwischen zwei Einstellungen
const TEXT = [
  [.105, .165, 'Vier Uhr früh. Am Hörnligrat brennen die ersten Stirnlampen.'], [.175, .232, 'Wer den Gipfel sehen will, bevor die Wolken kommen, geht im Dunkeln los.'],
  [.28, .318, 'Riffelsee, 2757 Meter. Noch liegt alles im Schatten.'], [.332, .40, 'Der Gipfel sieht die Sonne zuerst.'], [.445, .52, 'Über dem Nebelmeer beginnt der Tag.'],
  [.60, .67, 'Jeder Fels steht dort, wo ihn die Landesvermessung gemessen hat.'], [.735, .80, 'Mittag. Der Wind zieht die Bannerwolke vom Gipfel weg.'], [.825, .88, 'Das letzte Licht gehört der Westwand.'], [.93, .985, 'Und unten in Zermatt gehen die Lichter an.'],
];

export class Alpen extends Welt {
  async init() {
    this.eigen = true;
    this.look = { exposure: 1, bloom: .32, radius: .8, threshold: 1.1, vig: .42, bars: 1, grain: .045, ca: .002, sat: 1.06 };
    this.camera.near = .004;
    this.camera.far = 60;
    this.camera.fov = 30;
    const R = this.stage.renderer;
    const m = this.m = await json('alps.json');
    const bild = (n, srgb) => textur(n, srgb).then((t) => {
      t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
      t.anisotropy = srgb ? 8 : 4;
      t.generateMipmaps = true;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      return t;
    });
    const [W, Gi, Se, cW, cG, cS, lW, lG, lS, fels] = await Promise.all([weit(), gipfel(), karte('alps-see.bin', 512, .1), bild('alps-weit-farbe.webp', 1), bild(mobile ? 'alps-gipfel-farbe.webp' : 'alps-gipfel2-farbe.webp', 1), bild('alps-see-farbe.webp', 1), bild('alps-weit-licht.webp'), bild('alps-gipfel-licht.webp'), bild('alps-see-licht.webp'), bild('alps-fels.webp')]);
    fels.wrapS = fels.wrapT = THREE.RepeatWrapping;
    this.h = { W, G: Gi, S: Se };
    const fe = (f) => new THREE.Vector3(f[0] / 1000 - 8.192, f[1] / 1000 - 8.192, f[2] / 1000);
    this.fG = fe(m.gipfelfeld);
    this.fS = fe(m.seefeld);
    const U = this.U = {
      hW: { value: W[0] },
      hG: { value: Gi[0] },
      hS: { value: Se[0] },
      cW: { value: cW },
      cG: { value: cG },
      cS: { value: cS },
      lW: { value: lW },
      lG: { value: lG },
      lS: { value: lS },
      fG: { value: this.fG },
      fS: { value: this.fS },
      fels: { value: fels },
      fd: { value: mobile ? 0 : 1 },
      pxw: { value: .0006 },
      sky: { value: null },
      sonne: { value: new THREE.Vector3(0, 1, 0) },
      sfarbe: { value: new THREE.Vector3() },
      mond: { value: new THREE.Vector3(.55, .62, -.45).normalize() },
      mfarbe: { value: new THREE.Vector3() },
      T: { value: 0 },
      schneeg: { value: 0 },
      dunst: { value: 0 },
      tag: { value: 0 },
      t: { value: 0 }
    };
    /* Himmel als kleine Tabelle, neu gerechnet wenn die Uhr weiterläuft */
    this.skyRT = new THREE.WebGLRenderTarget(256, 128, { type: THREE.HalfFloatType, depthBuffer: false });
    this.skyRT.texture.wrapS = THREE.RepeatWrapping;
    U.sky.value = this.skyRT.texture;
    const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fs = (u, f) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: f, depthTest: false, depthWrite: false });
    this.quad = new FullScreenQuad();
    this.mSky = fs({ sonne: U.sonne }, SKYF);
    this.skyM = new THREE.ShaderMaterial({
      uniforms: {
        sky: U.sky,
        sonne: U.sonne,
        sfarbe: U.sfarbe,
        mond: U.mond,
        sternm: { value: new THREE.Matrix3() },
        nacht: { value: 0 },
        t: U.t,
        dunst: U.dunst,
        wolk: { value: .8 }
      },
      vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position*20.,1.); gl_Position=p.xyww; }',
      fragmentShader: SKYDRAW,
      side: THREE.BackSide,
      depthWrite: false
    });
    const dom = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), this.skyM);
    dom.frustumCulled = false;
    dom.renderOrder = 10;
    this.scene.add(dom);
    this.scene.background = null;
    /* See-Maske */
    const sc = document.createElement('canvas');
    sc.width = sc.height = 256;
    const g = sc.getContext('2d', { willReadFrequently: true }),
      P = m.see.p.map(([x, y]) => [x / 1000 - 8.192, y / 1000 - 8.192]),
      cx = P.reduce((a, b) => a + b[0], 0) / P.length,
      cz = P.reduce((a, b) => a + b[1], 0) / P.length;
    g.fillStyle = '#000';
    g.fillRect(0, 0, 256, 256);
    g.filter = 'blur(2px)';
    g.fillStyle = '#fff';
    g.beginPath();
    P.forEach(([x, z], i) => g[i ? 'lineTo' : 'moveTo']((x - cx) / .2 * 256 + 128, (z - cz) / .2 * 256 + 128));
    g.fill();
    const st = new THREE.CanvasTexture(sc);
    st.flipY = false;
    U.see = { value: st };
    U.seep = { value: new THREE.Vector3(cx, m.see.h / 1000, cz) };
    /* Gelände: Kacheln mit Detailstufen */
    const stufe = (n) => {
      const v = [], ix = [], k = n + 3;
      for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) {
        const a = clamp(i - 1, 0, n) / n,
          b = clamp(j - 1, 0, n) / n,
          s = i === 0 || j === 0 || i === k - 1 || j === k - 1;
        v.push(a, s ? 1 : 0, b);
      }
      for (let j = 0; j < k - 1; j++) for (let i = 0; i < k - 1; i++) {
        const q = j * k + i;
        ix.push(q, q + k, q + 1, q + 1, q + k, q + k + 1);
      }
      const G = new THREE.InstancedBufferGeometry();
      G.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      G.setIndex(ix);
      G.setAttribute('ort', new THREE.InstancedBufferAttribute(new Float32Array(1024 * 3), 3).setUsage(THREE.DynamicDrawUsage));
      G.instanceCount = 0;
      return G;
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: U,
      vertexShader: `attribute vec3 ort; varying vec3 vP; ${G_GEL} void main(){ vec2 p=ort.xy+position.xz*ort.z; float h=hoehe(p); vP=vec3(p.x,h,p.y); gl_Position=projectionMatrix*viewMatrix*vec4(p.x,h-position.y*.05,p.y,1.); }`,
      fragmentShader: `varying vec3 vP; uniform sampler2D see; uniform vec3 seep; ${G_HIMMEL}${G_GEL}${G_LICHT}
      void main(){ vec3 V=vP-cameraPosition; float dist=length(V); V/=dist; vec2 su=(vP.xz-seep.xz)/.2+.5; float w=smoothstep(.35,.6,textureLod(see,clamp(su,0.,1.),0.).r); vec3 c=schatte(vP,V,dist)*(1.-.55*w); gl_FragColor=vec4(luft(c,cameraPosition,V,dist),1.); }`
    });
    /* Riffelsee: eigene Fläche, spiegelt das Gelände Strahl für Strahl */
    const wasser = new THREE.ShaderMaterial({
      uniforms: U,
      transparent: true,
      depthWrite: false,
      vertexShader: 'varying vec3 vP; void main(){ vec4 q=modelMatrix*vec4(position,1.); vP=q.xyz; gl_Position=projectionMatrix*viewMatrix*q; }',
      fragmentShader: `varying vec3 vP; uniform sampler2D see; uniform vec3 seep; uniform float t; ${G_HIMMEL}${G_GEL}${G_LICHT}
      vec3 spiegel(vec3 p, vec3 d){ float s=.003, hit=0., b=0., v=0.; for(int i=0;i<144;i++){ vec3 q=p+d*s; float h=q.y-hoehe(q.xz); float nass=textureLod(see,(q.xz-seep.xz)/.2+.5,0.).r; if(h<0.&&nass<.3){ hit=1.; b=s; break; } v=s; s+=nass>.3?.003+s*.07:max(h*.42,.0011+s*.022); if(s>14.||q.y>4.6||max(abs(q.x),abs(q.z))>8.1) break; }
        float a=min(v,b*.985); for(int k=0;k<6;k++){ float m=(a+b)*.5; vec3 w=p+d*m; if(w.y<hoehe(w.xz)) b=m; else a=m; } vec3 w=p+d*b; vec3 o=himmel(d); if(hit>.5) o=luft(schatte(w,d,b),p,d,b); return o; }
      void main(){ vec3 V=vP-cameraPosition; float dist=length(V); V/=dist; float w=smoothstep(.35,.6,textureLod(see,(vP.xz-seep.xz)/.2+.5,0.).r); if(w<.01) discard; vec3 p=vec3(vP.x,seep.y,vP.z); vec2 q=p.xz*1000.; float k=smoothstep(.12,.004,dist)*.4+.6; vec2 r=vec2(ns(q*.9+t*.35)-.5,ns(q*.9+40.-t*.3)-.5)*.010+vec2(ns(q*vec2(3.1,2.3)+t*.8)-.5,ns(q*2.9-t*.7)-.5)*.007; vec3 n=normalize(vec3(r.x*k,1.,r.y*k)); vec3 d=reflect(V,n); d.y=max(d.y,.012); d=normalize(d); float f=.03+.97*pow(1.-clamp(-dot(V,n),0.,1.),4.); vec3 o=mix(vec3(.010,.020,.024)*(himmel(vec3(0.,1.,0.))*3.+.02),spiegel(p,d),clamp(f*1.25,0.,1.)); gl_FragColor=vec4(luft(o,cameraPosition,V,dist),smoothstep(0.,.55,w)); }`
    });
    const wm = this.wasser = new THREE.Mesh(new THREE.PlaneGeometry(.2, .2, 40, 40).rotateX(-Math.PI / 2), wasser);
    wm.position.set(cx, m.see.h / 1000 + .00012, cz);
    wm.renderOrder = 15;
    this.scene.add(wm);
    this.lod = (mobile ? [96, 48, 24, 12] : [256, 128, 64, 32]).map((n) => {
      const M = new THREE.Mesh(stufe(n), mat);
      M.frustumCulled = false;
      this.scene.add(M);
      return M;
    });
    this.kach = [];
    const B = new THREE.Box3();
    for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) {
      const x = -8.192 + i * 1.024, z = -8.192 + j * 1.024;
      let lo = 9, hi = 0;
      for (let b = 0; b <= 16; b++) for (let a = 0; a <= 16; a++) {
        const h = this.hoehe(x + a * .064, z + b * .064);
        lo = Math.min(lo, h);
        hi = Math.max(hi, h);
      }
      this.kach.push({
        x,
        z,
        box: new THREE.Box3(new THREE.Vector3(x, lo - .1, z), new THREE.Vector3(x + 1.024, hi + .12, z + 1.024)),
        fein: x + 1.024 > this.fG.x && x < this.fG.x + 4.1 && z + 1.024 > this.fG.y && z < this.fG.y + 4.1
      });
    }
    this.fr = new THREE.Frustum();
    this.pv = new THREE.Matrix4();
    /* Felsblöcke am Ufer */
    {
      const r = rng(12),
        n = mobile ? 60 : 170,
        geo = new THREE.IcosahedronGeometry(1, 3),
        p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const v = new THREE.Vector3().fromBufferAttribute(p, i),
          k = 1 + noise(v.x * 1.3, v.y * 1.3, v.z * 1.3) * .5 + noise(v.x * 3.2, v.y * 3.2 + 4, v.z * 3.2) * .22;
        v.multiplyScalar(k);
        v.y *= .62;
        p.setXYZ(i, v.x, v.y, v.z);
      }
      geo.computeVertexNormals();
      const M = this.blocks = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({
        uniforms: U,
        vertexShader: 'varying vec3 vP,vN; void main(){ vec4 w=modelMatrix*instanceMatrix*vec4(position,1.); vP=w.xyz; vN=normalize(mat3(instanceMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }',
        fragmentShader: `varying vec3 vP,vN; ${G_HIMMEL}${G_GEL}${G_LICHT} void main(){ vec3 n=normalize(vN); vec2 q=vP.xz*1000.+vP.y*700.; float k=fb(q*2.2)*.6+fb(q*9.)*.4; n=normalize(n+(vec3(ns(q*6.),ns(q*6.+9.),ns(q*6.+21.))-.5)*.5); vec3 L=lichtk(vP.xz); vec3 c=mix(vec3(.09,.085,.08),vec3(.26,.24,.21),k); c=mix(c,vec3(.8,.85,.9),schneeg*smoothstep(.3,.7,n.y)); gl_FragColor=vec4(c*(sfarbe*besonnt(L)*max(0.,dot(n,sonne))*.135+(himmel(vec3(0.,1.,0.))*.75+himmel(normalize(vec3(n.x,.3,n.z)))*.55)*(.55+.45*n.y)+mfarbe*max(0.,dot(n,mond))),1.); }`
      }), n);
      const D = new THREE.Object3D();
      let i = 0, tr = 0;
      while (i < n && tr++ < 6000) {
        const a = r() * 6.283, d = .034 + r() * .075, x = cx + Math.cos(a) * d * 1.35, z = cz + Math.sin(a) * d;
        const px = ((x - cx) / .2 * 256 + 128) | 0, pz = ((z - cz) / .2 * 256 + 128) | 0;
        if (g.getImageData(px, pz, 1, 1).data[0] > 90 && r() > .06) continue;
        if (Math.hypot(x - 6.431, z + .296) < .007) continue;
        const s = (.18 + r() ** 5 * 1.7) * .001;
        D.position.set(x, this.hoehe(x, z) + s * .12, z);
        D.rotation.set(r() * .5, r() * 6.3, r() * .5);
        D.scale.set(s * (1 + r() * .7), s * (.7 + r() * .5), s);
        D.updateMatrix();
        M.setMatrixAt(i++, D.matrix);
      }
      M.count = i;
      M.frustumCulled = false;
      this.scene.add(M);
    }
    /* Lichter: Häuser, Hütte, Stirnlampen, Bahn */
    const lp = [], la = [];
    const add = (x, z, h, art, r) => {
      lp.push(x, h, z);
      la.push(art, r);
    };
    const r = rng(6);
    m.haus.forEach(([x, y, z]) => add(x / 1000 - 8.192, y / 1000 - 8.192, z / 1000 + .006 + r() * .008, 0, r()));
    for (let i = 0; i < 6; i++) add(m.huette[0] / 1000 - 8.192 + (r() - .5) * .03, m.huette[1] / 1000 - 8.192 + (r() - .5) * .015, m.huette[2] / 1000 + .010, 1, r());
    this.nk = mobile ? 14 : 24;
    this.k0 = lp.length / 3;
    for (let i = 0; i < this.nk; i++) add(0, 0, 0, 2, r());
    this.b0 = lp.length / 3;
    for (let i = 0; i < 14; i++) add(0, 0, 0, 3, r());
    const lg = this.lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3).setUsage(THREE.DynamicDrawUsage));
    lg.setAttribute('art', new THREE.Float32BufferAttribute(la, 2));
    this.uL = { an: { value: 0 }, kl: { value: 0 }, bahn: { value: 0 }, px: { value: 1 }, t: U.t, hell: { value: 1 } };
    const LP = new THREE.Points(lg, new THREE.ShaderMaterial({
      uniforms: this.uL,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: 'attribute vec2 art; uniform float an,kl,bahn,px,t,hell; varying vec3 c; void main(){ vec4 v=viewMatrix*vec4(position,1.); float d=-v.z; float a=art.x<.5?an*step(art.y,.72):art.x<1.5?max(an,kl):art.x<2.5?kl:bahn; float fl=art.x>1.5&&art.x<2.5?.8+.2*sin(t*3.+art.y*40.):1.; c=mix(vec3(1.,.62,.28),vec3(1.,.86,.66),fract(art.y*7.))*(art.x>1.5&&art.x<2.5?3.2:1.)*a*fl*hell; gl_PointSize=px*(art.x>1.5&&art.x<2.5?5.2:art.x>2.5?4.:clamp(24./d,3.6,13.)); gl_Position=projectionMatrix*v; gl_Position.z-=.0004*gl_Position.w; if(a<.01) gl_Position=vec4(2.,2.,2.,1.); }',
      fragmentShader: 'varying vec3 c; void main(){ float d=length(gl_PointCoord-.5)*2.; float k=smoothstep(1.,0.,d); gl_FragColor=vec4(c*k*k,k); }'
    }));
    LP.frustumCulled = false;
    LP.renderOrder = 20;
    this.scene.add(LP);
    const km = (l) => l.map(([x, y, z]) => new THREE.Vector3(x / 1000 - 8.192, z / 1000, y / 1000 - 8.192));
    this.grat = new THREE.CatmullRomCurve3(km(m.grat));
    this.bahn = new THREE.CatmullRomCurve3(km(m.bahn).filter((_, i) => i % 3 === 0));
    /* Rauschen für Wolken */
    const S = mobile ? 32 : 64,
      nd = new Uint8Array(S * S * S),
      per = (x, y, z, f) => {
        const w = (a) => a / S * f;
        const X = w(x), Y = w(y), Z = w(z);
        const bl = (a) => a / f;
        let v = 0;
        for (const [ox, wx] of [[0, 1 - bl(X)], [f, bl(X)]]) for (const [oy, wy] of [[0, 1 - bl(Y)], [f, bl(Y)]]) for (const [oz, wz] of [[0, 1 - bl(Z)], [f, bl(Z)]]) v += noise(X - ox + 20, Y - oy + 20, Z - oz + 20) * wx * wy * wz;
        return v;
      };
    for (let z = 0, i = 0; z < S; z++) for (let y = 0; y < S; y++, (y & 15) || await luft()) for (let x = 0; x < S; x++, i++) nd[i] = clamp(.5 + per(x, y, z, 4) * .85 + per(x, y, z, 9) * .42) * 255;
    const n3 = new THREE.Data3DTexture(nd, S, S, S);
    n3.format = THREE.RedFormat;
    n3.minFilter = n3.magFilter = THREE.LinearFilter;
    n3.wrapS = n3.wrapT = n3.wrapR = THREE.RepeatWrapping;
    n3.unpackAlignment = 1;
    n3.needsUpdate = true;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: mobile ? 0 : 4 });
    this.rt.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.rn = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
    this.mN = fs({
      ...U,
      tz: { value: this.rt.depthTexture },
      n3: { value: n3 },
      iv: { value: new THREE.Matrix4() },
      ip: { value: new THREE.Matrix4() },
      ro: { value: new THREE.Vector3() },
      gipfel: { value: new THREE.Vector3(...G) },
      meer: { value: 1 },
      fahne: { value: 0 },
      jit: { value: 0 }
    }, NEBEL);
    this.mK = fs({
      a: { value: this.rt.texture },
      z: { value: this.rt.depthTexture },
      n: { value: this.rn.texture },
      nz: { value: null },
      px: { value: new THREE.Vector2() },
      schneit: { value: 0 },
      t: U.t,
      asp: { value: 1 },
      hell: { value: 1 }
    }, KOMP);
    this.meer = 1;
    this.schnee = 0;
    this.klar = 0;
    this.linse = 0;
    this.wetter = 'meer';
    this.film = 'farbe';
    this.bw = 0;
    this.alt = 0;
    this.stunde = -1;
    this.ro = new THREE.Vector3();
    this.zi = new THREE.Vector3();
    this.ui();
    const vs = new THREE.Scene();
    for (const m of [this.mSky, this.mN, this.mK]) {
      const q = new THREE.Mesh(this.quad._mesh.geometry, m);
      q.frustumCulled = false;
      vs.add(q);
    }
    await this.stage.vor(this.scene, this.camera);
    await this.stage.vor(vs, this.camera);
  }
  hoehe(x, z) {
    const s = ([, h, S], u, v) => {
      u = clamp(u * S - .5, 0, S - 1.001);
      v = clamp(v * S - .5, 0, S - 1.001);
      const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * S + i;
      return lerp(lerp(h[k], h[k + 1], a), lerp(h[k + S], h[k + S + 1], a), b) / 1000;
    };
    for (const [f, d] of [[this.fS, this.h.S], [this.fG, this.h.G]]) {
      const u = (x - f.x) / f.z, v = (z - f.y) / f.z;
      if (u > .05 && u < .95 && v > .05 && v < .95) return s(d, u, v);
    }
    return s(this.h.W, x / 16.384 + .5, z / 16.384 + .5);
  }
  ui() {
    const q = (s) => this.el.querySelectorAll(s),
      wahl = (sel, k, f) => q(`[data-${sel}]`).forEach((b) => b.addEventListener('click', () => {
        q(`[data-${sel}]`).forEach((o) => o.setAttribute('aria-pressed', o === b));
        this[k] = f ? f(b.dataset[sel]) : b.dataset[sel];
      }));
    wahl('linse', 'linse', Number);
    wahl('wetter', 'wetter');
    wahl('film', 'film');
    this.sub = this.el.querySelector('[data-untertitel]');
    this.uhr = this.el.querySelector('[data-filmzeit]');
    this.lz = '';
  }
  resize(w, h, s) {
    super.resize(w, h);
    this.breit = w / h > 1.05;
    const W = Math.max(2, Math.round(w * s)), H = Math.max(2, Math.round(h * s)), k = mobile ? .4 : .5;
    this.rt.setSize(W, H);
    this.rn.setSize(Math.round(W * k), Math.round(H * k));
    this.mK.uniforms.px.value.set(1 / (W * k), 1 / (H * k));
    this.mK.uniforms.asp.value = w / h;
  }
  update({ p, dt, t, pointer, vis }) {
    const U = this.U;
    U.t.value = t;
    let i = 0;
    while (i < PLAN.length - 2 && p > PLAN[i + 1][0]) i++;
    const a = PLAN[i], b = PLAN[i + 1], raw = clamp((p - a[0]) / (b[0] - a[0]));
    const cut = SCHNITT.find(([x, y]) => p >= x && p <= y && a[0] === x);
    const pr = PLAN[Math.max(0, i - 1)], nx = PLAN[Math.min(PLAN.length - 1, i + 2)];
    const ist = (x, y) => SCHNITT.some(([m, n]) => m === x[0] && n === y[0]);
    const H = (j) => {
      if (cut) return raw < .5 ? a[j] : b[j];
      const d = b[0] - a[0],
        m0 = i === 0 || ist(pr, a) ? 0 : (b[j] - pr[j]) / (b[0] - pr[0]) * d,
        m1 = nx === b || ist(b, nx) ? 0 : (nx[j] - a[j]) / (nx[0] - a[0]) * d,
        s = raw,
        s2 = s * s,
        s3 = s2 * s;
      return (2 * s3 - 3 * s2 + 1) * a[j] + (s3 - 2 * s2 + s) * m0 + (-2 * s3 + 3 * s2) * b[j] + (s3 - s2) * m1;
    };
    const blende = cut ? Math.min(1, Math.abs(raw - .5) * 2.4) : 1;
    const std = lerp(a[1], b[1], raw);
    /* Sonne: wahre Ortszeit, 46° Nord, Tagundnachtgleiche */
    const lat = .8025,
      dec = .014,
      w = (std - 12) * .261799,
      sl = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(w),
      el = Math.asin(sl),
      az = Math.atan2(-Math.cos(dec) * Math.sin(w), Math.sin(dec) * Math.cos(lat) - Math.cos(dec) * Math.cos(w) * Math.sin(lat));
    const S = U.sonne.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)),
      ed = el * 57.2958;
    const mass = 1 / (Math.max(0, Math.sin(Math.max(el, -.01))) + .15 * Math.pow(Math.max(.3, 93.885 - (90 - Math.max(ed, -.5))), -1.253)),
      I = smooth(-1.6, .4, ed) * 22,
      x = Math.min(mass, 17) * .72;
    const wk = 1 - this.schnee * .93;
    U.sfarbe.value.set(I * Math.exp(-.052 * x) * wk, I * Math.exp(-.105 * x) * wk, I * Math.exp(-.205 * x) * wk);
    U.tag.value = smooth(-4, 8, ed);
    const na = smooth(-5, -13, ed);
    U.mfarbe.value.set(.0135, .0180, .0265).multiplyScalar(na * 1.35);
    U.T.value = (std - 5.6) / 12.8 * 254;
    this.skyM.uniforms.nacht.value = na * (1 - this.schnee * .95);
    const an = (std - 4) * .2618;
    const ax = new THREE.Vector3(0, Math.sin(lat), -Math.cos(lat));
    this.skyM.uniforms.sternm.value.setFromMatrix4(new THREE.Matrix4().makeRotationAxis(ax, an + 1.2));
    /* Wetter */
    const zeitm = smooth(5.2, 7.0, std) * (1 - smooth(12, 17.5, std) * .72);
    const zm = this.wetter === 'meer' ? Math.max(.0, zeitm) : this.wetter === 'schnee' ? .25 : 0;
    this.meer = damp(this.meer, zm, 1.8, dt);
    this.schnee = damp(this.schnee, this.wetter === 'schnee' ? 1 : 0, 1.6, dt);
    U.schneeg.value = this.schnee;
    U.dunst.value = this.schnee * .55;
    this.skyM.uniforms.wolk.value = lerp(this.wetter === 'klar' ? .25 : .85, 0, this.schnee);
    const n = this.mN.uniforms;
    n.meer.value = reduce ? zm : this.meer;
    n.fahne.value = smooth(9.5, 12.5, std) * (1 - smooth(17.2, 18.4, std)) * (1 - this.schnee) * (this.wetter === 'klar' ? .0 : 1);
    n.jit.value = 0;
    /* Belichtung wie eine Filmkamera */
    const E = [[4, 21], [5, 18], [5.5, 9], [5.85, 3.6], [6.15, 1.45], [6.7, .86], [8, .60], [12, .52], [16, .60], [17.5, .95], [18.1, 1.6], [18.5, 4.4], [19, 10], [20, 18], [23, 20]];
    let k = 0;
    while (k < E.length - 2 && std > E[k + 1][0]) k++;
    const ex = Math.exp(lerp(Math.log(E[k][1]), Math.log(E[k + 1][1]), clamp((std - E[k][0]) / (E[k + 1][0] - E[k][0])))) * lerp(1, .92, this.schnee);
    const L = this.look;
    L.exposure = ex * blende;
    L.threshold = 1.15 / ex;
    L.bloom = lerp(.26, .5, na);
    this.bw = damp(this.bw, this.film === 'sw' ? 1 : 0, 5, dt);
    this.alt = damp(this.alt, this.film === 'alt' ? 1 : 0, 5, dt);
    L.bw = this.bw;
    L.grain = lerp(.034, .062, Math.max(this.bw * .6, this.alt));
    L.scharf = lerp(.55, .30, this.alt);
    L.vig = lerp(.42, .75, this.alt);
    L.bars = this.breit ? 1 : 0;
    L.sat = lerp(1.06, .74, this.alt);
    const A = this.alt;
    const Al = A * lerp(1, .38, na);
    L.lift = [.050 * Al, .028 * Al, .020 * Al];
    L.gain = [1 + .20 * A, 1 + .03 * A, 1 - .16 * A];
    /* Kamera */
    const C = this.camera;
    let fov = H(8);
    if (this.linse) fov = this.linse === 24 ? 53 : 13.7;
    this.fv = this.fv ? damp(this.fv, fov, cut ? 60 : 4.5, dt) : fov;
    const br = this.stage.w / this.stage.h;
    C.fov = br < 1 ? Math.min(78, this.fv * lerp(1.75, 1, clamp((br - .45) / .55))) : this.fv;
    const s = cut ? 40 : 9;
    this.zi.set(H(5), H(6), H(7));
    this.ro.set(H(2), H(3), H(4));
    const bo = this.hoehe(this.ro.x, this.ro.z);
    this.ro.y = Math.max(this.ro.y, bo + lerp(.0012, .05, smooth(.02, .3, Math.hypot(this.ro.x - 6.43, this.ro.z + .296))));
    C.position.copy(this.ro);
    const fb = Math.min(1, C.fov / 40) * .05;
    C.lookAt(this.zi);
    C.rotateY(-pointer.x * fb + Math.sin(t * .21) * .0009);
    C.rotateX(pointer.y * fb * .5 + Math.sin(t * .27) * .0007);
    C.updateMatrixWorld();
    C.updateProjectionMatrix();
    /* Kacheln wählen */
    U.pxw.value = 2 * Math.tan(C.fov * Math.PI / 360) / this.stage.H;
    this.pv.multiplyMatrices(C.projectionMatrix, C.matrixWorldInverse);
    this.fr.setFromProjectionMatrix(this.pv);
    const zahl = [0, 0, 0, 0], K = 40 / C.fov;
    for (const q of this.kach) {
      if (!this.fr.intersectsBox(q.box)) continue;
      const d = q.box.distanceToPoint(C.position) / K;
      const l = d < (q.fein ? 3.4 : 1.3) ? 0 : d < (q.fein ? 9 : 3.2) ? 1 : d < 8 ? 2 : 3;
      const o = this.lod[l].geometry.attributes.ort;
      o.setXYZ(zahl[l]++, q.x, q.z, 1.024);
    }
    this.lod.forEach((m, l) => {
      m.geometry.instanceCount = zahl[l];
      m.visible = zahl[l] > 0;
      m.geometry.attributes.ort.needsUpdate = true;
    });
    this.wasser.visible = C.position.distanceTo(this.U.seep.value) < 3;
    this.blocks.visible = C.position.distanceTo(this.U.seep.value) < .4;
    /* Lichter */
    const u = this.uL;
    u.an.value = smooth(17.9, 19.2, std) + (1 - smooth(4.6, 6, std)) * .55;
    u.kl.value = (1 - smooth(5.6, 6.1, std)) * smooth(3, 3.4, std);
    u.bahn.value = smooth(18, 19, std);
    u.hell.value = 1.15 / Math.max(1, ex) * 1.5 + .05;
    u.px.value = this.stage.H / 900;
    const P = this.lg.attributes.position, v = new THREE.Vector3();
    for (let j = 0; j < this.nk; j++) {
      const f = clamp((std - 3.5) * .27 - (j % 2 ? .012 : 0) - (j >> 1) * .034, 0, .97);
      this.grat.getPoint(f, v);
      P.setXYZ(this.k0 + j, v.x, this.hoehe(v.x, v.z) + .006, v.z);
    }
    const zg = ((t * .006) % 1);
    for (let j = 0; j < 14; j++) {
      this.bahn.getPoint(clamp(zg + j * .0011), v);
      P.setXYZ(this.b0 + j, v.x, this.hoehe(v.x, v.z) + .007, v.z);
    }
    P.needsUpdate = true;
    if (Math.abs(std - this.stunde) > .003) { this.stunde = std; this.neuHimmel = true; }
    /* Untertitel, Uhr, Bedienung */
    const hh = Math.floor(std),
      mm = Math.floor((std - hh) * 60 / 5) * 5,
      z = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    if (z !== this.lz) {
      this.lz = z;
      this.uhr.textContent = z;
    }
    const tx = TEXT.find(([q, w]) => p > q && p < w);
    if (tx !== this.tx) {
      this.tx = tx;
      if (tx) this.sub.textContent = ue(tx[2]);
      this.sub.classList.toggle('an', !!tx);
    }
    const lf = p > .09 && p < .999 && vis > .6;
    if (lf !== this.lf) {
      this.lf = lf;
      this.el.classList.toggle('laeuft', lf);
    }
  }
  render(R, ziel, stage) {
    if (this.neuHimmel) {
      this.neuHimmel = false;
      this.quad.material = this.mSky;
      R.setRenderTarget(this.skyRT);
      this.quad.render(R);
    }
    const C = this.camera, n = this.mN.uniforms, dunkel = this.look.exposure < .001;
    R.setRenderTarget(this.rt);
    if (dunkel) {
      R.clear();
    }
    R.render(this.scene, C);
    n.iv.value.copy(C.matrixWorld);
    n.ip.value.copy(C.projectionMatrixInverse);
    n.ro.value.copy(C.position);
    this.quad.material = this.mN;
    R.setRenderTarget(this.rn);
    this.quad.render(R);
    const k = this.mK.uniforms;
    k.schneit.value = this.schnee;
    k.hell.value = .55 / Math.max(.4, this.look.exposure);
    this.quad.material = this.mK;
    R.setRenderTarget(ziel);
    this.quad.render(R);
  }
}
