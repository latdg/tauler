// =============================================================================
// WORKER «latdg-agenda» — La TdG · 24.10.2026
//
// 1) AGENDA D'ACTES: desa dades/agenda.json del repo públic latdg/tauler des
//    de la pàgina latdg.github.io/tauler/agenda/.
// 2) NOTÍCIES DEL GUIÓ (afegit el 24.10.2026): desa les notícies de cada dia
//    al repo PRIVAT latdg/noticies (dies/AAAA-MM-DD.json), des de la pàgina
//    latdg.github.io/redaccio/noticies/. El guió les llegeix d'aquí mateix.
//
// 4) FONOTECA (afegit el 05.11.2026): desa les fitxes de La TdG fonoteca
//    (dades/fonoteca.json del repo latdg/tauler) des de la pàgina
//    latdg.github.io/tauler/fonoteca/. El mateix testimoni ja hi té permís.
//
// 3) ESPORTS (afegit el 24.10.2026): desa els partits i classificacions que
//    s'entren a mà (dades/esports-manual.json del repo latdg/tauler) des de la
//    pàgina latdg.github.io/tauler/esports/.
//
// 5) INSTITUT (afegit el 10.11.2026): calendari escolar, reunions, notes de
//    feina i qualificacions del tauler personal (ignasicorney.github.io/tauler/),
//    a la carpeta institut/ del repo PRIVAT latdg/noticies.
//
// 6) ASSISTENT (afegit l'11.11.2026): IA (Gemini) i corrector ortogràfic per a
//    l'Institut del tauler personal: corregir redaccions, generar activitats,
//    adaptar materials, crear rúbriques i comentaris de butlletí. Els textos
//    arriben sense noms d'alumnes.
//
// 7) NECROLÒGIQUES (afegit el 12.12.2026): desa les correccions fetes a mà
//    (difunts esborrats i camps editats) a dades/necrologiques-edicions.json
//    del repo latdg/tauler, des de la pàgina latdg.github.io/tauler/necrologiques/.
//    El tauler en directe les aplica a l'historial (i no torna a afegir els esborrats).
//
// 8) TELÈFONS D'INTERÈS (afegit el 12.12.2026): desa els telèfons que s'editen a
//    mà (dades/telefons.json del repo latdg/tauler) des de la pàgina
//    latdg.github.io/tauler/telefons/. Els oficials (ajuntaments i escoles) els
//    posa sol el workflow «Telèfons d'interès» a dades/telefons-oficials.json.
//
// 9) CONSISTORIS (afegit el 13.12.2026): desa la composició de cada consistori
//    (dades/consistoris.json del repo latdg/tauler) des de la mateixa pàgina
//    latdg.github.io/tauler/telefons/. El robot «Consistoris» no hi escriu mai:
//    només deixa a dades/consistoris-webs.json el que diuen les webs.
//
// Sempre amb la mateixa clau que els llamps.
//
// 08.12.2026: lectura i desament de GitHub alleugerits (llegeix i shaActual)
// perquè el Worker no passi del límit de CPU del pla gratuït (10 ms).
//
// Variables secretes del Worker (Settings > Variables and Secrets):
//   PIN       la clau (la mateixa que el Worker latdg-llamps)
//   GH_TOKEN  testimoni de GitHub (fine-grained) amb permís «Contents: Read and
//             write» sobre latdg/tauler i latdg/noticies
//   GEMINI_KEY clau de l'API de Gemini (aistudio.google.com) per a l'assistent (11.11.2026)
//
// Peticions (POST, JSON, sempre amb «pin»):
//   { accio: "llegeix" }                          → agenda
//   { accio: "desa", agenda, sha }                → desa l'agenda
//   { accio: "noticies-dies" }                    → { dies: ["2026-10-27", …] }
//   { accio: "noticies-llegeix", dia }            → { noticies: [...], sha }
//   { accio: "noticies-desa", dia, noticies, sha } → desa (o esborra si és buit)
//   { accio: "esports-llegeix" }                  → { manual, sha }
//   { accio: "esports-desa", manual, sha }        → desa dades/esports-manual.json
//   { accio: "esports-fcf-desa", fcf }           → desa dades/esports-fcf.json (09.11.2026)
//   { accio: "fonoteca-llegeix" }                 → { fonoteca, sha }   (05.11.2026)
//   { accio: "fonoteca-desa", fonoteca, sha }     → desa dades/fonoteca.json
//   { accio: "tira-llegeix" }                     → { tria, sha }       (15.11.2026)
//   { accio: "tira-desa", tria, sha }             → desa dades/tira.json
//   { accio: "institut-llegeix" }                 → { dades, sha, alumnes, parts }   (10.11.2026)
//   { accio: "institut-desa", dades, sha }        → desa institut/dades.json
//   { accio: "institut-desa", fitxer, dades, sha } → desa el fitxer d'un trimestre (13.12.2026):
//        fitxer "t1" → institut/trimestre-1.json, "t2", "t3", "final" → institut/final.json
//   { accio: "ia", sistema, text, imatge, json }  → { resposta }   (Gemini; imatge en base64 JPEG/PNG)
//   { accio: "ortografia", text, llengua }        → { errors }     (ca: Softcatalà · es: LanguageTool)
//   { accio: "necro-llegeix" }                    → { edicions, sha }   (12.12.2026)
//   { accio: "necro-desa", edicions, sha }        → desa dades/necrologiques-edicions.json
//   { accio: "telefons-llegeix" }                 → { telefons, sha }   (12.12.2026)
//   { accio: "telefons-desa", telefons, sha }     → desa dades/telefons.json
//   { accio: "directori-llegeix", codi }           → { directori, sha }  (13.12.2026, repo PRIVAT latdg/noticies)
//   { accio: "directori-desa", codi, directori, sha } → desa directori/<codi>.json
//   { accio: "consistoris-llegeix" }              → { consistoris, sha }   (13.12.2026)
//   { accio: "consistoris-desa", consistoris, sha } → desa dades/consistoris.json
// Si algú altre ha desat entremig (el sha no coincideix), respon 409.
// =============================================================================

