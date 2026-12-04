(function () {
  const E = window.MyuzikEngine;
  const audio = window.MyuzikAudio.create();
  const KEY = "myuzik.v1";

  const $ = (id) => document.getElementById(id);
  const sidebarEl = $("sidebar");
  const libraryEl = $("library");
  const editorEl = $("editor");
  const backdrop = $("backdrop");
  const sheetEl = $("sheet");

  let lex = { words: {}, common: [] };
  let db = null;
  let song = null;
  let analysis = null;
  let sheet = null;
  let painting = false;
  let composing = false;
  let query = "";
  let carrier = "";
  let range = null;
  let taps = [];
  let renaming = null;
  let folderArmed = false;
  let folderTimer = null;

  function defaults() {
    return {
      highlight: "all",
      scope: "section",
      identical: false,
      commonOnly: true,
      textSize: 17,
      theme: "dark",
      overrides: {},
      nearPairs: [],
    };
  }

  function today() {
    const d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  function uid() {
    return Math.random().toString(36).slice(2, 8) + Date.now().toString(36);
  }

  function sample() {
    return {
      id: uid(),
      title: "The Quiet Part",
      notes: "Key of A minor, drums after the second line\nHook should feel like a dare",
      lines: [
        "[Verse 1]",
        "I kept the receipt in my coat",
        "You said the quiet part, then you spoke",
        "I learned the map and missed the boat",
        "You laughed it off and called it smoke",
        "[Hook]",
        "Lights go out, kill the doubt",
        "Leave the porch light, leave the key",
        "Talk it through or talk about",
        "Lights go out, and we are free",
        "[Verse 2]",
        "Pay the cost, keep the ink",
        "Every winter teaches the climb",
        "Say it once and give it time",
        "Leave the worry on the brink",
        "[Bridge]",
        "Up too late, tempting fate",
        "Leave a light above the gate",
        "I can wait",
      ],
      bpm: 90,
      beatId: "pocket",
      mode: "beat",
      loopStart: 0,
      loopEnd: 16,
      created: Date.now(),
      updated: Date.now(),
    };
  }

  function load() {
    try { db = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (err) { db = null; }
    if (!db || !Array.isArray(db.songs)) {
      const folder = { id: uid(), name: "Songs" };
      const seeded = sample();
      seeded.folderId = folder.id;
      db = { songs: [seeded], folders: [folder], selectedFolder: folder.id, settings: defaults(), days: [today()] };
    }
    db.settings = Object.assign(defaults(), db.settings || {});
    db.days = db.days || [];
    if (!Array.isArray(db.folders)) {
      const folder = { id: uid(), name: "Songs" };
      db.folders = [folder];
      db.songs.forEach((item) => {
        if (!item.folderId) item.folderId = folder.id;
      });
    }
    db.songs.forEach((item) => {
      if (!item.folderId || !db.folders.some((folder) => folder.id === item.folderId)) item.folderId = null;
    });
    if (!db.selectedFolder || (db.selectedFolder !== "all" && !db.folders.some((folder) => folder.id === db.selectedFolder))) {
      db.selectedFolder = "all";
    }
    applyTheme();
    document.documentElement.style.setProperty("--lyric", db.settings.textSize + "px");
    save();
  }

  function save() {
    localStorage.setItem(KEY, JSON.stringify(db));
  }

  function touch() {
    const d = today();
    if (!db.days.includes(d)) db.days.push(d);
    if (song) song.updated = Date.now();
    save();
  }

  function applyTheme() {
    const theme = db.settings.theme === "light" ? "light" : "dark";
    document.documentElement.dataset.theme = theme;
    noteShell();
    drawMini();
    if (sheet === "beat") drawBig();
  }

  function nativePost(payload) {
    const host = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.myuzik;
    if (!host) return false;
    host.postMessage(payload);
    return true;
  }

  function noteShell() {
    nativePost({ action: "title", title: song ? (song.title || "Untitled") : "myuzik" });
    if (db) nativePost({ action: "theme", theme: db.settings.theme === "light" ? "light" : "dark" });
  }

  function openNativeOrFile() {
    if (nativePost({ action: "open" })) return;
    $("file").click();
  }

  function icon(name) {
    const paths = {
      gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6"/>',
      back: '<path d="M15 5 L8 12 L15 19"/>',
      more: '<circle cx="6" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="18" cy="12" r="1.4"/>',
      note: '<path d="M9 18V6l10-2v12"/><circle cx="7" cy="18" r="2.2"/><circle cx="17" cy="16" r="2.2"/>',
      list: '<path d="M8 7h11M8 12h11M8 17h11"/><circle cx="4.5" cy="7" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="17" r="1"/>',
      play: '<path d="M8 6l10 6-10 6z"/>',
      pause: '<path d="M8 6h3v12H8zM13 6h3v12h-3z"/>',
      folder: '<path d="M3.5 8.2V17a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2V9.2a2 2 0 0 0-2-2h-6.2L10.8 5.5H5.5a2 2 0 0 0-2 2z"/>',
      plus: '<path d="M12 6v12M6 12h12"/>',
      compose: '<path d="M13.5 6.5l4 4M4 20l1-4.2L15.8 5.1a1.6 1.6 0 0 1 2.2 0l.9.9a1.6 1.6 0 0 1 0 2.2L8.2 19z"/>',
    };
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths[name] || ""}</svg>`;
  }

  function btn(cls, html, attrs) {
    return `<button class="${cls}" ${attrs || ""}>${html}</button>`;
  }

  function lyricLines(lines) {
    return (lines || []).filter((line) => E.lineKind(line) === "lyric" && line.trim());
  }

  function groupLabel(ts) {
    const d = new Date(ts);
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const y = new Date(start);
    y.setDate(y.getDate() - 1);
    if (d >= start) return "Today";
    if (d >= y) return "Yesterday";
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }

  function timeLabel(ts) {
    const label = groupLabel(ts);
    if (label === "Today") return new Date(ts).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
    return label;
  }

  function activeFolder() {
    if (!db.selectedFolder || db.selectedFolder === "all") return null;
    return db.folders.find((folder) => folder.id === db.selectedFolder) || null;
  }

  function targetFolderId() {
    const selected = activeFolder();
    if (selected) return selected.id;
    return (db.folders[0] && db.folders[0].id) || null;
  }

  function songsInView() {
    const folder = activeFolder();
    const items = folder ? db.songs.filter((item) => item.folderId === folder.id) : db.songs.slice();
    return items.sort((a, b) => b.updated - a.updated);
  }

  function folderCount(id) {
    if (id === "all") return db.songs.length;
    return db.songs.filter((item) => item.folderId === id).length;
  }

  function renderChrome() {
    renderSidebar();
    renderList();
  }

  function renderSidebar() {
    const allOn = !activeFolder();
    let html = `<div class="side-scroll"><div class="side-label">Library</div>`;
    html += folderButton("all", "All Songs", folderCount("all"), allOn);
    db.folders.forEach((folder) => {
      html += folderButton(folder.id, folder.name, folderCount(folder.id), db.selectedFolder === folder.id);
    });
    html += `</div><div class="side-foot">
      <button id="new-folder">${icon("plus")}New Folder</button>
      ${btn("icon", icon("gear"), 'id="open-settings" aria-label="Settings"')}
    </div>`;
    sidebarEl.innerHTML = html;
    const input = $("folder-name");
    if (!input) return;
    input.focus();
    input.select();
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        input.blur();
      } else if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        renaming = null;
        renderSidebar();
      }
    });
    input.addEventListener("blur", () => {
      if (!renaming) return;
      const id = renaming;
      const value = input.value;
      renaming = null;
      const folder = db.folders.find((item) => item.id === id);
      if (folder) {
        folder.name = String(value || "").trim() || "Untitled";
        save();
      }
      setTimeout(() => { if (!renaming) renderChrome(); }, 0);
    });
  }

  function folderButton(id, name, count, on) {
    if (renaming === id) {
      return `<div class="folder-row on">${icon("folder")}<input id="folder-name" value="${escapeHtml(name)}" aria-label="Folder name"><small>${count}</small></div>`;
    }
    return `<button class="folder-row${on ? " on" : ""}" data-folder="${id}">${icon("folder")}<span>${escapeHtml(name)}</span><small>${count}</small></button>`;
  }

  function renderList() {
    const folder = activeFolder();
    const items = songsInView();
    const title = folder ? folder.name : "All Songs";
    let html = `<div class="list-head"><h2>${escapeHtml(title)}</h2>`;
    if (folder) html += `<button class="linkish" id="delete-folder">${folderArmed ? "Delete this folder?" : "Delete"}</button>`;
    html += `${btn("icon", icon("compose"), 'id="start" aria-label="New song"')}</div><div class="list-scroll">`;
    if (!items.length) html += `<p class="hint">No songs in this folder.</p>`;
    items.forEach((item) => {
      const preview = lyricLines(item.lines)[0];
      html += `<button class="song-row${song && song.id === item.id ? " on" : ""}" data-open="${item.id}">
        <span class="song-title">${escapeHtml(item.title || "Untitled")}</span>
        <time>${timeLabel(item.updated)}</time>
        <span class="song-preview">${preview ? escapeHtml(preview) : "Empty song"}</span>
      </button>`;
    });
    html += `</div>`;
    libraryEl.innerHTML = html;
  }

  function selectFolder(id) {
    clearTimeout(folderTimer);
    db.selectedFolder = id;
    folderArmed = false;
    save();
    document.querySelectorAll(".folder-row[data-folder]").forEach((row) => {
      row.classList.toggle("on", row.dataset.folder === id);
    });
    const folder = activeFolder();
    renderList();
    if (song && folder && song.folderId !== folder.id) {
      folderTimer = setTimeout(() => {
        folderTimer = null;
        if (db.selectedFolder === id && !renaming) showEmpty();
      }, 220);
    }
  }

  function newFolder() {
    const folder = { id: uid(), name: "New Folder" };
    db.folders.push(folder);
    db.selectedFolder = folder.id;
    folderArmed = false;
    renaming = folder.id;
    save();
    renderChrome();
  }

  function deleteFolder(id) {
    db.folders = db.folders.filter((folder) => folder.id !== id);
    db.songs.forEach((item) => {
      if (item.folderId === id) item.folderId = null;
    });
    db.selectedFolder = "all";
    folderArmed = false;
    renaming = null;
    save();
    renderChrome();
  }

  function showEmpty() {
    audio.pause();
    song = null;
    closeSheet();
    editorEl.innerHTML = `<div class="empty">
      <h2>No Song Selected</h2>
      <p>Choose a song from the list, or start a new page.</p>
      <div class="empty-actions">
        <button class="primary" id="start-empty">Start Writing</button>
        <button class="secondary" id="open-file">Open a Song</button>
      </div>
    </div>`;
    renderChrome();
    noteShell();
  }

  function showEditor() {
    folderArmed = false;
    syncAudio();
    renderEditor();
    renderChrome();
    noteShell();
  }

  function syncAudio() {
    if (!song) return;
    audio.setBpm(song.bpm || 90);
    audio.setBeat(song.beatId || "pocket");
    audio.setMode(song.mode || "beat");
    audio.setLoop(song.loopStart || 0, song.loopEnd || 16);
  }

  function renderEditor() {
    reanalyze();
    editorEl.innerHTML = `
      <div class="editor-bar">
        <div class="transport">
          <button class="icon" id="play" aria-label="Play">${icon(audio.isPlaying() ? "pause" : "play")}</button>
          <button class="wave-btn" id="mini-wave" aria-label="Beat"><canvas id="mini-canvas"></canvas></button>
          <button class="text-btn" id="tap">Tap</button>
          <div class="bpm"><button id="bpm-dec" aria-label="Slower">−</button><span id="bpm-val">${song.bpm}</span><button id="bpm-inc" aria-label="Faster">+</button></div>
          <button class="icon" id="open-beat-2" aria-label="Beat">${icon("note")}</button>
        </div>
        <div class="editor-tools">
          ${btn("icon", icon("list"), 'id="open-structure" aria-label="Structure"')}
          ${btn("icon", icon("more"), 'id="more" aria-label="More"')}
        </div>
      </div>
      <div class="editor-scroll" id="scroll">
        <h1 id="title" contenteditable="true" spellcheck="false" data-placeholder="Untitled"></h1>
        <p id="notes" contenteditable="true" spellcheck="true" data-placeholder="Notes for this song"></p>
        <div id="rows"></div>
        <button class="add-section" id="add-section">+ Add section</button>
      </div>
      <div class="rhyme-dock">
        <div class="chips" id="chips"></div>
        <div class="rhyme-actions">
          <button id="open-near">Near Rhymes</button>
          <button id="open-rhymes">Rhymes</button>
        </div>
      </div>`;
    $("title").textContent = song.title || "";
    $("notes").textContent = song.notes || "";
    renderRows();
    drawMini();
    updateRhymeBar();
  }

  function renderRows() {
    const rows = $("rows");
    if (!rows) return;
    rows.innerHTML = "";
    song.lines.forEach((_, i) => rows.appendChild(rowElement(i)));
    paintAll();
  }

  function rowElement(i) {
    const row = document.createElement("div");
    row.className = "row";
    row.dataset.i = String(i);
    row.innerHTML = `<div class="count"></div><div class="line-text" contenteditable="true" spellcheck="true"></div><div class="meta"></div>`;
    const text = row.querySelector(".line-text");
    text.addEventListener("beforeinput", (event) => {
      if (event.inputType === "insertParagraph") {
        event.preventDefault();
        splitLine(i);
      }
    });
    text.addEventListener("input", () => onLineInput(i, text));
    text.addEventListener("compositionstart", () => { composing = true; });
    text.addEventListener("compositionend", () => { composing = false; onLineInput(i, text); });
    text.addEventListener("keydown", (event) => onLineKey(event, i, text));
    text.addEventListener("paste", (event) => onPaste(event, i, text));
    text.addEventListener("click", () => setTimeout(captureQuery, 0));
    text.addEventListener("keyup", captureQuery);
    return row;
  }

  function onLineInput(i, text) {
    if (painting || composing) return;
    song.lines[i] = readLine(text);
    reanalyze();
    paintAll();
    captureQuery();
    touch();
  }

  function onLineKey(event, i, text) {
    if (event.key === "Backspace" && caretOffset(text) === 0 && selectionCollapsed() && i > 0) {
      event.preventDefault();
      const prev = song.lines[i - 1];
      const merged = prev + song.lines[i];
      song.lines.splice(i, 1);
      song.lines[i - 1] = merged;
      renderRows();
      focusLine(i - 1, prev.length);
      touch();
    } else if (event.key === "ArrowUp" && i > 0) {
      event.preventDefault();
      focusLine(i - 1, caretOffset(text));
    } else if (event.key === "ArrowDown" && i < song.lines.length - 1) {
      event.preventDefault();
      focusLine(i + 1, caretOffset(text));
    }
  }

  function onPaste(event, i, text) {
    event.preventDefault();
    const pasted = (event.clipboardData.getData("text/plain") || "").replace(/\r\n/g, "\n");
    if (!pasted) return;
    const offset = caretOffset(text);
    const current = readLine(text);
    if (!pasted.includes("\n")) {
      song.lines[i] = current.slice(0, offset) + pasted + current.slice(offset);
      renderRows();
      focusLine(i, offset + pasted.length);
    } else {
      const parts = pasted.split("\n");
      const before = current.slice(0, offset);
      const after = current.slice(offset);
      parts[0] = before + parts[0];
      parts[parts.length - 1] += after;
      song.lines.splice(i, 1, ...parts);
      renderRows();
      focusLine(i + parts.length - 1, parts[parts.length - 1].length - after.length);
    }
    touch();
  }

  function splitLine(i) {
    const text = document.querySelector(`.row[data-i="${i}"] .line-text`);
    const offset = text ? caretOffset(text) : song.lines[i].length;
    const current = song.lines[i];
    song.lines[i] = current.slice(0, offset);
    song.lines.splice(i + 1, 0, current.slice(offset));
    renderRows();
    focusLine(i + 1, 0);
    touch();
  }

  function readLine(el) {
    return (el.textContent || "").replace(/\u200b/g, "").replace(/\n/g, "");
  }

  function reanalyze() {
    analysis = E.analyze(song.lines, lex, db.settings);
  }

  function paintAll() {
    reanalyze();
    painting = true;
    const counts = sectionCounts();
    document.querySelectorAll(".row").forEach((row) => {
      const i = Number(row.dataset.i);
      const line = analysis.lines[i];
      const source = song.lines[i] || "";
      row.className = "row " + (line ? line.kind : "lyric");
      const count = row.querySelector(".count");
      const text = row.querySelector(".line-text");
      const meta = row.querySelector(".meta");
      count.textContent = line && line.kind === "lyric" && source.trim() ? String(line.syllables) : "";
      const focused = document.activeElement === text;
      const offset = focused ? caretOffset(text) : null;
      const html = line ? highlightHTML(source, line) : escapeHtml(source);
      text.innerHTML = html || "<br>";
      if (focused) setCaret(text, offset || 0);
      if (line && line.kind === "section") {
        meta.innerHTML = `<div class="section-meta"><span class="dots"></span><span>${lineLabel(counts.get(i) || 0)}</span></div>`;
      } else if (line && line.letter) {
        meta.innerHTML = `<span class="letter" style="background:${E.COLORS[line.letterColor]}">${line.letter}</span>`;
      } else meta.innerHTML = "";
    });
    painting = false;
  }

  function lineLabel(n) {
    return n + (n === 1 ? " line" : " lines");
  }

  function sectionCounts() {
    const map = new Map();
    let current = null;
    let n = 0;
    for (const line of analysis.lines) {
      if (line.kind === "section") {
        if (current != null) map.set(current, n);
        current = line.index;
        n = 0;
      } else if (line.kind === "lyric" && line.text.trim()) n += 1;
    }
    if (current != null) map.set(current, n);
    return map;
  }

  function highlightHTML(text, line) {
    if (!text) return "";
    if (line.kind !== "lyric") return escapeHtml(text);
    const marks = [];
    for (const match of text.matchAll(/\[[^\]]*\]|\{[^}]*\}/g)) {
      marks.push({ start: match.index, end: match.index + match[0].length, cls: "anno" });
    }
    const slash = text.indexOf("//");
    if (slash >= 0) marks.push({ start: slash, end: text.length, cls: "anno" });
    for (const token of line.tokens) {
      if (token.color == null) continue;
      marks.push({ start: token.start, end: token.end, cls: "rhyme", color: token.color });
    }
    marks.sort((a, b) => a.start - b.start || (b.end - a.end));
    const chosen = [];
    for (const mark of marks) {
      if (chosen.length && mark.start < chosen[chosen.length - 1].end) continue;
      chosen.push(mark);
    }
    let html = "";
    let cursor = 0;
    for (const mark of chosen) {
      html += escapeHtml(text.slice(cursor, mark.start));
      const inner = escapeHtml(text.slice(mark.start, mark.end));
      html += mark.cls === "rhyme"
        ? `<span class="rhyme" style="background:${E.COLORS[mark.color]}">${inner}</span>`
        : `<span class="anno">${inner}</span>`;
      cursor = mark.end;
    }
    html += escapeHtml(text.slice(cursor));
    return html;
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
  }

  function caretOffset(el) {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return 0;
    const range = sel.getRangeAt(0);
    if (!el.contains(range.endContainer)) return 0;
    const pre = range.cloneRange();
    pre.selectNodeContents(el);
    pre.setEnd(range.endContainer, range.endOffset);
    return pre.toString().replace(/\u200b/g, "").length;
  }

  function selectionCollapsed() {
    const sel = window.getSelection();
    return !sel || sel.isCollapsed;
  }

  function setCaret(el, offset) {
    const sel = window.getSelection();
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let left = offset;
    let node = walker.nextNode();
    while (node) {
      const clean = node.textContent.replace(/\u200b/g, "");
      if (left <= clean.length) {
        const next = document.createRange();
        next.setStart(node, Math.min(left, node.textContent.length));
        next.collapse(true);
        sel.removeAllRanges();
        sel.addRange(next);
        return;
      }
      left -= clean.length;
      node = walker.nextNode();
    }
    const next = document.createRange();
    next.selectNodeContents(el);
    next.collapse(false);
    sel.removeAllRanges();
    sel.addRange(next);
  }

  function focusLine(i, offset) {
    const text = document.querySelector(`.row[data-i="${i}"] .line-text`);
    if (!text) return;
    text.focus();
    setCaret(text, offset);
    captureQuery();
  }

  function captureQuery() {
    const el = document.activeElement;
    if (!el || !el.classList || !el.classList.contains("line-text") || !song) return;
    const i = Number(el.closest(".row").dataset.i);
    const source = song.lines[i] || "";
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || !el.contains(sel.anchorNode)) return;
    if (!sel.isCollapsed) {
      const a = Math.min(caretOffset(el), source.length);
      const live = el.textContent.replace(/\u200b/g, "");
      const end = Math.min(live.length, Math.max(a, selectedEnd(el)));
      const start = Math.min(a, end);
      query = live.slice(start, end).trim();
      carrier = E.wordAt(source, end) ? E.wordAt(source, end).word : "";
      range = { line: i, start, end };
    } else {
      const hit = E.wordAt(source, caretOffset(el));
      query = hit ? hit.word : "";
      carrier = query;
      range = hit ? { line: i, start: hit.start, end: hit.end } : null;
    }
    updateRhymeBar();
  }

  function selectedEnd(el) {
    const sel = window.getSelection();
    const rangeObj = sel.getRangeAt(0);
    const pre = rangeObj.cloneRange();
    pre.selectNodeContents(el);
    pre.setEnd(rangeObj.endContainer, rangeObj.endOffset);
    const startRange = rangeObj.cloneRange();
    startRange.selectNodeContents(el);
    startRange.setEnd(rangeObj.startContainer, rangeObj.startOffset);
    return Math.max(pre.toString().length, startRange.toString().length);
  }

  function updateRhymeBar() {
    const button = $("open-rhymes");
    if (!button) return;
    const label = query ? "Rhymes: " + query : "Rhymes";
    button.textContent = label;
    const chips = $("chips");
    chips.innerHTML = "";
    if (!query || !lex.words || !Object.keys(lex.words).length) return;
    const found = E.findRhymes(lex, query, { commonOnly: db.settings.commonOnly, carrier });
    const first = found.perfect[0];
    if (!first) return;
    first.words.slice(0, 8).forEach((word) => {
      const chip = document.createElement("button");
      chip.className = "chip";
      chip.textContent = word;
      chip.addEventListener("click", () => replaceWith(word));
      chips.appendChild(chip);
    });
  }

  function replaceWith(word) {
    if (!song || !range) {
      openSheet("rhymes");
      return;
    }
    const line = song.lines[range.line] || "";
    const source = line.slice(range.start, range.end);
    const next = E.matchCase(source, word);
    song.lines[range.line] = line.slice(0, range.start) + next + line.slice(range.end);
    const at = range.start;
    renderRows();
    focusLine(range.line, at + next.length);
    touch();
    if (sheet === "rhymes") openSheet("rhymes");
  }

  function addSection() {
    const sections = song.lines.filter((line) => E.lineKind(line) === "section");
    const verses = sections.filter((line) => /verse/i.test(line)).length;
    const name = sections.length === 0 ? "Verse 1" : sections.length === 1 ? "Hook" : "Verse " + (verses + 1);
    if (song.lines.length === 1 && !song.lines[0].trim()) song.lines = [];
    song.lines.push("[" + name + "]", "");
    renderRows();
    focusLine(song.lines.length - 1, 0);
    touch();
  }

  function openSong(id) {
    song = db.songs.find((item) => item.id === id);
    if (!song) return showEmpty();
    if (!Array.isArray(song.lines) || !song.lines.length) song.lines = [""];
    showEditor();
  }

  function newSong() {
    const folderId = targetFolderId();
    song = {
      id: uid(),
      title: "",
      notes: "",
      lines: [""],
      folderId: folderId,
      bpm: 90,
      beatId: "pocket",
      mode: "beat",
      loopStart: 0,
      loopEnd: 16,
      created: Date.now(),
      updated: Date.now(),
    };
    db.songs.unshift(song);
    touch();
    showEditor();
    $("title").focus();
  }

  function deleteSong() {
    if (!song) return;
    deleteSongById(song.id);
  }

  function deleteSongById(id) {
    const current = song && song.id === id;
    db.songs = db.songs.filter((item) => item.id !== id);
    save();
    if (current) showEmpty();
    else renderChrome();
  }

  function changeTitle(id) {
    openSong(id);
    const title = $("title");
    if (!title) return;
    title.focus();
    const range = document.createRange();
    range.selectNodeContents(title);
    const selection = window.getSelection();
    if (!selection) return;
    selection.removeAllRanges();
    selection.addRange(range);
  }

  function openSongMenu(id, x, y, confirming) {
    let menu = $("song-menu");
    if (!menu) {
      menu = document.createElement("div");
      menu.id = "song-menu";
      menu.className = "song-menu";
      menu.setAttribute("role", "menu");
      document.body.appendChild(menu);
    }
    menu.dataset.song = id;
    const item = db.songs.find((songItem) => songItem.id === id);
    const name = (item && item.title.trim()) || "Untitled";
    menu.innerHTML = confirming
      ? `<button type="button" data-menu="confirm-delete" class="danger">Delete ${escapeHtml(name)}</button><button type="button" data-menu="cancel">Cancel</button>`
      : `<button type="button" data-menu="rename">Change Title</button><button type="button" data-menu="delete" class="danger">Delete</button>`;
    menu.hidden = false;
    menu.style.left = "0px";
    menu.style.top = "0px";
    const width = menu.offsetWidth;
    const height = menu.offsetHeight;
    menu.style.left = Math.max(8, Math.min(x, window.innerWidth - width - 8)) + "px";
    menu.style.top = Math.max(8, Math.min(y, window.innerHeight - height - 8)) + "px";
  }

  function closeSongMenu() {
    const menu = $("song-menu");
    if (!menu || menu.hidden) return false;
    menu.hidden = true;
    return true;
  }

  function moveSong(folderId) {
    if (!song) return;
    song.folderId = folderId;
    touch();
    closeSheet();
    const folder = activeFolder();
    if (folder && song.folderId !== folder.id) {
      db.selectedFolder = folderId || "all";
      save();
    }
    renderChrome();
  }

  function openSheet(name) {
    sheet = name;
    backdrop.hidden = false;
    const body = {
      rhymes: rhymesSheet,
      near: nearSheet,
      beat: beatSheet,
      structure: structureSheet,
      settings: settingsSheet,
      more: moreSheet,
    }[name];
    sheetEl.innerHTML = `<div class="grab"></div>` + (body ? body() : "");
    if (name === "rhymes") paintRhymeResults();
    if (name === "beat") drawBig();
    const search = $("rhyme-search");
    if (search) {
      search.focus();
      search.setSelectionRange(search.value.length, search.value.length);
    }
  }

  function closeSheet() {
    sheet = null;
    backdrop.hidden = true;
    sheetEl.innerHTML = "";
  }

  function rhymesSheet() {
    const q = query || "";
    return `<h2>Rhymes</h2><p class="sub" id="rhyme-sub"></p>
      <div class="search"><input id="rhyme-search" value="${escapeHtml(q)}" autocomplete="off" placeholder="Look up a word"><button id="clear-search" aria-label="Clear">×</button></div>
      <div id="rhyme-results"></div>`;
  }

  function paintRhymeResults() {
    const box = $("rhyme-results");
    if (!box) return;
    const q = ($("rhyme-search") && $("rhyme-search").value) || "";
    const sub = $("rhyme-sub");
    if (sub) sub.textContent = q ? "Tap a rhyme to replace " + q : "Type a word";
    const found = q && Object.keys(lex.words).length ? E.findRhymes(lex, q, { commonOnly: db.settings.commonOnly, carrier: q }) : { perfect: [], near: [] };
    const target = E.normalizeWord(q);
    const current = target && db.settings.overrides[target] != null ? db.settings.overrides[target] : (target ? E.syllableCount(lex, target, db.settings.overrides) : "");
    let html = "";
    if (!Object.keys(lex.words).length) html += `<p class="sub">Dictionary is still loading.</p>`;
    else if (q && !found.perfect.length) html += `<p class="sub">No rhymes for that yet.</p>`;
    found.perfect.forEach((group) => {
      html += `<div class="syl-label">${group.syl} SYLLABLE${group.syl === 1 ? "" : "S"}</div><div class="grid">`;
      group.words.slice(0, 40).forEach((word) => { html += `<button data-rhyme="${escapeHtml(word)}">${escapeHtml(word)}</button>`; });
      html += `</div>`;
    });
    if (found.near.length) {
      html += `<div class="syl-label">NEAR</div><div class="grid">`;
      found.near.slice(0, 2).forEach((group) => group.words.slice(0, 8).forEach((word) => {
        html += `<button data-rhyme="${escapeHtml(word)}">${escapeHtml(word)}</button>`;
      }));
      html += `</div>`;
    }
    if (target) {
      html += `<div class="toggle"><div><strong>Syllables in “${escapeHtml(target)}”</strong><p>Remembered for every song.</p></div>
        <div class="bpm"><button id="syl-dec">−</button><span id="syl-val">${current}</span><button id="syl-inc">+</button></div></div>`;
    }
    box.innerHTML = html;
  }

  function nearSheet() {
    const pairs = db.settings.nearPairs || [];
    let html = `<h2>Near Rhymes</h2><p class="sub">Teach myuzik that two words rhyme, like home and alone.</p>
      <input class="field" id="near-a" placeholder="home" value="${escapeHtml(query || "")}">
      <input class="field" id="near-b" placeholder="alone">
      <button class="primary" id="link-near" style="margin-top:12px">Link these words</button>
      <div style="margin-top:16px">`;
    if (!pairs.length) html += `<p class="sub">No custom pairs yet.</p>`;
    pairs.forEach((pair, index) => {
      html += `<div class="override" style="display:flex;justify-content:space-between;margin-top:8px"><span>${escapeHtml(pair[0])} · ${escapeHtml(pair[1])}</span><button data-unnear="${index}">Remove</button></div>`;
    });
    html += `</div>`;
    return html;
  }

  function beatSheet() {
    const beats = window.MyuzikAudio.BEATS;
    const current = beats.find((beat) => beat.id === song.beatId) || beats[0];
    return `<div class="seg">
        <button class="${song.mode !== "metronome" ? "on" : ""}" data-mode="beat">Beat</button>
        <button class="${song.mode === "metronome" ? "on" : ""}" data-mode="metronome">Metronome</button>
      </div>
      <div class="beat-name"><button id="cycle-beat"><strong>${song.mode === "metronome" ? "Metronome" : escapeHtml(current.name)}</strong><small>${song.mode === "metronome" ? "Accent on the one" : "Change Beat"}</small></button></div>
      <div class="sheet-wave"><canvas id="big-canvas"></canvas></div>
      <p class="sub">Hold the waveform to choose a loop</p>
      <div class="bpm lg"><button id="sheet-bpm-dec">−</button><span id="sheet-bpm">${song.bpm} BPM</span><button id="sheet-bpm-inc">+</button></div>
      <div class="transport-lg">
        <button id="beat-prev" aria-label="Previous beat">⏮</button>
        <button id="sheet-play" aria-label="Play">${audio.isPlaying() ? "❚❚" : "▶"}</button>
        <button id="beat-next" aria-label="Next beat">⏭</button>
      </div>`;
  }

  function structureSheet() {
    reanalyze();
    const cards = analysis.sections.filter((sec) => sec.name !== "Top" || sec.lines.length);
    let html = `<h2>Structure</h2><p class="sub">Tap a section to jump to it</p>
      <div class="structure-stats">
        <div><b>${cards.length}</b><span>sections</span></div>
        <div><b>${analysis.lyricLineCount}</b><span>lines</span></div>
        <div><b>${analysis.words}</b><span>words</span></div>
      </div>`;
    if (!cards.length) html += `<p class="sub">Add a section like [Verse] or [Hook].</p>`;
    cards.forEach((sec) => {
      const preview = sec.lines[0] ? escapeHtml(sec.lines[0].text) : "Empty";
      const pills = sec.letters.map((item) => `<i style="background:${E.COLORS[item.color]}">${item.letter}</i>`).join("");
      html += `<button class="sec-card" data-jump="${sec.index < 0 ? 0 : sec.index}">
        <div class="section-row"><strong>${escapeHtml(sec.name)}</strong><small>${lineLabel(sec.lines.length)}</small></div>
        <div>${preview}</div><div class="pills">${pills}</div>
      </button>`;
    });
    return html;
  }

  function settingsSheet() {
    const s = db.settings;
    const toggles = [
      ["highlight", s.highlight === "all", "Internal rhymes", "Color every rhyming word, not only the end of the line."],
      ["scope", s.scope === "song", "Whole song", "Match rhymes across sections. Off keeps each section its own scheme."],
      ["identical", s.identical, "Identical words", "Also color a word that only repeats itself."],
      ["commonOnly", s.commonOnly, "Common words", "Hide obscure dictionary entries."],
      ["theme", s.theme === "light", "Light mode", "Dark is the default."],
    ];
    let html = `<h2>Settings</h2>`;
    toggles.forEach(([key, on, title, copy]) => {
      html += `<label class="toggle"><div><strong>${title}</strong><p>${copy}</p></div><input type="checkbox" data-set="${key}" ${on ? "checked" : ""}></label>`;
    });
    html += `<label class="toggle"><div><strong>Text size</strong><p>${s.textSize}px</p></div><input id="text-size" type="range" min="14" max="28" value="${s.textSize}"></label>`;
    html += `<h3>Syllable overrides</h3>`;
    const overrides = Object.entries(s.overrides);
    if (!overrides.length) html += `<p class="sub">Open Rhymes and set a count for a word you pronounce differently.</p>`;
    overrides.forEach(([word, n]) => {
      html += `<div class="override" style="display:flex;justify-content:space-between;margin-top:8px"><span>${escapeHtml(word)} · ${n}</span><button data-unoverride="${escapeHtml(word)}">Remove</button></div>`;
    });
    html += `<h3>Shortcuts</h3><p class="shortcuts">
      <kbd>⌘/Ctrl</kbd><kbd>N</kbd> new song · <kbd>O</kbd> open · <kbd>S</kbd> export · <kbd>P</kbd> print<br>
      <kbd>B</kbd> beat · <kbd>J</kbd> rhymes · <kbd>K</kbd> structure · <kbd>Enter</kbd> new line · <kbd>Esc</kbd> close
    </p>`;
    return html;
  }

  function moreSheet() {
    const current = song && song.folderId;
    let moves = `<button data-move="none"${current ? "" : ' class="on"'}>No Folder</button>`;
    db.folders.forEach((folder) => {
      moves += `<button data-move="${folder.id}"${current === folder.id ? ' class="on"' : ""}>${escapeHtml(folder.name)}</button>`;
    });
    return `<div class="menu">
      <button id="focus-notes">Edit notes</button>
      <button id="export">Export .txt</button>
      <button id="print">Print / PDF</button>
      <button id="more-settings">Settings</button>
      <button id="delete" class="danger">Delete song</button>
    </div>
    <h3>Move to folder</h3>
    <div class="menu">${moves}</div>`;
  }

  function drawWave(canvas, loop) {
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, rect.width * dpr);
    canvas.height = Math.max(1, rect.height * dpr);
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);
    const w = rect.width;
    const h = rect.height;
    ctx.clearRect(0, 0, w, h);
    const beat = window.MyuzikAudio.BEATS.find((item) => item.id === (song && song.beatId)) || window.MyuzikAudio.BEATS[0];
    const peaks = song && song.mode === "metronome"
      ? [0.9, 0.35, 0.35, 0.35, 0.9, 0.35, 0.35, 0.35, 0.9, 0.35, 0.35, 0.35, 0.9, 0.35, 0.35, 0.35]
      : window.MyuzikAudio.peaksFor(beat);
    const n = peaks.length;
    const density = 14;
    const samples = [];
    for (let i = 0; i < n; i++) {
      const next = peaks[(i + 1) % n];
      for (let s = 0; s < density; s++) {
        const t = s / density;
        const smooth = t * t * (3 - 2 * t);
        const base = peaks[i] + (next - peaks[i]) * smooth;
        const wobble = 0.045 * Math.sin((i + t) * 5.3) + 0.03 * Math.sin((i + t) * 11.7);
        samples.push(Math.max(0.04, Math.min(1, base + wobble * (0.4 + base))));
      }
    }
    const ink = getComputedStyle(canvas).color || "#fff";
    function ampAt(p) { return Math.max(2, p * (h * 0.46)); }
    function wave() {
      ctx.beginPath();
      const mid = h / 2;
      const last = samples.length - 1;
      samples.forEach((p, i) => {
        const x = (i / last) * w;
        const y = mid - ampAt(p);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      for (let i = last; i >= 0; i--) ctx.lineTo((i / last) * w, mid + ampAt(samples[i]));
      ctx.closePath();
      ctx.fillStyle = ink;
      ctx.fill();
    }
    ctx.save();
    ctx.globalAlpha = 0.28;
    wave();
    ctx.restore();
    if (loop && song) {
      const start = (song.loopStart || 0) / n;
      const end = (song.loopEnd || n) / n;
      ctx.save();
      ctx.beginPath();
      ctx.rect(start * w, 0, Math.max(2, (end - start) * w), h);
      ctx.clip();
      wave();
      ctx.restore();
    } else wave();
    if (audio.isPlaying() && song) {
      const pos = ((audio.state && audio._step) || song.loopStart || 0);
      const x = (pos / n) * w;
      ctx.fillStyle = ink;
      ctx.fillRect(x, 0, 2, h);
    }
  }

  function drawMini() { drawWave($("mini-canvas"), false); }
  function drawBig() { drawWave($("big-canvas"), true); }

  audio.state.onStep = (step) => {
    audio._step = step;
    drawMini();
    if (sheet === "beat") drawBig();
  };

  function playheadLoop(canvas, event) {
    const rect = canvas.getBoundingClientRect();
    const x = Math.min(Math.max(0, event.clientX - rect.left), rect.width);
    return Math.min(15, Math.floor((x / rect.width) * 16));
  }

  function exportName() {
    return (song && song.title ? song.title : "untitled").replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-") || "untitled";
  }

  function exportSong() {
    if (!song) return;
    closeSheet();
    const name = exportName() + ".txt";
    const text = E.exportText(song);
    if (nativePost({ action: "save", name: name, text: text })) return;
    const blob = new Blob([text], { type: "text/plain" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function printSong() {
    reanalyze();
    const notes = (song.notes || "").split("\n").map((line) => `<p class="muted">${escapeHtml(line)}</p>`).join("");
    const body = song.lines.map((line) => {
      const kind = E.lineKind(line);
      if (!line.trim()) return "";
      if (kind === "section") return `<h2 class="section">${escapeHtml(line)}</h2>`;
      return `<p class="lyric">${escapeHtml(line)}</p>`;
    }).join("");
    $("print-root").innerHTML = `<h1>${escapeHtml(song.title || "Untitled")}</h1>${notes}${body}`;
    closeSheet();
    window.print();
  }

  function importFile(file) {
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = E.importText(String(reader.result || ""), file.name);
      const folderId = targetFolderId();
      song = Object.assign({
        id: uid(),
        folderId: folderId,
        mode: "beat",
        loopStart: 0,
        loopEnd: 16,
        created: Date.now(),
        updated: Date.now(),
      }, parsed);
      db.songs.unshift(song);
      touch();
      showEditor();
    };
    reader.readAsText(file);
  }

  function cycleBeat(dir) {
    const beats = window.MyuzikAudio.BEATS;
    let index = beats.findIndex((beat) => beat.id === song.beatId);
    if (index < 0) index = 0;
    index = (index + dir + beats.length) % beats.length;
    song.beatId = beats[index].id;
    song.mode = "beat";
    syncAudio();
    touch();
    openSheet("beat");
  }

  document.addEventListener("contextmenu", (event) => {
    const row = event.target.closest(".song-row");
    const onTitle = event.target.id === "title" || event.target.closest("#title");
    const id = row ? row.dataset.open : (onTitle && song ? song.id : null);
    if (!id) return;
    event.preventDefault();
    openSongMenu(id, event.clientX, event.clientY, false);
  });

  document.addEventListener("click", (event) => {
    if (event.button !== 0) return;
    const menuButton = event.target.closest("#song-menu button");
    if (menuButton) {
      const menu = $("song-menu");
      const id = menu && menu.dataset.song;
      const action = menuButton.dataset.menu;
      if (action === "rename" && id) {
        closeSongMenu();
        changeTitle(id);
      } else if (action === "delete" && id && menu) {
        openSongMenu(id, parseFloat(menu.style.left), parseFloat(menu.style.top), true);
      } else if (action === "confirm-delete" && id) {
        closeSongMenu();
        deleteSongById(id);
      } else {
        closeSongMenu();
      }
      return;
    }
    if (!event.target.closest("#song-menu")) closeSongMenu();
    const t = event.target.closest("button, label") ? event.target.closest("button") || event.target : event.target;
    if (t.id === "open-settings" || t.id === "more-settings") return openSheet("settings");
    if (t.id === "start" || t.id === "start-empty") return newSong();
    if (t.id === "open-file") return openNativeOrFile();
    if (t.id === "new-folder") return newFolder();
    if (t.id === "delete-folder") {
      const folder = activeFolder();
      if (!folder) return;
      if (!folderArmed) {
        folderArmed = true;
        renderList();
        return;
      }
      return deleteFolder(folder.id);
    }
    if (t.dataset && t.dataset.folder) return selectFolder(t.dataset.folder);
    if (t.dataset && t.dataset.move) return moveSong(t.dataset.move === "none" ? null : t.dataset.move);
    if (t.id === "more") return openSheet("more");
    if (t.id === "open-beat" || t.id === "open-beat-2" || t.id === "mini-wave") return openSheet("beat");
    if (t.id === "open-structure") return openSheet("structure");
    if (t.id === "open-rhymes") return openSheet("rhymes");
    if (t.id === "open-near") return openSheet("near");
    if (t.id === "add-section") return addSection();
    if (t.id === "play" || t.id === "sheet-play") {
      audio.toggle();
      const play = $("play");
      if (play) play.innerHTML = icon(audio.isPlaying() ? "pause" : "play");
      if (sheet === "beat") openSheet("beat");
      return;
    }
    if (t.id === "bpm-dec" || t.id === "sheet-bpm-dec") return changeBpm(-1);
    if (t.id === "bpm-inc" || t.id === "sheet-bpm-inc") return changeBpm(1);
    if (t.id === "tap") return tapTempo();
    if (t.dataset && t.dataset.open) return openSong(t.dataset.open);
    if (t.dataset && t.dataset.rhyme) return replaceWith(t.dataset.rhyme);
    if (t.id === "clear-search") {
      query = "";
      carrier = "";
      const input = $("rhyme-search");
      if (input) {
        input.value = "";
        input.focus();
      }
      paintRhymeResults();
      updateRhymeBar();
      return;
    }
    if (t.id === "link-near") return linkNear();
    if (t.dataset && t.dataset.unnear != null) {
      db.settings.nearPairs.splice(Number(t.dataset.unnear), 1);
      save();
      refreshAnalysis();
      openSheet("near");
      return;
    }
    if (t.dataset && t.dataset.mode) {
      song.mode = t.dataset.mode;
      syncAudio();
      touch();
      openSheet("beat");
      return;
    }
    if (t.id === "cycle-beat") return cycleBeat(1);
    if (t.id === "beat-next") return cycleBeat(1);
    if (t.id === "beat-prev") return cycleBeat(-1);
    if (t.id === "focus-notes") {
      closeSheet();
      $("notes").focus();
      return;
    }
    if (t.id === "export") return exportSong();
    if (t.id === "print") return printSong();
    if (t.id === "delete") {
      if (t.dataset.armed) return deleteSong();
      t.dataset.armed = "1";
      t.textContent = "Delete this song?";
      return;
    }
    if (t.dataset && t.dataset.jump != null) {
      closeSheet();
      focusLine(Number(t.dataset.jump), 0);
      return;
    }
    if (t.dataset && t.dataset.unoverride) {
      delete db.settings.overrides[t.dataset.unoverride];
      save();
      refreshAnalysis();
      openSheet("settings");
      return;
    }
    if (t.id === "syl-dec" || t.id === "syl-inc") return stepSyllable(t.id === "syl-inc" ? 1 : -1);
  });

  document.addEventListener("input", (event) => {
    const t = event.target;
    if (t.id === "title" && song) {
      song.title = t.textContent.replace(/\n/g, "");
      touch();
      noteShell();
      renderList();
    } else if (t.id === "notes" && song) {
      song.notes = t.innerText.replace(/\u200b/g, "");
      touch();
    } else if (t.id === "rhyme-search") {
      query = t.value;
      carrier = t.value;
      paintRhymeResults();
      updateRhymeBar();
    } else if (t.id === "text-size") {
      db.settings.textSize = Number(t.value);
      document.documentElement.style.setProperty("--lyric", db.settings.textSize + "px");
      save();
      const label = t.previousElementSibling && t.previousElementSibling.querySelector("p");
      if (label) label.textContent = db.settings.textSize + "px";
    } else if (t.dataset && t.dataset.set) {
      const key = t.dataset.set;
      if (key === "highlight") db.settings.highlight = t.checked ? "all" : "end";
      else if (key === "scope") db.settings.scope = t.checked ? "song" : "section";
      else if (key === "theme") db.settings.theme = t.checked ? "light" : "dark";
      else db.settings[key] = t.checked;
      applyTheme();
      save();
      refreshAnalysis();
    }
  });

  function refreshAnalysis() {
    if (!song) return;
    reanalyze();
    paintAll();
    updateRhymeBar();
  }

  function changeBpm(delta) {
    song.bpm = Math.max(40, Math.min(200, (song.bpm || 90) + delta));
    syncAudio();
    touch();
    const val = $("bpm-val");
    if (val) val.textContent = String(song.bpm);
    const sheetVal = $("sheet-bpm");
    if (sheetVal) sheetVal.textContent = song.bpm + " BPM";
  }

  function tapTempo() {
    const now = performance.now();
    taps = taps.filter((t) => now - t < 2500);
    taps.push(now);
    if (taps.length >= 2) {
      const gaps = [];
      for (let i = 1; i < taps.length; i++) gaps.push(taps[i] - taps[i - 1]);
      const avg = gaps.reduce((a, b) => a + b, 0) / gaps.length;
      song.bpm = Math.max(40, Math.min(200, Math.round(60000 / avg)));
      syncAudio();
      touch();
      const val = $("bpm-val");
      if (val) val.textContent = String(song.bpm);
    }
  }

  function linkNear() {
    const a = E.normalizeWord($("near-a").value);
    const b = E.normalizeWord($("near-b").value);
    if (!a || !b || a === b) return;
    db.settings.nearPairs.push([a, b]);
    save();
    refreshAnalysis();
    openSheet("near");
  }

  function stepSyllable(delta) {
    const word = E.normalizeWord(query);
    if (!word) return;
    const current = db.settings.overrides[word] != null ? Number(db.settings.overrides[word]) : E.syllableCount(lex, word, db.settings.overrides);
    db.settings.overrides[word] = Math.max(0, Math.min(16, current + delta));
    save();
    refreshAnalysis();
    openSheet("rhymes");
  }

  backdrop.addEventListener("click", (event) => {
    if (event.target === backdrop) closeSheet();
  });

  const bigHold = { on: false, start: 0 };
  document.addEventListener("pointerdown", (event) => {
    const canvas = event.target.closest("#big-canvas") ? $("big-canvas") : null;
    if (!canvas || !song) return;
    bigHold.on = true;
    bigHold.start = playheadLoop(canvas, event);
    song.loopStart = bigHold.start;
    song.loopEnd = bigHold.start + 1;
    syncAudio();
    drawBig();
  });
  document.addEventListener("pointermove", (event) => {
    if (!bigHold.on || !song) return;
    const canvas = $("big-canvas");
    if (!canvas) return;
    const at = playheadLoop(canvas, event);
    song.loopStart = Math.min(bigHold.start, at);
    song.loopEnd = Math.max(bigHold.start, at) + 1;
    syncAudio();
    drawBig();
  });
  document.addEventListener("pointerup", () => {
    if (!bigHold.on) return;
    bigHold.on = false;
    touch();
  });

  document.addEventListener("keydown", (event) => {
    const mod = event.metaKey || event.ctrlKey;
    if (event.key === "Enter" && event.target.id === "title") {
      event.preventDefault();
      return;
    }
    if (event.key === "Escape") {
      if (closeSongMenu()) return;
      closeSheet();
      return;
    }
    if (!mod) return;
    const key = event.key.toLowerCase();
    if (key === "n") { event.preventDefault(); newSong(); }
    else if (key === "o") { event.preventDefault(); openNativeOrFile(); }
    else if (key === "s" && song) { event.preventDefault(); exportSong(); }
    else if (key === "p" && song) { event.preventDefault(); printSong(); }
    else if (key === "b" && song) { event.preventDefault(); openSheet("beat"); }
    else if (key === "j" && song) { event.preventDefault(); openSheet("rhymes"); }
    else if (key === "k" && song) { event.preventDefault(); openSheet("structure"); }
    else if ((key === "=" || key === "+") && db) {
      event.preventDefault();
      db.settings.textSize = Math.min(28, db.settings.textSize + 1);
      document.documentElement.style.setProperty("--lyric", db.settings.textSize + "px");
      save();
    } else if (key === "-" && db) {
      event.preventDefault();
      db.settings.textSize = Math.max(14, db.settings.textSize - 1);
      document.documentElement.style.setProperty("--lyric", db.settings.textSize + "px");
      save();
    }
  });

  $("file").addEventListener("change", () => {
    const file = $("file").files && $("file").files[0];
    $("file").value = "";
    if (file) importFile(file);
  });

  document.addEventListener("dblclick", (event) => {
    const row = event.target.closest(".folder-row");
    if (!row || !row.dataset.folder || row.dataset.folder === "all") return;
    clearTimeout(folderTimer);
    folderTimer = null;
    db.selectedFolder = row.dataset.folder;
    folderArmed = false;
    renaming = row.dataset.folder;
    save();
    renderChrome();
  });

  document.addEventListener("selectionchange", () => {
    if (song) captureQuery();
  });

  window.addEventListener("resize", () => {
    drawMini();
    if (sheet === "beat") drawBig();
  });

  function importPayload(payload) {
    const parsed = E.importText(String((payload && payload.text) || ""), (payload && payload.name) || "song.txt");
    const folderId = targetFolderId();
    song = Object.assign({
      id: uid(),
      folderId: folderId,
      mode: "beat",
      loopStart: 0,
      loopEnd: 16,
      created: Date.now(),
      updated: Date.now(),
    }, parsed);
    db.songs.unshift(song);
    touch();
    showEditor();
  }

  window.myuzikHost = {
    importPayload: importPayload,
    newSong: newSong,
    exportSong: exportSong,
    printSong: printSong,
    openSettings: function () { openSheet("settings"); },
  };

  load();
  const latest = db.songs.slice().sort((a, b) => b.updated - a.updated)[0];
  if (latest) {
    if (latest.folderId && db.folders.some((folder) => folder.id === latest.folderId)) db.selectedFolder = latest.folderId;
    openSong(latest.id);
  } else showEmpty();

  fetch("data/lexicon.json")
    .then((res) => {
      if (!res.ok) throw new Error(String(res.status));
      return res.json();
    })
    .then((data) => {
      lex = data;
      E.indexLexicon(lex);
      if (song) refreshAnalysis();
    })
    .catch(() => {
      const banner = $("banner");
      banner.hidden = false;
      banner.textContent = "The rhyme dictionary did not load. Serve this folder over http so data/lexicon.json can be read. Syllable guesses still work.";
    });
})();
