const test = require("node:test");
const assert = require("node:assert/strict");
const engine = require("../js/engine.js");

const lex = {
  words: {
    broke: "1|B R OW1 K",
    choke: "1|CH OW1 K",
    folk: "1|F OW1 K",
    baroque: "2|B ER0 OW1 K",
    me: "1|M IY1",
    origami: "4|AO2 R IY0 G AA1 M IY2",
    address: "2|AE1 D R EH2 S",
    success: "2|S AH0 K S EH1 S",
    out: "1|AW1 T",
    doubt: "1|D AW1 T",
    about: "2|AH0 B AW1 T",
    key: "1|K IY1",
    free: "1|F R IY1",
    home: "1|HH OW1 M",
    alone: "2|AH0 L OW1 N",
    boat: "1|B OW1 T",
    coat: "1|K OW1 T",
    wrote: "1|R OW1 T",
    the: "1|DH AH0",
    a: "1|AH0",
  },
  common: ["broke", "choke", "folk", "me", "out", "doubt", "about", "key", "free", "home", "alone", "the", "a"],
};

test("final syllable rhymes, stress ignored", () => {
  const a = engine.analyze([
    "[Verse 1]",
    "I made origami",
    "sharpened me",
    "my address",
    "count success",
  ], lex, { highlight: "all", scope: "section" });
  const lyric = a.lines.filter((l) => l.kind === "lyric");
  assert.equal(lyric[0].tokens.at(-1).color, lyric[1].tokens.at(-1).color);
  assert.equal(lyric[2].tokens.at(-1).color, lyric[3].tokens.at(-1).color);
  assert.notEqual(lyric[0].tokens.at(-1).color, lyric[2].tokens.at(-1).color);
  assert.equal(lyric[0].letter, "A");
  assert.equal(lyric[2].letter, "B");
  assert.equal(lyric[0].syllables, 6);
});

test("sections restart letters and annotations are ignored", () => {
  const a = engine.analyze([
    "[Verse]",
    "out",
    "key",
    "[Hook]",
    "doubt",
    "free",
    "Am G",
    "// a comment",
    "sing [Am] out tonight",
  ], lex, { scope: "section", highlight: "all" });
  assert.equal(a.lines[1].letter, "");
  assert.equal(a.lines[4].letter, "A");
  assert.equal(a.lines[8].tokens.find((t) => t.word === "out").color, a.lines[4].tokens[0].color);
  assert.equal(a.lines[6].kind, "chords");
  assert.equal(a.lines[6].syllables, null);
  assert.equal(a.lines[7].kind, "comment");
  const sung = a.lines[8];
  assert.equal(sung.kind, "lyric");
  assert.equal(sung.tokens.map((t) => t.word).join(" "), "sing out tonight");
  assert.ok(sung.syllables >= 3);
});

test("function words do not light up on their own", () => {
  const a = engine.analyze(["I lost my coat", "I found the boat"], lex, { highlight: "all", scope: "section" });
  const coats = a.lines[0].tokens;
  assert.equal(coats.find((t) => t.word === "I").color, null);
  assert.equal(coats.find((t) => t.word === "my").color, null);
  assert.equal(a.lines[0].letter, "A");
  assert.equal(a.lines[0].tokens.at(-1).color, a.lines[1].tokens.at(-1).color);
});

test("identical words are not a rhyme unless asked", () => {
  const off = engine.analyze(["me", "me"], lex, { identical: false, highlight: "all" });
  assert.equal(off.lines[0].tokens[0].color, null);
  const on = engine.analyze(["me", "me"], lex, { identical: true, highlight: "all" });
  assert.equal(on.lines[0].tokens[0].color, 0);
  assert.equal(on.lines[1].letter, "A");
});

test("end-only mode ignores internal rhymes", () => {
  const a = engine.analyze(["count me out"], lex, { highlight: "end" });
  assert.equal(a.lines[0].tokens[0].color, null);
});

test("custom near rhymes share a color", () => {
  const a = engine.analyze(["home", "alone"], lex, {
    nearPairs: [["home", "alone"]],
    highlight: "end",
  });
  assert.equal(a.lines[0].tokens[0].color, a.lines[1].tokens[0].color);
});

test("syllable override wins", () => {
  const a = engine.analyze(["origami"], lex, { overrides: { origami: 3 } });
  assert.equal(a.lines[0].syllables, 3);
});

test("dictionary groups broke by syllable", () => {
  const found = engine.findRhymes(lex, "broke", { commonOnly: false });
  const one = found.perfect.find((g) => g.syl === 1);
  const two = found.perfect.find((g) => g.syl === 2);
  assert.ok(one.words.includes("choke"));
  assert.ok(one.words.includes("folk"));
  assert.ok(two.words.includes("baroque"));
  assert.ok(!one.words.includes("broke"));
});

test("plain text round trip", () => {
  const song = { title: "Quiet Part", notes: "Key of A minor", bpm: 96, beatId: "room", lines: ["[Verse]", "hello"] };
  const back = engine.importText(engine.exportText(song), "x.txt");
  assert.equal(back.title, "Quiet Part");
  assert.equal(back.notes, "Key of A minor");
  assert.equal(back.bpm, 96);
  assert.equal(back.beatId, "room");
  assert.deepEqual(back.lines, ["[Verse]", "hello"]);
  const plain = engine.importText("just a line\n", "Demo.txt");
  assert.equal(plain.title, "Demo");
  assert.deepEqual(plain.lines, ["just a line"]);
});