const AGENDA = { repo: "latdg/tauler", cami: "dades/agenda.json" };
const NOTICIES_REPO = "latdg/noticies";
const ESPORTS = { repo: "latdg/tauler", cami: "dades/esports-manual.json" };
const FONOTECA = { repo: "latdg/tauler", cami: "dades/fonoteca.json" };
const TIRA = { repo: "latdg/tauler", cami: "dades/tira.json" };   // 15.11.2026
const NECRO = { repo: "latdg/tauler", cami: "dades/necrologiques-edicions.json" };   // 12.12.2026
const TELEFONS = { repo: "latdg/tauler", cami: "dades/telefons.json" };   // 12.12.2026
// 13.12.2026: DIRECTORI AL CARRER (privat). Revisió del directori comercial de totbisbal
// carrer per carrer des de latdg.github.io/redaccio/directori/; un fitxer per municipi.
const DIRECTORI = { repo: "latdg/noticies", carpeta: "directori", codis: ["17022", "17902", "17057", "17901", "17205"] };
const CONSISTORIS = { repo: "latdg/tauler", cami: "dades/consistoris.json" };   // 13.12.2026
const FCF = { repo: "latdg/tauler", cami: "dades/esports-fcf.json" };   // 09.11.2026
const GRUPS_FCF = ["58161863", "58161891", "58161893", "58162320"];
const EQUIPS_ESPORTS = ["atletic_bisbalenc", "monells_a", "monells_b", "la_pera", "la_pera_femeni", "sol_girones", "sol_girones_sots25", "ctt_la_bisbal"];   // 28.11.2026: + tennis taula
const INSTITUT = { repo: "latdg/noticies", dades: "institut/dades.json", alumnes: "institut/alumnes.json",   // 10.11.2026
  // 13.12.2026: les notes i els materials de cada trimestre, en fitxers a part (cap no passa d'1 MB)
  parts: { t1: "institut/trimestre-1.json", t2: "institut/trimestre-2.json", t3: "institut/trimestre-3.json", final: "institut/final.json" } };
const NOMS_PARTS = { t1: "1r trimestre", t2: "2n trimestre", t3: "3r trimestre", final: "notes finals" };
const ORIGENS = ["https://latdg.github.io", "https://ignasicorney.github.io"];
const MODELS_IA = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.8-flash"];   // si un s'esgota, prova el següent

