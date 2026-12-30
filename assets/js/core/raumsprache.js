/* Was der Raum versteht, in vier Sprachen. Verglichen wird ohne Gross- und Kleinschreibung und ohne Akzente.
   Muster: Wörter durch Leerzeichen getrennt, * steht für beliebige Buchstaben, _ für einen Abstand. */
export const glatt = (s) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ς/g, 'σ').replace(/ß/g, 'ss').replace(/[’`´]/g, "'");
const M = (m) => new RegExp(`(?<!\\p{L})(?:${glatt(m).split(/\s+/).map((w) => w.replace(/_/g, '\\s+').replace(/\*/g, '\\p{L}*')).join('|')})(?!\\p{L})`, 'u');
const baue = (x) => typeof x === 'string' ? M(x) : Object.fromEntries(Object.entries(x).map(([k, v]) => [k, k === 'trenn' || k === 'ohne' ? new RegExp(`(?<!\\p{L})(?:${glatt(v).split(' ').join('|')})(?!\\p{L})`, 'gu') : baue(v)]));

/* Bei zeit, wetter und farbe gilt der erste Treffer, darum steht das Genauere vor dem Allgemeinen */
export const VERSTEHT = Object.fromEntries(Object.entries({
  de: {
    trenn: 'und aber dann sowie', ohne: 'ohne kein keine keinen',
    neu: 'zurück* reset* normal* wie_vorher', zufall: 'überrasch* zufall* egal', nein: 'aus ohne kein* lösch* weg aufhör* stopp*', nur: 'nur bloss',
    kuschel: 'gemütlich* romantisch* kuschel* hygge*', finster: 'dunkel finster', hell: 'hell heller helle*', dunkel: 'dunkel dunkler dunkle*', normal: 'normal',
    zeit: {
      nacht: '*nacht* nachts',
      abend: '*abend* dämmer* sonnenunter*',
      morgen: 'morgen* frühmorgens früh sonnenauf*',
      tag: '*mittag* tag tagsüber sonnig*'
    },
    wetter: {
      gewitter: '*gewitter* *blitz* *donner* *sturm* unwetter*',
      schnee: '*schnee* schnei*',
      regen: '*regen* regn* nass* schütte* *tropfen',
      nebel: '*nebel* bewölkt* *wolken trüb* grauer_himmel',
      klar: 'klar klarer klare sonne sonnig* sonnenschein'
    },
    feuer: '*feuer* *kamin* cheminée flamme*', lampe: '*lampe* licht lichter beleuchtung', schwach: 'dunkler gedimmt* dimm* wenig schwach*', stark: 'heller stark* voll*',
    farbe: {
      dunkelgrün: 'dunkelgrün* tannengrün*',
      dunkelblau: 'dunkelblau* marineblau* navy',
      hellblau: 'hellblau* himmelblau*',
      weinrot: 'weinrot* dunkelrot* bordeaux*',
      olive: 'oliv*',
      senf: 'senf*',
      türkis: 'türkis*',
      violett: 'violett*',
      lila: 'lila',
      rosa: 'rosa',
      pink: 'pink*',
      orange: 'orange*',
      anthrazit: 'anthrazit*',
      schwarz: 'schwarz*',
      weiss: 'weiss*',
      grau: 'grau graue*',
      beige: 'beige*',
      creme: 'creme* crème*',
      braun: 'braun braune*',
      gelb: 'gelb gelbe*',
      grün: 'grün grüne* gruen*',
      blau: 'blau blaue*',
      rot: 'rot rote*',
      warm: 'warm*'
    },
    ding: {
      wolle: '*sofa* couch* polster*',
      boden: '*boden* parkett*',
      putz: 'wand wände* *wand mauer* decke',
      teppich: '*teppich*',
      leinen: '*kissen* plaid* wolldecke*',
      leder: '*sessel* leder*'
    },
  },
  en: {
    trenn: 'and but then plus', ohne: 'without no',
    neu: 'reset* back undo normal like_before as_before start_over', zufall: 'surprise* random* anything whatever', nein: 'off out no not without stop* kill extinguish* remove*', nur: 'only just',
    kuschel: 'cosy cozy romantic* snug hygge*', finster: 'dark', hell: 'light lighter pale bright', dunkel: 'dark darker', normal: 'normal',
    zeit: {
      nacht: '*night* tonight',
      abend: 'evening* dusk sunset* twilight',
      morgen: 'morning* dawn sunrise early',
      tag: 'day daytime noon midday afternoon* sunny daylight'
    },
    wetter: {
      gewitter: '*thunder* lightning storm* tempest*',
      schnee: '*snow*',
      regen: '*rain* drizzl* wet pouring shower* drops',
      nebel: 'fog* mist* cloud* overcast haz* grey_sky gray_sky',
      klar: 'clear* sun sunny sunshine'
    },
    feuer: '*fire* flame* chimney', lampe: 'lamp* lights lighting', licht: 'light', schwach: 'dim* darker low soft* faint*', stark: 'bright* full strong*',
    farbe: {
      dunkelgrün: 'dark_green forest_green',
      dunkelblau: 'dark_blue navy*',
      hellblau: 'light_blue sky_blue pale_blue baby_blue',
      weinrot: 'burgundy bordeaux dark_red wine_red maroon',
      olive: 'olive*',
      senf: 'mustard*',
      türkis: 'turquoise teal cyan aqua',
      violett: 'purple violet',
      lila: 'lilac lavender',
      rosa: 'rose light_pink pale_pink',
      pink: 'pink magenta fuchsia',
      orange: 'orange',
      anthrazit: 'charcoal anthracite dark_grey dark_gray',
      schwarz: 'black',
      weiss: 'white',
      grau: 'grey gray',
      beige: 'beige sand',
      creme: 'cream* ivory',
      braun: 'brown',
      gelb: 'yellow',
      grün: 'green',
      blau: 'blue',
      rot: 'red',
      warm: 'warm*'
    },
    ding: {
      wolle: 'sofa* couch* settee*',
      boden: 'floor* parquet',
      putz: 'wall* ceiling*',
      teppich: 'carpet* rug*',
      leinen: 'cushion* pillow* blanket* throw*',
      leder: '*chair* leather'
    },
  },
  fr: {
    trenn: 'et mais puis ensuite', ohne: 'sans pas',
    neu: 'reset* retour* annule* normal* comme_avant remets_tout reinitialis* recommence*', zufall: 'surpren* surpris* hasard n\'importe', nein: 'éteint* éteins éteindre éteignez sans pas arrêt* stop* coupe* enlève* non', nur: 'seulement uniquement que juste',
    kuschel: 'cosy douillet* romantique* chaleureu* hygge* cocooning', finster: 'sombre noir_complet obscurité', hell: 'clair claire* clairs', dunkel: 'sombre* foncé*', normal: 'normal*',
    zeit: {
      nacht: 'nuit* minuit nocturne',
      abend: 'soir* crépuscule coucher_de_soleil coucher_du_soleil',
      morgen: 'matin* aube aurore lever_du_soleil lever_de_soleil',
      tag: 'midi après-midi aprem jour journée*'
    },
    wetter: {
      gewitter: 'orage* éclair éclairs tonnerre* tempête* foudre',
      schnee: 'neige* enneigé*',
      regen: 'pluie* pleut pleuvoir pluvieu* averse* gouttes bruine',
      nebel: 'brouillard* brum* nuage* couvert ciel_gris',
      klar: 'dégagé* ciel_clair temps_clair soleil ensoleill* beau_temps'
    },
    feuer: 'feu feux cheminée* flamme* foyer', lampe: 'lampe* lumière* éclairage*', schwach: 'tamis* faible* doux douce* sombre* baiss* plus_bas', stark: 'fort* vif vive* plein* brillant*',
    farbe: {
      dunkelgrün: 'vert_foncé* verte_foncé* verts_foncé* vertes_foncé* vert_sapin',
      dunkelblau: 'bleu_foncé* bleue_foncé* bleus_foncé* bleues_foncé* bleu_marine marine',
      hellblau: 'bleu_clair* bleue_clair* bleus_clair* bleues_clair* bleu_ciel',
      weinrot: 'bordeaux rouge_foncé* lie_de_vin',
      olive: 'olive* vert_olive kaki',
      senf: 'moutarde*',
      türkis: 'turquoise* cyan',
      violett: 'violet* pourpre* mauve*',
      lila: 'lilas lavande',
      pink: 'fuchsia rose_vif magenta',
      rosa: 'rose roses',
      orange: 'orange oranges orangé*',
      anthrazit: 'anthracite* gris_foncé*',
      schwarz: 'noir noire* noirs',
      weiss: 'blanc blanche* blancs',
      grau: 'gris grise*',
      beige: 'beige*',
      creme: 'crème* ivoire',
      braun: 'brun brune* bruns marron*',
      gelb: 'jaune*',
      grün: 'vert verte* verts',
      blau: 'bleu bleue* bleus',
      rot: 'rouge*',
      warm: 'chaud*'
    },
    ding: {
      wolle: 'canapé* sofa* divan*',
      boden: 'sol sols parquet* plancher*',
      putz: 'mur murs muraille* plafond*',
      teppich: 'tapis moquette*',
      leinen: 'coussin* plaid* couverture*',
      leder: 'fauteuil* cuir'
    },
  },
  el: {
    trenn: 'και κι αλλά μετά', ohne: 'χωρίς δίχως όχι',
    neu: 'επαναφορ* επανάφερ* πίσω αρχικ* κανονικ* όπως_πριν ακύρω* από_την_αρχή όπως_στην_αρχή reset*', zufall: 'έκπληξ* εκπλήξ* τυχαί* ό,τι_να_ναι ό,τι_θες', nein: 'σβήσ* σβήν* σβηστ* κλείσ* κλειστ* χωρίς δίχως όχι σταμάτ* βγάλε', nur: 'μόνο μονάχα',
    kuschel: 'ζεστή_ατμόσφαιρα ρομαντικ* χουχουλ* θαλπωρ* ζεστασι* cosy', finster: 'σκοτειν* σκοτάδι', hell: 'ανοιχτ* φωτειν*', dunkel: 'σκούρ* σκοτειν*', normal: 'κανονικ*',
    zeit: {
      nacht: '*νύχτ* *νυχτ* απόψε',
      abend: 'βράδ* βραδ* σούρουπ* σουρούπ* ηλιοβασίλεμα* ηλιοβασιλέμ* δειλιν*',
      morgen: 'πρωί* πρωι* ξημέρωμα* ξημερώμ* αυγή ανατολή χαράμα*',
      tag: 'μέρα ημέρα *μεσημέρι* *μεσημερι* απόγευμα* απογεύμ* ηλιόλουστ*'
    },
    wetter: {
      gewitter: 'καταιγίδ* αστραπ* βροντ* κεραυν* θύελλ* μπουρίνι* μπόρα',
      schnee: 'χιόν* χιον*',
      regen: 'βροχ* βρέχ* ψιχάλ* ψιλόβροχ* σταγόν* σταγον*',
      nebel: 'ομίχλ* ομιχλ* σύννεφ* συννεφ* νεφώσ* καταχνιά μουντ*',
      klar: 'καθαρ* ξάστερ* ξαστεριά αίθρι* αιθρί* ήλιος ήλιο λιακάδα ηλιόλουστ*'
    },
    feuer: 'φωτιά* φλόγ* φλογ* τζάκι* τζακ*', lampe: 'λάμπα* λάμπες λαμπτήρ* φως φώτα φωτισμ* φωτιστικ*', schwach: 'χαμηλ* χαμήλ* αχν* απαλ* σκοτειν* λίγο ημίφως', stark: 'δυνατ* έντον* φωτειν* δυνάμωσ*',
    farbe: {
      dunkelgrün: 'σκούρ*_πράσιν* κυπαρισσί*',
      dunkelblau: 'σκούρ*_μπλε μπλε_μαρέν',
      hellblau: 'γαλάζι* γαλαν* ανοιχτ*_μπλε',
      weinrot: 'μπορντό σκούρ*_κόκκιν* βυσσινί',
      olive: 'λαδί χακί',
      senf: 'μουσταρδ*',
      türkis: 'τιρκουάζ τυρκουάζ',
      violett: 'μωβ μοβ βιολετ*',
      lila: 'λιλά λεβάντα',
      pink: 'φούξια φουξ',
      rosa: 'ροζ',
      orange: 'πορτοκαλ*',
      anthrazit: 'ανθρακ* σκούρ*_γκρι',
      schwarz: 'μαύρ*',
      weiss: 'λευκ* άσπρ*',
      grau: 'γκρι γκρίζ*',
      beige: 'μπεζ',
      creme: 'κρεμ εκρού ιβουάρ',
      braun: 'καφέ καφετ* καστανό*',
      gelb: 'κίτριν*',
      grün: 'πράσιν*',
      blau: 'μπλε',
      rot: 'κόκκιν*',
      warm: 'ζεστ*'
    },
    ding: {
      wolle: 'καναπέ* καναπεδ*',
      boden: 'πάτωμα* πατώμ* δάπεδ* παρκέ',
      putz: 'τοίχ* τοιχ* ταβάν*',
      teppich: 'χαλί* χαλι* μοκέτ*',
      leinen: 'μαξιλάρ* μαξιλαρ* κουβέρτ* ριχτάρ*',
      leder: 'πολυθρόν* δερμάτιν*'
    },
  },
}).map(([l, x]) => [l, baue(x)]));
