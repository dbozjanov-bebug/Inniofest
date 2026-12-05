/* QORGAN detection engine, browser build.
 * A line-by-line port of backend/app/detection (pipeline, textnorm, rules, ml, url_analyzer,
 * entities, pii, langid, intel). Data comes from data/engine.json and data/intel.json, exported
 * from the Python sources by tools/export_data.py; tools/parity.mjs compares both engines.
 * Everything runs locally: no text leaves the browser.
 * Offsets are UTF-16 indices into the submitted string (the API uses code points).
 */
(function (root) {
  "use strict";

  const W = "\\p{L}\\p{N}_";
  const RX_ALNUM = /[\p{L}\p{N}]/u;
  const RX_ALPHA = /\p{L}/u;
  const RX_DIGIT = /\p{Nd}/u;
  const RX_SPACE = /\s/u;

  function cps(s) { return Array.from(s); }
  function roundHalfEven(x) {
    const r = Math.round(x);
    return Math.abs(x % 1) === 0.5 ? 2 * Math.round(x / 2) : r;
  }
  function round3(x) { return Math.round(x * 1000) / 1000; }

  // ------------------------------------------------------------------ crc32 (zlib)
  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  const ENC = new TextEncoder();
  function crc32(str) {
    const b = ENC.encode(str);
    let c = 0xffffffff;
    for (let i = 0; i < b.length; i++) c = CRC_TABLE[(c ^ b[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  // ------------------------------------------------------------------ punycode (RFC 3492), decode only
  function punyDecodeLabel(label) {
    const base = 36, tmin = 1, tmax = 26, skew = 38, damp = 700;
    const input = label.slice(4);
    let n = 128, i = 0, bias = 72;
    const out = [];
    let b = input.lastIndexOf("-");
    if (b < 0) b = 0;
    for (let j = 0; j < b; j++) {
      if (input.charCodeAt(j) >= 128) throw new Error("bad");
      out.push(input.charCodeAt(j));
    }
    const adapt = (delta, num, first) => {
      delta = first ? Math.floor(delta / damp) : delta >> 1;
      delta += Math.floor(delta / num);
      let k = 0;
      while (delta > ((base - tmin) * tmax) >> 1) { delta = Math.floor(delta / (base - tmin)); k += base; }
      return k + Math.floor(((base - tmin + 1) * delta) / (delta + skew));
    };
    const digit = (cp) => (cp - 48 < 10 ? cp - 22 : cp - 65 < 26 ? cp - 65 : cp - 97 < 26 ? cp - 97 : base);
    for (let idx = b > 0 ? b + 1 : 0; idx < input.length;) {
      const oldi = i;
      for (let w = 1, k = base; ; k += base) {
        if (idx >= input.length) throw new Error("bad");
        const d = digit(input.charCodeAt(idx++));
        if (d >= base) throw new Error("bad");
        i += d * w;
        const t = k <= bias ? tmin : k >= bias + tmax ? tmax : k - bias;
        if (d < t) break;
        w *= base - t;
      }
      bias = adapt(i - oldi, out.length + 1, oldi === 0);
      n += Math.floor(i / (out.length + 1));
      i %= out.length + 1;
      out.splice(i++, 0, n);
    }
    return String.fromCodePoint(...out);
  }
  function hostToUnicode(host) {
    return host.split(".").map((l) => (l.toLowerCase().startsWith("xn--") ? punyDecodeLabel(l.toLowerCase()) : l)).join(".");
  }
  function hostToAscii(host) {
    const h = new URL("http://" + host + "/").hostname;
    if (!h) throw new Error("bad");
    return h;
  }

  // ------------------------------------------------------------------ engine factory
  function create(E, I) {
    const N = E.norm;
    const FOLD = N.kazakh_fold;
    const fold = (s) => { let o = ""; for (const c of s) o += FOLD[c] !== undefined ? FOLD[c] : c; return o; };
    const INVISIBLE = new Set(cps(N.invisible));
    const VOWELS = new Set(cps(N.vowels_lat));
    const LATIN_EXTRA = "äğıñöşüūç";
    const CASEFOLD_EXTRA = { "ß": "ss", "ẞ": "ss", "ς": "σ", "ſ": "s" };
    const casefold = (s) => { let o = ""; for (const c of s.toLowerCase()) o += CASEFOLD_EXTRA[c] || c; return o; };
    const nfkcLower = (ch) => casefold(ch.normalize("NFKC"));
    const isCyr = (ch) => { const c = ch.codePointAt(0); return (c >= 0x400 && c <= 0x4ff) || (c >= 0x500 && c <= 0x52f); };
    const isLat = (ch) => { const l = ch.toLowerCase(); return (l >= "a" && l <= "z" && l.length === 1) || LATIN_EXTRA.includes(l); };
    const mk = (r, extra = "") => new RegExp(r.source, r.flags + extra);

    // ---------------------------------------------------------------- textnorm
    const TOKEN_RE = /[\p{L}\p{N}]+(?:[@$][\p{L}\p{N}]+)*/gu;
    const SPLIT_WORD_RE = /(?<![\p{L}\p{N}])[^\P{L}](?:[ .\-_*·][^\P{L}]){2,}(?![\p{L}\p{N}])/gu;

    function builder() {
      const chars = [], starts = [], ends = [];
      return {
        emit(out, s, e) { for (let k = 0; k < out.length; k++) { chars.push(out[k]); starts.push(s); ends.push(e); } },
        build() { return view(chars.join(""), starts, ends); },
      };
    }
    function view(text, starts, ends) {
      return {
        text, starts, ends,
        toOriginal(s, e) { return e <= s ? [starts[s], starts[s]] : [starts[s], ends[e - 1]]; },
      };
    }
    function translitToken(token, offset, b) {
      const low = casefold(token);
      let i = 0;
      const n = low.length;
      while (i < n) {
        let matched = false;
        for (const [src, dst] of N.translit_multi) {
          if (low.startsWith(src, i)) {
            b.emit(fold(dst), offset + i, offset + i + src.length);
            i += src.length;
            matched = true;
            break;
          }
        }
        if (matched) continue;
        const ch = low[i];
        let out;
        if (ch === "y" && i > 0 && VOWELS.has(low[i - 1])) out = "и";
        else if (RX_DIGIT.test(ch)) out = ch;
        else out = N.translit_single[ch] !== undefined ? N.translit_single[ch] : ch;
        b.emit(fold(out), offset + i, offset + i + 1);
        i += 1;
      }
    }
    function splitDrops(text) {
      const drop = new Set();
      for (const m of text.matchAll(SPLIT_WORD_RE)) {
        for (let i = m.index; i < m.index + m[0].length; i++) if (!RX_ALPHA.test(text[i])) drop.add(i);
      }
      return drop;
    }
    function build(text, mode) {
      const b = builder();
      const drop = splitDrops(text);
      const tokens = new Map();
      for (const m of text.matchAll(TOKEN_RE)) tokens.set(m.index, m[0]);
      let i = 0, lastSpace = true;
      const n = text.length;
      while (i < n) {
        const cp = text.codePointAt(i);
        const ch = String.fromCodePoint(cp);
        if (drop.has(i) || INVISIBLE.has(ch)) { i += ch.length; continue; }
        const word = tokens.get(i);
        if (word !== undefined) {
          const letters = cps(word);
          const nCyr = letters.filter(isCyr).length;
          const nLat = letters.filter(isLat).length;
          if (mode === "cyr" || mode === "tr") {
            if (nCyr === 0 && nLat > 0 && mode === "tr") translitToken(word, i, b);
            else {
              let j = 0;
              for (const c of letters) {
                let low = nfkcLower(c);
                if (nCyr >= 1 && N.lat_to_cyr[low] !== undefined) low = N.lat_to_cyr[low];
                else if (nCyr >= 2 && N.leet_to_cyr[low] !== undefined) low = N.leet_to_cyr[low];
                b.emit(nCyr === 0 ? nfkcLower(c) : fold(low), i + j, i + j + c.length);
                j += c.length;
              }
            }
          } else {
            let j = 0;
            for (const c of letters) {
              let low = nfkcLower(c);
              if (nLat >= 1 && N.cyr_to_lat[low] !== undefined && nLat >= nCyr) low = N.cyr_to_lat[low];
              else if (nLat >= 2 && N.leet_to_lat[low] !== undefined) low = N.leet_to_lat[low];
              b.emit(low, i + j, i + j + c.length);
              j += c.length;
            }
          }
          i += word.length;
          lastSpace = false;
          continue;
        }
        if (RX_SPACE.test(ch)) {
          if (!lastSpace) { b.emit(" ", i, i + ch.length); lastSpace = true; }
          i += ch.length;
          continue;
        }
        b.emit(nfkcLower(ch), i, i + ch.length);
        lastSpace = false;
        i += ch.length;
      }
      return b.build();
    }
    function normalize(text) {
      return { original: text, cyr: build(text, "cyr"), tr: build(text, "tr"), lat: build(text, "lat") };
    }

    // ---------------------------------------------------------------- rules
    const NEG = { before: mk(E.negation.before), inside: mk(E.negation.inside), kk: mk(E.negation.kk_verb), sentence: mk(E.negation.sentence) };
    const COMPILED = E.signals.map((s) => ({ sig: s, pats: s.patterns.map((p) => ({ rx: new RegExp(p.source, "gu"), views: p.views })) }));
    function sentencePrefix(t, start) {
      const head = t.slice(0, start);
      const cut = Math.max(head.lastIndexOf("."), head.lastIndexOf("!"), head.lastIndexOf("?"), head.lastIndexOf("\n"));
      return t.slice(cut + 1, start);
    }
    function negated(t, start, matched) {
      const before = t.slice(Math.max(0, start - 30), start);
      if (NEG.before.test(before) || NEG.inside.test(matched)) return true;
      if (NEG.sentence.test(sentencePrefix(t, start)) || NEG.sentence.test(matched)) return true;
      return NEG.kk.test(matched);
    }
    function runRules(nt) {
      const hits = [];
      for (const { sig, pats } of COMPILED) {
        const seen = [];
        const evid = [];
        for (const { rx, views } of pats) {
          for (const vn of views) {
            const v = nt[vn];
            for (const m of v.text.matchAll(rx)) {
              if (m[0].length === 0) continue;
              if (sig.negatable && negated(v.text, m.index, m[0])) continue;
              let s = m.index, e = m.index + m[0].length;
              while (e > s && !RX_ALNUM.test(v.text[e - 1])) e -= 1;
              const [os, oe] = v.toOriginal(s, e);
              if (oe <= os || seen.some(([a, b]) => a === os && b === oe)) continue;
              if (seen.some(([a, b]) => a <= os && oe <= b)) continue;
              seen.push([os, oe]);
              evid.push({ signal: sig.id, start: os, end: oe, text: nt.original.slice(os, oe) });
            }
          }
        }
        if (evid.length) {
          evid.sort((a, b) => a.start - b.start);
          hits.push({ signal: sig, evidence: evid });
        }
      }
      return hits;
    }

    // ---------------------------------------------------------------- langid
    const L = Object.fromEntries(Object.entries(E.langid).map(([k, v]) => [k, new Set(v)]));
    function identify(text) {
      const words = (text.match(/\p{L}+/gu) || []).map(casefold);
      if (!words.length) return { language: "unknown", mixed: false, scripts: [], romanized: false, scores: {} };
      const hasCyr = (w) => cps(w).some(isCyr);
      const hasAz = (w) => cps(w).some((c) => c >= "a" && c <= "z");
      const hasKk = (w) => cps(w).some((c) => L.KK_LETTERS.has(c));
      const cyr = words.filter(hasCyr).length;
      const lat = words.filter(hasAz).length;
      const scripts = [];
      if (cyr) scripts.push("cyrillic");
      if (lat) scripts.push("latin");
      const kkLetters = cps(text).filter((c) => L.KK_LETTERS.has(c)).length;
      const kk = words.filter((w) => L.KK_WORDS.has(w)).length + words.filter(hasKk).length;
      const ru = words.filter((w) => L.RU_WORDS.has(w) && !hasKk(w)).length;
      const en = words.filter((w) => L.EN_WORDS.has(w)).length;
      const tr = words.filter((w) => L.TRANSLIT_HINTS.has(w)).length;
      const trKk = words.filter((w) => L.TRANSLIT_KK.has(w)).length;
      const cyrPlain = words.filter((w) => hasCyr(w) && !hasKk(w)).length;
      const scores = { kk: kk * 2.0 + kkLetters * 0.3 + trKk * 1.5, ru: ru * 1.5 + cyrPlain * 0.4 + (tr - trKk) * 1.2, en: en * 1.5 + Math.max(0, lat - tr) * 0.4 };
      const total = scores.kk + scores.ru + scores.en || 1.0;
      const norm = {};
      for (const k of ["kk", "ru", "en"]) norm[k] = round3(scores[k] / total);
      const ranked = Object.entries(norm).sort((a, b) => b[1] - a[1]);
      const components = ranked.filter(([, v]) => v >= 0.2).map(([k]) => k);
      const mixed = ranked[1][1] >= 0.25 && words.length >= 3;
      const romanized = tr >= 1 && lat >= cyr;
      let language;
      if (ranked[0][1] === 0) language = "unknown";
      else if (mixed && components.includes("kk") && components.includes("ru")) language = "mixed";
      else language = ranked[0][0];
      return { language, mixed, scripts, romanized, scores: norm };
    }

    // ---------------------------------------------------------------- pii
    const P = Object.fromEntries(Object.entries(E.pii).map(([k, v]) => [k, mk(v, "g")]));
    const OTP_CTX = mk(E.pii.OTP_CONTEXT_RE);
    function luhn(d) {
      let t = 0;
      for (let i = 0; i < d.length; i++) {
        let n = +d[d.length - 1 - i];
        if (i % 2 === 1) { n *= 2; if (n > 9) n -= 9; }
        t += n;
      }
      return t % 10 === 0;
    }
    function iinPlausible(d) { const mm = +d.slice(2, 4), dd = +d.slice(4, 6), c = +d[6]; return mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31 && c >= 1 && c <= 6; }
    function findPii(text) {
      const sp = [];
      const all = (rx) => text.matchAll(rx);
      for (const m of all(P.EMAIL_RE)) sp.push(["email", m.index, m.index + m[0].length]);
      for (const m of all(P.IBAN_RE)) sp.push(["iban", m.index, m.index + m[0].length]);
      for (const m of all(P.CARD_RE)) { const d = m[0].replace(/\D/g, ""); if (d.length >= 13 && d.length <= 19 && luhn(d)) sp.push(["card", m.index, m.index + m[0].length]); }
      for (const m of all(P.PHONE_RE)) sp.push(["phone", m.index, m.index + m[0].length]);
      for (const m of all(P.INTL_PHONE_RE)) sp.push(["phone", m.index, m.index + m[0].length]);
      for (const m of all(P.IIN_RE)) if (iinPlausible(m[0])) sp.push(["iin", m.index, m.index + m[0].length]);
      for (const m of all(P.OTP_RE)) if (OTP_CTX.test(text.slice(Math.max(0, m.index - 40), m.index))) sp.push(["code", m.index, m.index + m[0].length]);
      sp.sort((a, b) => a[1] - b[1] || (b[2] - b[1]) - (a[2] - a[1]));
      const merged = [];
      for (const s of sp) { if (merged.length && s[1] < merged[merged.length - 1][2]) continue; merged.push(s); }
      return merged.map(([kind, start, end]) => ({ kind, start, end }));
    }
    function mask(text) {
      const spans = findPii(text);
      let out = "", pos = 0;
      for (const s of spans) { out += text.slice(pos, s.start) + E.pii_labels[s.kind]; pos = s.end; }
      return [out + text.slice(pos), spans];
    }

    // ---------------------------------------------------------------- entities
    const URL_RE = mk(E.entities.url, "g");
    const AMOUNT_RE = mk(E.entities.amount, "g");
    const B = `(?:(?<=[${W}])(?![${W}])|(?<![${W}])(?=[${W}]))`;
    const APP_RX = E.entities.apps.map((a) => [a, new RegExp(`${B}${a}${B}`, "gu")]);
    const HANDLE_RE = new RegExp(`(?<![${W}.])@[A-Za-z][${W}]{3,31}${B}`, "gu");
    function rstrip(s, chars) { let e = s.length; while (e > 0 && chars.includes(s[e - 1])) e--; return s.slice(0, e); }
    function extractUrls(text) {
      const out = [];
      for (const m of text.matchAll(URL_RE)) {
        const val = rstrip(m[0], ".,;:!?)]}»");
        const low = val.toLowerCase();
        if (val.split("/")[0].includes("@") && !(low.startsWith("http") || low.startsWith("hxxp"))) continue;
        if (/^[\d.]+$/.test(val)) continue;
        out.push({ kind: "url", value: val, start: m.index, end: m.index + val.length });
      }
      return out;
    }
    function extractEntities(text) {
      const ents = extractUrls(text);
      for (const rx of [P.PHONE_RE, P.INTL_PHONE_RE]) {
        for (const m of text.matchAll(rx)) if (!ents.some((e) => e.start <= m.index && m.index < e.end)) ents.push({ kind: "phone", value: m[0], start: m.index, end: m.index + m[0].length });
      }
      for (const m of text.matchAll(AMOUNT_RE)) ents.push({ kind: "amount", value: m[0].trim(), start: m.index, end: m.index + m[0].length });
      const low = text.toLowerCase();
      for (const [, rx] of APP_RX) for (const m of low.matchAll(rx)) ents.push({ kind: "app", value: text.slice(m.index, m.index + m[0].length), start: m.index, end: m.index + m[0].length });
      for (const m of text.matchAll(HANDLE_RE)) ents.push({ kind: "handle", value: m[0], start: m.index, end: m.index + m[0].length });
      ents.sort((a, b) => a.start - b.start);
      return ents;
    }

    // ---------------------------------------------------------------- url analyzer
    const U = E.url;
    const SHORT = new Set(U.shorteners), FREE = U.free_hosting, RISKY = new Set(U.risky_tlds);
    const EXEC = mk(U.exec_ext), LURE = mk(U.lure_words);
    const SUF = new Set(U.suffixes);
    const regCache = new Map();
    function registrable(host) {
      if (regCache.has(host)) return regCache.get(host);
      const labels = host.split(".").filter((x, i, a) => !(x === "" && i === a.length - 1));
      const uni = labels.map((l) => { try { return l.startsWith("xn--") ? punyDecodeLabel(l) : l; } catch { return l; } });
      let sufLen = 0;
      for (let i = 0; i < uni.length; i++) {
        const cand = uni.slice(i).join(".");
        if (SUF.has("!" + cand)) { sufLen = uni.length - i - 1; break; }
        if (SUF.has(cand) || (i + 1 < uni.length && SUF.has("*." + uni.slice(i + 1).join(".")))) { sufLen = uni.length - i; break; }
      }
      const suffix = labels.slice(labels.length - sufLen).join(".");
      const domain = labels.length - sufLen - 1 >= 0 ? labels[labels.length - sufLen - 1] : "";
      const reg = [domain, sufLen ? suffix : ""].filter(Boolean).join(".");
      const res = [reg, domain, sufLen ? suffix : ""];
      regCache.set(host, res);
      return res;
    }
    function skeleton(label) {
      let out = "";
      for (const ch of casefold(label.normalize("NFKC"))) {
        if (N.cyr_to_lat[ch] !== undefined) out += N.cyr_to_lat[ch];
        else if (ch === "0") out += "o";
        else if ("1l|".includes(ch)) out += "l";
        else if (ch === "5") out += "s";
        else out += ch;
      }
      return out.replaceAll("rn", "m").replaceAll("vv", "w");
    }
    function damerau(a, b) {
      if (a === b) return 0;
      a = cps(a); b = cps(b);
      const la = a.length, lb = b.length;
      if (Math.abs(la - lb) > 3) return 9;
      const d = Array.from({ length: la + 1 }, (_, i) => { const r = new Array(lb + 1).fill(0); r[0] = i; return r; });
      for (let j = 0; j <= lb; j++) d[0][j] = j;
      for (let i = 1; i <= la; i++) for (let j = 1; j <= lb; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
      return d[la][lb];
    }
    function stripChars(s, chars) { let a = 0, e = s.length; while (a < e && chars.includes(s[a])) a++; while (e > a && chars.includes(s[e - 1])) e--; return s.slice(a, e); }
    function normalizeUrl(raw) {
      let u = stripChars(raw.trim(), "<>\"'«»");
      u = u.replace(/^hxxp/i, "http").replaceAll("[.]", ".").replaceAll("(.)", ".");
      if (!/^[a-z][a-z0-9+.\-]*:/i.test(u)) u = "http://" + u;
      return u;
    }
    function defang(u) { return u.replace("http", "hxxp").replaceAll(".", "[.]"); }
    function unquote(s) {
      return s.replace(/(?:%[0-9a-f]{2})+/gi, (m) => { try { return decodeURIComponent(m); } catch { return m; } });
    }
    function urlsplit(url) {
      url = url.replace(/[\t\r\n]/g, "").replace(/^[\x00-\x20]+/, "");
      let scheme = "", rest = url;
      const ci = url.indexOf(":");
      if (ci > 0 && /^[a-z][a-z0-9+\-.]*$/i.test(url.slice(0, ci))) { scheme = url.slice(0, ci).toLowerCase(); rest = url.slice(ci + 1); }
      let netloc = "";
      if (rest.startsWith("//")) {
        const m = rest.slice(2).search(/[/?#]/);
        netloc = m < 0 ? rest.slice(2) : rest.slice(2, 2 + m);
        rest = m < 0 ? "" : rest.slice(2 + m);
        if ((netloc.includes("[") && !netloc.includes("]")) || (netloc.includes("]") && !netloc.includes("["))) throw new Error("Invalid IPv6 URL");
      }
      let frag = rest.indexOf("#"); if (frag >= 0) rest = rest.slice(0, frag);
      let query = ""; const qi = rest.indexOf("?"); if (qi >= 0) { query = rest.slice(qi + 1); rest = rest.slice(0, qi); }
      const hostport = netloc.slice(netloc.lastIndexOf("@") + 1);
      let hostname = "", port = null;
      if (hostport.startsWith("[")) { const e = hostport.indexOf("]"); hostname = hostport.slice(1, e); const p = hostport.slice(e + 1); if (p.startsWith(":")) port = p.slice(1); }
      else { const pi = hostport.indexOf(":"); hostname = pi >= 0 ? hostport.slice(0, pi) : hostport; if (pi >= 0) port = hostport.slice(pi + 1); }
      let portNum = null;
      if (port && /^\d+$/.test(port) && +port <= 65535) portNum = +port;
      return { scheme, netloc, path: rest, query, hostname: hostname.toLowerCase(), port: portNum };
    }
    function isIp(h) {
      if (/^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/.test(h)) return true;
      if (h.includes(":") && /^[0-9a-f:.]+$/i.test(h)) { try { new URL("http://[" + h + "]/"); return true; } catch { return false; } }
      return false;
    }
    function analyzeUrl(raw, official, malicious) {
      official = official || {}; malicious = malicious || new Set();
      const norm = normalizeUrl(raw);
      const sig = [];
      const S = (id, weight, detail = "") => sig.push({ id, weight, detail });
      const scheme = norm.split(":", 1)[0].toLowerCase();
      const base = { input: raw, normalized: norm, defanged: defang(norm), scheme, host: "", host_unicode: "", registrable_domain: "", suffix: "",
        is_official: false, official_organization: null, signals: sig, risk: 0, verdict: "NO_OBVIOUS_THREAT_INDICATORS", live: null, known_malicious: false };
      if (["javascript", "data", "vbscript", "file"].includes(scheme)) { S("dangerous_scheme", 0.9, scheme); return { ...base, risk: 0.9, verdict: "DANGEROUS" }; }
      let parts;
      try { parts = urlsplit(norm); } catch { S("malformed", 0.3); return { ...base, risk: 0.3, verdict: "SUSPICIOUS" }; }
      const hostRaw = parts.hostname.replace(/\.+$/, "");
      if (parts.netloc.includes("@")) S("userinfo_trick", 0.4, "text before '@' hides the real host");
      let hostUnicode = hostRaw, hostAscii = hostRaw;
      try {
        if (/[^\x00-\x7f]/.test(hostRaw)) hostAscii = hostToAscii(hostRaw);
        if (hostRaw.includes("xn--")) hostUnicode = hostToUnicode(hostRaw);
      } catch { S("invalid_idn", 0.3); }
      hostAscii = hostAscii.toLowerCase(); hostUnicode = hostUnicode.toLowerCase();
      const ip = isIp(stripChars(hostRaw, "[]"));
      if (ip) S("ip_literal_host", 0.3, hostRaw);
      const [reg, label, suffix] = ip ? [hostAscii, hostAscii, ""] : registrable(hostAscii);
      const [, labelUnicode] = ip ? [hostUnicode, hostUnicode] : registrable(hostUnicode);
      let officialOrg = null, isOfficial = false;
      for (const [dom, meta] of Object.entries(official)) {
        if (hostAscii === dom || hostAscii.endsWith("." + dom)) { isOfficial = true; officialOrg = meta.organization || null; break; }
      }
      if (hostAscii !== hostUnicode || hostAscii.includes("xn--")) {
        S("punycode_idn", 0.25, hostUnicode);
        const lu = cps(labelUnicode);
        if (lu.some(isCyr) && lu.some((c) => c >= "a" && c <= "z")) S("mixed_script_label", 0.55, labelUnicode);
      }
      if (!isOfficial && !ip) {
        const sk = skeleton(labelUnicode || label);
        for (const [dom, meta] of Object.entries(official)) {
          const [oreg, olabel] = registrable(dom);
          const tokens = (meta.brand_tokens || []).map((t) => t.toLowerCase());
          const toks = tokens.length ? tokens : [olabel];
          if (sk === skeleton(olabel) && reg !== oreg) { S("lookalike_official", 0.7, `${reg} imitates ${dom}`); break; }
          const dist = damerau(sk, skeleton(olabel));
          if (olabel.length >= 4 && dist > 0 && dist <= (olabel.length < 7 ? 1 : 2)) { S("typosquat_official", 0.55, `${reg} ≈ ${dom}`); break; }
          const hostTokens = skeleton(hostUnicode).split(/[.\-_]/);
          if (hostTokens.some((t) => t && toks.some((tok) => t === tok || (tok.length >= 4 && t.includes(tok))))) { S("brand_not_official", 0.45, `mentions '${toks[0]}' but is not ${dom}`); break; }
          if (toks.some((tok) => hostTokens.some((t) => t && tok.length >= 5 && damerau(t, skeleton(tok)) === 1))) { S("brand_lookalike", 0.4, `resembles '${toks[0]}' but is not ${dom}`); break; }
        }
      }
      if (SHORT.has(reg) || SHORT.has(hostAscii)) S("url_shortener", 0.2, "final destination hidden");
      if (FREE.some((f) => hostAscii === f || hostAscii.endsWith("." + f))) S("free_hosting", 0.2, reg);
      if (RISKY.has(suffix.split(".").pop())) S("risky_tld", 0.15, "." + suffix);
      if (scheme === "http") S("no_tls", 0.08);
      if (parts.port && parts.port !== 80 && parts.port !== 443) S("unusual_port", 0.12, String(parts.port));
      if ((hostAscii.match(/\./g) || []).length >= 4) S("deep_subdomains", 0.12, hostAscii);
      if ((hostAscii.match(/-/g) || []).length >= 2 && !isOfficial) S("many_hyphens", 0.1, hostAscii);
      const path = unquote(parts.path + (parts.query ? "?" + parts.query : ""));
      if (EXEC.test(parts.path)) S("executable_download", 0.5, parts.path.split("/").pop());
      const lure = (hostAscii + path).match(LURE);
      if (!isOfficial && lure) S("lure_keywords", 0.1, lure[0]);
      if (cps(norm).length > 140) S("very_long", 0.05);
      const knownBad = malicious.has(reg) || malicious.has(hostAscii);
      if (knownBad) S("known_malicious", 0.95, "matches a moderator-verified indicator");
      let risk = 1.0;
      for (const s of sig) risk *= 1 - s.weight;
      risk = 1 - risk;
      if (isOfficial && !knownBad) risk = Math.min(risk, 0.1);
      let verdict = "NO_OBVIOUS_THREAT_INDICATORS";
      if (risk >= 0.55 || knownBad) verdict = "DANGEROUS"; else if (risk >= 0.25) verdict = "SUSPICIOUS";
      return { ...base, host: hostAscii, host_unicode: hostUnicode, registrable_domain: reg, suffix, is_official: isOfficial,
        official_organization: officialOrg, signals: sig, risk: round3(risk), verdict, known_malicious: knownBad };
    }

    // ---------------------------------------------------------------- ml
    const M = E.model;
    const WEIGHTS = new Map();
    { let pos = 0; M.idx.forEach((d, k) => { pos += d; WEIGHTS.set(pos, M.w[k]); }); }
    function prep(t) { return t.replace(/\S+\.\S{2,}\/?\S*/gu, " urltoken ").replace(/\p{Nd}/gu, "0").replace(/\s+/gu, " ").trim(); }
    function featurize(text) {
      const nt = normalize(text);
      const counts = new Map();
      for (const [prefix, v] of [["t", nt.tr.text], ["l", nt.lat.text]]) {
        for (const word of prep(v).split(" ")) {
          const w = cps(" " + word + " ");
          for (let n = 2; n <= 5; n++) {
            if (w.length < n) break;
            for (let i = 0; i + n <= w.length; i++) {
              const h = crc32(prefix + w.slice(i, i + n).join("")) % M.n_features;
              counts.set(h, (counts.get(h) || 0) + 1);
            }
          }
        }
      }
      let sq = 0;
      for (const [k, v] of counts) { const x = 1 + Math.log(v); counts.set(k, x); sq += x * x; }
      const norm = Math.sqrt(sq) || 1;
      for (const [k, v] of counts) counts.set(k, v / norm);
      return counts;
    }
    function mlScore(text) {
      const f = featurize(text);
      if (!f.size) return 0.5;
      let z = 0;
      for (const [k, v] of f) z += (WEIGHTS.get(k) || 0) * v;
      z += M.intercept;
      return 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));
    }

    // ---------------------------------------------------------------- intel
    const OFFICIAL = Object.fromEntries(I.domains.map((d) => [d.domain, d]));
    const MALICIOUS = new Set();
    const foldKw = (k) => normalize(k).tr.text.trim();
    const THREATS = I.threats.map((t) => ({ ...t, _kw: (t.indicators?.keywords || []).map((k) => [k, foldKw(k)]) }));
    function relatedThreats(signalIds, categories, text, limit = 2) {
      const sig = new Set(signalIds), cats = new Set(categories.slice(0, 3));
      const scored = [];
      for (const r of THREATS) {
        const kw = r._kw.filter(([, f]) => f && text.includes(f)).map(([k]) => k);
        const sh = (r.indicators?.signals || []).filter((s) => sig.has(s)).length;
        const catHit = cats.has(r.category);
        if (!kw.length || !(sh || catHit)) continue;
        const score = 2 * sh + kw.length + (catHit ? 1.5 : 0);
        if (score < 3) continue;
        scored.push([score, r, kw]);
      }
      scored.sort((a, b) => b[0] - a[0]);
      return scored.slice(0, limit).map(([score, r, kw]) => ({ id: r.id, category: r.category, title: r.title, verification_status: r.verification_status,
        last_confirmed: r.last_confirmed || null, sources: r.sources || [], recommended_actions: r.recommended_actions || {}, match: { score: Math.round(score * 100) / 100, keywords: kw } }));
    }
    function contactsFor(categories) {
      const out = I.contacts.filter((c) => categories.includes(c.category));
      out.sort((a, b) => categories.indexOf(a.category) - categories.indexOf(b.category));
      return out;
    }

    // ---------------------------------------------------------------- pipeline
    const T = E.texts;
    const STAGE = E.stage_of_signal;
    const STRONG = new Set(E.strong_context);
    function dropNeutralised(hits) {
      const benign = [];
      for (const h of hits) if (h.signal.kind === "benign") for (const e of h.evidence) benign.push([e.start, e.end]);
      if (!benign.length) return hits;
      const out = [];
      for (let h of hits) {
        if (h.signal.kind === "risk" && h.signal.negatable) {
          const ev = h.evidence.filter((e) => !benign.some(([a, b]) => a < e.end && e.start < b));
          if (!ev.length) continue;
          h = { signal: h.signal, evidence: ev };
        }
        out.push(h);
      }
      return out;
    }
    function weakOnly(hits) {
      const r = hits.filter((h) => h.signal.kind === "risk");
      return r.length === 1 && !r[0].signal.critical && r[0].signal.weight < 0.35 && r[0].evidence.length < 3;
    }
    function ruleScore(hits) {
      let prod = 1.0, critical = false, benign = 0.0;
      for (const h of hits) {
        const s = h.signal;
        if (s.kind === "benign") { benign = Math.max(benign, -s.weight); continue; }
        if (s.kind === "context") continue;
        let w = s.weight;
        if (h.evidence.length > 1) w = Math.min(0.95, w * 1.1);
        prod *= 1 - w;
        critical = critical || s.critical;
      }
      let score = 1 - prod;
      if (benign && !critical) score *= 1 - benign;
      if (weakOnly(hits)) score = Math.min(score, 0.28);
      return [score, critical, benign > 0];
    }
    function categoriesOf(hits, reps) {
      const votes = new Map();
      const add = (k, v) => votes.set(k, (votes.get(k) || 0) + v);
      for (const h of hits) {
        if (h.signal.kind !== "risk") continue;
        h.signal.categories.forEach((c, i) => add(c, h.signal.weight * (i === 0 ? 1.0 : 0.6)));
      }
      if (reps.some((r) => r.verdict !== "NO_OBVIOUS_THREAT_INDICATORS")) add("phishing", Math.max(...reps.map((r) => r.risk)) * 0.8);
      const ids = new Set(hits.map((h) => h.signal.id));
      if (ids.has("authority_claim") && ids.has("gov_payment_lure")) add("fake_government", 0.3);
      if (ids.has("otp_request") && ids.has("gov_payment_lure")) add("fake_government", 0.2);
      return [...votes.entries()].map((e, i) => [...e, i]).sort((a, b) => b[1] - a[1] || a[2] - b[2]).map((e) => e[0]);
    }
    function urlOut(r, lang) {
      return { input: r.input, defanged: r.defanged, host: r.host, host_unicode: r.host_unicode, registrable_domain: r.registrable_domain,
        is_official: r.is_official, official_organization: r.official_organization, verdict: r.verdict, risk: r.risk, known_malicious: r.known_malicious,
        signals: r.signals.map((s) => ({ id: s.id, label: (T.url_signal[s.id] || {})[lang] || s.id, detail: s.detail, weight: s.weight })), live: null };
    }

    function analyzeText(text, opts = {}) {
      const lang = ["en", "ru", "kk"].includes(opts.lang) ? opts.lang : "ru";
      const source = opts.source || "text";
      text = text || "";
      const li = identify(text);
      const nt = normalize(text);
      const [masked, piiSpans] = mask(text);
      const entities = extractEntities(text);
      const urlEnts = extractUrls(text).slice(0, opts.maxUrls || 5);
      const reps = urlEnts.map((u) => analyzeUrl(u.value, OFFICIAL, MALICIOUS));
      const hits = dropNeutralised(runRules(nt));
      const signalIds = hits.map((h) => h.signal.id);
      const ml = text.trim() ? mlScore(text) : null;
      const [rs, critical, benign] = ruleScore(hits);
      const urlScore = reps.length ? Math.max(...reps.map((r) => r.risk)) : 0.0;
      const categories = categoriesOf(hits, reps);
      const threatMatches = relatedThreats(signalIds, categories, nt.tr.text);

      const evidence = 1 - (1 - rs) * (1 - urlScore);
      let fused = ml !== null ? (evidence > 0.05 ? 0.75 * evidence + 0.25 * ml : 0.45 * ml) : evidence;
      if (weakOnly(hits) && urlScore < 0.25 && (ml || 0) < 0.8) fused = Math.min(fused, 0.29);
      const injection = signalIds.includes("prompt_injection");
      const ids = new Set(signalIds);
      const criticalIds = new Set(hits.filter((h) => h.signal.critical).map((h) => h.signal.id));
      const escalate = (critical && ([...ids].some((i) => STRONG.has(i)) || urlScore >= 0.4)) || criticalIds.size >= 2
        || reps.some((r) => r.known_malicious) || (reps.some((r) => r.verdict === "DANGEROUS") && evidence >= 0.3);
      const notes = [];
      let disagreement = false;
      const wordCount = text.split(/\s+/u).filter(Boolean).length;
      let verdict;
      if (escalate || fused >= 0.6) { verdict = "DANGEROUS"; fused = Math.max(fused, 0.7); }
      else if (fused >= 0.3 || reps.some((r) => r.verdict === "DANGEROUS")) verdict = "SUSPICIOUS";
      else if (wordCount < 5 && !reps.length) { verdict = "INSUFFICIENT_INFORMATION"; notes.push("short_text"); }
      else verdict = "NO_OBVIOUS_THREAT_INDICATORS";
      if (ml !== null && ml >= 0.8 && evidence < 0.15 && wordCount >= 5) {
        disagreement = true; notes.push("disagree_ml_high");
        if (verdict === "NO_OBVIOUS_THREAT_INDICATORS") { verdict = "SUSPICIOUS"; fused = Math.max(fused, 0.3); }
      } else if (ml !== null && ml <= 0.2 && evidence >= 0.6) { disagreement = true; notes.push("disagree_ml_low"); }
      if (injection) {
        notes.push("injection");
        if (verdict === "NO_OBVIOUS_THREAT_INDICATORS" || verdict === "INSUFFICIENT_INFORMATION") { verdict = "SUSPICIOUS"; fused = Math.max(fused, 0.35); }
      }
      if (reps.length && reps.every((r) => r.is_official) && verdict !== "DANGEROUS") notes.push("official_domain");
      notes.push("not_probability");
      const riskIndex = roundHalfEven(100 * Math.min(1.0, fused));

      const agree = [rs >= 0.3, urlScore >= 0.25, (ml || 0) >= 0.6, threatMatches.length > 0].filter(Boolean).length;
      let level;
      if (verdict === "DANGEROUS" || verdict === "SUSPICIOUS") level = agree >= 2 && !disagreement ? "high" : agree >= 1 ? "medium" : "low";
      else if (verdict === "INSUFFICIENT_INFORMATION") level = "low";
      else level = ml !== null && ml < 0.3 ? "medium" : "low";

      const reasons = [];
      const manip = [];
      const sortedHits = hits.map((h, i) => [h, i]).sort((a, b) => b[0].signal.weight - a[0].signal.weight || a[1] - b[1]).map((x) => x[0]);
      for (const h of sortedHits) {
        if (h.signal.kind === "context" && verdict === "NO_OBVIOUS_THREAT_INDICATORS") continue;
        const st = (T.signal[h.signal.id] || {})[lang] || [h.signal.id, ""];
        for (const ev of h.evidence) if (text.slice(ev.start, ev.end) !== ev.text) throw new Error("span integrity violated");
        reasons.push({ signal: h.signal.id, kind: h.signal.kind, title: st[0], why: st[1],
          strength: h.signal.weight >= 0.45 ? "high" : h.signal.weight >= 0.2 ? "medium" : "low", critical: h.signal.critical,
          spans: h.evidence.map((e) => ({ start: e.start, end: e.end, text: e.text })) });
        if (h.signal.manipulation && (h.signal.kind === "risk" || h.signal.kind === "injection") && !manip.includes(h.signal.manipulation)) manip.push(h.signal.manipulation);
      }

      const primary = categories.length && (verdict === "DANGEROUS" || verdict === "SUSPICIOUS") ? categories[0] : null;
      let actions, contacts, competency;
      if (primary && T.playbooks[primary]) {
        const pb = T.playbooks[primary];
        actions = pb.actions[lang]; contacts = contactsFor(pb.contacts); competency = pb.competency;
      } else {
        actions = (T.generic_actions[verdict] || T.generic_actions.SUSPICIOUS)[lang];
        contacts = verdict === "SUSPICIOUS" ? contactsFor(["bank_fraud"]) : [];
        competency = reps.length ? "phishing" : "social_engineering";
      }

      return {
        engine_version: E.version, model_version: M.meta.version, source, text, masked_text: masked,
        pii_found: [...new Set(piiSpans.map((p) => p.kind))].sort(),
        verdict, verdict_label: T.verdict[verdict][lang], risk_index: riskIndex, category: primary,
        category_label: primary ? (T.category[primary] || {})[lang] || null : null,
        categories: categories.slice(0, 4).filter((c) => T.category[c]).map((c) => ({ id: c, label: T.category[c][lang] })),
        language: { detected: li.language, mixed: li.mixed, scripts: li.scripts, romanized: li.romanized, scores: li.scores },
        reasons, manipulation_patterns: manip.filter((m) => T.manipulation[m]).map((m) => ({ id: m, label: T.manipulation[m][lang] })),
        urls: reps.map((r) => urlOut(r, lang)),
        entities: entities.filter((e) => ["url", "app", "amount", "handle", "phone"].includes(e.kind)),
        threat_matches: threatMatches, actions, contacts,
        uncertainty: { level, text: T.uncertainty[level][lang], notes: notes.map((n) => ({ id: n, text: T.notes[n][lang] })) },
        components: { rules: round3(rs), ml: ml !== null ? round3(ml) : null, url: round3(urlScore), intel: threatMatches.length > 0, benign_signal: benign },
        disagreement, injection_detected: injection, conversation: null, ocr: opts.ocr || null,
        academy: { competency }, signal_ids: signalIds,
      };
    }
    function analyzeSingleUrl(url, opts = {}) { return analyzeText(url.trim(), { ...opts, source: "url" }); }

    function classifyQr(text) {
      const t = text.trim(), low = t.toLowerCase();
      const P = (kind, details = {}) => ({ raw: t, kind, details });
      if (/^(https?:\/\/|www\.)/.test(low)) return P("url");
      if (low.startsWith("wifi:")) { const s = t.match(/S:([^;]*)/), e = t.match(/T:([^;]*)/); return P("wifi", { ssid: s ? s[1] : null, encryption: e ? e[1] : null }); }
      if (low.startsWith("tel:")) return P("tel", { number: t.slice(4) });
      if (low.startsWith("sms:") || low.startsWith("smsto:")) return P("sms");
      if (low.startsWith("mailto:")) return P("email");
      if (low.startsWith("begin:vcard")) return P("vcard");
      if (low.startsWith("geo:")) return P("geo");
      if (["bitcoin:", "ethereum:", "usdt:", "tron:"].some((p) => low.startsWith(p)) || /^000201/.test(t)) return P("payment");
      if (/^[a-z0-9\-]+(\.[a-z0-9\-]+)+(\/\S*)?$/.test(low)) return P("url");
      return P("text");
    }
    function analyzeQrPayload(payload, opts = {}) {
      const q = classifyQr(payload);
      const res = analyzeText(q.raw, { ...opts, source: "qr", ocr: { qr: [{ kind: q.kind, format: "client", details: q.details }] } });
      res.qr_payload = { kind: q.kind, format: "client", details: q.details, count: 1 };
      return res;
    }

    return { analyzeText, analyzeSingleUrl, analyzeQrPayload, classifyQr, analyzeUrl: (u) => analyzeUrl(u, OFFICIAL, MALICIOUS),
      normalize, identify, mask, mlScore, extractUrls, registrable, contactsFor, version: E.version, modelVersion: M.meta.version };
  }

  const api = { create };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.QorganEngine = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