export default {
  async fetch(req, env) {
    const origen = req.headers.get("Origin") || "";
    const cors = {
      "Access-Control-Allow-Origin": ORIGENS.includes(origen) ? origen : ORIGENS[0],
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Vary": "Origin"
    };
    const resposta = (dades, estat = 200) =>
      new Response(JSON.stringify(dades), { status: estat, headers: { ...cors, "Content-Type": "application/json; charset=utf-8" } });

    if (req.method === "OPTIONS") return new Response(null, { headers: cors });
    if (req.method !== "POST") return resposta({ ok: false, error: "Només POST" }, 405);

    let cos;
    try { cos = await req.json(); } catch (e) { return resposta({ ok: false, error: "JSON no vàlid" }, 400); }

    // Una mica de fre contra qui provi claus a l'atzar.
    if (!cos || String(cos.pin || "") !== String(env.PIN || "\u0000")) {
      await new Promise(r => setTimeout(r, 1500));
      return resposta({ ok: false, error: "La clau no és correcta." }, 401);
    }

    const gh = github(env.GH_TOKEN);

    try {
      // ---------------- AGENDA ----------------
      if (cos.accio === "llegeix") {
        const { dades, sha } = await gh.llegeix(AGENDA.repo, AGENDA.cami, { actes: [] });
        return resposta({ ok: true, agenda: dades, sha });
      }

      if (cos.accio === "desa") {
        const actes = netejaActes(cos.agenda && cos.agenda.actes);
        if (!actes) return resposta({ ok: false, error: "Hi ha actes amb dades que no són vàlides." }, 400);
        const agenda = {
          actualitzat: new Date().toISOString(),
          actes: actes.sort((a, b) => (a.data + (a.hora || "99")).localeCompare(b.data + (b.hora || "99")))
        };
        const sha = await gh.desa(AGENDA.repo, AGENDA.cami, agenda, cos.sha, "Agenda d'actes (" + actes.length + " actes)", "La TdG (agenda)");
        return resposta({ ok: true, agenda, sha });
      }

      // ---------------- NOTÍCIES ----------------
      if (cos.accio === "noticies-dies") {
        const llista = await gh.llista(NOTICIES_REPO, "dies");
        const dies = llista.map(f => f.name.replace(/\.json$/, "")).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
        return resposta({ ok: true, dies });
      }

      if (cos.accio === "noticies-llegeix") {
        const dia = String(cos.dia || "");
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) return resposta({ ok: false, error: "Dia no vàlid." }, 400);
        const { dades, sha } = await gh.llegeix(NOTICIES_REPO, "dies/" + dia + ".json", { noticies: [] });
        return resposta({ ok: true, dia, noticies: dades.noticies || [], actualitzat: dades.actualitzat || null, sha });
      }

      if (cos.accio === "noticies-desa") {
        const dia = String(cos.dia || "");
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) return resposta({ ok: false, error: "Dia no vàlid." }, 400);
        const noticies = netejaNoticies(cos.noticies);
        if (!noticies) return resposta({ ok: false, error: "Hi ha notícies que no són vàlides." }, 400);
        const cami = "dies/" + dia + ".json";
        if (!noticies.length) {
          await gh.esborra(NOTICIES_REPO, cami, cos.sha, "Notícies del " + dia + " esborrades", "La TdG (redacció)");
          return resposta({ ok: true, dia, noticies: [], sha: null });
        }
        const dades = { dia, actualitzat: new Date().toISOString(), noticies };
        const sha = await gh.desa(NOTICIES_REPO, cami, dades, cos.sha, "Notícies del " + dia + " (" + noticies.length + ")", "La TdG (redacció)");
        return resposta({ ok: true, dia, noticies, actualitzat: dades.actualitzat, sha });
      }

      // ---------------- ESPORTS ----------------
      if (cos.accio === "esports-llegeix") {
        const { dades, sha } = await gh.llegeix(ESPORTS.repo, ESPORTS.cami, { equips: {} });
        return resposta({ ok: true, manual: dades, sha });
      }

      if (cos.accio === "esports-desa") {
        const manual = netejaEsports(cos.manual);
        if (!manual) return resposta({ ok: false, error: "Hi ha dades d'esports que no són vàlides." }, 400);
        const sha = await gh.desa(ESPORTS.repo, ESPORTS.cami, manual, cos.sha, "Esports: canvis fets a mà", "La TdG (esports)");
        return resposta({ ok: true, manual, sha });
      }

      // ---------------- FUTBOL DES DE CASA (09.11.2026) ----------------
      // El fitxer del marcador «Futbol → La TdG» (www.fcf.cat): es desa tal com
      // és, net, a dades/esports-fcf.json; esports.py el fa servir quan la FCF
      // no respon al Worker latdg-fcf.
      if (cos.accio === "esports-fcf-desa") {
        const fcf = netejaFcf(cos.fcf);
        if (!fcf) return resposta({ ok: false, error: "El fitxer no és el del marcador de la FCF (futbol-tdg.json)." }, 400);
        // 08.12.2026: el fitxer de la FCF fa més de mig MB. Abans es descarregava
        // sencer (dues vegades) només per saber-ne el sha i el Worker passava del
        // límit de CPU; ara se'n demana només el sha i es desa sense sagnat.
        const sha = await gh.sha(FCF.repo, FCF.cami);
        await gh.desa(FCF.repo, FCF.cami, fcf, sha, "Futbol: fitxer de la FCF pujat des de casa", "La TdG (esports)", true);
        return resposta({ ok: true, generat: fcf.generat });
      }

      // ---------------- FONOTECA (05.11.2026) ----------------
      if (cos.accio === "fonoteca-llegeix") {
        const { dades, sha } = await gh.llegeix(FONOTECA.repo, FONOTECA.cami, { audios: [] });
        return resposta({ ok: true, fonoteca: dades, sha });
      }

      if (cos.accio === "fonoteca-desa") {
        const audios = netejaFonoteca(cos.fonoteca && cos.fonoteca.audios);
        if (!audios) return resposta({ ok: false, error: "Hi ha fitxes de la fonoteca amb dades que no són vàlides." }, 400);
        const fonoteca = { actualitzat: new Date().toISOString(), audios: audios.sort((a, b) => (b.data + b.fitxer).localeCompare(a.data + a.fitxer)) };
        const sha = await gh.desa(FONOTECA.repo, FONOTECA.cami, fonoteca, cos.sha, "Fonoteca (" + audios.length + " fitxes)", "La TdG (fonoteca)");
        return resposta({ ok: true, fonoteca, sha });
      }

      // ---------------- INSTITUT (10.11.2026) ----------------
      if (cos.accio === "institut-llegeix") {
        const noms = Object.keys(INSTITUT.parts);
        const [d, a, ...ps] = await Promise.all([
          gh.llegeix(INSTITUT.repo, INSTITUT.dades, null),
          gh.llegeix(INSTITUT.repo, INSTITUT.alumnes, null),
          ...noms.map(n => gh.llegeix(INSTITUT.repo, INSTITUT.parts[n], null))
        ]);
        const parts = {};
        noms.forEach((n, i) => { parts[n] = { dades: ps[i].dades, sha: ps[i].sha }; });
        return resposta({ ok: true, dades: d.dades, sha: d.sha, alumnes: a.dades, parts });
      }

      if (cos.accio === "institut-desa") {
        const d = cos.dades;
        if (cos.fitxer) {   // 13.12.2026: un fitxer de trimestre
          const cami = INSTITUT.parts[String(cos.fitxer)];
          if (!cami) return resposta({ ok: false, error: "Fitxer de l'Institut desconegut." }, 400);
          if (!d || typeof d !== "object" || !d.items || typeof d.items !== "object")
            return resposta({ ok: false, error: "Les dades del trimestre no són vàlides." }, 400);
          if (JSON.stringify(d).length > 900000) return resposta({ ok: false, error: "Les dades del trimestre són massa grans." }, 413);
          const shaP = await gh.desa(INSTITUT.repo, cami, d, cos.sha, "Institut: " + NOMS_PARTS[cos.fitxer] + " actualitzat", "Tauler personal");
          return resposta({ ok: true, sha: shaP });
        }
        if (!d || typeof d !== "object" || !Array.isArray(d.activitats) || !Array.isArray(d.reunions) || typeof d.notes !== "string")
          return resposta({ ok: false, error: "Les dades de l'Institut no són vàlides." }, 400);
        if (JSON.stringify(d).length > 900000) return resposta({ ok: false, error: "Les dades de l'Institut són massa grans." }, 413);
        const sha = await gh.desa(INSTITUT.repo, INSTITUT.dades, d, cos.sha, "Institut: dades actualitzades", "Tauler personal");
        return resposta({ ok: true, sha });
      }

      // ---------------- ASSISTENT (11.11.2026) ----------------
      if (cos.accio === "ia") {
        if (!env.GEMINI_KEY) return resposta({ ok: false, error: "Falta la variable secreta GEMINI_KEY al Worker." }, 500);
        const text = String(cos.text || "").slice(0, 60000);
        const parts = [];
        if (cos.imatge && typeof cos.imatge === "object" && /^image\/(jpeg|png|webp)$/.test(cos.imatge.tipus || "") && String(cos.imatge.dades || "").length < 7000000)
          parts.push({ inline_data: { mime_type: cos.imatge.tipus, data: String(cos.imatge.dades) } });
        if (text) parts.push({ text });
        if (!parts.length) return resposta({ ok: false, error: "No hi ha res per enviar." }, 400);
        const peticio = {
          system_instruction: { parts: [{ text: String(cos.sistema || "").slice(0, 20000) }] },
          contents: [{ role: "user", parts }],
          generationConfig: Object.assign({ temperature: 0.4 }, cos.json ? { response_mime_type: "application/json" } : {})
        };
        let darrerError = "";
        for (const model of MODELS_IA) {
          const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent", {
            method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_KEY }, body: JSON.stringify(peticio)
          });
          if (r.status === 429 || r.status === 404 || r.status >= 500) { darrerError = model + ": " + r.status; continue; }
          const d = await r.json();
          if (!r.ok) return resposta({ ok: false, error: "Gemini: " + ((d.error && d.error.message) || r.status) }, 502);
          const out = ((d.candidates || [])[0] || {}).content;
          const resp = out && out.parts ? out.parts.map(p => p.text || "").join("") : "";
          if (!resp) { darrerError = model + ": resposta buida"; continue; }
          return resposta({ ok: true, resposta: resp, model });
        }
        return resposta({ ok: false, error: "La IA no està disponible ara mateix (" + darrerError + "). Torna-ho a provar d'aquí a una estona." }, 503);
      }

      if (cos.accio === "ortografia") {
        const text = String(cos.text || "").slice(0, 20000);
        if (!text.trim()) return resposta({ ok: true, errors: [] });
        const es = cos.llengua === "es";
        const url = es ? "https://api.languagetool.org/v2/check" : "https://api.softcatala.org/corrector/v2/check";
        const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ text, language: es ? "es" : "ca-ES" }) });
        if (!r.ok) return resposta({ ok: false, error: "El corrector no ha respost (" + r.status + ")." }, 502);
        const d = await r.json();
        const errors = (d.matches || []).map(m => ({ inici: m.offset, llarg: m.length, original: text.substr(m.offset, m.length), missatge: m.message, suggeriments: (m.replacements || []).slice(0, 3).map(x => x.value), tipus: (m.rule && m.rule.issueType) || "" }));
        return resposta({ ok: true, errors });
      }

      // ---------------- TIRA DE TITULARS (15.11.2026) ----------------
      if (cos.accio === "tira-llegeix") {
        const { dades, sha } = await gh.llegeix(TIRA.repo, TIRA.cami, { amagats: [], editats: [], mitjansAmagats: [], afegits: [] });
        return resposta({ ok: true, tria: dades, sha });
      }

      if (cos.accio === "tira-desa") {
        const tria = netejaTira(cos.tria);
        if (!tria) return resposta({ ok: false, error: "La tria de la tira té dades que no són vàlides." }, 400);
        const sha = await gh.desa(TIRA.repo, TIRA.cami, tria, cos.sha, "Tira de titulars: " + tria.editats.length + " editades, " + tria.amagats.length + " amagades, " + tria.afegits.length + " afegides", "La TdG (tira)");
        return resposta({ ok: true, tria, sha });
      }

      // ---------------- NECROLÒGIQUES (12.12.2026) ----------------
      if (cos.accio === "necro-llegeix") {
        const { dades, sha } = await gh.llegeix(NECRO.repo, NECRO.cami, { esborrats: [], editats: {} });
        return resposta({ ok: true, edicions: dades, sha });
      }

      if (cos.accio === "necro-desa") {
        const edicions = netejaNecro(cos.edicions);
        if (!edicions) return resposta({ ok: false, error: "Les correccions de les necrològiques tenen dades que no són vàlides." }, 400);
        const sha = await gh.desa(NECRO.repo, NECRO.cami, edicions, cos.sha, "Necrològiques: " + edicions.esborrats.length + " esborrades, " + Object.keys(edicions.editats).length + " editades", "La TdG (necrològiques)");
        return resposta({ ok: true, edicions, sha });
      }

      // ---------------- DIRECTORI AL CARRER (13.12.2026) ----------------
      if (cos.accio === "directori-llegeix" || cos.accio === "directori-desa") {
        const codi = String(cos.codi || "");
        if (!DIRECTORI.codis.includes(codi)) return resposta({ ok: false, error: "Municipi desconegut." }, 400);
        const cami = DIRECTORI.carpeta + "/" + codi + ".json";
        if (cos.accio === "directori-llegeix") {
          const { dades, sha } = await gh.llegeix(DIRECTORI.repo, cami, { establiments: [] });
          return resposta({ ok: true, directori: dades, sha });
        }
        const dir = netejaDirectori(cos.directori, codi);
        if (!dir) return resposta({ ok: false, error: "Hi ha establiments amb dades que no són vàlides." }, 400);
        const sha = await gh.desa(DIRECTORI.repo, cami, dir, cos.sha, "Directori al carrer: " + dir.municipi, "La TdG (directori)", true);
        return resposta({ ok: true, directori: dir, sha });
      }

      // ---------------- TELÈFONS D'INTERÈS (12.12.2026) ----------------
      if (cos.accio === "telefons-llegeix") {
        const { dades, sha } = await gh.llegeix(TELEFONS.repo, TELEFONS.cami, { entrades: [] });
        return resposta({ ok: true, telefons: dades, sha });
      }

      if (cos.accio === "telefons-desa") {
        const telefons = netejaTelefons(cos.telefons);
        if (!telefons) return resposta({ ok: false, error: "Hi ha telèfons amb dades que no són vàlides." }, 400);
        const sha = await gh.desa(TELEFONS.repo, TELEFONS.cami, telefons, cos.sha, "Telèfons d'interès: " + telefons.entrades.length + " fitxes", "La TdG (telèfons)");
        return resposta({ ok: true, telefons, sha });
      }

      // ---------------- CONSISTORIS (13.12.2026) ----------------
      if (cos.accio === "consistoris-llegeix") {
        const { dades, sha } = await gh.llegeix(CONSISTORIS.repo, CONSISTORIS.cami, { municipis: {}, ignorats: [] });
        return resposta({ ok: true, consistoris: dades, sha });
      }

      if (cos.accio === "consistoris-desa") {
        const consistoris = netejaConsistoris(cos.consistoris);
        if (!consistoris) return resposta({ ok: false, error: "La composició dels consistoris té dades que no són vàlides." }, 400);
        const n = Object.values(consistoris.municipis).reduce((t, m) => t + m.membres.length, 0);
        const sha = await gh.desa(CONSISTORIS.repo, CONSISTORIS.cami, consistoris, cos.sha, "Consistoris: " + n + " persones", "La TdG (consistoris)");
        return resposta({ ok: true, consistoris, sha });
      }

      return resposta({ ok: false, error: "Acció desconeguda" }, 400);
    } catch (e) {
      if (e.conflicte) return resposta({ ok: false, error: "Algú ha canviat aquestes dades mentrestant. Torna-les a carregar.", conflicte: true }, 409);
      return resposta({ ok: false, error: String(e.message || e) }, 502);
    }
  }
};

