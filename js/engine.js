/* Lyrics analysis for myuzik.
   Pronunciations come from the bundled CMUdict lexicon. Rhyme identity is the
   final vowel plus anything after it, with stress digits removed, which is
   what makes "origami" share a color with "me" and "address" with "success". */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MyuzikEngine = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const CHORD = /^[A-G](?:#|b)?(?:maj|min|m|sus|dim|aug|add)?\d*(?:\/[A-G](?:#|b)?)?$/i;
  const WORD = /[A-Za-z][A-Za-z']*/g;
  const FUNCTION = new Set("i a an the my your our their his her its me we you he she it they them to of and or but in on at for if is am are was were be do did so as by from that this with not".split(" "));

  function parseEntry(entry) {
    if (!entry) return null;
    const bar = entry.indexOf("|");
    const phones = entry.slice(bar + 1).split(" ").filter(Boolean);
    return { syl: Number(entry.slice(0, bar)), phones };
  }

  function rhymeKeyFromPhones(phones) {
    let start = -1;
    for (let i = 0; i < phones.length; i++) {
      if (/\d$/.test(phones[i])) start = i;
    }
    if (start < 0) return null;
    return phones.slice(start).map((p) => p.replace(/\d$/, "")).join(" ");
  }

  function vowelOnly(phones) {
    let last = null;
    for (const p of phones) if (/\d$/.test(p)) last = p.replace(/\d$/, "");
    return last;
  }

  function normalizeWord(word) {
    return String(word || "").toLowerCase().replace(/[^a-z']/g, "");
  }

  function lookup(lex, word) {
    if (!lex || !lex.words) return null;
    const n = normalizeWord(word);
    if (!n) return null;
    if (lex.words[n]) return parseEntry(lex.words[n]);
    const bare = n.replace(/'/g, "");
    if (bare !== n && lex.words[bare]) return parseEntry(lex.words[bare]);
    return null;
  }

  function rhymeKeyForWord(lex, word) {
    const hit = lookup(lex, word);
    return hit ? rhymeKeyFromPhones(hit.phones) : null;
  }

  function heuristicSyllables(word) {
    const w = normalizeWord(word).replace(/'/g, "");
    if (!w) return 0;
    const groups = w.match(/[aeiouy]+/g);
    if (!groups) return 1;
    let n = groups.length;
    if (w.length > 2 && w.endsWith("e") && !w.endsWith("le") && !/[aeiouy]le$/.test(w)) n -= 1;
    return Math.max(1, n);
  }

  function syllableCount(lex, word, overrides) {
    const n = normalizeWord(word);
    if (overrides && Object.prototype.hasOwnProperty.call(overrides, n)) {
      const v = Number(overrides[n]);
      if (Number.isFinite(v) && v >= 0) return v;
    }
    const hit = lookup(lex, word);
    if (hit) return hit.syl;
    return heuristicSyllables(word);
  }

  function lineKind(text) {
    const raw = String(text || "");
    const t = raw.trim();
    if (!t) return "blank";
    if (/^\[.*\]$/.test(t)) return "section";
    if (/^\/\//.test(t) || /^\{.*\}$/.test(t)) return "comment";
    const tokens = t.split(/\s+/);
    if (tokens.length && tokens.every((tok) => CHORD.test(tok.replace(/[()]/g, "")))) return "chords";
    return "lyric";
  }

  function sectionName(text) {
    return String(text || "").trim().replace(/^\[|\]$/g, "").trim() || "Section";
  }

  /* Drop inline chords [Am] and trailing // comments before counting. */
  function blankOut(source, re) {
    return source.replace(re, (m) => " ".repeat(m.length));
  }

  function lyricSurface(text) {
    let s = blankOut(String(text || ""), /\[[^\]]*\]/g);
    s = blankOut(s, /\{[^}]*\}/g);
    const slash = s.indexOf("//");
    if (slash >= 0) s = s.slice(0, slash) + " ".repeat(s.length - slash);
    return s;
  }

  function wordsIn(text) {
    const surface = lyricSurface(text);
    const out = [];
    for (const match of surface.matchAll(WORD)) {
      out.push({ word: match[0], start: match.index, end: match.index + match[0].length });
    }
    return out;
  }

  function familyKey(lex, word, nearParent) {
    const phonetic = rhymeKeyForWord(lex, word);
    const id = phonetic || "spelling:" + normalizeWord(word);
    if (!nearParent) return id;
    return nearParent[id] || id;
  }

  function buildNearParent(lex, pairs) {
    const parent = new Map();
    function find(x) {
      if (!parent.has(x)) parent.set(x, x);
      if (parent.get(x) !== x) parent.set(x, find(parent.get(x)));
      return parent.get(x);
    }
    function unite(a, b) {
      const pa = find(a);
      const pb = find(b);
      if (pa !== pb) parent.set(pa, pb);
    }
    for (const pair of pairs || []) {
      if (!pair || pair.length < 2) continue;
      const a = familyKey(lex, pair[0], null);
      const b = familyKey(lex, pair[1], null);
      if (a && b) unite(a, b);
    }
    const flat = {};
    for (const key of parent.keys()) flat[key] = find(key);
    return flat;
  }

  function analyze(lines, lex, settings) {
    const opts = settings || {};
    const highlight = opts.highlight === "end" ? "end" : "all";
    const scope = opts.scope === "song" ? "song" : "section";
    const identical = !!opts.identical;
    const overrides = opts.overrides || {};
    const near = buildNearParent(lex, opts.nearPairs || []);
    const src = Array.isArray(lines) ? lines : [];

    const prepared = src.map((text, index) => {
      const kind = lineKind(text);
      const words = kind === "lyric" ? wordsIn(text) : [];
      const syllables = kind === "lyric"
        ? words.reduce((sum, w) => sum + syllableCount(lex, w.word, overrides), 0)
        : null;
      return {
        index,
        text: String(text || ""),
        kind,
        words: words.map((w) => ({
          ...w,
          norm: normalizeWord(w.word),
          key: familyKey(lex, w.word, near),
        })),
        syllables,
        section: 0,
      };
    });

    let section = 0;
    prepared.forEach((line) => {
      if (line.kind === "section") section += 1;
      line.section = section;
    });

    const groups = new Map();
    function bucketFor(line) {
      return scope === "song" ? 0 : line.section;
    }
    function consider(line, word, asEnd) {
      if (!word || !word.key) return;
      const id = bucketFor(line) + "\0" + word.key;
      if (!groups.has(id)) groups.set(id, []);
      groups.get(id).push({ line: line.index, word, asEnd });
    }
    for (const line of prepared) {
      if (line.kind !== "lyric" || !line.words.length) continue;
      if (highlight === "end") consider(line, line.words[line.words.length - 1], true);
      else line.words.forEach((w, i) => consider(line, w, i === line.words.length - 1));
    }

    const colorOf = new Map();
    const letterOf = new Map();
    let colorN = 0;
    const lettersByScope = new Map();

    for (const [id, members] of groups) {
      const norms = new Set(members.map((m) => m.word.norm));
      const enough = identical ? members.length >= 2 : norms.size >= 2;
      const ends = members.filter((m) => m.asEnd);
      const content = members.some((m) => !FUNCTION.has(m.word.norm));
      /* Function-word pairs such as "I" / "my" are real rhymes and a bad highlight. */
      if (!enough || (!ends.length && !content)) continue;
      const color = colorN % 20;
      colorN += 1;
      const scopeId = id.split("\0")[0];
      const key = id.slice(scopeId.length + 1);
      let letter = "";
      if (ends.length >= 1) {
        if (!lettersByScope.has(scopeId)) lettersByScope.set(scopeId, new Map());
        const letters = lettersByScope.get(scopeId);
        if (!letters.has(key)) letters.set(key, String.fromCharCode(65 + (letters.size % 20)));
        letter = letters.get(key);
      }
      for (const member of members) {
        colorOf.set(member.line + ":" + member.word.start, color);
        if (member.asEnd && letter) letterOf.set(member.line, { letter, color });
      }
    }

    const analyzed = prepared.map((line) => {
      const tokens = line.words.map((w) => {
        const color = colorOf.get(line.index + ":" + w.start);
        return {
          word: w.word,
          start: w.start,
          end: w.end,
          syllables: syllableCount(lex, w.word, overrides),
          color: color == null ? null : color,
        };
      });
      const scheme = letterOf.get(line.index) || null;
      return {
        index: line.index,
        kind: line.kind,
        text: line.text,
        syllables: line.syllables,
        section: line.section,
        name: line.kind === "section" ? sectionName(line.text) : "",
        tokens,
        letter: scheme ? scheme.letter : "",
        letterColor: scheme ? scheme.color : null,
      };
    });

    const sections = [];
    let current = null;
    function push() {
      if (current) sections.push(current);
    }
    for (const line of analyzed) {
      if (line.kind === "section") {
        push();
        current = { name: line.name, index: line.index, lines: [], letters: [] };
        continue;
      }
      if (!current) current = { name: "Top", index: -1, lines: [], letters: [] };
      if (line.kind === "lyric" && line.text.trim()) {
        current.lines.push(line);
        if (line.letter) current.letters.push({ letter: line.letter, color: line.letterColor });
      }
    }
    push();

    const lyricLines = analyzed.filter((l) => l.kind === "lyric" && l.text.trim());
    const words = lyricLines.reduce((n, l) => n + l.tokens.length, 0);
    const rhymeWords = analyzed.reduce((n, l) => n + l.tokens.filter((t) => t.color != null).length, 0);

    return { lines: analyzed, sections, words, rhymeWords, lyricLineCount: lyricLines.length };
  }

  function collectByKey(lex, key, commonOnly) {
    if (!lex || !lex._byKey) indexLexicon(lex);
    const list = (lex._byKey && lex._byKey.get(key)) || [];
    if (!commonOnly) return list;
    return list.filter((item) => item.common);
  }

  function indexLexicon(lex) {
    if (!lex || lex._byKey) return;
    const byKey = new Map();
    const byVowel = new Map();
    const common = new Set(lex.common || []);
    const rank = new Map((lex.common || []).map((word, index) => [word, index]));
    for (const [word, entry] of Object.entries(lex.words || {})) {
      const parsed = parseEntry(entry);
      if (!parsed) continue;
      const key = rhymeKeyFromPhones(parsed.phones);
      const vowel = vowelOnly(parsed.phones);
      const item = { word, syl: parsed.syl, key, vowel, common: common.has(word), rank: rank.has(word) ? rank.get(word) : 100000 };
      if (key) {
        if (!byKey.has(key)) byKey.set(key, []);
        byKey.get(key).push(item);
      }
      if (vowel) {
        if (!byVowel.has(vowel)) byVowel.set(vowel, []);
        byVowel.get(vowel).push(item);
      }
    }
    lex._byKey = byKey;
    lex._byVowel = byVowel;
    lex._common = common;
  }

  function keysForQuery(lex, query, carrier) {
    indexLexicon(lex);
    const q = normalizeWord(query);
    if (!q) return [];
    const direct = rhymeKeyForWord(lex, q);
    if (direct) return [direct];
    const carrierNorm = normalizeWord(carrier);
    if (carrierNorm && carrierNorm.endsWith(q) && carrierNorm !== q) {
      const via = rhymeKeyForWord(lex, carrierNorm);
      if (via) return [via];
    }
    const votes = new Map();
    const pool = lex._common && q.length >= 2 ? lex.words : lex.words;
    let seen = 0;
    for (const word of Object.keys(pool)) {
      if (!word.endsWith(q) || word === q) continue;
      const key = rhymeKeyForWord(lex, word);
      if (!key) continue;
      votes.set(key, (votes.get(key) || 0) + (lex._common && lex._common.has(word) ? 3 : 1));
      seen += 1;
      if (seen > 400) break;
    }
    return [...votes.entries()].sort((a, b) => b[1] - a[1]).slice(0, 1).map((e) => e[0]);
  }

  function groupBySyllable(items, exclude) {
    const skip = normalizeWord(exclude);
    const buckets = new Map();
    for (const item of items) {
      if (item.word === skip || item.word.length < 2) continue;
      if (!buckets.has(item.syl)) buckets.set(item.syl, []);
      const list = buckets.get(item.syl);
      if (list.some((w) => w.word === item.word)) continue;
      list.push(item);
    }
    return [...buckets.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([syl, list]) => ({
        syl,
        words: list
          .sort((a, b) => a.rank - b.rank || a.word.localeCompare(b.word))
          .map((item) => item.word),
      }));
  }

  function findRhymes(lex, query, options) {
    const opts = options || {};
    indexLexicon(lex);
    const keys = keysForQuery(lex, query, opts.carrier);
    const commonOnly = opts.commonOnly !== false;
    let perfect = [];
    for (const key of keys) {
      let items = collectByKey(lex, key, commonOnly);
      if (!items.length && commonOnly) items = collectByKey(lex, key, false);
      perfect = perfect.concat(items);
    }
    const vowel = keys.length ? (perfect[0] && perfect[0].vowel) || vowelOfKey(keys[0]) : null;
    let near = [];
    if (vowel && lex._byVowel) {
      const perfectWords = new Set(perfect.map((i) => i.word));
      perfectWords.add(normalizeWord(query));
      let pool = lex._byVowel.get(vowel) || [];
      pool = pool.filter((item) => item.word.length >= 4 && !perfectWords.has(item.word) && item.key !== (keys[0] || ""));
      if (commonOnly) pool = pool.filter((item) => item.common);
      near = pool.slice(0, 36);
    }
    return {
      query: normalizeWord(query),
      keys,
      perfect: groupBySyllable(perfect, query),
      near: groupBySyllable(near, query),
    };
  }

  function vowelOfKey(key) {
    if (!key) return null;
    const parts = key.split(" ");
    return parts.length ? parts[0] : null;
  }

  function matchCase(source, replacement) {
    if (!source) return replacement;
    if (source === source.toUpperCase()) return replacement.toUpperCase();
    if (source[0] === source[0].toUpperCase()) {
      return replacement.charAt(0).toUpperCase() + replacement.slice(1);
    }
    return replacement;
  }

  function exportText(song) {
    const lines = ["# myuzik-song", "# title: " + (song.title || "Untitled")];
    String(song.notes || "").split("\n").forEach((note) => {
      if (note.trim()) lines.push("# note: " + note);
    });
    if (song.bpm) lines.push("# bpm: " + song.bpm);
    if (song.beatId) lines.push("# beat: " + song.beatId);
    lines.push("");
    (song.lines || []).forEach((line) => lines.push(line));
    return lines.join("\n").replace(/\n+$/, "") + "\n";
  }

  function importText(text, filename) {
    const raw = String(text || "").replace(/\r\n/g, "\n");
    const all = raw.split("\n");
    let title = "";
    const notes = [];
    let bpm = 90;
    let beatId = "pocket";
    const body = [];
    let meta = false;
    for (const line of all) {
      if (line.startsWith("# title:")) {
        meta = true;
        title = line.slice(8).trim();
        continue;
      }
      if (line.startsWith("# note:")) {
        meta = true;
        notes.push(line.slice(7).trim());
        continue;
      }
      if (line.startsWith("# bpm:")) {
        meta = true;
        bpm = Number(line.slice(6).trim()) || 90;
        continue;
      }
      if (line.startsWith("# beat:")) {
        meta = true;
        beatId = line.slice(7).trim() || "pocket";
        continue;
      }
      if (line.trim() === "# myuzik-song") {
        meta = true;
        continue;
      }
      body.push(line);
    }
    while (body.length && body[0].trim() === "") body.shift();
    while (body.length && body[body.length - 1].trim() === "") body.pop();
    if (!title) {
      const base = String(filename || "Untitled").replace(/\.txt$/i, "").trim();
      title = base || "Untitled";
    }
    if (!meta && body.length === 0) body.push("");
    return { title, notes: notes.join("\n"), lines: body.length ? body : [""], bpm, beatId };
  }

  function wordAt(text, offset) {
    const surface = String(text || "");
    const words = wordsIn(surface);
    const at = Math.max(0, offset);
    for (const w of words) {
      if (at >= w.start && at <= w.end) return w;
    }
    let prev = null;
    for (const w of words) {
      if (w.start > at) break;
      prev = w;
    }
    return prev;
  }

  return {
    COLORS: [
      "#3b82f6", "#22c55e", "#eab308", "#ec4899", "#8b5cf6",
      "#14b8a6", "#f97316", "#84cc16", "#6366f1", "#06b6d4",
      "#f43f5e", "#a3e635", "#d946ef", "#0ea5e9", "#fb7185",
      "#4ade80", "#facc15", "#818cf8", "#2dd4bf", "#fb923c",
    ],
    parseEntry,
    rhymeKeyFromPhones,
    normalizeWord,
    lookup,
    syllableCount,
    lineKind,
    analyze,
    findRhymes,
    keysForQuery,
    matchCase,
    exportText,
    importText,
    wordAt,
    indexLexicon,
  };
});
