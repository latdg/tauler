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
// 5) TIRA DE TITULARS (afegit el 15.11.2026): desa la tria de les notícies que
//    surten a la tira «Últimes notícies» de La TdG ampliada (dades/tira.json
//    del repo latdg/tauler) des de la pàgina latdg.github.io/tauler/tira/.
//
// 6) NECROLÒGIQUES (afegit el 12.12.2026): desa les correccions fetes a mà
//    (difunts esborrats i camps editats) a dades/necrologiques-edicions.json
//    del repo latdg/tauler, des de la pàgina latdg.github.io/tauler/necrologiques/.
//    El tauler en directe les aplica a l'historial (i no torna a afegir els esborrats).
//
// 7) TELÈFONS D'INTERÈS (afegit el 12.12.2026): desa els telèfons que s'editen a
//    mà (dades/telefons.json del repo latdg/tauler) des de la pàgina
//    latdg.github.io/tauler/telefons/. Els oficials (ajuntaments i escoles) els
//    posa sol el workflow «Telèfons d'interès» a dades/telefons-oficials.json.
//
// Sempre amb la mateixa clau que els llamps.
//
// Variables secretes del Worker (Settings > Variables and Secrets):
//   PIN       la clau (la mateixa que el Worker latdg-llamps)
//   GH_TOKEN  testimoni de GitHub (fine-grained) amb permís «Contents: Read and
//             write» sobre latdg/tauler i latdg/noticies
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
//   { accio: "necro-llegeix" }                    → { edicions, sha }   (12.12.2026)
//   { accio: "necro-desa", edicions, sha }        → desa dades/necrologiques-edicions.json
//   { accio: "telefons-llegeix" }                 → { telefons, sha }   (12.12.2026)
//   { accio: "telefons-desa", telefons, sha }     → desa dades/telefons.json
// Si algú altre ha desat entremig (el sha no coincideix), respon 409.
// =============================================================================

const AGENDA = { repo: "latdg/tauler", cami: "dades/agenda.json" };
const NOTICIES_REPO = "latdg/noticies";
const ESPORTS = { repo: "latdg/tauler", cami: "dades/esports-manual.json" };
const FONOTECA = { repo: "latdg/tauler", cami: "dades/fonoteca.json" };
const TIRA = { repo: "latdg/tauler", cami: "dades/tira.json" };   // 15.11.2026
const NECRO = { repo: "latdg/tauler", cami: "dades/necrologiques-edicions.json" };   // 12.12.2026
const TELEFONS = { repo: "latdg/tauler", cami: "dades/telefons.json" };   // 12.12.2026
const FCF = { repo: "latdg/tauler", cami: "dades/esports-fcf.json" };   // 09.11.2026
const GRUPS_FCF = ["58161863", "58161891", "58161893", "58162320"];
const EQUIPS_ESPORTS = ["atletic_bisbalenc", "monells_a", "monells_b", "la_pera", "la_pera_femeni", "sol_girones", "sol_girones_sots25", "ctt_la_bisbal"];   // 28.11.2026: + tennis taula
const ORIGENS = ["https://latdg.github.io"];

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
        const { sha } = await gh.llegeix(FCF.repo, FCF.cami, null);
        await gh.desa(FCF.repo, FCF.cami, fcf, sha, "Futbol: fitxer de la FCF pujat des de casa", "La TdG (esports)");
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

  async function shaActual(repo, cami) {
    const r = await crida(repo, "/contents/" + cami + "?ref=main");
    if (r.status === 404) return null;
    if (!r.ok) throw new Error("GitHub " + r.status);
    return (await r.json()).sha;
  }

  return {
    async llegeix(repo, cami, perDefecte) {
      const r = await crida(repo, "/contents/" + cami + "?ref=main");
      if (r.status === 404) return { dades: perDefecte, sha: null };
      if (!r.ok) throw new Error("GitHub " + r.status + (r.status === 404 || r.status === 403 ? " (revisa el permís del testimoni)" : ""));
      const d = await r.json();
      const bytes = Uint8Array.from(atob(d.content.replace(/\n/g, "")), c => c.charCodeAt(0));
      return { dades: JSON.parse(new TextDecoder().decode(bytes)), sha: d.sha };
    },

    async llista(repo, carpeta) {
      const r = await crida(repo, "/contents/" + carpeta + "?ref=main");
      if (r.status === 404) return [];
      if (!r.ok) throw new Error("GitHub " + r.status);
      const d = await r.json();
      return Array.isArray(d) ? d : [];
    },

    async desa(repo, cami, dades, shaPagina, missatge, autor) {
      const actual = await shaActual(repo, cami);
      if (actual && shaPagina !== actual) { const e = new Error("conflicte"); e.conflicte = true; throw e; }
      const text = JSON.stringify(dades, null, 1) + "\n";
      const bytes = new TextEncoder().encode(text);
      let bin = "";
      for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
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

// Tira de titulars (15.11.2026). Les notícies amagades i les editades es guarden amb el dia en
// què es van amagar i se'n van soles al cap de 10 dies (ja no surten al resum).
// Les afegides a mà poden tenir data de caducitat («fins»).
function netejaTira(t) {
  if (!t || typeof t !== "object") return null;
  const txt = (v, max) => String(v == null ? "" : v).replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);
  const amagats = Array.isArray(t.amagats) ? t.amagats : [];
  const mitjans = Array.isArray(t.mitjansAmagats) ? t.mitjansAmagats : [];
  const editats = Array.isArray(t.editats) ? t.editats : [];
  if (editats.length > 2000) return null;
  const afegits = Array.isArray(t.afegits) ? t.afegits : [];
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