// -----------------------------------------------------------------------------
// GitHub (API de continguts)
// -----------------------------------------------------------------------------
function github(token) {
  const crida = (repo, cami, opcions = {}) => fetch("https://api.github.com/repos/" + repo + cami, {
    ...opcions,
    headers: {
      "Authorization": "Bearer " + token,
      "Accept": "application/vnd.github+json",
      "User-Agent": "latdg-agenda",
      ...(opcions.headers || {})
    }
  });

  // 08.12.2026: el sha es treu de la llista de la carpeta (petita) en lloc de
  // descarregar el fitxer sencer, que amb la fonoteca o l'Institut feia passar
  // el Worker del límit de CPU del pla gratuït.
  async function shaActual(repo, cami) {
    const tall = cami.lastIndexOf("/");
    const carpeta = tall === -1 ? "" : cami.slice(0, tall);
    const nom = cami.slice(tall + 1);
    const r = await crida(repo, "/contents/" + carpeta + "?ref=main");
    if (r.status === 404) return null;
    if (!r.ok) throw new Error("GitHub " + r.status);
    const llista = await r.json();
    const fitxer = Array.isArray(llista) ? llista.find(f => f.name === nom && f.type === "file") : null;
    if (fitxer) return fitxer.sha;
    // Si no surt a la llista (fitxer nou o carpeta de més de 1.000 fitxers),
    // es pregunta pel fitxer directament, com abans.
    const d = await crida(repo, "/contents/" + cami + "?ref=main");
    if (d.status === 404) return null;
    if (!d.ok) throw new Error("GitHub " + d.status);
    return (await d.json()).sha;
  }

  return {
    async llegeix(repo, cami, perDefecte) {
      const r = await crida(repo, "/contents/" + cami + "?ref=main");
      if (r.status === 404) return { dades: perDefecte, sha: null };
      if (!r.ok) throw new Error("GitHub " + r.status + (r.status === 404 || r.status === 403 ? " (revisa el permís del testimoni)" : ""));
      const d = await r.json();
      // 08.12.2026: bucle normal en lloc de Uint8Array.from amb una funció per
      // caràcter (molt més ràpid amb els fitxers grossos).
      const bin = atob(d.content.replace(/\n/g, ""));
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return { dades: JSON.parse(new TextDecoder().decode(bytes)), sha: d.sha };
    },

    async llista(repo, carpeta) {
      const r = await crida(repo, "/contents/" + carpeta + "?ref=main");
      if (r.status === 404) return [];
      if (!r.ok) throw new Error("GitHub " + r.status);
      const d = await r.json();
      return Array.isArray(d) ? d : [];
    },

    // 08.12.2026: per saber el sha d'un fitxer sense descarregar-lo.
    async sha(repo, cami) {
      return shaActual(repo, cami);
    },

    async desa(repo, cami, dades, shaPagina, missatge, autor, compacte) {
      const actual = await shaActual(repo, cami);
      if (actual && shaPagina !== actual) { const e = new Error("conflicte"); e.conflicte = true; throw e; }
      const text = (compacte ? JSON.stringify(dades) : JSON.stringify(dades, null, 1)) + "\n";
      // 08.12.2026: base64 en UTF-8 per la via ràpida (el resultat és idèntic
      // al d'abans, però gasta menys de la meitat de CPU).
      let bin;
      try {
        bin = unescape(encodeURIComponent(text));
      } catch (e) {
        // Un emoji partit per la meitat (en retallar un text llarg) fa fallar la
        // via ràpida: llavors es fa com abans.
        const bytes = new TextEncoder().encode(text);
        bin = "";
        for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
      }
      const r = await crida(repo, "/contents/" + cami, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: missatge, content: btoa(bin), branch: "main",
          ...(actual ? { sha: actual } : {}),
          committer: { name: autor, email: "41898282+github-actions[bot]@users.noreply.github.com" }
        })
      });
      if (!r.ok) throw new Error("GitHub " + r.status + ": " + (await r.text()).slice(0, 200));
      return (await r.json()).content.sha;
    },

    async esborra(repo, cami, shaPagina, missatge, autor) {
      const actual = await shaActual(repo, cami);
      if (!actual) return;
      if (shaPagina !== actual) { const e = new Error("conflicte"); e.conflicte = true; throw e; }
      const r = await crida(repo, "/contents/" + cami, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: missatge, sha: actual, branch: "main",
          committer: { name: autor, email: "41898282+github-actions[bot]@users.noreply.github.com" }
        })
      });
      if (!r.ok) throw new Error("GitHub " + r.status + ": " + (await r.text()).slice(0, 200));
    }
  };
}

// -----------------------------------------------------------------------------
// Validació
// -----------------------------------------------------------------------------
function netejaActes(llista) {
  if (!Array.isArray(llista) || llista.length > 3000) return null;
  const surt = [];
  for (const a of llista) {
    if (!a || typeof a !== "object") return null;
    const x = {
      id: String(a.id || "").slice(0, 20) || Math.random().toString(36).slice(2, 12),
      data: String(a.data || ""),
      hora: String(a.hora || "").trim().slice(0, 20),
      municipi: String(a.municipi || "").trim().slice(0, 80),
      text: String(a.text || "").trim().slice(0, 3000)
    };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(x.data) || !x.text) return null;
    surt.push(x);
  }
  return surt;
}

function netejaNoticies(llista) {
  if (!Array.isArray(llista) || llista.length > 40) return null;
  const surt = [];
  for (const n of llista) {
    if (!n || typeof n !== "object") return null;
    const x = {
      id: String(n.id || "").slice(0, 20) || Math.random().toString(36).slice(2, 12),
      titol: String(n.titol || "").trim().slice(0, 200),
      text: String(n.text || "").replace(/\r\n/g, "\n").trim().slice(0, 20000)
    };
    if (!x.text && !x.titol) continue;   // les caixes buides no es desen
    surt.push(x);
  }
  return surt;
}

function netejaEsports(m) {
  if (!m || typeof m !== "object" || !m.equips || typeof m.equips !== "object") return null;
  const t = (v, n) => String(v ?? "").trim().slice(0, n);
  const sortida = { nota: t(m.nota, 500), equips: {} };
  for (const id of Object.keys(m.equips)) {
    if (!EQUIPS_ESPORTS.includes(id)) return null;
    const e = m.equips[id] || {};
    const partits = Array.isArray(e.partits) ? e.partits : [];
    const cls = Array.isArray(e.classificacio) ? e.classificacio : [];
    if (partits.length > 300 || cls.length > 40) return null;
    const ne = {
      partits: partits.map(p => ({
        id: t(p.id, 20) || Math.random().toString(36).slice(2, 12),
        competicio: t(p.competicio, 80), grup: t(p.grup, 80), jornada: t(p.jornada, 20),
        data: t(p.data, 10), hora: t(p.hora, 5), localVisitant: t(p.localVisitant, 10),
        rival: t(p.rival, 120), resultat: t(p.resultat, 20), estat: t(p.estat, 30),
        camp: t(p.camp, 200), nota: t(p.nota, 300), substitueix: t(p.substitueix, 40)
      })).filter(p => /^\d{4}-\d{2}-\d{2}$/.test(p.data) || p.substitueix),
      classificacio: cls.map(f => ({
        pos: Number(f.pos) || "", equip: t(f.equip, 120),
        pj: Number(f.pj) || 0, pg: Number(f.pg) || 0, pe: Number(f.pe) || 0, pp: Number(f.pp) || 0,
        pf: Number(f.pf) || 0, pc: Number(f.pc) || 0, punts: f.punts === "" || f.punts == null ? "" : Number(f.punts) || 0
      })).filter(f => f.equip)
    };
    if (e.classificacioActualitzada) ne.classificacioActualitzada = t(e.classificacioActualitzada, 40);
    sortida.equips[id] = ne;
  }
  return sortida;
}

// Futbol des de casa (09.11.2026): el fitxer del marcador de la FCF, només amb
// els camps que fa servir esports.py.
const CAMPS_PARTIT_FCF = ["CODACTA", "JORNADA", "CODEQUIPO_CASA", "NOMBRE_CASA", "ESCUDO_CASA", "CODEQUIPO_FUERA",
  "NOMBRE_FUERA", "ESCUDO_FUERA", "CAMPO", "GOLES_CASA", "GOLES_FUERA", "COMIENZO1", "CERRADA", "ESTADO"];
function netejaFcf(f) {
  if (!f || typeof f !== "object" || f.tipus !== "latdg-fcf" || !f.grups || typeof f.grups !== "object") return null;
  const v = x => (x === null || x === undefined ? null : String(x).slice(0, 200));
  const n = x => (x === null || x === undefined || x === "" ? null : (isFinite(Number(x)) ? String(x).slice(0, 20) : null));
  const sortida = { tipus: "latdg-fcf", versio: 1, generat: String(f.generat || "").slice(0, 40), grups: {} };
  for (const g of Object.keys(f.grups)) {
    if (!GRUPS_FCF.includes(g)) return null;
    const font = f.grups[g] || {};
    const jornades = (font.partidos && font.partidos.partidos) || {};
    if (typeof jornades !== "object" || Object.keys(jornades).length > 60) return null;
    const partidos = {};
    for (const j of Object.keys(jornades)) {
      if (!/^\d{1,3}$/.test(j) || !Array.isArray(jornades[j]) || jornades[j].length > 30) return null;
      partidos[j] = jornades[j].map(m => Object.fromEntries(CAMPS_PARTIT_FCF.map(k => [k, v(m && m[k])])));
    }
    const files = (font.classificacio && font.classificacio.data) || [];
    if (!Array.isArray(files) || files.length > 40) return null;
    sortida.grups[g] = {
      partidos: { partidos },
      classificacio: { data: files.map(x => ({
        position: n(x.position), points: n(x.points), played: n(x.played), won: n(x.won), drawn: n(x.drawn), lost: n(x.lost),
        goalsFor: n(x.goalsFor), goalsAgainst: n(x.goalsAgainst),
        team: { name: v(x.team && x.team.name), logo: v(x.team && x.team.logo), teamId: v(x.team && x.team.teamId) },
        form: (Array.isArray(x.form) ? x.form.slice(0, 10) : []).map(y => ({ date: v(y && y.date), result: v(y && y.result) }))
      })) }
    };
    if (!Object.keys(partidos).length) return null;
  }
  return Object.keys(sortida.grups).length ? sortida : null;
}

// Fonoteca (05.11.2026): una fitxa per àudio de la carpeta «declaracions».
function netejaFonoteca(llista) {
  if (!Array.isArray(llista) || llista.length > 5000) return null;
  const CATS = ["declaracions", "entrevistes", "debats", "conferencies", "actes", "musica", "altres"];
  const txt = (v, max) => String(v == null ? "" : v).replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);
  const surt = [], vistos = new Set();
  for (const a of llista) {
    if (!a || typeof a !== "object") return null;
    const fitxer = txt(a.fitxer, 200);
    if (!/^[^\/\\]+\.(mp3|wav|m4a|ogg|opus|aac|flac|wma|amr|3gp|mp4|webm)$/i.test(fitxer) || vistos.has(fitxer)) return null;
    vistos.add(fitxer);
    const data = txt(a.data, 10);
    if (data && !/^\d{4}-\d{2}-\d{2}$/.test(data)) return null;
    surt.push({
      fitxer,
      titol: txt(a.titol, 200),
      qui: (Array.isArray(a.qui) ? a.qui : []).map(q => txt(q, 80)).filter(Boolean).slice(0, 20),
      data,
      categoria: CATS.includes(a.categoria) ? a.categoria : "declaracions",
      municipi: txt(a.municipi, 100),
      lloc: txt(a.lloc, 150),
      ...(/^https?:\/\/\S+$/i.test(txt(a.enllac, 500)) ? { enllac: txt(a.enllac, 500) } : {}),   // 07.11.2026: enllaç de «Copia l'enllaç»
      descripcio: String(a.descripcio == null ? "" : a.descripcio).trim().slice(0, 3000),
      destacat: !!a.destacat,
      amagat: !!a.amagat,
      revisar: !!a.revisar,
      ...(a.eliminat ? { eliminat: true } : {})   // 05.11.2026: eliminat de la fonoteca (el disc dur no es toca)
    });
  }
  return surt;
}

// Tira de titulars (15.11.2026). Les notícies amagades i les editades (19.11.2026)
// es guarden amb el dia en què es van amagar o editar i se'n van soles al cap de
// 10 dies (ja no surten al resum).
// Les afegides a mà poden tenir data de caducitat («fins»).
function netejaTira(t) {
  if (!t || typeof t !== "object") return null;
  const txt = (v, max) => String(v == null ? "" : v).replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);
  const amagats = Array.isArray(t.amagats) ? t.amagats : [];
  const mitjans = Array.isArray(t.mitjansAmagats) ? t.mitjansAmagats : [];
  const editats = Array.isArray(t.editats) ? t.editats : [];   // 19.11.2026
  const afegits = Array.isArray(t.afegits) ? t.afegits : [];
  if (editats.length > 2000) return null;
  if (amagats.length > 2000 || mitjans.length > 200 || afegits.length > 50) return null;
  const limit = new Date(Date.now() - 10 * 864e5).toISOString().slice(0, 10);
  const avui = new Date().toISOString().slice(0, 10);
  const vistos = new Set();
  const nets = [];
  for (const a of amagats) {
    if (!a || typeof a !== "object") return null;
    const clau = txt(a.clau, 400), dia = txt(a.dia, 10);
    if (!clau || !/^\d{4}-\d{2}-\d{2}$/.test(dia)) return null;
    if (dia < limit || vistos.has(clau)) continue;
    vistos.add(clau);
    nets.push({ clau, dia });
  }
  // Titulars editats a mà (19.11.2026): text nou i, si cal, mitjà nou.
  const nousEditats = [], vistosE = new Set();
  for (const a of editats) {
    if (!a || typeof a !== "object") return null;
    const clau = txt(a.clau, 400), dia = txt(a.dia, 10), titol = txt(a.titol, 300), mitja = txt(a.mitja, 60);
    if (!clau || !titol || !/^\d{4}-\d{2}-\d{2}$/.test(dia)) return null;
    if (dia < limit || vistosE.has(clau)) continue;
    vistosE.add(clau);
    nousEditats.push({ clau, dia, titol, ...(mitja ? { mitja } : {}) });
  }
  const nousAfegits = [];
  for (const a of afegits) {
    if (!a || typeof a !== "object") return null;
    const titol = txt(a.titol, 300), url = txt(a.url, 600), fins = txt(a.fins, 10);
    if (!titol) continue;
    if (url && !/^https?:\/\/\S+$/i.test(url)) return null;
    if (fins && !/^\d{4}-\d{2}-\d{2}$/.test(fins)) return null;
    if (fins && fins < avui) continue;
    nousAfegits.push({ id: txt(a.id, 20) || Math.random().toString(36).slice(2, 12), mitja: txt(a.mitja, 60), titol, ...(url ? { url } : {}), ...(fins ? { fins } : {}) });
  }
  return {
    actualitzat: new Date().toISOString(),
    amagats: nets,
    editats: nousEditats,
    mitjansAmagats: [...new Set(mitjans.map(m => txt(m, 80)).filter(Boolean))],
    afegits: nousAfegits
  };
}

// Necrològiques (12.12.2026): difunts esborrats (per clau) i camps corregits a mà.
const CAMPS_NECRO = ["nom", "edat", "dataMort", "vetlla", "ceremonia", "dataFuneral", "detall", "biografia"];
// Telèfons d'interès (12.12.2026)
const MUNS_TEL = ["general", "17022", "17902", "17057", "17901", "17205"];
const CATS_TEL = ["emergencies", "administracio", "salut", "ensenyament", "serveis", "equipaments", "cultura", "mitjans", "territori", "altres"];   // 12.12.2026: + mitjans de comunicació
// Directori al carrer (13.12.2026)
const ESTATS_DIR = ["", "obert", "tancat", "no hi és"];
function netejaDirectori(t, codi) {
  if (!t || !Array.isArray(t.establiments) || t.establiments.length > 4000) return null;
  const txt = (v, max) => String(v == null ? "" : v).replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);
  const num = v => (typeof v === "number" && isFinite(v)) ? Math.round(v * 1e6) / 1e6 : null;
  const vistos = new Set();
  const establiments = [];
  for (const e of t.establiments) {
    if (!e || typeof e !== "object") return null;
    const id = txt(e.id, 40);
    if (!/^[a-z0-9-]{2,40}$/i.test(id) || vistos.has(id)) return null;
    vistos.add(id);
    const nom = txt(e.nom, 200);
    if (!nom) return null;
    establiments.push({
      id, font: txt(e.font, 30), nom, act: txt(e.act, 200), nucli: txt(e.nucli, 80), carrer: txt(e.carrer, 160), kc: txt(e.kc, 160),
      num: txt(e.num, 20), adreca: txt(e.adreca, 200),
      tels: (Array.isArray(e.tels) ? e.tels : []).map(x => String(x).replace(/\D/g, "")).filter(x => x.length >= 6 && x.length <= 12).slice(0, 5),
      web: txt(e.web, 300), fitxa: txt(e.fitxa, 20), sugg: txt(e.sugg, 30),
      proves: (Array.isArray(e.proves) ? e.proves : []).map(x => txt(x, 300)).slice(0, 6),
      osm: txt(e.osm, 200), google: txt(e.google, 300), lat: num(e.lat), lon: num(e.lon),
      estat: ESTATS_DIR.includes(e.estat) ? e.estat : "", nota: txt(e.nota, 600), revisat: txt(e.revisat, 30), editat: !!e.editat
    });
  }
  return { municipi: txt(t.municipi, 80), codi, generat: txt(t.generat, 40), actualitzat: new Date().toISOString(), establiments };
}

function netejaTelefons(t) {
  if (!t || !Array.isArray(t.entrades) || t.entrades.length > 2000) return null;
  const txt = (v, max) => String(v == null ? "" : v).replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);
  const vistos = new Set();
  const entrades = [];
  for (const e of t.entrades) {
    if (!e || typeof e !== "object") return null;
    const id = txt(e.id, 20);
    if (!/^t\d{1,6}$/.test(id) || vistos.has(id)) return null;
    vistos.add(id);
    if (!MUNS_TEL.includes(e.mun) || !CATS_TEL.includes(e.cat)) return null;
    const nom = txt(e.nom, 200);
    if (!nom) return null;
    const tels = (Array.isArray(e.tels) ? e.tels : []).map(x => String(x).replace(/\D/g, "")).filter(x => x.length >= 3 && x.length <= 12).slice(0, 6);
    entrades.push({ id, mun: e.mun, cat: e.cat, nom, tels, adreca: txt(e.adreca, 300), web: txt(e.web, 300), nota: txt(e.nota, 500),
                    estat: e.estat === "revisat" ? "revisat" : "per revisar", origen: txt(e.origen, 40), revisat: txt(e.revisat, 30) });
  }
  return { actualitzat: new Date().toISOString(), nota: txt(t.nota, 300), entrades };
}

// Consistoris (13.12.2026): per municipi, la web de referència i les persones del ple
// (nom, partit, càrrecs i correu); «ignorats», els avisos de diferències amb les webs
// que l'Ignasi ha decidit no tenir en compte.
function netejaConsistoris(t) {
  if (!t || typeof t !== "object" || !t.municipis || typeof t.municipis !== "object") return null;
  const txt = (v, max) => String(v == null ? "" : v).replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);
  const municipis = {};
  for (const [mun, m] of Object.entries(t.municipis)) {
    if (mun === "general" || !MUNS_TEL.includes(mun) || !m || typeof m !== "object") return null;
    const membres = Array.isArray(m.membres) ? m.membres : [];
    if (membres.length > 40) return null;
    const font = txt(m.font, 400);
    if (font && !/^https?:\/\/\S+$/i.test(font)) return null;
    const nets = [];
    for (const p of membres) {
      if (!p || typeof p !== "object") return null;
      const nom = txt(p.nom, 150);
      if (!nom) return null;
      const correu = txt(p.correu, 150).toLowerCase();
      if (correu && !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(correu)) return null;
      const carrecs = (Array.isArray(p.carrecs) ? p.carrecs : []).map(c => txt(c, 250)).filter(Boolean).slice(0, 12);
      nets.push({ nom, carrecs, partit: txt(p.partit, 150), correu });
    }
    municipis[mun] = { font, membres: nets };
  }
  const ignorats = [...new Set((Array.isArray(t.ignorats) ? t.ignorats : []).map(x => txt(x, 300)).filter(Boolean))].slice(-1000);
  return { actualitzat: new Date().toISOString(), nota: txt(t.nota, 600), municipis, ignorats };
}

function netejaNecro(t) {
  if (!t || typeof t !== "object") return null;
  const txt = (v, max) => String(v == null ? "" : v).replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);
  const esborrats = Array.isArray(t.esborrats) ? t.esborrats : [];
  const editats = t.editats && typeof t.editats === "object" && !Array.isArray(t.editats) ? t.editats : {};
  if (esborrats.length > 5000 || Object.keys(editats).length > 5000) return null;
  const nets = [...new Set(esborrats.map(c => txt(c, 400)).filter(Boolean))];
  const nousEditats = {};
  for (const [clau, camps] of Object.entries(editats)) {
    const k = txt(clau, 400);
    if (!k || !camps || typeof camps !== "object") return null;
    const net = {};
    for (const c of CAMPS_NECRO) if (c in camps) net[c] = txt(camps[c], 3000);
    if (Object.keys(net).length) nousEditats[k] = net;
  }
  return { actualitzat: new Date().toISOString(), esborrats: nets, editats: nousEditats };
}
