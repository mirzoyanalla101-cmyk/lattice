// Lattice workbench, bundled from apps/web/src + packages/shared/src (unminified). React and the router come from npm at build time.

// ../lattice/apps/web/src/main.jsx
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

// ../lattice/apps/web/src/App.jsx
import { useEffect as useEffect13 } from "react";
import { BrowserRouter, Routes, Route, Navigate, useNavigate as useNavigate2 } from "react-router-dom";

// ../lattice/apps/web/src/pages/TablePage.jsx
import { useCallback as useCallback2, useEffect as useEffect10, useMemo as useMemo3, useState as useState15, useSyncExternalStore as useSyncExternalStore5 } from "react";
import { useParams, useSearchParams, Link } from "react-router-dom";

// ../lattice/packages/shared/src/grid/selection.js
var cell = (r, c) => ({ r, c });
function collapse(r, c) {
  const p = cell(r, c);
  return { active: p, anchor: p, focus: p, extra: [], kind: "cells" };
}
var norm = (a, b) => ({
  r0: Math.min(a.r, b.r),
  c0: Math.min(a.c, b.c),
  r1: Math.max(a.r, b.r),
  c1: Math.max(a.c, b.c)
});
function extendTo(sel, r, c) {
  return { ...sel, focus: cell(r, c) };
}
function addRange(sel, r, c, dims) {
  return { ...collapse(r, c), extra: [...sel.extra, ...currentRanges(sel, dims)] };
}
function selectRows(sel, r, extend2, dims) {
  const anchorRow = extend2 ? sel.anchor.r : r;
  return {
    active: extend2 ? sel.active : cell(r, 0),
    anchor: cell(anchorRow, 0),
    focus: cell(r, dims.cols - 1),
    extra: [],
    kind: "rows"
  };
}
function selectCols(sel, c, extend2, dims) {
  const anchorCol = extend2 ? sel.anchor.c : c;
  return {
    active: extend2 ? sel.active : cell(0, c),
    anchor: cell(0, anchorCol),
    focus: cell(dims.rows - 1, c),
    extra: [],
    kind: "cols"
  };
}
function selectAll(dims) {
  return { active: cell(0, 0), anchor: cell(0, 0), focus: cell(dims.rows - 1, dims.cols - 1), extra: [], kind: "all" };
}
function currentRanges(sel, dims) {
  const r = norm(sel.anchor, sel.focus);
  if (sel.kind === "rows" || sel.kind === "all") {
    r.c0 = 0;
    r.c1 = dims.cols - 1;
  }
  if (sel.kind === "cols" || sel.kind === "all") {
    r.r0 = 0;
    r.r1 = dims.rows - 1;
  }
  return [r];
}
function ranges(sel, dims) {
  return [...sel.extra, ...currentRanges(sel, dims)];
}
var primary = (sel, dims) => currentRanges(sel, dims)[0];
var isSingle = (sel) => !sel.extra.length && sel.kind === "cells" && sel.anchor.r === sel.focus.r && sel.anchor.c === sel.focus.c;
function cellCount(sel, dims) {
  return ranges(sel, dims).reduce((n, g) => n + (g.r1 - g.r0 + 1) * (g.c1 - g.c0 + 1), 0);
}
var clampCell = (p, dims) => cell(
  Math.max(0, Math.min(dims.rows - 1, p.r)),
  Math.max(0, Math.min(dims.cols - 1, p.c))
);
function move(sel, dr, dc, dims) {
  const p = clampCell(cell(sel.active.r + dr, sel.active.c + dc), dims);
  return collapse(p.r, p.c);
}
function extend(sel, dr, dc, dims) {
  const base = sel.kind === "cells" ? sel : { ...sel, kind: "cells" };
  return { ...base, focus: clampCell(cell(sel.focus.r + dr, sel.focus.c + dc), dims), extra: [] };
}
function cycleActive(sel, forward, byRow, dims) {
  const rs = ranges(sel, dims);
  let gi = rs.findIndex((g2) => sel.active.r >= g2.r0 && sel.active.r <= g2.r1 && sel.active.c >= g2.c0 && sel.active.c <= g2.c1);
  if (gi < 0) gi = rs.length - 1;
  let { r, c } = sel.active;
  const g = rs[gi];
  const step = forward ? 1 : -1;
  if (byRow) {
    c += step;
    if (c > g.c1) {
      c = g.c0;
      r++;
    } else if (c < g.c0) {
      c = g.c1;
      r--;
    }
  } else {
    r += step;
    if (r > g.r1) {
      r = g.r0;
      c++;
    } else if (r < g.r0) {
      r = g.r1;
      c--;
    }
  }
  if (r > g.r1 || c > g.c1 || r < g.r0 || c < g.c0) {
    const ng = rs[(gi + step + rs.length) % rs.length];
    ({ r, c } = forward ? { r: ng.r0, c: ng.c0 } : { r: ng.r1, c: ng.c1 });
  }
  return { ...sel, active: cell(r, c) };
}
function jumpTarget(from, dr, dc, dims, isBlank2) {
  const inside = (r2, c2) => r2 >= 0 && c2 >= 0 && r2 < dims.rows && c2 < dims.cols;
  let { r, c } = from;
  const nextBlank = inside(r + dr, c + dc) ? isBlank2(r + dr, c + dc) : true;
  if (!isBlank2(r, c) && !nextBlank) {
    while (inside(r + dr, c + dc) && !isBlank2(r + dr, c + dc)) {
      r += dr;
      c += dc;
    }
    return cell(r, c);
  }
  r += dr;
  c += dc;
  while (inside(r, c) && isBlank2(r, c)) {
    r += dr;
    c += dc;
  }
  return inside(r, c) ? cell(r, c) : clampCell(cell(r, c), dims);
}

// ../lattice/apps/web/src/grid/Grid.jsx
import { useCallback, useEffect as useEffect2, useLayoutEffect, useMemo, useRef as useRef2, useState as useState2, useSyncExternalStore } from "react";

// ../lattice/apps/web/src/grid/Rows.jsx
import { memo } from "react";

// ../lattice/packages/shared/src/formula/limits.js
var LIMITS = Object.freeze({
  maxSourceLength: 4e3,
  // characters in a formula
  maxTokens: 1500,
  maxDepth: 48,
  // AST nesting
  maxNodes: 1500,
  // AST size
  maxSteps: 2e4,
  // evaluation steps per cell
  maxTextLength: 32768,
  // characters produced by a text result
  maxArrayLength: 1e4
  // linked values seen by one aggregate
});
var LimitError = class extends Error {
  /** @param {string} message @param {number} [pos] */
  constructor(message, pos = 0) {
    super(message);
    this.pos = pos;
    this.name = "LimitError";
  }
};

// ../lattice/packages/shared/src/formula/tokenizer.js
var SyntaxErr = class extends Error {
  /** @param {string} message @param {number} pos */
  constructor(message, pos) {
    super(message);
    this.pos = pos;
    this.name = "SyntaxErr";
  }
};
var OPS2 = ["<=", ">=", "<>"];
var OPS1 = ["+", "-", "*", "/", "^", "&", "=", "<", ">", "%"];
var isDigit = (c) => c >= "0" && c <= "9";
var isIdStart = (c) => /[A-Za-z_]/.test(c);
var isIdPart = (c) => /[A-Za-z0-9_]/.test(c);
function tokenize(src) {
  if (typeof src !== "string") throw new SyntaxErr("Formula must be text", 0);
  if (src.length > LIMITS.maxSourceLength) {
    throw new LimitError(`Formula is longer than ${LIMITS.maxSourceLength} characters`, LIMITS.maxSourceLength);
  }
  const out = [];
  let i = 0;
  const push = (type, value, pos) => {
    if (out.length >= LIMITS.maxTokens) throw new LimitError("Formula has too many parts", pos);
    out.push({ type, value, pos, end: i });
  };
  while (i < src.length) {
    const c = src[i];
    const start = i;
    if (c === " " || c === "	" || c === "\n" || c === "\r") {
      i++;
      continue;
    }
    if (isDigit(c) || c === "." && isDigit(src[i + 1] || "")) {
      i = readNumber(src, i);
      push("num", Number(src.slice(start, i)), start);
      continue;
    }
    if (c === '"') {
      const [val, next] = readString(src, i);
      i = next;
      push("str", val, start);
      continue;
    }
    if (c === "{") {
      const close = src.indexOf("}", i + 1);
      if (close < 0) throw new SyntaxErr("Column reference is missing its closing }", i);
      const inner = src.slice(i + 1, close).trim();
      if (!inner) throw new SyntaxErr("Empty column reference {}", i);
      i = close + 1;
      push("ref", inner, start);
      continue;
    }
    if (isIdStart(c)) {
      while (i < src.length && isIdPart(src[i])) i++;
      push("ident", src.slice(start, i), start);
      continue;
    }
    const two = src.slice(i, i + 2);
    if (OPS2.includes(two)) {
      i += 2;
      push("op", two, start);
      continue;
    }
    if (OPS1.includes(c)) {
      i++;
      push("op", c, start);
      continue;
    }
    if (c === "(") {
      i++;
      push("lparen", c, start);
      continue;
    }
    if (c === ")") {
      i++;
      push("rparen", c, start);
      continue;
    }
    if (c === "," || c === ";") {
      i++;
      push("comma", ",", start);
      continue;
    }
    if (c === ".") {
      i++;
      push("dot", ".", start);
      continue;
    }
    throw new SyntaxErr(`Unexpected character "${c}"`, i);
  }
  out.push({ type: "eof", value: null, pos: src.length, end: src.length });
  return out;
}
function readNumber(src, i) {
  const start = i;
  while (isDigit(src[i] || "")) i++;
  if (src[i] === ".") {
    i++;
    while (isDigit(src[i] || "")) i++;
  }
  if (src[i] === "e" || src[i] === "E") {
    let j = i + 1;
    if (src[j] === "+" || src[j] === "-") j++;
    if (!isDigit(src[j] || "")) throw new SyntaxErr("Number has an incomplete exponent", i);
    while (isDigit(src[j] || "")) j++;
    i = j;
  }
  if (src[i] === "." || isIdStart(src[i] || "")) {
    throw new SyntaxErr(`Malformed number "${src.slice(start, i + 1)}"`, start);
  }
  return i;
}
var ESCAPES = { '"': '"', "\\": "\\", n: "\n", t: "	" };
function readString(src, i) {
  let out = "";
  const start = i;
  i++;
  while (i < src.length) {
    const c = src[i];
    if (c === "\\") {
      const e = ESCAPES[src[i + 1]];
      if (e === void 0) throw new SyntaxErr(`Unknown escape "\\${src[i + 1] || ""}" in text`, i);
      out += e;
      i += 2;
      continue;
    }
    if (c === '"') {
      if (src[i + 1] === '"') {
        out += '"';
        i += 2;
        continue;
      }
      return [out, i + 1];
    }
    out += c;
    i++;
  }
  throw new SyntaxErr("Text is missing its closing quote", start);
}

// ../lattice/packages/shared/src/formula/parser.js
var INFIX = {
  "=": [1, "L"],
  "<>": [1, "L"],
  "<": [1, "L"],
  ">": [1, "L"],
  "<=": [1, "L"],
  ">=": [1, "L"],
  "&": [2, "L"],
  "+": [3, "L"],
  "-": [3, "L"],
  "*": [4, "L"],
  "/": [4, "L"],
  "^": [6, "R"]
};
var UNARY_BP = 5;
var POSTFIX_BP = 7;
function parse(src) {
  const toks = tokenize(src);
  let p = 0;
  let nodes = 0;
  const peek = () => toks[p];
  const next = () => toks[p++];
  const node = (n, depth, pos) => {
    if (++nodes > LIMITS.maxNodes) throw new LimitError("Formula is too large", pos);
    if (depth > LIMITS.maxDepth) throw new LimitError("Formula is nested too deeply", pos);
    n.pos = pos;
    return n;
  };
  const expect = (type, what) => {
    const t = next();
    if (t.type !== type) throw new SyntaxErr(`Expected ${what} but found ${describe(t)}`, t.pos);
    return t;
  };
  function expr(minBp, depth) {
    let left = prefix2(depth);
    for (; ; ) {
      const t = peek();
      if (t.type === "op" && t.value === "%" && POSTFIX_BP >= minBp) {
        next();
        left = node({ k: "pct", a: left }, depth, t.pos);
        continue;
      }
      if (t.type !== "op" || !INFIX[t.value]) break;
      const [bp, assoc] = INFIX[t.value];
      if (bp < minBp) break;
      next();
      const right = expr(assoc === "L" ? bp + 1 : bp, depth + 1);
      left = node({ k: "bin", op: t.value, a: left, b: right }, depth, t.pos);
    }
    return left;
  }
  function prefix2(depth) {
    const t = next();
    switch (t.type) {
      case "num":
        return node({ k: "num", v: t.value }, depth, t.pos);
      case "str":
        return node({ k: "str", v: t.value }, depth, t.pos);
      case "op":
        if (t.value === "-" || t.value === "+") {
          const a = expr(UNARY_BP, depth + 1);
          return node({ k: "un", op: t.value, a }, depth, t.pos);
        }
        throw new SyntaxErr(`Operator "${t.value}" needs a value before it`, t.pos);
      case "lparen": {
        const inner = expr(0, depth + 1);
        expect("rparen", "a closing )");
        return inner;
      }
      case "ref":
        return maybeLink(refNode(t, depth), depth);
      case "ident": {
        const up = t.value.toUpperCase();
        if (peek().type === "lparen") return call2(t, up, depth);
        if (up === "TRUE" || up === "FALSE") return node({ k: "bool", v: up === "TRUE" }, depth, t.pos);
        return maybeLink(node({ k: "ref", name: t.value }, depth, t.pos), depth);
      }
      case "eof":
        throw new SyntaxErr("Formula ends where a value was expected", t.pos);
      default:
        throw new SyntaxErr(`Unexpected ${describe(t)}`, t.pos);
    }
  }
  function refNode(t, depth) {
    return t.value.startsWith("#") ? node({ k: "ref", id: t.value.slice(1) }, depth, t.pos) : node({ k: "ref", name: t.value }, depth, t.pos);
  }
  function maybeLink(ref2, depth) {
    if (peek().type !== "dot") return ref2;
    const dot = next();
    const t = next();
    let target;
    if (t.type === "ref") target = refNode(t, depth);
    else if (t.type === "ident") target = node({ k: "ref", name: t.value }, depth, t.pos);
    else throw new SyntaxErr('Expected a column of the linked table after "."', dot.pos);
    return node({ k: "link", link: ref2, target }, depth, dot.pos);
  }
  function call2(t, name, depth) {
    next();
    const args = [];
    if (peek().type !== "rparen") {
      for (; ; ) {
        args.push(expr(0, depth + 1));
        if (peek().type === "comma") {
          next();
          continue;
        }
        break;
      }
    }
    expect("rparen", `")" to close ${name}(`);
    return node({ k: "call", name, args }, depth, t.pos);
  }
  const ast = expr(0, 0);
  const end = peek();
  if (end.type !== "eof") {
    if (end.type === "rparen") throw new SyntaxErr("There is a ) without a matching (", end.pos);
    throw new SyntaxErr(`Unexpected ${describe(end)} - is an operator missing?`, end.pos);
  }
  return ast;
}
function describe(t) {
  switch (t.type) {
    case "eof":
      return "the end of the formula";
    case "num":
      return `number ${t.value}`;
    case "str":
      return "text";
    case "ref":
      return `column {${t.value}}`;
    case "ident":
      return `"${t.value}"`;
    default:
      return `"${t.value}"`;
  }
}
function collectRefs(ast, out = { cols: /* @__PURE__ */ new Set(), names: /* @__PURE__ */ new Set(), links: [] }) {
  if (!ast) return out;
  switch (ast.k) {
    case "ref":
      if (ast.id) out.cols.add(ast.id);
      else out.names.add(ast.name || "");
      break;
    case "link":
      out.links.push({ link: ast.link.id || ast.link.name || "", target: ast.target.id || ast.target.name || "" });
      break;
    case "un":
    case "pct":
      collectRefs(ast.a, out);
      break;
    case "bin":
      collectRefs(ast.a, out);
      collectRefs(ast.b, out);
      break;
    case "call":
      ast.args.forEach((a) => collectRefs(a, out));
      break;
    default:
      break;
  }
  return out;
}

// ../lattice/packages/shared/src/formula/values.js
var LDate = class _LDate {
  /** @param {number} days */
  constructor(days2) {
    this.days = days2;
  }
  // whole days since 1970-01-01 (UTC)
  toISO() {
    return new Date(this.days * 864e5).toISOString().slice(0, 10);
  }
  /** @param {string} s @returns {LDate|null} */
  static fromISO(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return null;
    const ms = Date.UTC(+m[1], +m[2] - 1, +m[3]);
    const d = new Date(ms);
    if (d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return null;
    return new _LDate(Math.round(ms / 864e5));
  }
  /** @param {number} y @param {number} m @param {number} d */
  static fromParts(y, m, d) {
    return new _LDate(Math.round(Date.UTC(y, m - 1, d) / 864e5));
  }
  parts() {
    const d = new Date(this.days * 864e5);
    return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() };
  }
};
var ERR = {
  VALUE: "#VALUE!",
  DIV0: "#DIV/0!",
  REF: "#REF!",
  NAME: "#NAME?",
  NUM: "#NUM!",
  NA: "#N/A",
  CYCLE: "#CYCLE!",
  ERROR: "#ERROR!"
};
var FormulaError = class {
  /** @param {string} code one of ERR @param {string} message */
  constructor(code, message) {
    this.code = code;
    this.message = message;
  }
  toString() {
    return this.code;
  }
};
var isError = (v) => v instanceof FormulaError;
var isBlank = (v) => v === null || v === void 0;
function encodeValue(v) {
  if (v instanceof LDate) return { d: v.toISO() };
  if (v instanceof FormulaError) return { e: v.code, m: v.message };
  if (Array.isArray(v)) return null;
  if (typeof v === "number" && !Number.isFinite(v)) return { e: ERR.NUM, m: "Result is not a finite number" };
  return v === void 0 ? null : v;
}
function decodeValue(j) {
  if (j && typeof j === "object") {
    if ("d" in j) return LDate.fromISO(j.d);
    if ("e" in j) return new FormulaError(j.e, j.m || "");
  }
  return j === void 0 ? null : j;
}

// ../lattice/packages/shared/src/formula/coerce.js
var NUMERIC_TEXT = /^\s*[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?\s*$/;
function toNumber(v, where = "value") {
  if (v === null || v === void 0) return 0;
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (v instanceof LDate) return v.days;
  if (isError(v)) return v;
  if (typeof v === "string") {
    if (v === "") return 0;
    if (NUMERIC_TEXT.test(v)) return Number(v);
    return new FormulaError(ERR.VALUE, `${where}: "${clip(v)}" is text, not a number`);
  }
  return new FormulaError(ERR.VALUE, `${where}: a list of values cannot be used as one number - wrap it in SUM, MIN, MAX\u2026`);
}
function toText(v) {
  if (v === null || v === void 0) return "";
  if (typeof v === "string") return v;
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  if (typeof v === "number") return formatNumber(v);
  if (v instanceof LDate) return v.toISO();
  if (isError(v)) return v;
  return new FormulaError(ERR.VALUE, "A list of values cannot be used as text - wrap it in CONCAT");
}
function toBool(v, where = "condition") {
  if (v === null || v === void 0) return false;
  if (typeof v === "boolean") return v;
  if (typeof v === "number") return v !== 0;
  if (isError(v)) return v;
  if (typeof v === "string") {
    const u = v.trim().toUpperCase();
    if (u === "TRUE") return true;
    if (u === "FALSE" || u === "") return false;
  }
  return new FormulaError(ERR.VALUE, `${where}: expected TRUE or FALSE`);
}
function toDate(v, where = "date") {
  if (v instanceof LDate) return v;
  if (isError(v)) return v;
  if (typeof v === "string") {
    const d = LDate.fromISO(v.trim());
    if (d) return d;
  }
  if (typeof v === "number" && Number.isInteger(v)) return new LDate(v);
  return new FormulaError(ERR.VALUE, `${where}: expected a date`);
}
function formatNumber(n) {
  if (Number.isInteger(n)) return String(n);
  const r = Number(n.toPrecision(15));
  return String(r);
}
function clip(s, n = 24) {
  return s.length > n ? `${s.slice(0, n)}\u2026` : s;
}

// ../lattice/packages/shared/src/formula/functions/math.js
var num = (n) => Number.isFinite(n) ? n : new FormulaError(ERR.NUM, "Result is too large");
function roundHalfAway(n, digits) {
  const d = Math.trunc(digits);
  const sign = n < 0 ? -1 : 1;
  const shifted = Number(`${Math.abs(n)}e${d}`);
  const r = Number(`${Math.round(shifted)}e${-d}`);
  return sign * r;
}
function roundDir(n, digits, dir) {
  const d = Math.trunc(digits);
  const sign = n < 0 ? -1 : 1;
  const shifted = Number(`${Math.abs(n)}e${d}`);
  const fixed = Number(shifted.toPrecision(15));
  const r = dir === "up" ? Math.ceil(fixed) : Math.floor(fixed);
  return sign * Number(`${r}e${-d}`);
}
var math = {
  ROUND: {
    sig: "ROUND(number, [digits])",
    desc: "Rounds to a number of decimal places (half away from zero).",
    min: 1,
    max: 2,
    types: ["n", "n"],
    fn: ([n, d = 0]) => roundHalfAway(n, d)
  },
  ROUNDUP: {
    sig: "ROUNDUP(number, [digits])",
    desc: "Rounds away from zero.",
    min: 1,
    max: 2,
    types: ["n", "n"],
    fn: ([n, d = 0]) => roundDir(n, d, "up")
  },
  ROUNDDOWN: {
    sig: "ROUNDDOWN(number, [digits])",
    desc: "Rounds towards zero.",
    min: 1,
    max: 2,
    types: ["n", "n"],
    fn: ([n, d = 0]) => roundDir(n, d, "down")
  },
  ABS: { sig: "ABS(number)", desc: "The number without its sign.", min: 1, max: 1, types: ["n"], fn: ([n]) => Math.abs(n) },
  MOD: {
    sig: "MOD(number, divisor)",
    desc: "Remainder after division, with the sign of the divisor.",
    min: 2,
    max: 2,
    types: ["n", "n"],
    fn: ([n, d]) => d === 0 ? new FormulaError(ERR.DIV0, "MOD: the divisor is 0") : n - d * Math.floor(n / d)
  },
  POWER: {
    sig: "POWER(base, exponent)",
    desc: "base raised to exponent; same as base ^ exponent.",
    min: 2,
    max: 2,
    types: ["n", "n"],
    fn: ([a, b]) => pow(a, b)
  },
  SQRT: {
    sig: "SQRT(number)",
    desc: "Square root.",
    min: 1,
    max: 1,
    types: ["n"],
    fn: ([n]) => n < 0 ? new FormulaError(ERR.NUM, "SQRT: cannot take the square root of a negative number") : Math.sqrt(n)
  },
  CEILING: {
    sig: "CEILING(number, [step])",
    desc: "Rounds up to the next multiple of step.",
    min: 1,
    max: 2,
    types: ["n", "n"],
    fn: ([n, s = 1]) => s === 0 ? 0 : roundHalfAway(Math.ceil(n / s - 1e-12) * s, 12)
  },
  FLOOR: {
    sig: "FLOOR(number, [step])",
    desc: "Rounds down to the previous multiple of step.",
    min: 1,
    max: 2,
    types: ["n", "n"],
    fn: ([n, s = 1]) => s === 0 ? 0 : roundHalfAway(Math.floor(n / s + 1e-12) * s, 12)
  }
};
function pow(a, b) {
  if (a === 0 && b < 0) return new FormulaError(ERR.DIV0, "Cannot raise 0 to a negative power");
  const r = a ** b;
  if (Number.isNaN(r)) return new FormulaError(ERR.NUM, "Power of a negative number to a fractional exponent");
  return num(r);
}

// ../lattice/packages/shared/src/formula/functions/text.js
var capped = (s) => s.length > LIMITS.maxTextLength ? new FormulaError(ERR.VALUE, `Text result is longer than ${LIMITS.maxTextLength} characters`) : s;
var nonNeg = (n, fname) => n < 0 ? new FormulaError(ERR.VALUE, `${fname}: the count cannot be negative`) : null;
var text = {
  CONCAT: {
    sig: "CONCAT(text, \u2026)",
    desc: "Joins pieces of text, including every value of a linked list.",
    min: 1,
    max: 255,
    types: ["t*"],
    fn: (args) => capped(args.join(""))
  },
  LEN: { sig: "LEN(text)", desc: "Number of characters.", min: 1, max: 1, types: ["t"], fn: ([s]) => [...s].length },
  UPPER: { sig: "UPPER(text)", desc: "Converts to capitals.", min: 1, max: 1, types: ["t"], fn: ([s]) => s.toUpperCase() },
  LOWER: { sig: "LOWER(text)", desc: "Converts to lower case.", min: 1, max: 1, types: ["t"], fn: ([s]) => s.toLowerCase() },
  TRIM: {
    sig: "TRIM(text)",
    desc: "Removes spaces at both ends and collapses repeated spaces.",
    min: 1,
    max: 1,
    types: ["t"],
    fn: ([s]) => s.trim().replace(/\s+/g, " ")
  },
  LEFT: {
    sig: "LEFT(text, [count])",
    desc: "The first characters.",
    min: 1,
    max: 2,
    types: ["t", "n"],
    fn: ([s, n = 1]) => nonNeg(n, "LEFT") || [...s].slice(0, Math.trunc(n)).join("")
  },
  RIGHT: {
    sig: "RIGHT(text, [count])",
    desc: "The last characters.",
    min: 1,
    max: 2,
    types: ["t", "n"],
    fn: ([s, n = 1]) => {
      const e = nonNeg(n, "RIGHT");
      if (e) return e;
      const k = Math.trunc(n);
      const a = [...s];
      return k === 0 ? "" : a.slice(-k).join("");
    }
  },
  MID: {
    sig: "MID(text, start, count)",
    desc: "Characters from position start (1-based).",
    min: 3,
    max: 3,
    types: ["t", "n", "n"],
    fn: ([s, st, n]) => st < 1 ? new FormulaError(ERR.VALUE, "MID: start must be 1 or more") : nonNeg(n, "MID") || [...s].slice(st - 1, st - 1 + Math.trunc(n)).join("")
  },
  FIND: {
    sig: "FIND(search, text)",
    desc: "Position of search inside text (1-based, case-sensitive), or #N/A.",
    min: 2,
    max: 2,
    types: ["t", "t"],
    fn: ([needle, hay]) => {
      const i = hay.indexOf(needle);
      return i < 0 ? new FormulaError(ERR.NA, `FIND: "${needle}" does not occur in the text`) : i + 1;
    }
  },
  CONTAINS: {
    sig: "CONTAINS(text, search)",
    desc: "TRUE if text contains search, ignoring case.",
    min: 2,
    max: 2,
    types: ["t", "t"],
    fn: ([hay, needle]) => hay.toLowerCase().includes(needle.toLowerCase())
  },
  FIXED: {
    sig: "FIXED(number, [decimals])",
    desc: "Number as text with a fixed number of decimals.",
    min: 1,
    max: 2,
    types: ["n", "n"],
    fn: ([n, d = 2]) => {
      const k = Math.max(0, Math.min(10, Math.trunc(d)));
      return roundHalfAway(n, k).toFixed(k);
    }
  }
};

// ../lattice/packages/shared/src/formula/functions/logic.js
var logic = {
  IF: {
    sig: "IF(condition, then, [else])",
    desc: "then when the condition is TRUE, otherwise else (blank if omitted).",
    min: 2,
    max: 3,
    lazy: true,
    fn: (args, ev) => {
      const c = toBool(ev(args[0]), "IF");
      if (isError(c)) return c;
      if (c) return ev(args[1]);
      return args[2] ? ev(args[2]) : null;
    }
  },
  IFERROR: {
    sig: "IFERROR(value, fallback)",
    desc: "value, or fallback if value is an error.",
    min: 2,
    max: 2,
    lazy: true,
    fn: (args, ev) => {
      const v = ev(args[0]);
      return isError(v) ? ev(args[1]) : v;
    }
  },
  ISERROR: {
    sig: "ISERROR(value)",
    desc: "TRUE if value is an error.",
    min: 1,
    max: 1,
    lazy: true,
    fn: (args, ev) => isError(ev(args[0]))
  },
  ISBLANK: {
    sig: "ISBLANK(value)",
    desc: "TRUE if value is empty.",
    min: 1,
    max: 1,
    lazy: true,
    fn: (args, ev) => {
      const v = ev(args[0]);
      return isBlank(v) || v === "";
    }
  },
  AND: {
    sig: "AND(condition, \u2026)",
    desc: "TRUE if every condition is TRUE.",
    min: 1,
    max: 255,
    lazy: true,
    fn: (args, ev) => {
      for (const a of args) {
        const b = toBool(ev(a), "AND");
        if (isError(b)) return b;
        if (!b) return false;
      }
      return true;
    }
  },
  OR: {
    sig: "OR(condition, \u2026)",
    desc: "TRUE if any condition is TRUE.",
    min: 1,
    max: 255,
    lazy: true,
    fn: (args, ev) => {
      for (const a of args) {
        const b = toBool(ev(a), "OR");
        if (isError(b)) return b;
        if (b) return true;
      }
      return false;
    }
  },
  NOT: { sig: "NOT(condition)", desc: "Reverses TRUE and FALSE.", min: 1, max: 1, types: ["b"], fn: ([b]) => !b }
};

// ../lattice/packages/shared/src/formula/functions/date.js
function addMonths(d, n) {
  const { y, m, d: day } = d.parts();
  const total = y * 12 + (m - 1) + Math.trunc(n);
  const ny = Math.floor(total / 12);
  const nm = total - ny * 12 + 1;
  const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  return LDate.fromParts(ny, nm, Math.min(day, last));
}
var date = {
  TODAY: {
    sig: "TODAY()",
    desc: "Today's date in the workspace time zone.",
    min: 0,
    max: 0,
    fn: (_a, ctx) => ctx.today
  },
  DATE: {
    sig: "DATE(year, month, day)",
    desc: "Builds a date. Out-of-range months and days roll over.",
    min: 3,
    max: 3,
    types: ["n", "n", "n"],
    fn: ([y, m, d]) => {
      if (y < 1900 || y > 9999) return new FormulaError(ERR.NUM, "DATE: year must be between 1900 and 9999");
      return new LDate(Math.round(Date.UTC(Math.trunc(y), Math.trunc(m) - 1, Math.trunc(d)) / 864e5));
    }
  },
  YEAR: { sig: "YEAR(date)", desc: "The year of a date.", min: 1, max: 1, types: ["d"], fn: ([d]) => d.parts().y },
  MONTH: { sig: "MONTH(date)", desc: "The month of a date, 1-12.", min: 1, max: 1, types: ["d"], fn: ([d]) => d.parts().m },
  DAY: { sig: "DAY(date)", desc: "The day of the month, 1-31.", min: 1, max: 1, types: ["d"], fn: ([d]) => d.parts().d },
  WEEKDAY: {
    sig: "WEEKDAY(date)",
    desc: "Day of the week, 1 = Monday \u2026 7 = Sunday.",
    min: 1,
    max: 1,
    types: ["d"],
    fn: ([d]) => ((d.days + 3) % 7 + 7) % 7 + 1
  },
  DAYS: {
    sig: "DAYS(end, start)",
    desc: "Number of days from start to end.",
    min: 2,
    max: 2,
    types: ["d", "d"],
    fn: ([e, s]) => e.days - s.days
  },
  EDATE: {
    sig: "EDATE(date, months)",
    desc: "The same day a number of months later (clamped to month end).",
    min: 2,
    max: 2,
    types: ["d", "n"],
    fn: ([d, n]) => addMonths(d, n)
  },
  WORKDAYS: {
    sig: "WORKDAYS(start, end)",
    desc: "Weekdays (Mon-Fri) from start to end, inclusive.",
    min: 2,
    max: 2,
    types: ["d", "d"],
    fn: ([s, e]) => {
      const [a, b] = s.days <= e.days ? [s.days, e.days] : [e.days, s.days];
      if (b - a > 366 * 200) return new FormulaError(ERR.NUM, "WORKDAYS: range is too long");
      let n = 0;
      for (let x = a; x <= b; x++) {
        const wd = ((x + 3) % 7 + 7) % 7;
        if (wd < 5) n++;
      }
      return s.days <= e.days ? n : -n;
    }
  }
};

// ../lattice/packages/shared/src/formula/functions/aggregate.js
function numbers(args, fname) {
  const out = [];
  for (const a of args) {
    const list = Array.isArray(a) ? a : [a];
    const fromList = Array.isArray(a);
    for (const v of list) {
      if (fromList && (isBlank(v) || v === "")) continue;
      if (fromList && typeof v === "string") continue;
      const n = toNumber(v, fname);
      if (n instanceof FormulaError) return n;
      out.push(n);
    }
  }
  return out;
}
var agg = (fname, reduce, sig, desc, emptyValue) => ({
  sig,
  desc,
  min: 1,
  max: 255,
  raw: true,
  fn: (args) => {
    const ns = numbers(args, fname);
    if (ns instanceof FormulaError) return ns;
    if (ns.length === 0) return typeof emptyValue === "function" ? emptyValue() : emptyValue;
    return reduce(ns);
  }
});
function sum(ns) {
  let s = 0;
  let c = 0;
  for (const n of ns) {
    const y = n - c;
    const t = s + y;
    c = t - s - y;
    s = t;
  }
  return s;
}
var aggregate = {
  SUM: agg("SUM", sum, "SUM(value, \u2026)", "Adds numbers, including every value of a linked list.", 0),
  AVERAGE: agg(
    "AVERAGE",
    (ns) => sum(ns) / ns.length,
    "AVERAGE(value, \u2026)",
    "Arithmetic mean.",
    () => new FormulaError(ERR.DIV0, "AVERAGE: there are no numbers to average")
  ),
  MIN: agg("MIN", (ns) => Math.min(...ns), "MIN(value, \u2026)", "Smallest number.", 0),
  MAX: agg("MAX", (ns) => Math.max(...ns), "MAX(value, \u2026)", "Largest number.", 0),
  COUNT: {
    sig: "COUNT(value, \u2026)",
    desc: "How many values are not blank (counts linked records).",
    min: 1,
    max: 255,
    raw: true,
    fn: (args) => {
      let n = 0;
      for (const a of args) for (const v of Array.isArray(a) ? a : [a]) if (!isBlank(v) && v !== "") n++;
      return n;
    }
  }
};

// ../lattice/packages/shared/src/formula/functions/index.js
var FUNCTIONS = Object.freeze({ ...math, ...text, ...logic, ...date, ...aggregate });
var FUNCTION_GROUPS = {
  Arithmetic: Object.keys(math),
  Text: Object.keys(text),
  Logic: Object.keys(logic),
  Dates: Object.keys(date),
  Aggregates: Object.keys(aggregate)
};

// ../lattice/packages/shared/src/formula/compare.js
var rank = (v) => typeof v === "number" || v instanceof LDate ? 0 : typeof v === "string" ? 1 : 2;
function normalise(a, b) {
  if (isBlank(a) && isBlank(b)) return [0, 0];
  if (isBlank(a)) return [blankLike(b), b];
  if (isBlank(b)) return [a, blankLike(a)];
  return [a, b];
}
function blankLike(v) {
  if (typeof v === "string") return "";
  if (typeof v === "boolean") return false;
  if (v instanceof LDate) return new LDate(0);
  return 0;
}
function cmp(a0, b0) {
  const [a, b] = normalise(a0, b0);
  const ra = rank(a);
  const rb = rank(b);
  if (ra !== rb) return ra - rb;
  if (ra === 0) {
    const x = a instanceof LDate ? a.days : a;
    const y = b instanceof LDate ? b.days : b;
    return x < y ? -1 : x > y ? 1 : 0;
  }
  if (ra === 1) {
    const x = a.toLowerCase();
    const y = b.toLowerCase();
    return x < y ? -1 : x > y ? 1 : 0;
  }
  return a === b ? 0 : a ? 1 : -1;
}
function compare(op, a, b) {
  const c = cmp(a, b);
  switch (op) {
    case "=":
      return c === 0;
    case "<>":
      return c !== 0;
    case "<":
      return c < 0;
    case ">":
      return c > 0;
    case "<=":
      return c <= 0;
    default:
      return c >= 0;
  }
}

// ../lattice/packages/shared/src/formula/evaluator.js
function evaluate(ast, ctx) {
  let steps = 0;
  const ev = (n) => {
    if (++steps > LIMITS.maxSteps) throw new StepLimit();
    return evalNode(n, ctx, ev);
  };
  try {
    const v = ev(ast);
    if (Array.isArray(v)) {
      return new FormulaError(ERR.VALUE, "The formula returns a list - wrap it in SUM, COUNT, CONCAT\u2026");
    }
    if (typeof v === "number" && !Number.isFinite(v)) return new FormulaError(ERR.NUM, "Result is not a finite number");
    return v === void 0 ? null : v;
  } catch (e) {
    if (e instanceof StepLimit) return new FormulaError(ERR.ERROR, "The formula took too many steps to evaluate");
    throw e;
  }
}
var StepLimit = class extends Error {
};
function evalNode(n, ctx, ev) {
  switch (n.k) {
    case "num":
    case "str":
    case "bool":
      return n.v;
    case "ref": {
      if (!n.id) return new FormulaError(ERR.NAME, `There is no column called "${n.name}"`);
      return ctx.get(n.id);
    }
    case "link": {
      if (!n.link.id || !n.target.id) return new FormulaError(ERR.NAME, "Unknown linked column");
      const list = ctx.getLinked(n.link.id, n.target.id);
      if (isError(list)) return list;
      if (list.length > LIMITS.maxArrayLength) return new FormulaError(ERR.NUM, "Too many linked records to aggregate");
      return list;
    }
    case "un": {
      const a = toNumber(ev(n.a), `unary ${n.op}`);
      if (isError(a)) return a;
      return n.op === "-" ? -a : a;
    }
    case "pct": {
      const a = toNumber(ev(n.a), "%");
      return isError(a) ? a : a / 100;
    }
    case "bin":
      return binary(n.op, ev(n.a), ev(n.b));
    case "call":
      return call(n, ctx, ev);
    default:
      return new FormulaError(ERR.ERROR, "Unknown expression");
  }
}
function binary(op, a, b) {
  if (isError(a)) return a;
  if (isError(b)) return b;
  if (op === "&") {
    const x2 = toText(a);
    if (isError(x2)) return x2;
    const y2 = toText(b);
    if (isError(y2)) return y2;
    return x2 + y2;
  }
  if (["=", "<>", "<", ">", "<=", ">="].includes(op)) return compare(op, a, b);
  if (a instanceof LDate && (op === "+" || op === "-") && !(b instanceof LDate)) {
    const k = toNumber(b, op);
    if (isError(k)) return k;
    return new LDate(a.days + Math.trunc(op === "+" ? k : -k));
  }
  if (b instanceof LDate && op === "+" && !(a instanceof LDate)) {
    const k = toNumber(a, op);
    if (isError(k)) return k;
    return new LDate(b.days + Math.trunc(k));
  }
  const x = toNumber(a, `left side of ${op}`);
  if (isError(x)) return x;
  const y = toNumber(b, `right side of ${op}`);
  if (isError(y)) return y;
  switch (op) {
    case "+":
      return x + y;
    case "-":
      return x - y;
    case "*":
      return x * y;
    case "/":
      return y === 0 ? new FormulaError(ERR.DIV0, "Division by zero") : x / y;
    case "^":
      return pow(x, y);
    default:
      return new FormulaError(ERR.ERROR, `Unknown operator ${op}`);
  }
}
var COERCE = { n: toNumber, t: toText, b: toBool, d: toDate };
function call(n, ctx, ev) {
  const f = FUNCTIONS[n.name];
  if (!f) return new FormulaError(ERR.NAME, `There is no function called ${n.name}`);
  if (n.args.length < f.min || n.args.length > f.max) {
    return new FormulaError(ERR.VALUE, `${n.name} expects ${arity(f)} - see ${f.sig}`);
  }
  if (f.lazy) return f.fn(n.args, ev, ctx);
  const vals = n.args.map(ev);
  if (f.raw) return f.fn(vals, ctx);
  const types = f.types || [];
  const out = [];
  for (let i = 0; i < vals.length; i++) {
    const t = types[i] || types[types.length - 1];
    const spread = t && t.endsWith("*");
    const items = spread && Array.isArray(vals[i]) ? vals[i] : [vals[i]];
    for (const raw of items) {
      if (isError(raw)) return raw;
      if (Array.isArray(raw)) return new FormulaError(ERR.VALUE, `${n.name}: argument ${i + 1} is a list - aggregate it first`);
      const conv = t ? COERCE[t[0]](raw, n.name) : raw;
      if (isError(conv)) return conv;
      out.push(conv);
    }
  }
  return f.fn(out, ctx);
}
function arity(f) {
  if (f.min === f.max) return `${f.min} argument${f.min === 1 ? "" : "s"}`;
  if (f.max >= 255) return `at least ${f.min} argument${f.min === 1 ? "" : "s"}`;
  return `${f.min} to ${f.max} arguments`;
}

// ../lattice/packages/shared/src/formula/references.js
var SIMPLE = /^[A-Za-z_][A-Za-z0-9_]*$/;
var RESERVED = /* @__PURE__ */ new Set(["TRUE", "FALSE"]);
function byName(columns, name) {
  const n = name.trim().toLowerCase();
  return columns.find((c) => c.name.trim().toLowerCase() === n);
}
function linkedColumns(schema, table, linkCol) {
  const target = linkCol && linkCol.options && linkCol.options.linkTable;
  return target && schema.tables[target] ? schema.tables[target].columns : null;
}
function toStorage(src, schema, tableId) {
  const table = schema.tables[tableId];
  const toks = tokenize(src);
  const unknown = [];
  let out = "";
  let last = 0;
  let linkCtx = null;
  for (let i = 0; i < toks.length - 1; i++) {
    const t = toks[i];
    const isRef = t.type === "ref" || t.type === "ident" && toks[i + 1].type !== "lparen" && !RESERVED.has(t.value.toUpperCase());
    if (!isRef) {
      if (t.type !== "dot") linkCtx = null;
      continue;
    }
    const columns = linkCtx || table.columns;
    const already = t.type === "ref" && t.value.startsWith("#");
    const col = already ? columns.find((c) => c.id === t.value.slice(1)) : byName(columns, t.value);
    out += src.slice(last, t.pos);
    if (col) out += `{#${col.id}}`;
    else {
      unknown.push(t.value);
      out += src.slice(t.pos, t.end);
    }
    last = t.end;
    linkCtx = toks[i + 1].type === "dot" && !linkCtx ? linkedColumns(schema, table, col) : null;
  }
  out += src.slice(last);
  return { text: out, unknown };
}
function toDisplay(stored, schema, tableId) {
  const table = schema.tables[tableId];
  let toks;
  try {
    toks = tokenize(stored);
  } catch {
    return stored;
  }
  let out = "";
  let last = 0;
  let linkCtx = null;
  for (let i = 0; i < toks.length - 1; i++) {
    const t = toks[i];
    if (t.type !== "ref" || !t.value.startsWith("#")) {
      if (t.type !== "dot") linkCtx = null;
      continue;
    }
    const columns = linkCtx || table.columns;
    const col = columns.find((c) => c.id === t.value.slice(1));
    out += stored.slice(last, t.pos);
    out += col ? showName(col.name) : "{#deleted}";
    last = t.end;
    linkCtx = toks[i + 1].type === "dot" && !linkCtx ? linkedColumns(schema, table, col) : null;
  }
  return out + stored.slice(last);
}
function showName(name) {
  const bare = SIMPLE.test(name) && !RESERVED.has(name.toUpperCase()) && !FUNCTIONS[name.toUpperCase()];
  return bare ? name : `{${name}}`;
}

// ../lattice/packages/shared/src/formula/graph.js
var key = (t, c) => `${t}.${c}`;
function formulaDeps(schema, tableId, col) {
  const deps = /* @__PURE__ */ new Set();
  if (!col.formula) return deps;
  let refs;
  try {
    refs = collectRefs(parse(col.formula));
  } catch {
    return deps;
  }
  for (const id of refs.cols) deps.add(key(tableId, id));
  const cols = schema.tables[tableId].columns;
  for (const { link, target } of refs.links) {
    deps.add(key(tableId, link));
    const lc = cols.find((c) => c.id === link);
    const other = lc && lc.options && lc.options.linkTable;
    if (other) deps.add(key(other, target));
  }
  return deps;
}
function buildGraph(schema) {
  const deps = /* @__PURE__ */ new Map();
  const rdeps = /* @__PURE__ */ new Map();
  const names = /* @__PURE__ */ new Map();
  for (const t of Object.values(schema.tables)) {
    for (const c of t.columns) {
      const k = key(t.id, c.id);
      names.set(k, `${t.name}.${c.name}`);
      const d = formulaDeps(schema, t.id, c);
      deps.set(k, d);
      for (const x of d) {
        if (!rdeps.has(x)) rdeps.set(x, /* @__PURE__ */ new Set());
        rdeps.get(x).add(k);
      }
    }
  }
  return { deps, rdeps, names, order: topoSort(deps) };
}
function topoSort(deps) {
  const indeg = /* @__PURE__ */ new Map();
  const users = /* @__PURE__ */ new Map();
  for (const [n, ds] of deps) {
    if (!indeg.has(n)) indeg.set(n, 0);
    for (const d of ds) {
      if (!deps.has(d)) continue;
      indeg.set(n, (indeg.get(n) || 0) + 1);
      if (!users.has(d)) users.set(d, []);
      users.get(d).push(n);
    }
  }
  const queue = [...indeg].filter(([, v]) => v === 0).map(([k]) => k);
  const order = [];
  for (let i = 0; i < queue.length; i++) {
    const n = queue[i];
    order.push(n);
    for (const u of users.get(n) || []) {
      indeg.set(u, indeg.get(u) - 1);
      if (indeg.get(u) === 0) queue.push(u);
    }
  }
  if (order.length !== indeg.size) {
    const stuck = new Set([...indeg].filter(([, v]) => v > 0).map(([k]) => k));
    throw new CycleError(findCycle(deps, stuck));
  }
  return order;
}
var CycleError = class extends Error {
  constructor(path) {
    super(`Circular reference: ${path.join(" \u2192 ")}`);
    this.path = path;
  }
};
function findCycle(deps, within) {
  const state = /* @__PURE__ */ new Map();
  const stack = [];
  const dfs = (n) => {
    state.set(n, 1);
    stack.push(n);
    for (const d of deps.get(n) || []) {
      if (!within.has(d)) continue;
      if (state.get(d) === 1) return [...stack.slice(stack.indexOf(d)), d];
      if (!state.get(d)) {
        const c = dfs(d);
        if (c) return c;
      }
    }
    state.set(n, 2);
    stack.pop();
    return null;
  };
  for (const n of within) if (!state.get(n)) {
    const c = dfs(n);
    if (c) return c.reverse();
  }
  return [...within];
}
function affected(graph, changed) {
  const seen = /* @__PURE__ */ new Set();
  const stack = [...changed];
  while (stack.length) {
    const n = stack.pop();
    for (const u of graph.rdeps.get(n) || []) if (!seen.has(u)) {
      seen.add(u);
      stack.push(u);
    }
  }
  return graph.order.filter((n) => seen.has(n));
}

// ../lattice/packages/shared/src/formula/engine.js
var astCache = /* @__PURE__ */ new Map();
function compile(formula) {
  let hit = astCache.get(formula);
  if (!hit) {
    try {
      hit = { ast: parse(formula) };
    } catch (e) {
      hit = { error: new FormulaError(ERR.ERROR, `Formula has a syntax error: ${e.message}`) };
    }
    if (astCache.size > 5e3) astCache.clear();
    astCache.set(formula, hit);
  }
  return hit;
}
function readCell(col, raw) {
  if (raw === void 0 || raw === null) return null;
  switch (col.type) {
    case "formula":
      return decodeValue(raw);
    case "date":
      return typeof raw === "string" ? LDate.fromISO(raw) || raw : decodeValue(raw);
    case "link":
      return Array.isArray(raw) ? raw : [];
    default:
      return raw;
  }
}
function createEngine(schema, { today } = {}) {
  const graph = buildGraph(schema);
  const colIndex2 = /* @__PURE__ */ new Map();
  for (const t of Object.values(schema.tables)) {
    for (const c of t.columns) colIndex2.set(key(t.id, c.id), { table: t.id, col: c });
  }
  const todayValue = today || new LDate(Math.floor(Date.now() / 864e5));
  let evaluated = 0;
  function recalcRow(tableId, data, changedCols, getLinked = () => []) {
    const changedKeys = [...changedCols].map((c) => c.includes(".") ? c : key(tableId, c));
    const order = affected(graph, changedKeys).filter((k) => colIndex2.get(k).table === tableId);
    const changes = {};
    for (const k of order) {
      const { col } = colIndex2.get(k);
      const v = evalCell(tableId, col, data, getLinked);
      data[col.id] = encodeValue(v);
      changes[col.id] = data[col.id];
    }
    return changes;
  }
  function recalcAll(tableId, data, getLinked = () => []) {
    for (const k of graph.order) {
      const entry = colIndex2.get(k);
      if (!entry || entry.table !== tableId || entry.col.type !== "formula") continue;
      data[entry.col.id] = encodeValue(evalCell(tableId, entry.col, data, getLinked));
    }
    return data;
  }
  function evalCell(tableId, col, data, getLinked) {
    evaluated++;
    const c = compile(col.formula || "");
    if (c.error) return c.error;
    const ctx = {
      today: todayValue,
      get: (id) => {
        const cc = colIndex2.get(key(tableId, id))?.col;
        if (!cc) return new FormulaError(ERR.REF, "A column this formula used has been deleted");
        return readCell(cc, data[id]);
      },
      getLinked: (linkId, targetId) => {
        const lc = colIndex2.get(key(tableId, linkId))?.col;
        const other = lc && lc.options && schema.tables[lc.options.linkTable];
        const tc = other && colIndex2.get(key(other.id, targetId))?.col;
        if (!tc) return new FormulaError(ERR.REF, "A linked column this formula used has been deleted");
        const ids = Array.isArray(data[linkId]) ? data[linkId] : [];
        return getLinked(other.id, ids, targetId).map((raw) => readCell(tc, raw));
      }
    };
    return evaluate(c.ast, ctx);
  }
  function downstream(tableId, colIds) {
    return affected(graph, colIds.map((c) => key(tableId, c))).map((k) => colIndex2.get(k));
  }
  return {
    graph,
    recalcRow,
    recalcAll,
    downstream,
    get evaluated() {
      return evaluated;
    },
    resetCount() {
      evaluated = 0;
    }
  };
}

// ../lattice/packages/shared/src/formula/rules.js
var RULE_STYLES = ["bad", "warn", "good", "bold", "muted"];
var MAX_RULES = 10;
function compileRules(rules, columns, colIds) {
  const byId = new Map(columns.map((c) => [c.id, c]));
  const index = new Map(colIds.map((id, i) => [id, i]));
  const compiled = [];
  for (const r of (rules || []).slice(0, MAX_RULES)) {
    if (!RULE_STYLES.includes(r.style) || !byId.has(r.col)) continue;
    try {
      compiled.push({ ...r, ast: parse(r.formula) });
    } catch {
    }
  }
  if (!compiled.length) return null;
  return (cells) => {
    const out = {};
    const ctx = {
      today: null,
      get: (id) => index.has(id) && byId.has(id) ? readCell(byId.get(id), cells[index.get(id)] ?? null) : null,
      getLinked: () => []
    };
    for (const r of compiled) {
      if (out[r.col]) continue;
      const own = cells[index.get(r.col)];
      if (own === null || own === void 0 || own === "") continue;
      const v = evaluate(r.ast, ctx);
      const b = isError(v) ? false : toBool(v);
      if (b === true) out[r.col] = { style: r.style, name: r.name || "" };
    }
    return out;
  };
}

// ../lattice/packages/shared/src/types/parse.js
var ok = (value) => ({ ok: true, value });
var no = (reason) => ({ ok: false, reason });
var MAX_TEXT = 1e4;
function parseNumber(raw, opts = {}) {
  const dec = opts.decimal || ".";
  const thou = dec === "." ? "," : ".";
  let s = String(raw).trim();
  if (s === "") return ok(null);
  let neg = false;
  if (/^\(.*\)$/.test(s)) {
    neg = true;
    s = s.slice(1, -1).trim();
  }
  s = s.replace(/^[−–]/, "-");
  if (s.startsWith("-")) {
    neg = !neg;
    s = s.slice(1).trim();
  } else if (s.startsWith("+")) s = s.slice(1).trim();
  s = s.replace(/^[€$£¥]\s*|\s*[€$£¥]$/g, "").replace(/\s*(EUR|USD|GBP)$/i, "").trim();
  if (s.startsWith("-")) {
    neg = !neg;
    s = s.slice(1).trim();
  }
  let pct = false;
  if (s.endsWith("%")) {
    pct = true;
    s = s.slice(0, -1).trim();
  }
  s = s.replace(/[   ']/g, "");
  const groupRe = thou === "," ? /^\d{1,3}(,\d{3})+(\.\d+)?$/ : /^\d{1,3}(\.\d{3})+(,\d+)?$/;
  if (groupRe.test(s)) s = s.split(thou).join("");
  else if (s.includes(thou)) return no(`"${raw}" has a misplaced "${thou}"`);
  if (dec === ",") s = s.replace(",", ".");
  if (!/^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(s)) return no(`"${raw}" is not a number`);
  let n = Number(s);
  if (!Number.isFinite(n)) return no(`"${raw}" is too large`);
  if (pct) n /= 100;
  return ok(neg ? -n : n);
}
var MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
var MONTHS_ES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
function iso(y, m, d) {
  if (y < 100) y += y < 70 ? 2e3 : 1900;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
function parseDate(raw, opts = {}) {
  const s = String(raw).trim();
  if (s === "") return ok(null);
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/.exec(s);
  if (m) return finish(iso(+m[1], +m[2], +m[3]), raw);
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(s);
  if (m) {
    const [a, b] = (opts.order || "DMY") === "MDY" ? [+m[2], +m[1]] : [+m[1], +m[2]];
    return finish(iso(+m[3], b, a), raw);
  }
  m = /^(\d{1,2})[\s-]+([A-Za-zé]{3,})\.?[\s-]+(\d{2}|\d{4})$/.exec(s);
  if (m) {
    const k = m[2].slice(0, 3).toLowerCase();
    const mi = Math.max(MONTHS.indexOf(k), MONTHS_ES.indexOf(k));
    if (mi >= 0) return finish(iso(+m[3], mi + 1, +m[1]), raw);
  }
  return no(`"${raw}" is not a date (use ${opts.order === "MDY" ? "MM/DD/YYYY" : "DD/MM/YYYY"} or YYYY-MM-DD)`);
}
var finish = (v, raw) => v ? ok(v) : no(`"${raw}" is not a real calendar date`);
var TRUE_WORDS = /* @__PURE__ */ new Set(["true", "yes", "y", "1", "x", "\u2713", "\u2714", "si", "s\xED", "on", "checked"]);
var FALSE_WORDS = /* @__PURE__ */ new Set(["false", "no", "n", "0", "", "off", "unchecked"]);
function parseCheckbox(raw) {
  const s = String(raw).trim().toLowerCase();
  if (TRUE_WORDS.has(s)) return ok(true);
  if (FALSE_WORDS.has(s)) return ok(false);
  return no(`"${raw}" is not yes/no`);
}
function parseSelect(raw, opts = {}) {
  const s = String(raw).trim();
  if (s === "") return ok(null);
  const hit = (opts.choices || []).find((c) => c.toLowerCase() === s.toLowerCase());
  return hit ? ok(hit) : no(`"${raw}" is not one of the choices (${(opts.choices || []).slice(0, 5).join(", ")}\u2026)`);
}
function parseText(raw) {
  const s = String(raw);
  return s.length > MAX_TEXT ? no(`Text is longer than ${MAX_TEXT} characters`) : ok(s === "" ? null : s);
}

// ../lattice/packages/shared/src/types/index.js
function parseInput(col, raw) {
  const o = col.options || {};
  switch (col.type) {
    case "number":
      return parseNumber(raw, o);
    case "date":
      return parseDate(raw, o);
    case "checkbox":
      return parseCheckbox(raw);
    case "select":
      return parseSelect(raw, o);
    case "text":
      return parseText(raw);
    case "link":
      return { ok: false, reason: "Pick linked records from the list (pasting names comes later)" };
    case "formula":
      return { ok: false, reason: "This column is calculated by a formula" };
    default:
      return { ok: false, reason: `Unknown column type ${col.type}` };
  }
}
var MINUS = "\u2212";
var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function formatNumberDisplay(n, o = {}) {
  if (typeof n !== "number") return String(n);
  const p = o.precision ?? null;
  const abs = Math.abs(n);
  let s;
  if (p === null) s = formatNumber(abs);
  else s = abs.toFixed(p);
  if (o.percent) s = (p === null ? formatNumber(abs * 100) : (abs * 100).toFixed(p)) + "%";
  const [int, frac] = s.split(".");
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, o.decimal === "," ? "." : ",");
  const body = frac !== void 0 ? `${grouped}${o.decimal === "," ? "," : "."}${frac}` : grouped;
  return n < 0 ? MINUS + body : body;
}
function formatDateDisplay(isoStr) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoStr || "");
  return m ? `${+m[3]} ${MON[+m[2] - 1]} ${m[1]}` : String(isoStr ?? "");
}
function formatCell(col, raw, lookup) {
  if (raw === null || raw === void 0) return "";
  switch (col.type) {
    case "number":
      return formatNumberDisplay(raw, col.options);
    case "date":
      return formatDateDisplay(raw);
    case "checkbox":
      return raw ? "\u2713" : "";
    case "link":
      return Array.isArray(raw) ? raw.map((id) => lookup ? lookup(id) : id).join(", ") : "";
    case "formula": {
      const v = decodeValue(raw);
      if (v instanceof FormulaError) return v.code;
      if (v instanceof LDate) return formatDateDisplay(v.toISO());
      if (typeof v === "number") return formatNumberDisplay(v, col.options);
      if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
      return String(v);
    }
    default:
      return String(raw);
  }
}
function clipboardText(col, raw, lookup) {
  if (raw === null || raw === void 0) return "";
  if (col.type === "number") return String(raw);
  if (col.type === "date") return String(raw);
  if (col.type === "checkbox") return raw ? "TRUE" : "FALSE";
  if (col.type === "formula") {
    const v = decodeValue(raw);
    if (v instanceof LDate) return v.toISO();
    if (v instanceof FormulaError) return v.code;
    return typeof v === "boolean" ? v ? "TRUE" : "FALSE" : String(v ?? "");
  }
  return formatCell(col, raw, lookup);
}
function validateStored(col, v) {
  if (v === null) return { ok: true };
  const o = col.options || {};
  switch (col.type) {
    case "number":
      return typeof v === "number" && Number.isFinite(v) ? { ok: true } : { ok: false, reason: "not a number" };
    case "date": {
      const d = parseDate(v);
      return typeof v === "string" && d.ok && d.value === v ? { ok: true } : { ok: false, reason: "not an ISO date" };
    }
    case "checkbox":
      return typeof v === "boolean" ? { ok: true } : { ok: false, reason: "not true/false" };
    case "select":
      return typeof v === "string" && (o.choices || []).includes(v) ? { ok: true } : { ok: false, reason: "not a choice" };
    case "text":
      return typeof v === "string" && v.length <= MAX_TEXT ? { ok: true } : { ok: false, reason: "not text" };
    case "link":
      return Array.isArray(v) && v.length <= 1e3 && v.every((x) => Number.isSafeInteger(x) && x > 0) ? { ok: true } : { ok: false, reason: "not a list of record ids" };
    default:
      return { ok: false, reason: "calculated column" };
  }
}

// ../lattice/packages/shared/src/clipboard/tsv.js
var MAX_PASTE_CHARS = 5e6;
var MAX_PASTE_CELLS = 2e5;
function toTSV(matrix) {
  return matrix.map((row) => row.map(quote).join("	")).join("\r\n") + "\r\n";
}
function quote(v) {
  const s = v === null || v === void 0 ? "" : String(v);
  return /[\t\n\r"]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
var PasteTooLarge = class extends Error {
};
function parseTSV(text2) {
  return parseDelimited(text2, "	");
}
function parseDelimited(text2, delim) {
  if (text2.length > MAX_PASTE_CHARS) throw new PasteTooLarge(`Paste is larger than ${MAX_PASTE_CHARS / 1e6} MB`);
  const rows = [];
  let row = [];
  let cells = 0;
  let i = 0;
  const n = text2.length;
  const endRow = () => {
    rows.push(row);
    row = [];
    if (cells > MAX_PASTE_CELLS) throw new PasteTooLarge(`Paste has more than ${MAX_PASTE_CELLS} cells`);
  };
  while (i < n) {
    let field;
    if (text2[i] === '"') {
      const [val, next, closed] = readQuoted(text2, i, delim);
      if (closed) {
        field = val;
        i = next;
      } else {
        [field, i] = readPlain(text2, i, delim);
      }
    } else {
      [field, i] = readPlain(text2, i, delim);
    }
    row.push(field);
    cells++;
    if (i >= n) {
      endRow();
      break;
    }
    const c = text2[i];
    if (c === delim) {
      i++;
      if (i >= n) {
        row.push("");
        endRow();
      }
      continue;
    }
    if (c === "\r" && text2[i + 1] === "\n") i += 2;
    else i++;
    endRow();
  }
  const width = Math.max(0, ...rows.map((r) => r.length));
  for (const r of rows) while (r.length < width) r.push("");
  return rows;
}
function readPlain(text2, i, delim = "	") {
  let j = i;
  while (j < text2.length && text2[j] !== delim && text2[j] !== "\n" && text2[j] !== "\r") j++;
  return [text2.slice(i, j), j];
}
function readQuoted(text2, i, delim = "	") {
  let out = "";
  let j = i + 1;
  while (j < text2.length) {
    if (text2[j] === '"') {
      if (text2[j + 1] === '"') {
        out += '"';
        j += 2;
        continue;
      }
      const after = text2[j + 1];
      if (after === void 0 || after === delim || after === "\n" || after === "\r") return [out, j + 1, true];
      return ["", i, false];
    }
    out += text2[j];
    j++;
  }
  return ["", i, false];
}
var LATTICE_MIME = "web application/x-lattice+json";
var LATTICE_HTML_MARK = "data-lattice=";
function toHTMLTable(matrix, payload) {
  const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const body = matrix.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("");
  return `<table ${LATTICE_HTML_MARK}"${esc(JSON.stringify(payload))}">${body}</table>`;
}
function readLatticeHTML(html) {
  const m = /data-lattice="([^"]*)"/.exec(html || "");
  if (!m) return null;
  const json = m[1].replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
}

// ../lattice/packages/shared/src/clipboard/plan.js
function planPaste(h, w, target) {
  const th = target.r1 - target.r0 + 1;
  const tw = target.c1 - target.c0 + 1;
  const base = { r0: target.r0, c0: target.c0 };
  if (h === 1 && w === 1) {
    return { ...base, rows: th, cols: tw, at: () => [0, 0], notice: th * tw > 1 ? "fill" : null };
  }
  if (th > 1 || tw > 1) {
    if (th % h === 0 && tw % w === 0 && (th > h || tw > w)) {
      return { ...base, rows: th, cols: tw, at: (r, c) => [r % h, c % w], notice: "tile" };
    }
    if (th !== h || tw !== w) {
      return { ...base, rows: h, cols: w, at: (r, c) => [r, c], notice: "size-mismatch" };
    }
  }
  return { ...base, rows: h, cols: w, at: (r, c) => [r, c], notice: null };
}

// ../lattice/packages/shared/src/fill/series.js
var ISO = /^\d{4}-\d{2}-\d{2}$/;
var TRAIL = /^(.*?)(\d+)$/;
var days = (s) => Math.round(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5);
var iso2 = (d) => new Date(d * 864e5).toISOString().slice(0, 10);
function constantStep(nums) {
  if (nums.length < 2) return null;
  const step = nums[1] - nums[0];
  for (let i = 2; i < nums.length; i++) if (Math.abs(nums[i] - nums[i - 1] - step) > 1e-9) return null;
  return step;
}
var tidy = (n) => Number(n.toPrecision(12));
function monthStep(src) {
  if (src.length < 2) return null;
  const parts = src.map((s) => ({ y: +s.slice(0, 4), m: +s.slice(5, 7), d: +s.slice(8, 10) }));
  if (!parts.every((p) => p.d === parts[0].d)) return null;
  const idx = parts.map((p) => p.y * 12 + p.m - 1);
  return constantStep(idx);
}
function addMonths2(s, k) {
  const y = +s.slice(0, 4);
  const m = +s.slice(5, 7) - 1 + k;
  const d = +s.slice(8, 10);
  const ny = Math.floor(m / 12) + y;
  const nm = (m % 12 + 12) % 12;
  const last = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
  return iso2(Math.round(Date.UTC(ny, nm, Math.min(d, last)) / 864e5));
}
function fillSeries(src, count, { series = false } = {}) {
  const out = [];
  const repeat = () => {
    for (let i = 0; i < count; i++) out.push(src[i % src.length]);
    return out;
  };
  if (!src.length) return Array(count).fill(null);
  if (src.every((v) => typeof v === "number")) {
    const step = src.length === 1 ? series ? 1 : null : constantStep(src);
    if (step === null) return repeat();
    const last = src[src.length - 1];
    for (let i = 1; i <= count; i++) out.push(tidy(last + step * i));
    return out;
  }
  if (src.every((v) => typeof v === "string" && ISO.test(v))) {
    const ms = monthStep(src);
    if (ms !== null && ms !== 0 && src.length > 1) {
      for (let i = 1; i <= count; i++) out.push(addMonths2(src[src.length - 1], ms * i));
      return out;
    }
    const ds = src.map(days);
    const step = src.length === 1 ? 1 : constantStep(ds);
    if (step === null) return repeat();
    for (let i = 1; i <= count; i++) out.push(iso2(ds[ds.length - 1] + step * i));
    return out;
  }
  if (src.every((v) => typeof v === "string" && TRAIL.test(v))) {
    const parsed = src.map((v) => TRAIL.exec(v));
    const prefix2 = parsed[0][1];
    if (parsed.every((m) => m[1] === prefix2)) {
      const nums = parsed.map((m) => +m[2]);
      const step = nums.length === 1 ? 1 : constantStep(nums);
      const width = parsed[0][2].length;
      if (step !== null) {
        for (let i = 1; i <= count; i++) {
          const n = nums[nums.length - 1] + step * i;
          out.push(prefix2 + (n >= 0 ? String(n).padStart(width, "0") : String(n)));
        }
        return out;
      }
    }
  }
  return repeat();
}

// ../lattice/apps/web/src/grid/layout.js
var ROW_H = 28;
var HEADER_H = 32;
var GUTTER_W = 52;
var OVERSCAN_ROWS = 4;
var OVERSCAN_COLS = 2;
function prefix(widths) {
  const xs = new Array(widths.length + 1);
  xs[0] = GUTTER_W;
  for (let i = 0; i < widths.length; i++) xs[i + 1] = xs[i] + widths[i];
  return xs;
}
function colAt(xs, x) {
  let lo = 0;
  let hi = xs.length - 2;
  if (x < xs[0]) return 0;
  while (lo < hi) {
    const mid = lo + hi + 1 >> 1;
    if (xs[mid] <= x) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}
function rowRange(scrollTop, height, total, rowH = ROW_H) {
  const first = Math.floor(scrollTop / rowH);
  const count = Math.ceil(height / rowH) + 1;
  return {
    r0: Math.max(0, first - OVERSCAN_ROWS),
    r1: Math.min(total - 1, first + count + OVERSCAN_ROWS),
    firstVisible: first,
    lastVisible: Math.min(total - 1, first + count - 1)
  };
}
function colRange(xs, frozen, scrollLeft, width) {
  const n = xs.length - 1;
  if (frozen >= n) return { c0: n, c1: n - 1 };
  const frozenRight = xs[frozen];
  const left = scrollLeft + frozenRight;
  const right = scrollLeft + width;
  const c0 = Math.max(frozen, Math.floor((colAt(xs, left) - OVERSCAN_COLS) / 4) * 4);
  const c1 = Math.min(n - 1, Math.ceil((colAt(xs, right) + OVERSCAN_COLS + 1) / 4) * 4 - 1);
  return { c0, c1 };
}
function scrollIntoView(view, xs, frozen, r, c, rowH = ROW_H) {
  const out = { top: view.scrollTop, left: view.scrollLeft };
  const y0 = r * rowH;
  const y1 = y0 + rowH;
  const bodyH = view.height - HEADER_H;
  if (y0 < view.scrollTop) out.top = y0;
  else if (y1 > view.scrollTop + bodyH) out.top = y1 - bodyH;
  if (c >= frozen) {
    const frozenRight = xs[frozen];
    const x0 = xs[c];
    const x1 = xs[c + 1];
    if (x0 - view.scrollLeft < frozenRight) out.left = x0 - frozenRight;
    else if (x1 - view.scrollLeft > view.width) out.left = x1 - view.width;
  }
  return out.top === view.scrollTop && out.left === view.scrollLeft ? null : out;
}
function cellAt(xs, frozen, scrollLeft, x, y, total, rowH = ROW_H) {
  const r = Math.max(0, Math.min(total - 1, Math.floor(y / rowH)));
  const frozenRight = xs[frozen];
  const vx = x - scrollLeft;
  const cx = vx < frozenRight ? vx : x;
  return { r, c: Math.max(0, colAt(xs, cx)) };
}

// ../lattice/apps/web/src/grid/Rows.jsx
import { jsx, jsxs } from "react/jsx-runtime";
var NUMERIC = /* @__PURE__ */ new Set(["number"]);
var isNumeric = (col) => NUMERIC.has(col.type) || col.type === "formula" && col.options?.resultType === "number";
function cellClass(col, raw, pending) {
  let k = "cell";
  if (isNumeric(col) || col.type === "date" || col.type === "formula" && col.options?.resultType === "date") k += " num";
  if (col.type === "formula") k += " calc";
  if (col.type === "checkbox") k += " chk";
  if (col.access !== "write") k += " ro";
  if (col.type === "formula" && raw && typeof raw === "object" && "e" in raw) k += " err";
  if (col.type === "select" && raw && !(col.options?.choices || []).includes(raw)) k += " invalid-choice";
  if (pending) k += " pending";
  return k;
}
function errorTitle(col, raw, r) {
  const v = decodeValue(raw);
  return v instanceof FormulaError ? `${v.code} in ${col.name}, row ${r + 1}: ${v.message}` : void 0;
}
var Cell = memo(function Cell2({ col, raw, c, r, frozenLeft, pending, active, edge, remote, commented, fmt, stale }) {
  const text2 = formatCell(col, raw);
  const style = { width: col.width };
  if (frozenLeft !== void 0) {
    style.position = "sticky";
    style.left = frozenLeft;
  }
  const cls = cellClass(col, raw, pending) + (frozenLeft !== void 0 ? " frozen" : "") + (edge ? " frozen-edge" : "") + (remote ? " remote" : "") + (commented ? " commented" : "") + (fmt ? ` fmt-${fmt.style}` : "") + (stale ? " stale" : "");
  return /* @__PURE__ */ jsx(
    "div",
    {
      className: cls,
      style,
      role: "gridcell",
      "aria-colindex": c + 2,
      id: active ? "grid-active-cell" : void 0,
      "aria-label": active ? `Row ${r + 1}, ${col.name}, ${text2 || "empty"}${col.access !== "write" ? ", read-only" : ""}${commented ? ", has comments" : ""}${fmt?.name ? `, ${fmt.name}` : ""}${stale ? ", recalculating" : ""}` : void 0,
      title: col.type === "formula" ? errorTitle(col, raw, r) : void 0,
      children: text2
    }
  );
});
var Row = memo(function Row2({ row, r, n = r + 1, cols, frozen, xs, c0, c1, colIndex: colIndex2, activeC, comments, rules, staleAfter = null }) {
  const top = r * ROW_H;
  const fmts = row && rules ? rules(row.cells) : null;
  const cells = [];
  const cellsOf = (c) => {
    const col = cols[c];
    const ci = colIndex2.get(col.id);
    const raw = row && ci !== void 0 ? row.cells[ci] : null;
    return /* @__PURE__ */ jsx(
      Cell,
      {
        col,
        raw,
        c,
        r: n - 1,
        active: activeC === c,
        frozenLeft: c < frozen ? xs[c] : void 0,
        edge: c === frozen - 1,
        pending: row?.pending?.has(ci),
        remote: row?.remote?.has(ci),
        commented: !!row && !!comments?.has(`${row.id}|${col.id}`),
        fmt: fmts?.[col.id],
        stale: staleAfter !== null && col.type === "formula" && !!row && row.id > staleAfter
      },
      col.id
    );
  };
  for (let c = 0; c < frozen; c++) cells.push(cellsOf(c));
  const spacer = xs[c0] - xs[frozen];
  if (spacer > 0) cells.push(/* @__PURE__ */ jsx("div", { style: { width: spacer, flex: "none" }, "aria-hidden": "true" }, "sp"));
  for (let c = c0; c <= c1; c++) cells.push(cellsOf(c));
  return /* @__PURE__ */ jsxs("div", { className: `row${row ? "" : " skeleton"}`, role: "row", "aria-rowindex": r + 2, style: { top, width: xs[xs.length - 1] }, children: [
    /* @__PURE__ */ jsx("div", { className: "gutter", style: { width: GUTTER_W }, role: "rowheader", "data-row": r, children: n }),
    row ? cells : /* @__PURE__ */ jsx("div", { className: "skeleton-bar", style: { width: Math.min(600, xs[xs.length - 1] - GUTTER_W - 16) } })
  ] });
});
var Header = memo(function Header2({ cols, frozen, xs, c0, c1, sorts, onHeaderDown, onResizeDown, onMenu, selectedCols }) {
  const cell2 = (c) => {
    const col = cols[c];
    const sort = sorts?.find((s) => s.col === col.id);
    const style = { width: col.width };
    if (c < frozen) {
      style.position = "sticky";
      style.left = xs[c];
      style.zIndex = 7;
    }
    const cur = col.options?.currency ? ` ${col.options.currency === "EUR" ? "\u20AC" : col.options.currency}` : "";
    return /* @__PURE__ */ jsxs(
      "div",
      {
        className: `hcell${c < frozen ? " frozen" : ""}${selectedCols?.has(c) ? " sel" : ""}${c === frozen - 1 ? " frozen-edge" : ""}`,
        style,
        role: "columnheader",
        "aria-colindex": c + 2,
        "data-col": c,
        "aria-sort": sort ? sort.dir === "asc" ? "ascending" : "descending" : void 0,
        onMouseDown: (e) => onHeaderDown(e, c),
        children: [
          col.type === "formula" ? /* @__PURE__ */ jsx("span", { className: "ftag", "aria-label": "formula", children: "\u0192" }) : null,
          /* @__PURE__ */ jsxs("span", { className: "hname", children: [
            col.name,
            cur
          ] }),
          sort ? /* @__PURE__ */ jsx("span", { className: "sort", "aria-hidden": "true", children: sort.dir === "asc" ? "\u2191" : "\u2193" }) : null,
          /* @__PURE__ */ jsx(
            "button",
            {
              type: "button",
              className: "hmenu",
              tabIndex: -1,
              "aria-label": `${col.name} column menu`,
              onMouseDown: (e) => {
                e.stopPropagation();
                onMenu(c, e.currentTarget);
              },
              children: "\u22EF"
            }
          ),
          /* @__PURE__ */ jsx("span", { className: "resize", onMouseDown: (e) => onResizeDown(e, c), "aria-hidden": "true" })
        ]
      },
      col.id
    );
  };
  const out = [];
  for (let c = 0; c < frozen; c++) out.push(cell2(c));
  const spacer = xs[c0] - xs[frozen];
  if (spacer > 0) out.push(/* @__PURE__ */ jsx("div", { style: { width: spacer, flex: "none" } }, "sp"));
  for (let c = c0; c <= c1; c++) out.push(cell2(c));
  return /* @__PURE__ */ jsxs("div", { className: "hrow", role: "row", "aria-rowindex": 1, style: { width: xs[xs.length - 1] }, children: [
    /* @__PURE__ */ jsx("div", { className: "corner", style: { width: GUTTER_W }, role: "columnheader", "aria-label": "Select all", "data-corner": "1", onMouseDown: (e) => onHeaderDown(e, -1) }),
    out
  ] });
});
var GroupRow = memo(function GroupRow2({ r, group, open, cols, frozen, xs, c0, c1, sumIndex, activeC }) {
  const top = r * ROW_H;
  const labelW = xs[frozen] - GUTTER_W > 0 ? Math.max(xs[frozen] - GUTTER_W, 160) : 240;
  const name = group.key === null ? "(empty)" : group.label ?? group.key;
  const firstWindow = Math.max(c0, frozen);
  const cells = [];
  const spacer = xs[firstWindow] - xs[frozen] - Math.max(0, labelW - (xs[frozen] - GUTTER_W));
  if (spacer > 0) cells.push(/* @__PURE__ */ jsx("div", { style: { width: spacer, flex: "none" }, "aria-hidden": "true" }, "sp"));
  for (let c = firstWindow; c <= c1; c++) {
    const col = cols[c];
    if (xs[c + 1] <= GUTTER_W + labelW) continue;
    const i = sumIndex.get(col.id);
    const v = i === void 0 ? null : group.sums[i];
    const w = xs[c] < GUTTER_W + labelW ? xs[c + 1] - GUTTER_W - labelW : col.width;
    cells.push(
      /* @__PURE__ */ jsx(
        "div",
        {
          className: "cell num group-sum",
          style: { width: w },
          role: "gridcell",
          "aria-colindex": c + 2,
          title: v === null || v === void 0 ? void 0 : `${col.name} total for ${name}: ${formatCell(col, v)}`,
          id: activeC === c ? "grid-active-cell" : void 0,
          "aria-label": activeC === c ? `${name}, ${col.name} total ${v === null || v === void 0 ? "none" : formatCell(col, v)}` : void 0,
          children: v === null || v === void 0 ? "" : fitSum(col, v, w)
        },
        col.id
      )
    );
  }
  return /* @__PURE__ */ jsxs("div", { className: `row group-row${open ? " open" : ""}`, role: "row", "aria-rowindex": r + 2, "aria-expanded": open, style: { top, width: xs[xs.length - 1] }, children: [
    /* @__PURE__ */ jsx("div", { className: "gutter group-toggle", style: { width: GUTTER_W }, "aria-hidden": "true", children: open ? "\u25BE" : "\u25B8" }),
    /* @__PURE__ */ jsxs(
      "div",
      {
        className: "group-label",
        style: { width: labelW, left: GUTTER_W },
        role: "rowheader",
        id: activeC !== -1 && activeC < frozen ? "grid-active-cell" : void 0,
        "aria-label": `${name}, ${group.count} rows, ${open ? "expanded" : "collapsed"}`,
        children: [
          /* @__PURE__ */ jsx("b", { children: name }),
          " ",
          /* @__PURE__ */ jsxs("span", { children: [
            group.count.toLocaleString(),
            " row",
            group.count === 1 ? "" : "s"
          ] })
        ]
      }
    ),
    cells
  ] });
});
function fitSum(col, v, width) {
  const full = formatCell(col, v);
  if (full.length * 7.4 + 18 <= width) return full;
  const a = Math.abs(v);
  const sign = v < 0 ? "\u2212" : "";
  for (const [d, u] of [[1e9, "B"], [1e6, "M"], [1e3, "K"]]) if (a >= d) return `${sign}${(a / d).toFixed(a / d >= 100 ? 0 : 1)}${u}`;
  return full;
}

// ../lattice/apps/web/src/grid/peers.js
var PEER_COLORS = ["#B3261E", "#7A4BC2", "#0B6B3A", "#A14A00", "#00658F"];
function peerColor(id) {
  let h = 0;
  for (const ch of String(id)) h = h * 31 + ch.charCodeAt(0) >>> 0;
  return PEER_COLORS[h % PEER_COLORS.length];
}

// ../lattice/apps/web/src/grid/Overlay.jsx
import { jsx as jsx2 } from "react/jsx-runtime";
function boxes(rect, xs, frozen) {
  const out = [];
  const top = rect.r0 * ROW_H;
  const height = (rect.r1 - rect.r0 + 1) * ROW_H;
  if (rect.c0 < frozen) {
    const c1 = Math.min(rect.c1, frozen - 1);
    out.push({ layer: "frozen", top, height, left: xs[rect.c0], width: xs[c1 + 1] - xs[rect.c0], openRight: rect.c1 >= frozen });
  }
  if (rect.c1 >= frozen) {
    const c0 = Math.max(rect.c0, frozen);
    out.push({ layer: "scroll", top, height, left: xs[c0], width: xs[rect.c1 + 1] - xs[c0], openLeft: rect.c0 < frozen });
  }
  return out;
}
function overlayBoxes(ctl) {
  const d = ctl.dims;
  const { xs, frozen } = ctl;
  const res = { frozen: [], scroll: [] };
  const add = (rect, cls) => {
    for (const b of boxes(rect, xs, frozen)) res[b.layer].push({ ...b, cls });
  };
  const ranges2 = ranges(ctl.sel, d);
  const single = isSingle(ctl.sel);
  if (!single) ranges2.forEach((g) => add(g, "range"));
  const a = ctl.sel.active;
  add({ r0: a.r, c0: a.c, r1: a.r, c1: a.c }, "active");
  if (!ctl.readOnly && !ctl.editing && ctl.sel.extra.length === 0) {
    const g = primary(ctl.sel, d);
    const layer = g.c1 < frozen ? "frozen" : "scroll";
    res[layer].push({ cls: "fill-handle", top: (g.r1 + 1) * ROW_H - 4, left: xs[g.c1 + 1] - 4, width: 7, height: 7, handle: true });
  }
  if (ctl.cutRect) add(ctl.cutRect, "cut");
  for (const p of ctl.peers || []) {
    const r = ctl.displayOfId(p.row);
    if (r < 0) continue;
    const c = p.col ? ctl.cols.findIndex((x) => x.id === p.col) : -1;
    const hue = peerColor(p.user);
    if (c >= 0) {
      for (const b of boxes({ r0: r, c0: c, r1: r, c1: c }, xs, frozen)) res[b.layer].push({ ...b, cls: "peer", color: hue, label: p.name });
    } else {
      res.frozen.push({ cls: "peer-row", top: r * ROW_H, left: 0, width: 4, height: ROW_H, color: hue, label: p.name });
    }
  }
  if (ctl.flash) add(ctl.flash.rect, `flash-${ctl.flash.kind}`);
  if (ctl.fillPreview) add(ctl.fillPreview, "fill-preview");
  return res;
}
function OverlayLayer({ items, onFillDown }) {
  return items.map((b, i) => /* @__PURE__ */ jsx2(
    "div",
    {
      className: `ov ${b.cls}${b.openLeft ? " open-left" : ""}${b.openRight ? " open-right" : ""}`,
      style: { top: b.top, left: b.left, width: b.width, height: b.height, "--peer": b.color },
      onMouseDown: b.handle ? onFillDown : void 0,
      "aria-hidden": "true",
      children: b.cls === "peer" ? /* @__PURE__ */ jsx2("span", { className: "peer-tag", children: b.label.split(" ")[0] }) : null
    },
    `${b.cls}-${i}`
  ));
}

// ../lattice/apps/web/src/grid/CellEditor.jsx
import { useEffect, useRef, useState } from "react";

// ../lattice/apps/web/src/grid/keyboard.js
var isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || "");
function mod(e) {
  return isMac ? e.metaKey : e.ctrlKey;
}
var ARROWS = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
function navAction(e, { multi = false, pageRows = 20, editable = true } = {}) {
  const m = mod(e);
  const k = e.key;
  if (ARROWS[k]) {
    const [dr, dc] = ARROWS[k];
    return { type: e.shiftKey ? "extend" : "move", dr, dc, jump: m };
  }
  switch (k) {
    case "Tab":
      return multi ? { type: "cycle", forward: !e.shiftKey, byRow: true } : { type: "tab", forward: !e.shiftKey };
    case "Enter":
      if (m) return null;
      if (e.altKey) return null;
      if (multi) return { type: "cycle", forward: !e.shiftKey, byRow: false };
      if (!e.shiftKey && editable) return { type: "edit", mode: "append" };
      return { type: "enter", forward: !e.shiftKey };
    case "F2":
      return editable ? { type: "edit", mode: "append" } : null;
    case "Escape":
      return { type: "escape" };
    case "Delete":
      return editable ? { type: "clear" } : null;
    case "Backspace":
      return editable ? { type: "edit", mode: "replace", text: "" } : null;
    case "Home":
      return { type: m ? "home" : "rowStart", extend: e.shiftKey };
    case "End":
      return { type: m ? "end" : "rowEnd", extend: e.shiftKey };
    case "PageDown":
      return { type: e.shiftKey ? "extend" : "move", dr: pageRows, dc: 0, jump: false };
    case "PageUp":
      return { type: e.shiftKey ? "extend" : "move", dr: -pageRows, dc: 0, jump: false };
    case " ":
      if (e.shiftKey && !m) return { type: "selectRow" };
      if (e.ctrlKey && !isMac || isMac && e.ctrlKey || e.altKey) return { type: "selectCol" };
      break;
    default:
      break;
  }
  if (e.ctrlKey && e.altKey && (k === "=" || k === "+")) return editable ? { type: "insertRows", side: e.shiftKey ? "below" : "above" } : null;
  if (e.ctrlKey && e.altKey && (k === "-" || k === "_")) return editable ? { type: "deleteRows" } : null;
  if (m && !e.altKey) {
    switch (k.toLowerCase()) {
      case "a":
        return { type: "selectAll" };
      case "z":
        return { type: e.shiftKey ? "redo" : "undo" };
      case "y":
        return { type: "redo" };
      case "d":
        return editable ? { type: "fillDown" } : null;
      default:
        return null;
    }
  }
  if (e.altKey && e.shiftKey && (k === "H" || k === "h")) return { type: "history" };
  if (e.altKey && e.shiftKey && (k === "M" || k === "m")) return { type: "comments" };
  if (e.key === "ContextMenu" || e.shiftKey && k === "F10") return { type: "menu" };
  if (editable && k.length === 1 && !m && !e.altKey) return { type: "edit", mode: "replace", text: k };
  return null;
}
function editorAction(e, mode, { multiline = false } = {}) {
  const m = mod(e);
  if (e.key === "Escape") return { type: "cancel" };
  if (e.key === "Enter") {
    if (e.altKey && multiline) return { type: "newline" };
    if (m || e.ctrlKey) return { type: "commitAll" };
    return { type: "commit", dr: e.shiftKey ? -1 : 1, dc: 0, viaEnter: true };
  }
  if (e.key === "Tab") return { type: "commit", dr: 0, dc: e.shiftKey ? -1 : 1, viaTab: true };
  if (mode === "enter" && ARROWS[e.key] && !e.shiftKey) {
    const [dr, dc] = ARROWS[e.key];
    return { type: "commit", dr, dc };
  }
  if (e.key === "F2") return { type: "toggleMode" };
  return null;
}

// ../lattice/apps/web/src/grid/CellEditor.jsx
import { jsx as jsx3, jsxs as jsxs2 } from "react/jsx-runtime";
function SelectList({ choices, text: text2, onPick, index }) {
  const list = choices.filter((c) => c.toLowerCase().includes(text2.toLowerCase())).slice(0, 8);
  return /* @__PURE__ */ jsx3("ul", { className: "editor-list", role: "listbox", children: list.map((c, i) => /* @__PURE__ */ jsx3(
    "li",
    {
      role: "option",
      "aria-selected": i === index,
      className: i === index ? "on" : "",
      onMouseDown: (e) => {
        e.preventDefault();
        onPick(c);
      },
      children: c
    },
    c
  )) });
}
function CellEditor({ ctl, box }) {
  const ed = ctl.editing;
  const col = ctl.cols[ed.c];
  const [text2, setText] = useState(ed.text);
  const [mode, setMode] = useState(ed.mode);
  const [pick, setPick] = useState(0);
  const ref2 = useRef(null);
  const multiline = col.type === "text";
  useEffect(() => {
    const el = ref2.current;
    el.focus();
    const end = el.value.length;
    el.setSelectionRange(end, end);
  }, []);
  const choices = col.type === "select" ? (col.options?.choices || []).filter((c) => c.toLowerCase().includes(text2.toLowerCase())) : [];
  function commit(opts, value = text2) {
    const ok2 = ctl.commitEdit(value, opts);
    if (ok2 !== false) ctl.refocus?.();
  }
  function onKeyDown(e) {
    if (col.type === "select" && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      e.preventDefault();
      setPick((p) => Math.max(0, Math.min(choices.length - 1, p + (e.key === "ArrowDown" ? 1 : -1))));
      return;
    }
    const a = editorAction(e, mode, { multiline });
    if (!a) return;
    e.preventDefault();
    e.stopPropagation();
    const value = col.type === "select" && choices.length && text2 ? choices[pick] : text2;
    if (a.type === "cancel") {
      ctl.cancelEdit();
      ctl.refocus?.();
    } else if (a.type === "newline") {
      const el = ref2.current;
      const s = el.selectionStart;
      const next = text2.slice(0, s) + "\n" + text2.slice(el.selectionEnd);
      setText(next);
      requestAnimationFrame(() => el.setSelectionRange(s + 1, s + 1));
    } else if (a.type === "toggleMode") setMode((m) => m === "enter" ? "edit" : "enter");
    else if (a.type === "commitAll") commit({ all: true }, value);
    else commit({ dr: a.dr, dc: a.dc }, value);
  }
  const lines = Math.min(6, text2.split("\n").length);
  const style = { top: box.top, left: box.left, minWidth: box.width, height: Math.max(ROW_H, lines * 18 + 10) };
  const Tag = multiline ? "textarea" : "input";
  return /* @__PURE__ */ jsxs2("div", { className: `editor ${col.type}`, style, children: [
    /* @__PURE__ */ jsx3(
      Tag,
      {
        ref: ref2,
        value: text2,
        "aria-label": `Edit ${col.name}`,
        spellCheck: col.type === "text",
        inputMode: col.type === "number" ? "decimal" : void 0,
        placeholder: col.type === "date" ? "DD/MM/YYYY" : void 0,
        onChange: (e) => {
          setText(e.target.value);
          setPick(0);
          if (ctl.editing) ctl.editing.draft = e.target.value;
        },
        onKeyDown,
        onBlur: () => {
          if (ctl.editing) commit({});
        }
      }
    ),
    col.type === "select" ? /* @__PURE__ */ jsx3(SelectList, { choices: col.options?.choices || [], text: text2, index: pick, onPick: (c) => commit({ dr: 1 }, c) }) : null,
    col.type === "date" ? /* @__PURE__ */ jsx3("span", { className: "editor-hint", children: "DD/MM/YYYY \xB7 YYYY-MM-DD" }) : null
  ] });
}

// ../lattice/apps/web/src/grid/useGridMouse.js
var measureCtx = typeof document !== "undefined" ? document.createElement("canvas").getContext("2d") : null;
var measure = (t) => {
  if (!measureCtx) return t.length * 7;
  measureCtx.font = "13px Inter, system-ui, sans-serif";
  return measureCtx.measureText(t).width;
};
function useGridMouse(ctl, scrollerRef, setGuide) {
  const pos = (e) => {
    const el = scrollerRef.current;
    const rect = el.getBoundingClientRect();
    return { x: e.clientX - rect.left + el.scrollLeft, y: e.clientY - rect.top + el.scrollTop - HEADER_H, sl: el.scrollLeft };
  };
  const cellFrom = (e) => {
    const p = pos(e);
    return cellAt(ctl.xs, ctl.frozen, p.sl, p.x, p.y, Math.max(1, ctl.rowCount));
  };
  function drag(onMove, onUp) {
    const move2 = (e) => onMove(e);
    const up = (e) => {
      window.removeEventListener("mousemove", move2);
      window.removeEventListener("mouseup", up);
      onUp?.(e);
    };
    window.addEventListener("mousemove", move2);
    window.addEventListener("mouseup", up);
  }
  function onBodyDown(e) {
    if (e.button !== 0) return;
    const gutter = e.target.closest?.(".gutter");
    const d = ctl.dims;
    if (gutter) {
      const r = Number(gutter.dataset.row);
      ctl.select(selectRows(ctl.sel, r, e.shiftKey, d));
      drag((m) => {
        const t2 = cellFrom(m);
        ctl.select(selectRows(ctl.sel, t2.r, true, d));
      });
      e.preventDefault();
      ctl.refocus?.();
      return;
    }
    const heading = e.target.closest?.(".group-row");
    if (heading) {
      const t2 = cellFrom(e);
      ctl.select(collapse(t2.r, t2.c));
      if (e.target.closest(".group-toggle")) ctl.toggleGroup(t2.r);
      e.preventDefault();
      ctl.refocus?.();
      return;
    }
    if (!e.target.closest?.(".row")) return;
    const t = cellFrom(e);
    if (e.shiftKey) ctl.select({ ...extendTo(ctl.sel, t.r, t.c), kind: "cells" });
    else if (mod(e)) ctl.select(addRange(ctl.sel, t.r, t.c, d));
    else ctl.select(collapse(t.r, t.c));
    e.preventDefault();
    ctl.refocus?.();
    drag((m) => {
      const u = cellFrom(m);
      ctl.select({ ...extendTo(ctl.sel, u.r, u.c) });
    });
  }
  function onFillDown(e) {
    e.stopPropagation();
    e.preventDefault();
    const src = primary(ctl.sel, ctl.dims);
    drag((m) => {
      const t = cellFrom(m);
      const down = t.r - src.r1;
      const right = t.c - src.c1;
      ctl.fillPreview = down >= right && down > 0 ? { ...src, r1: t.r } : right > 0 ? { ...src, c1: t.c } : null;
      ctl.emit();
    }, (u) => {
      const dst = ctl.fillPreview;
      ctl.fillPreview = null;
      if (dst) ctl.fillRange(src, dst, { series: u.altKey });
      else ctl.emit();
    });
  }
  function onHeaderDown(e, c) {
    if (e.button !== 0) return;
    e.preventDefault();
    ctl.refocus?.();
    const d = ctl.dims;
    if (c === -1) {
      ctl.select(selectAll(d));
      return;
    }
    ctl.select(selectCols(ctl.sel, c, e.shiftKey, d));
    const startX = e.clientX;
    let dragging = false;
    drag((m) => {
      if (!dragging && Math.abs(m.clientX - startX) > 6) dragging = true;
      if (dragging) {
        const t = cellFrom(m);
        setGuide({ kind: "move", x: ctl.xs[t.c] });
        ctl.dropTarget = t.c;
      } else {
        const t = cellFrom(m);
        ctl.select(selectCols(ctl.sel, t.c, true, d));
      }
    }, () => {
      setGuide(null);
      if (dragging && ctl.dropTarget !== void 0 && ctl.dropTarget !== c) ctl.moveColumn(ctl.cols[c].id, ctl.dropTarget);
      ctl.dropTarget = void 0;
    });
  }
  function onResizeDown(e, c) {
    e.stopPropagation();
    e.preventDefault();
    const col = ctl.cols[c];
    const left = ctl.xs[c];
    if (e.detail === 2) {
      ctl.fitColumn(col.id, measure);
      return;
    }
    const startX = e.clientX;
    const startW = col.width;
    let w = startW;
    setGuide({ kind: "resize", x: left + startW });
    drag(
      (m) => {
        w = Math.max(40, startW + m.clientX - startX);
        setGuide({ kind: "resize", x: left + w });
      },
      () => {
        setGuide(null);
        ctl.resizeColumn(col.id, w);
      }
    );
  }
  function onDoubleClick(e) {
    if (!e.target.closest?.(".row") || e.target.closest(".gutter")) return;
    const t = cellFrom(e);
    ctl.select(collapse(t.r, t.c));
    ctl.startEdit("append");
  }
  return { onBodyDown, onFillDown, onHeaderDown, onResizeDown, onDoubleClick };
}

// ../lattice/apps/web/src/grid/runKey.js
function runKey(ctl, e, { pageRows, onHistory, onMenu, onComments }) {
  const multi = ctl.isMulti();
  const a = navAction(e, { multi, pageRows, editable: !ctl.readOnly });
  if (!a) return false;
  const d = ctl.dims;
  const { r, c } = ctl.sel.active;
  const col = ctl.cols[c];
  if (ctl.isHeader(r)) {
    if (a.type === "edit" && (a.mode === "append" || a.text === " ")) {
      ctl.toggleGroup(r);
      return true;
    }
    if (a.type === "move" && a.dc && !a.dr && !a.jump && c === 0) {
      ctl.toggleGroup(r, a.dc > 0);
      return true;
    }
    if (a.type === "edit" || a.type === "clear") return true;
  }
  switch (a.type) {
    case "move":
      ctl.move(a.dr, a.dc, { jump: a.jump });
      break;
    case "extend":
      ctl.move(a.dr, a.dc, { jump: a.jump, extend: true });
      break;
    case "tab":
      ctl.tab(a.forward);
      break;
    case "enter":
      ctl.enter(a.forward);
      break;
    case "cycle":
      ctl.select(cycleActive(ctl.sel, a.forward, a.byRow, d), { keepTab: true });
      break;
    case "edit":
      if (col?.type === "checkbox" && (a.mode === "append" || a.text === " ")) {
        toggle(ctl, r, c);
        break;
      }
      if (!ctl.startEdit(a.mode, a.text)) return true;
      break;
    case "escape":
      if (ctl.cutRect) {
        ctl.cutRect = null;
        ctl.emit();
      }
      break;
    case "clear":
      ctl.clearSelection();
      break;
    case "rowStart":
      moveTo(ctl, r, 0, a.extend);
      break;
    case "rowEnd":
      moveTo(ctl, r, d.cols - 1, a.extend);
      break;
    case "home":
      moveTo(ctl, 0, 0, a.extend);
      break;
    case "end":
      moveTo(ctl, d.rows - 1, d.cols - 1, a.extend);
      break;
    case "selectRow":
      ctl.select(selectRows(ctl.sel, r, false, d));
      ctl.announce(`Row ${r + 1} selected`);
      break;
    case "selectCol":
      ctl.select(selectCols(ctl.sel, c, false, d));
      ctl.announce(`Column ${col?.name} selected`);
      break;
    case "selectAll":
      ctl.select(selectAll(d));
      ctl.announce(`All ${d.rows.toLocaleString()} rows selected`);
      break;
    case "undo":
      ctl.undo();
      break;
    case "redo":
      ctl.redo();
      break;
    case "fillDown": {
      const n = ctl.fillDown();
      if (n) ctl.announce(`Filled ${n} cells down`);
      break;
    }
    case "history":
      onHistory?.(r, c);
      break;
    case "comments":
      onComments?.(r, c);
      break;
    case "insertRows":
      ctl.insertRowsAt(a.side);
      break;
    case "deleteRows":
      ctl.deleteSelectedRows({ confirm: ctl.confirmDelete });
      break;
    case "menu":
      onMenu?.(c, null);
      break;
    default:
      return false;
  }
  if (["move", "extend"].includes(a.type) && !isSingle(ctl.sel)) {
    ctl.announce(`${cellCount(ctl.sel, d).toLocaleString()} cells selected`);
  }
  return true;
}
function moveTo(ctl, r, c, extend2) {
  ctl.select(extend2 ? { ...extendTo(ctl.sel, r, c), kind: "cells", extra: [] } : collapse(r, c));
}
function toggle(ctl, r, c) {
  if (!ctl.canEdit(c)) {
    ctl.announce("Read-only");
    return;
  }
  const row = ctl.rowAt(r);
  if (!row) return;
  const before = ctl.get(r, c);
  ctl.applyChanges([{ rowId: row.id, colId: ctl.cols[c].id, value: !before, before }], `Toggle ${ctl.cols[c].name}`);
  ctl.announce(`${ctl.cols[c].name} ${!before ? "checked" : "unchecked"}`);
}

// ../lattice/apps/web/src/grid/clipboard.js
function buildCopy(rect, cols, get) {
  const text2 = [];
  const raw = [];
  for (let r = rect.r0; r <= rect.r1; r++) {
    const tr = [];
    const rr = [];
    for (let c = rect.c0; c <= rect.c1; c++) {
      const v = get(r, c);
      tr.push(clipboardText(cols[c], v));
      rr.push(v === void 0 ? null : v);
    }
    text2.push(tr);
    raw.push(rr);
  }
  const payload = { v: 1, types: cols.slice(rect.c0, rect.c1 + 1).map((c) => c.type), values: raw };
  return { tsv: toTSV(text2), html: toHTMLTable(text2, payload), json: JSON.stringify(payload), cells: text2.length * (text2[0]?.length || 0) };
}
function writeClipboardEvent(e, content) {
  e.clipboardData.setData("text/plain", content.tsv);
  e.clipboardData.setData("text/html", content.html);
  try {
    e.clipboardData.setData(LATTICE_MIME, content.json);
  } catch {
  }
  e.preventDefault();
}
function readClipboardEvent(e) {
  const dt = e.clipboardData;
  let rich = null;
  try {
    rich = JSON.parse(dt.getData(LATTICE_MIME) || "null");
  } catch {
    rich = null;
  }
  if (!rich) rich = readLatticeHTML(dt.getData("text/html"));
  if (rich && Array.isArray(rich.values)) {
    return rich.values.map((row) => row.map((v, i) => ({ raw: v, type: rich.types[i] })));
  }
  const text2 = dt.getData("text/plain");
  if (!text2) return null;
  return parseTSV(text2).map((row) => row.map((t) => ({ text: t })));
}
function planPasteOps(matrix, target, cols, rowIdAt, totalRows, get) {
  const h = matrix.length;
  const w = matrix[0]?.length || 0;
  const plan = planPaste(h, w, target);
  const ops = [];
  const rejected = [];
  let addRows = 0;
  const lastRow = plan.r0 + plan.rows - 1;
  if (lastRow >= totalRows) addRows = lastRow - totalRows + 1;
  for (let i = 0; i < plan.rows; i++) {
    const r = plan.r0 + i;
    for (let j = 0; j < plan.cols; j++) {
      const c = plan.c0 + j;
      const col = cols[c];
      if (!col) continue;
      const [si, sj] = plan.at(i, j);
      const cell2 = matrix[si][sj];
      if (col.access !== "write" || col.type === "formula") {
        rejected.push({ r, c, reason: `${col.name} is calculated or read-only` });
        continue;
      }
      let value;
      if ("raw" in cell2 && cell2.type === col.type && validateStored(col, cell2.raw).ok) value = cell2.raw;
      else {
        const text2 = "raw" in cell2 ? clipboardText({ type: cell2.type, options: {} }, cell2.raw) : cell2.text;
        const res = parseInput(col, text2);
        if (!res.ok) {
          rejected.push({ r, c, reason: res.reason, col: col.name });
          continue;
        }
        value = res.value;
      }
      const rowId = r < totalRows ? rowIdAt(r) : null;
      ops.push({ r, c, rowId, colId: col.id, value, before: r < totalRows ? get(r, c) : null });
    }
  }
  const rect = { r0: plan.r0, c0: plan.c0, r1: plan.r0 + plan.rows - 1, c1: Math.min(cols.length - 1, plan.c0 + plan.cols - 1) };
  return { ops, rejected, notice: plan.notice, rect, addRows };
}

// ../lattice/apps/web/src/grid/Grid.jsx
import { jsx as jsx4, jsxs as jsxs3 } from "react/jsx-runtime";
var MAX_COPY = 2e5;
function Grid({ ctl, sorts, onHistory, onMenu, onComments, label = "Table" }) {
  useSyncExternalStore(ctl.subscribe, ctl.getVersion);
  const scroller = useRef2(null);
  const [view, setView] = useState2({ scrollTop: 0, scrollLeft: 0, width: 1e3, height: 600 });
  const [guide, setGuide] = useState2(null);
  const raf = useRef2(0);
  const mouseNow = useGridMouse(ctl, scroller, setGuide);
  const latest = useRef2(mouseNow);
  latest.current = mouseNow;
  const mouse = useMemo(() => ({
    onBodyDown: (e) => latest.current.onBodyDown(e),
    onFillDown: (e) => latest.current.onFillDown(e),
    onHeaderDown: (e, c) => latest.current.onHeaderDown(e, c),
    onResizeDown: (e, c) => latest.current.onResizeDown(e, c),
    onDoubleClick: (e) => latest.current.onDoubleClick(e)
  }), []);
  const menuRef = useRef2(onMenu);
  menuRef.current = onMenu;
  const onHeaderMenu = useCallback((c, el) => menuRef.current?.(c, el), []);
  ctl.refocus = () => scroller.current?.focus({ preventScroll: true });
  useLayoutEffect(() => {
    const el = scroller.current;
    const ro = new ResizeObserver(() => setView((v) => ({ ...v, width: el.clientWidth, height: el.clientHeight })));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const onScroll = () => {
    if (raf.current) return;
    raf.current = requestAnimationFrame(() => {
      raf.current = 0;
      const el = scroller.current;
      setView((v) => v.scrollTop === el.scrollTop && v.scrollLeft === el.scrollLeft ? v : { ...v, scrollTop: el.scrollTop, scrollLeft: el.scrollLeft });
    });
  };
  const total = ctl.loaded ? ctl.rowCount : 0;
  const rr = rowRange(view.scrollTop, view.height - HEADER_H, total);
  const cr = colRange(ctl.xs, ctl.frozen, view.scrollLeft, view.width);
  useEffect2(() => {
    ctl.ensureDisplay(rr.r0, Math.max(rr.r0, rr.r1));
  });
  const { r: ar, c: ac } = ctl.sel.active;
  useEffect2(() => {
    const el = scroller.current;
    if (ar === 0 && ac === 0) {
      el.scrollTop = 0;
      el.scrollLeft = 0;
      return;
    }
    const s = scrollIntoView({ scrollTop: el.scrollTop, scrollLeft: el.scrollLeft, width: el.clientWidth, height: el.clientHeight }, ctl.xs, ctl.frozen, ar, ac);
    if (s) {
      el.scrollTop = s.top;
      el.scrollLeft = s.left;
    }
  }, [ar, ac, ctl]);
  const pageRows = Math.max(1, Math.floor((view.height - HEADER_H) / ROW_H) - 1);
  function onKeyDown(e) {
    if (ctl.editing) return;
    if (runKey(ctl, e, { pageRows, onHistory, onMenu, onComments })) e.preventDefault();
  }
  function onCopy(e, cut = false) {
    if (ctl.editing) return;
    const g = primary(ctl.sel, ctl.dims);
    const cells = (g.r1 - g.r0 + 1) * (g.c1 - g.c0 + 1);
    if (cells > MAX_COPY) {
      ctl.announce(`Selection is ${cells.toLocaleString()} cells; copy up to ${MAX_COPY.toLocaleString()} or use Export`);
      e.preventDefault();
      return;
    }
    let missing = 0;
    const content = buildCopy(g, ctl.cols, (r, c) => {
      const v = ctl.get(r, c);
      if (v === void 0) missing++;
      return v;
    });
    writeClipboardEvent(e, content);
    if (cut && !ctl.readOnly) ctl.clearSelection("Cut");
    ctl.announce(`${cut ? "Cut" : "Copied"} ${content.cells.toLocaleString()} cells${missing ? ` (${missing} not loaded yet were left empty)` : ""}`);
  }
  function onPaste(e) {
    if (ctl.editing) return;
    e.preventDefault();
    try {
      ctl.paste(readClipboardEvent(e));
    } catch (err) {
      if (err instanceof PasteTooLarge) ctl.announce(err.message);
      else throw err;
    }
  }
  const rows = [];
  if (total > 0) {
    const gs = ctl.groupState;
    const sumIndex = gs ? gs.sumIndex ||= new Map(gs.sumColumns.map((id, i) => [id, i])) : null;
    for (let r = rr.r0; r <= rr.r1; r++) {
      const e = ctl.layout.at(r);
      if (e?.kind === "header") {
        const g = gs.groups[e.g];
        rows.push(/* @__PURE__ */ jsx4(
          GroupRow,
          {
            r,
            group: g,
            open: !gs.collapsed.has(g.key),
            cols: ctl.cols,
            frozen: ctl.frozen,
            xs: ctl.xs,
            c0: cr.c0,
            c1: cr.c1,
            sumIndex,
            activeC: r === ar ? ac : -1
          },
          `g${r}`
        ));
        continue;
      }
      rows.push(/* @__PURE__ */ jsx4(
        Row,
        {
          r,
          n: (e?.data ?? r) + 1,
          row: ctl.rowAt(r),
          cols: ctl.cols,
          frozen: ctl.frozen,
          xs: ctl.xs,
          c0: cr.c0,
          c1: cr.c1,
          colIndex: ctl.store.colIndex,
          activeC: r === ar ? ac : -1,
          comments: ctl.commentCells,
          rules: ctl.ruleFn(),
          staleAfter: ctl.staleAfter()
        },
        r
      ));
    }
  }
  const ov = overlayBoxes(ctl);
  const width = ctl.xs[ctl.xs.length - 1];
  const bodyH = Math.max(total, 1) * ROW_H;
  const ed = ctl.editing;
  const edBox = ed && { top: ed.r * ROW_H, left: ctl.xs[ed.c], width: ctl.cols[ed.c].width };
  const colSelKey = ctl.sel.kind === "cols" || ctl.sel.kind === "all" ? JSON.stringify(primary(ctl.sel, ctl.dims)) : "";
  const selectedCols = useMemo(() => colSelKey ? new Set(range(JSON.parse(colSelKey))) : null, [colSelKey]);
  return /* @__PURE__ */ jsx4(
    "div",
    {
      ref: scroller,
      className: "grid",
      role: "grid",
      tabIndex: 0,
      "aria-label": label,
      "aria-rowcount": total + 1,
      "aria-colcount": ctl.cols.length + 1,
      "aria-multiselectable": "true",
      "aria-activedescendant": ed ? void 0 : "grid-active-cell",
      "aria-readonly": ctl.readOnly || void 0,
      onScroll,
      onKeyDown,
      onCopy: (e) => onCopy(e),
      onCut: (e) => onCopy(e, true),
      onPaste,
      onMouseDown: mouse.onBodyDown,
      onDoubleClick: mouse.onDoubleClick,
      children: /* @__PURE__ */ jsxs3("div", { className: "grid-content", style: { width, height: HEADER_H + bodyH }, children: [
        /* @__PURE__ */ jsx4(
          Header,
          {
            cols: ctl.cols,
            frozen: ctl.frozen,
            xs: ctl.xs,
            c0: cr.c0,
            c1: cr.c1,
            sorts,
            selectedCols,
            onHeaderDown: mouse.onHeaderDown,
            onResizeDown: mouse.onResizeDown,
            onMenu: onHeaderMenu
          }
        ),
        /* @__PURE__ */ jsxs3("div", { className: "grid-body", style: { height: bodyH, width }, children: [
          rows,
          /* @__PURE__ */ jsx4("div", { className: "ov-layer", children: /* @__PURE__ */ jsx4(OverlayLayer, { items: ov.scroll, onFillDown: mouse.onFillDown }) }),
          /* @__PURE__ */ jsx4("div", { className: "ov-frozen", children: /* @__PURE__ */ jsxs3("div", { className: "ov-frozen-inner", children: [
            /* @__PURE__ */ jsx4(OverlayLayer, { items: ov.frozen, onFillDown: mouse.onFillDown }),
            ed && ed.c < ctl.frozen ? /* @__PURE__ */ jsx4(CellEditor, { ctl, box: edBox }, `${ed.r}:${ed.c}`) : null
          ] }) }),
          ed && ed.c >= ctl.frozen ? /* @__PURE__ */ jsx4(CellEditor, { ctl, box: edBox }, `${ed.r}:${ed.c}`) : null,
          guide ? /* @__PURE__ */ jsx4("div", { className: `guide ${guide.kind}`, style: { left: guide.x, top: view.scrollTop - HEADER_H, height: view.height } }) : null,
          total === 0 && ctl.loaded ? /* @__PURE__ */ jsx4("div", { className: "empty", children: ctl.emptyMessage || "No rows" }) : null
        ] })
      ] })
    }
  );
}
function range(g) {
  const out = [];
  for (let c = g.c0; c <= g.c1; c++) out.push(c);
  return out;
}

// ../lattice/apps/web/src/components/Toolbar.jsx
import { useState as useState3 } from "react";

// ../lattice/apps/web/src/components/FilterEditor.jsx
import { jsx as jsx5, jsxs as jsxs4 } from "react/jsx-runtime";
var OPS = {
  text: [["contains", "contains"], ["not_contains", "does not contain"], ["is", "is"], ["is_not", "is not"], ["starts", "starts with"], ["empty", "is empty"], ["not_empty", "is not empty"]],
  number: [["eq", "="], ["ne", "\u2260"], ["lt", "<"], ["le", "\u2264"], ["gt", ">"], ["ge", "\u2265"], ["empty", "is empty"], ["not_empty", "is not empty"]],
  date: [["is", "is"], ["before", "is before"], ["after", "is after"], ["on_or_before", "on or before"], ["on_or_after", "on or after"], ["empty", "is empty"], ["not_empty", "is not empty"]],
  checkbox: [["is", "is"]],
  select: [["is", "is"], ["is_not", "is not"], ["empty", "is empty"], ["not_empty", "is not empty"]],
  link: [["empty", "has no links"], ["not_empty", "has links"]]
};
var typeOfCol = (c) => c.type === "formula" ? ["number", "date"].includes(c.options?.resultType) ? c.options.resultType : "text" : c.type;
function FilterEditor({ columns, filters, onChange }) {
  const byId = new Map(columns.map((c) => [c.id, c]));
  const set = (i, patch) => onChange(filters.map((f, j) => j === i ? { ...f, ...patch } : f));
  return /* @__PURE__ */ jsxs4("div", { className: "popover", role: "group", "aria-label": "Filters", children: [
    filters.length ? /* @__PURE__ */ jsxs4("p", { className: "hint", children: [
      "Rows that match ",
      /* @__PURE__ */ jsx5("b", { children: "all" }),
      " of these:"
    ] }) : /* @__PURE__ */ jsx5("p", { className: "hint", children: "No filters." }),
    filters.map((f, i) => {
      const col = byId.get(f.col) || columns[0];
      const t = typeOfCol(col);
      const needsValue = !["empty", "not_empty"].includes(f.op);
      return /* @__PURE__ */ jsxs4("div", { className: "frow", children: [
        /* @__PURE__ */ jsx5("select", { "aria-label": "Column", value: col.id, onChange: (e) => set(i, { col: e.target.value, op: OPS[typeOfCol(byId.get(e.target.value))][0][0], value: "" }), children: columns.map((c) => /* @__PURE__ */ jsx5("option", { value: c.id, children: c.name }, c.id)) }),
        /* @__PURE__ */ jsx5("select", { "aria-label": "Condition", value: f.op, onChange: (e) => set(i, { op: e.target.value }), children: OPS[t].map(([k, label]) => /* @__PURE__ */ jsx5("option", { value: k, children: label }, k)) }),
        needsValue && t === "checkbox" ? /* @__PURE__ */ jsxs4("select", { "aria-label": "Value", value: String(f.value), onChange: (e) => set(i, { value: e.target.value === "true" }), children: [
          /* @__PURE__ */ jsx5("option", { value: "true", children: "checked" }),
          /* @__PURE__ */ jsx5("option", { value: "false", children: "not checked" })
        ] }) : null,
        needsValue && t === "select" ? /* @__PURE__ */ jsx5("select", { "aria-label": "Value", value: f.value, onChange: (e) => set(i, { value: e.target.value }), children: (col.options?.choices || []).map((c) => /* @__PURE__ */ jsx5("option", { children: c }, c)) }) : null,
        needsValue && !["checkbox", "select"].includes(t) ? /* @__PURE__ */ jsx5(
          "input",
          {
            "aria-label": "Value",
            type: t === "date" ? "date" : t === "number" ? "number" : "text",
            value: f.value ?? "",
            onChange: (e) => set(i, { value: e.target.value })
          }
        ) : null,
        /* @__PURE__ */ jsx5("button", { type: "button", onClick: () => onChange(filters.filter((_, j) => j !== i)), "aria-label": "Remove filter", children: "Remove" })
      ] }, i);
    }),
    /* @__PURE__ */ jsx5("button", { type: "button", onClick: () => onChange([...filters, { col: columns[0].id, op: OPS[typeOfCol(columns[0])][0][0], value: "" }]), children: "Add filter" })
  ] });
}

// ../lattice/apps/web/src/components/Toolbar.jsx
import { Fragment, jsx as jsx6, jsxs as jsxs5 } from "react/jsx-runtime";
function Toolbar({ meta, views, viewId, onView, query, onQuery, ctl, onShare, onChart, onImport, onFormat, onForm, onInsertAbove, onInsertBelow, onDeleteRows, onAddColumn, onSnapshot, compact, viewActions }) {
  const [open, setOpen] = useState3(null);
  const toggle2 = (k) => setOpen((o) => o === k ? null : k);
  const n = query.filters.length;
  return /* @__PURE__ */ jsxs5("div", { className: "toolbar", role: "toolbar", "aria-label": "Table tools", children: [
    /* @__PURE__ */ jsxs5("label", { className: "viewpick", children: [
      "View",
      " ",
      /* @__PURE__ */ jsx6("select", { value: viewId || "", onChange: (e) => onView(e.target.value), children: views.map((v) => /* @__PURE__ */ jsxs5("option", { value: v.id, children: [
        v.name,
        v.owner_id ? " (mine)" : ""
      ] }, v.id)) })
    ] }),
    viewActions ? /* @__PURE__ */ jsxs5(Fragment, { children: [
      /* @__PURE__ */ jsxs5("button", { type: "button", onClick: viewActions.save, disabled: !viewActions.canSave, title: viewActions.canSave ? "Save filters, sort and columns to this view" : "Viewers can only save personal views", children: [
        "Save view",
        viewActions.dirty ? " \u2022" : ""
      ] }),
      /* @__PURE__ */ jsx6("button", { type: "button", onClick: viewActions.saveAs, children: "Save as\u2026" })
    ] }) : null,
    /* @__PURE__ */ jsxs5("button", { type: "button", "aria-expanded": open === "filter", onClick: () => toggle2("filter"), children: [
      "Filter",
      n ? ` \xB7 ${n}` : ""
    ] }),
    /* @__PURE__ */ jsxs5("button", { type: "button", "aria-expanded": open === "sort", onClick: () => toggle2("sort"), children: [
      "Sort",
      query.sorts.length ? ` \xB7 ${query.sorts.length}` : ""
    ] }),
    !compact ? /* @__PURE__ */ jsx6("button", { type: "button", "aria-expanded": open === "cols", onClick: () => toggle2("cols"), children: "Columns" }) : null,
    /* @__PURE__ */ jsxs5("label", { className: "viewpick", children: [
      "Group",
      " ",
      /* @__PURE__ */ jsxs5("select", { value: query.groupBy || "", onChange: (e) => onQuery({ ...query, groupBy: e.target.value || void 0 }), children: [
        /* @__PURE__ */ jsx6("option", { value: "", children: "None" }),
        meta.columns.filter((c) => ["text", "select", "checkbox", "date"].includes(typeOfCol(c))).map((c) => /* @__PURE__ */ jsx6("option", { value: c.id, children: c.name }, c.id))
      ] })
    ] }),
    query.groupBy && ctl.groupState ? /* @__PURE__ */ jsxs5(Fragment, { children: [
      /* @__PURE__ */ jsx6("button", { type: "button", onClick: () => ctl.setAllGroups(false), children: "Collapse all" }),
      /* @__PURE__ */ jsx6("button", { type: "button", onClick: () => ctl.setAllGroups(true), children: "Expand all" })
    ] }) : null,
    /* @__PURE__ */ jsx6("button", { type: "button", onClick: onChart, children: "Chart" }),
    !compact ? /* @__PURE__ */ jsx6("button", { type: "button", onClick: onFormat, children: "Formatting" }) : null,
    !compact && meta.access === "write" ? /* @__PURE__ */ jsxs5(Fragment, { children: [
      /* @__PURE__ */ jsx6("span", { className: "sep" }),
      /* @__PURE__ */ jsx6("button", { type: "button", onClick: onInsertAbove, title: "Ctrl+Alt+=", children: "Insert row above" }),
      /* @__PURE__ */ jsx6("button", { type: "button", onClick: onInsertBelow, title: "Ctrl+Alt+Shift+=", children: "Insert below" }),
      /* @__PURE__ */ jsx6("button", { type: "button", onClick: onDeleteRows, title: "Ctrl+Alt+\u2212", children: "Delete rows" }),
      /* @__PURE__ */ jsx6("button", { type: "button", onClick: onAddColumn, children: "Add column" }),
      /* @__PURE__ */ jsx6("button", { type: "button", onClick: onImport, children: "Import\u2026" }),
      /* @__PURE__ */ jsx6("button", { type: "button", onClick: onSnapshot, children: "Snapshot" })
    ] }) : null,
    !compact && meta.role !== "viewer" ? /* @__PURE__ */ jsx6("button", { type: "button", onClick: onForm, children: "Form\u2026" }) : null,
    !compact && meta.role !== "viewer" ? /* @__PURE__ */ jsx6("button", { type: "button", className: "primary", onClick: onShare, children: "Share link" }) : null,
    open === "filter" ? /* @__PURE__ */ jsx6(FilterEditor, { columns: meta.columns, filters: query.filters, onChange: (f) => onQuery({ ...query, filters: f }) }) : null,
    open === "sort" ? /* @__PURE__ */ jsx6(SortEditor, { columns: meta.columns, sorts: query.sorts, onChange: (s) => onQuery({ ...query, sorts: s }) }) : null,
    open === "cols" ? /* @__PURE__ */ jsx6("div", { className: "popover", role: "group", "aria-label": "Visible columns", children: meta.columns.map((c) => /* @__PURE__ */ jsxs5("label", { className: "check", children: [
      /* @__PURE__ */ jsx6("input", { type: "checkbox", checked: !ctl.hidden.has(c.id), onChange: (e) => e.target.checked ? ctl.showColumn(c.id) : ctl.hideColumn(c.id) }),
      c.name
    ] }, c.id)) }) : null
  ] });
}
function SortEditor({ columns, sorts, onChange }) {
  return /* @__PURE__ */ jsxs5("div", { className: "popover", role: "group", "aria-label": "Sort", children: [
    sorts.map((s, i) => /* @__PURE__ */ jsxs5("div", { className: "frow", children: [
      /* @__PURE__ */ jsx6("select", { value: s.col, onChange: (e) => onChange(sorts.map((x, j) => j === i ? { ...x, col: e.target.value } : x)), children: columns.map((c) => /* @__PURE__ */ jsx6("option", { value: c.id, children: c.name }, c.id)) }),
      /* @__PURE__ */ jsxs5("select", { value: s.dir, onChange: (e) => onChange(sorts.map((x, j) => j === i ? { ...x, dir: e.target.value } : x)), children: [
        /* @__PURE__ */ jsx6("option", { value: "asc", children: "A \u2192 Z, 1 \u2192 9, oldest first" }),
        /* @__PURE__ */ jsx6("option", { value: "desc", children: "Z \u2192 A, 9 \u2192 1, newest first" })
      ] }),
      /* @__PURE__ */ jsx6("button", { type: "button", onClick: () => onChange(sorts.filter((_, j) => j !== i)), "aria-label": "Remove sort", children: "Remove" })
    ] }, i)),
    sorts.length < 5 ? /* @__PURE__ */ jsx6("button", { type: "button", onClick: () => onChange([...sorts, { col: columns[0].id, dir: "asc" }]), children: "Add sort" }) : null
  ] });
}

// ../lattice/apps/web/src/components/FormulaBar.jsx
import { useEffect as useEffect3, useMemo as useMemo2, useRef as useRef3, useState as useState4 } from "react";

// ../lattice/apps/web/src/components/formulaAssist.js
function highlight(src) {
  const out = [];
  let last = 0;
  let error = null;
  let toks;
  try {
    toks = tokenize(src);
  } catch (e) {
    error = { pos: e.pos, message: e.message };
    toks = safePrefix(src, e.pos);
  }
  const depth = [];
  const unmatched = /* @__PURE__ */ new Set();
  for (const t of toks) {
    if (t.type === "eof") break;
    if (t.pos > last) out.push({ text: src.slice(last, t.pos), cls: "" });
    let cls = { num: "f-num", str: "f-str", ref: "f-ref", op: "f-op", comma: "f-op", dot: "f-op" }[t.type] || "";
    if (t.type === "ident") cls = FUNCTIONS[t.value.toUpperCase()] ? "f-fn" : /^(true|false)$/i.test(t.value) ? "f-num" : "f-ref";
    if (t.type === "lparen") depth.push(out.length);
    if (t.type === "rparen") {
      if (depth.length) depth.pop();
      else unmatched.add(out.length);
    }
    out.push({ text: src.slice(t.pos, t.end), cls });
    last = t.end;
  }
  for (const i of depth) unmatched.add(i);
  for (const i of unmatched) out[i] = { ...out[i], cls: `${out[i].cls} f-bad` };
  if (last < src.length) out.push({ text: src.slice(last), cls: error ? "f-bad" : "" });
  return { parts: out, error, unmatched: unmatched.size };
}
function safePrefix(src, pos) {
  try {
    return tokenize(src.slice(0, pos));
  } catch {
    return [{ type: "eof" }];
  }
}
function suggestions(src, caret, columns) {
  const before = src.slice(0, caret);
  const brace = /\{([^}]*)$/.exec(before);
  const word = brace ? brace[1] : (/[A-Za-z_][A-Za-z0-9_ ]*$/.exec(before)?.[0] || "").trimStart();
  if (!word && !brace) return { word: "", items: [] };
  const w = word.toLowerCase();
  const cols = columns.filter((c) => c.name.toLowerCase().includes(w)).slice(0, 6).map((c) => ({ kind: "column", label: c.name, insert: /^[A-Za-z_]\w*$/.test(c.name) && !brace ? c.name : `{${c.name}}` }));
  const fns = brace ? [] : Object.keys(FUNCTIONS).filter((f) => f.toLowerCase().startsWith(w)).slice(0, 6).map((f) => ({ kind: "function", label: f, insert: `${f}(`, desc: FUNCTIONS[f].desc }));
  return { word: brace ? `{${brace[1]}` : word, items: [...fns, ...cols] };
}
function signatureAt(src, caret) {
  let toks;
  try {
    toks = tokenize(src.slice(0, caret));
  } catch {
    return null;
  }
  const stack = [];
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (t.type === "lparen") stack.push({ fn: toks[i - 1]?.type === "ident" ? toks[i - 1].value.toUpperCase() : null, arg: 0 });
    else if (t.type === "rparen") stack.pop();
    else if (t.type === "comma" && stack.length) stack[stack.length - 1].arg++;
  }
  for (let i = stack.length - 1; i >= 0; i--) {
    const f = FUNCTIONS[stack[i].fn];
    if (f) return { name: stack[i].fn, sig: f.sig, desc: f.desc, arg: stack[i].arg };
  }
  return null;
}
function preview(src, schema, tableId, rowData) {
  if (!src.trim()) return { text: "" };
  let stored;
  try {
    stored = toStorage(src, schema, tableId);
  } catch (e) {
    return { error: `${e.message} (at character ${e.pos + 1})` };
  }
  if (stored.unknown.length) return { error: `There is no column called "${stored.unknown[0]}"` };
  let ast;
  try {
    ast = parse(stored.text);
  } catch (e) {
    return { error: `${e.message} (at character ${e.pos + 1})` };
  }
  if (stored.text.includes("}.{")) return { text: "Linked totals are calculated when you save", stored: stored.text };
  const cols = new Map(schema.tables[tableId].columns.map((c) => [c.id, c]));
  const v = evaluate(ast, {
    today: null,
    get: (id) => cols.has(id) ? readCell(cols.get(id), rowData?.[id] ?? null) : new FormulaError("#REF!", "deleted"),
    getLinked: () => []
  });
  if (v instanceof FormulaError) return { text: v.code, error: v.message, stored: stored.text };
  return { text: v === null ? "(blank)" : String(v?.toISO ? v.toISO() : v), stored: stored.text };
}

// ../lattice/apps/web/src/components/FormulaBar.jsx
import { jsx as jsx7, jsxs as jsxs6 } from "react/jsx-runtime";
function FormulaBar({ ctl, schema, tableId, onSaveFormula }) {
  const { r, c } = ctl.sel.active;
  const col = ctl.cols[c];
  const row = ctl.rowAt(r);
  const isFormula = col?.type === "formula";
  const shown = isFormula && col.formula ? toDisplay(col.formula, schema, tableId) : "";
  const [draft, setDraft] = useState4(null);
  const [caret, setCaret] = useState4(0);
  const [pick, setPick] = useState4(0);
  const [saving, setSaving] = useState4(null);
  const ref2 = useRef3(null);
  useEffect3(() => {
    setDraft(null);
    setSaving(null);
  }, [col?.id]);
  const text2 = draft ?? shown;
  const rowData = useMemo2(() => {
    if (!row) return null;
    const d = {};
    ctl.store.columns.forEach((id, i) => {
      d[id] = row.cells[i];
    });
    return d;
  }, [row, ctl.store.columns]);
  const hl = highlight(text2);
  const sug = draft !== null ? suggestions(text2, caret, schema.tables[tableId].columns) : { items: [] };
  const sig = draft !== null ? signatureAt(text2, caret) : null;
  const pv = draft !== null ? preview(text2, schema, tableId, rowData) : null;
  if (!col) return /* @__PURE__ */ jsx7("div", { className: "fbar" });
  if (!isFormula) {
    const v = ctl.get(r, c);
    return /* @__PURE__ */ jsxs6("div", { className: "fbar", children: [
      /* @__PURE__ */ jsxs6("span", { className: "fbar-ref", children: [
        col.name,
        " \xB7 row ",
        r + 1
      ] }),
      /* @__PURE__ */ jsx7("output", { className: "fbar-value", children: v === void 0 ? "\u2026" : clipboardText(col, v) })
    ] });
  }
  function accept(item) {
    const before = text2.slice(0, caret).slice(0, caret - sug.word.length);
    const next = before + item.insert + text2.slice(caret);
    setDraft(next);
    setPick(0);
    requestAnimationFrame(() => {
      const p = before.length + item.insert.length;
      ref2.current.setSelectionRange(p, p);
      setCaret(p);
    });
  }
  async function save() {
    setSaving("saving");
    try {
      await onSaveFormula(col, text2);
      setDraft(null);
      setSaving(null);
    } catch (e) {
      setSaving(e.message);
    }
  }
  function onKeyDown(e) {
    if (sug.items.length && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      e.preventDefault();
      setPick((p) => (p + (e.key === "ArrowDown" ? 1 : -1) + sug.items.length) % sug.items.length);
      return;
    }
    if (sug.items.length && (e.key === "Tab" || e.key === "Enter" && sug.word)) {
      e.preventDefault();
      accept(sug.items[pick]);
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      save();
    }
    if (e.key === "Escape") {
      setDraft(null);
      ctl.refocus?.();
    }
  }
  return /* @__PURE__ */ jsxs6("div", { className: "fbar formula", children: [
    /* @__PURE__ */ jsxs6("span", { className: "fbar-ref", children: [
      /* @__PURE__ */ jsx7("i", { children: "\u0192" }),
      " ",
      col.name
    ] }),
    /* @__PURE__ */ jsxs6("div", { className: "fx", children: [
      /* @__PURE__ */ jsxs6("pre", { className: "fx-hl", "aria-hidden": "true", children: [
        hl.parts.map((p, i) => /* @__PURE__ */ jsx7("span", { className: p.cls, children: p.text }, i)),
        " "
      ] }),
      /* @__PURE__ */ jsx7(
        "input",
        {
          ref: ref2,
          className: "fx-input",
          value: text2,
          spellCheck: false,
          "aria-label": `Formula for ${col.name}`,
          readOnly: col.access === "none" || ctl.readOnly,
          onChange: (e) => {
            setDraft(e.target.value);
            setCaret(e.target.selectionStart);
            setPick(0);
          },
          onKeyUp: (e) => setCaret(e.currentTarget.selectionStart),
          onClick: (e) => setCaret(e.currentTarget.selectionStart),
          onKeyDown
        }
      ),
      sug.items.length ? /* @__PURE__ */ jsx7("ul", { className: "fx-sug", role: "listbox", children: sug.items.map((s, i) => /* @__PURE__ */ jsxs6(
        "li",
        {
          role: "option",
          "aria-selected": i === pick,
          className: i === pick ? "on" : "",
          onMouseDown: (e) => {
            e.preventDefault();
            accept(s);
          },
          children: [
            /* @__PURE__ */ jsx7("b", { children: s.label }),
            " ",
            /* @__PURE__ */ jsx7("small", { children: s.kind === "function" ? s.desc : "column" })
          ]
        },
        s.kind + s.label
      )) }) : null
    ] }),
    /* @__PURE__ */ jsxs6("div", { className: "fx-info", "aria-live": "polite", children: [
      sig ? /* @__PURE__ */ jsxs6("span", { className: "fx-sig", children: [
        /* @__PURE__ */ jsx7("code", { children: sig.sig }),
        " \u2014 ",
        sig.desc
      ] }) : null,
      hl.unmatched ? /* @__PURE__ */ jsx7("span", { className: "fx-err", children: "Unmatched bracket" }) : null,
      pv?.error ? /* @__PURE__ */ jsx7("span", { className: "fx-err", children: pv.error }) : pv?.text ? /* @__PURE__ */ jsxs6("span", { className: "fx-prev", children: [
        "= ",
        pv.text,
        " ",
        /* @__PURE__ */ jsxs6("small", { children: [
          "(row ",
          r + 1,
          ")"
        ] })
      ] }) : null,
      draft !== null ? /* @__PURE__ */ jsx7("button", { type: "button", onClick: save, disabled: saving === "saving", children: "Save formula" }) : null,
      saving && saving !== "saving" ? /* @__PURE__ */ jsx7("span", { className: "fx-err", children: saving }) : null
    ] })
  ] });
}

// ../lattice/apps/web/src/components/HistoryPanel.jsx
import { useEffect as useEffect4, useRef as useRef4, useState as useState5 } from "react";

// ../lattice/apps/web/src/lib/api.js
var BASE = (import.meta.env?.VITE_API_URL || "").replace(/\/$/, "");
var ApiError = class extends Error {
  constructor(status, body) {
    super(body?.error?.message || `Request failed (${status})`);
    this.status = status;
    this.code = body?.error?.code;
    this.details = body?.error?.details;
  }
};
var session = {
  get token() {
    try {
      return sessionStorage.getItem("lattice.token");
    } catch {
      return null;
    }
  },
  set token(t) {
    try {
      if (t) sessionStorage.setItem("lattice.token", t);
      else sessionStorage.removeItem("lattice.token");
    } catch {
    }
  }
};
async function api(path, { method = "GET", body, signal, auth = true } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (auth && session.token) headers.Authorization = `Bearer ${session.token}`;
  let res;
  try {
    res = await fetch(`${BASE}/api${path}`, { method, headers, body: body === void 0 ? void 0 : JSON.stringify(body), signal });
  } catch (e) {
    if (e.name === "AbortError") throw e;
    const err = new Error("You appear to be offline");
    err.offline = true;
    throw err;
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && auth) {
      session.token = null;
      window.dispatchEvent(new Event("lattice:signedout"));
    }
    throw new ApiError(res.status, data);
  }
  return data;
}
function apiKeepalive(path, body) {
  return fetch(`${BASE}/api${path}`, {
    method: "POST",
    keepalive: true,
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.token}` }
  });
}

// ../lattice/apps/web/src/components/HistoryPanel.jsx
import { jsx as jsx8, jsxs as jsxs7 } from "react/jsx-runtime";
var when = (t) => new Date(t).toLocaleString(void 0, { dateStyle: "medium", timeStyle: "short" });
function HistoryPanel({ tableId, rowId, rowIndex, col, onClose, onRestored }) {
  const [items, setItems] = useState5(null);
  const [error, setError] = useState5(null);
  const ref2 = useRef4(null);
  useEffect4(() => {
    let live = true;
    api(`/tables/${tableId}/history/${rowId}/${col.id}`).then((r) => live && setItems(r.history)).catch((e) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [tableId, rowId, col.id]);
  useEffect4(() => {
    ref2.current?.focus();
  }, []);
  async function restore(h) {
    try {
      await api(`/tables/${tableId}/history/${h.id}/restore`, { method: "POST" });
      onRestored(h);
    } catch (e) {
      setError(e.message);
    }
  }
  const show = (v) => v === null || v === void 0 ? /* @__PURE__ */ jsx8("i", { children: "empty" }) : formatCell(col, v);
  return /* @__PURE__ */ jsxs7(
    "aside",
    {
      className: "panel",
      role: "dialog",
      "aria-label": `History of ${col.name}, row ${rowIndex + 1}`,
      tabIndex: -1,
      ref: ref2,
      onKeyDown: (e) => e.key === "Escape" && onClose(),
      children: [
        /* @__PURE__ */ jsxs7("header", { children: [
          /* @__PURE__ */ jsxs7("h2", { children: [
            col.name,
            " \xB7 row ",
            rowIndex + 1
          ] }),
          /* @__PURE__ */ jsx8("button", { type: "button", onClick: onClose, "aria-label": "Close history", children: "\xD7" })
        ] }),
        error ? /* @__PURE__ */ jsx8("p", { className: "error", children: error }) : null,
        !items && !error ? /* @__PURE__ */ jsx8("p", { children: "Loading\u2026" }) : null,
        items && !items.length ? /* @__PURE__ */ jsx8("p", { children: "No changes recorded for this cell in the last 90 days." }) : null,
        /* @__PURE__ */ jsx8("ol", { className: "history", children: items?.map((h) => /* @__PURE__ */ jsxs7("li", { children: [
          /* @__PURE__ */ jsxs7("div", { children: [
            /* @__PURE__ */ jsx8("b", { children: h.user_name || "Someone" }),
            " ",
            /* @__PURE__ */ jsx8("time", { children: when(h.at) })
          ] }),
          /* @__PURE__ */ jsxs7("div", { className: "change", children: [
            show(h.old),
            " \u2192 ",
            show(h.new)
          ] }),
          /* @__PURE__ */ jsxs7("button", { type: "button", onClick: () => restore(h), children: [
            "Restore \u201C",
            show(h.old),
            "\u201D"
          ] })
        ] }, h.id)) })
      ]
    }
  );
}

// ../lattice/apps/web/src/components/CommentsPanel.jsx
import { useEffect as useEffect5, useRef as useRef5, useState as useState6 } from "react";
import { jsx as jsx9, jsxs as jsxs8 } from "react/jsx-runtime";
var when2 = (t) => new Date(t).toLocaleString(void 0, { dateStyle: "medium", timeStyle: "short" });
function CommentsPanel({ tableId, rowId, rowIndex, col, onClose, onChanged }) {
  const [items, setItems] = useState6(null);
  const [text2, setText] = useState6("");
  const [error, setError] = useState6(null);
  const box = useRef5(null);
  const load = () => api(`/tables/${tableId}/comments/${rowId}/${col.id}`).then((r) => setItems(r.comments)).catch((e) => setError(e.message));
  useEffect5(() => {
    load();
    box.current?.focus();
  }, [rowId, col.id]);
  async function post(e) {
    e.preventDefault();
    if (!text2.trim()) return;
    try {
      const c = await api(`/tables/${tableId}/comments`, { method: "POST", body: { row: rowId, col: col.id, body: text2 } });
      setText("");
      await load();
      onChanged();
      if (c.mentions.length) setError(null);
    } catch (x) {
      setError(x.message);
    }
  }
  async function resolve(id) {
    try {
      await api(`/tables/${tableId}/comments/${id}/resolve`, { method: "POST" });
      await load();
      onChanged();
    } catch (x) {
      setError(x.message);
    }
  }
  return /* @__PURE__ */ jsxs8("aside", { className: "panel", role: "dialog", "aria-label": `Comments on ${col.name}${rowIndex >= 0 ? `, row ${rowIndex + 1}` : ""}`, onKeyDown: (e) => e.key === "Escape" && onClose(), children: [
    /* @__PURE__ */ jsxs8("header", { children: [
      /* @__PURE__ */ jsxs8("h2", { children: [
        "Comments \xB7 ",
        col.name,
        rowIndex >= 0 ? ` \xB7 row ${rowIndex + 1}` : ""
      ] }),
      /* @__PURE__ */ jsx9("button", { type: "button", onClick: onClose, "aria-label": "Close comments", children: "\xD7" })
    ] }),
    !items ? /* @__PURE__ */ jsx9("p", { children: "Loading\u2026" }) : null,
    items && !items.length ? /* @__PURE__ */ jsx9("p", { className: "hint", children: "No comments yet." }) : null,
    /* @__PURE__ */ jsx9("ol", { className: "history", children: items?.map((c) => /* @__PURE__ */ jsxs8("li", { className: c.resolved_at ? "resolved" : "", children: [
      /* @__PURE__ */ jsxs8("div", { children: [
        /* @__PURE__ */ jsx9("b", { children: c.author }),
        " ",
        /* @__PURE__ */ jsx9("time", { children: when2(c.created_at) })
      ] }),
      /* @__PURE__ */ jsx9("div", { className: "comment-body", children: c.body }),
      c.resolved_at ? /* @__PURE__ */ jsx9("small", { children: "Resolved" }) : /* @__PURE__ */ jsx9("button", { type: "button", onClick: () => resolve(c.id), children: "Resolve" })
    ] }, c.id)) }),
    /* @__PURE__ */ jsxs8("form", { onSubmit: post, className: "stack", children: [
      /* @__PURE__ */ jsxs8("label", { children: [
        "Add a comment ",
        /* @__PURE__ */ jsx9(
          "textarea",
          {
            ref: box,
            rows: 3,
            value: text2,
            onChange: (e) => setText(e.target.value),
            onKeyDown: (e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) post(e);
            },
            placeholder: "Use @Name to notify someone"
          }
        )
      ] }),
      /* @__PURE__ */ jsxs8("button", { type: "submit", className: "primary", children: [
        "Comment ",
        /* @__PURE__ */ jsx9("small", { children: "(Ctrl+Enter)" })
      ] })
    ] }),
    error ? /* @__PURE__ */ jsx9("p", { className: "error", children: error }) : null
  ] });
}

// ../lattice/apps/web/src/components/ChartPanel.jsx
import { useEffect as useEffect6, useState as useState8, useSyncExternalStore as useSyncExternalStore2 } from "react";

// ../lattice/apps/web/src/components/BarChart.jsx
import { useState as useState7 } from "react";
import { Fragment as Fragment2, jsx as jsx10, jsxs as jsxs9 } from "react/jsx-runtime";
var BAR = 20;
var GAP = 10;
var LABEL_W = 150;
var VALUE_W = 90;
var PAD = 8;
function barPath(x0, y, w, h, r = 4) {
  if (w <= 0) return "";
  const rr = Math.min(r, w, h / 2);
  return `M${x0},${y}H${x0 + w - rr}Q${x0 + w},${y} ${x0 + w},${y + rr}V${y + h - rr}Q${x0 + w},${y + h} ${x0 + w - rr},${y + h}H${x0}Z`;
}
function BarChart({ title, bars, format, width = 520 }) {
  const [hover, setHover] = useState7(null);
  const [asTable, setAsTable] = useState7(false);
  const max = Math.max(0, ...bars.map((b) => b.value));
  const plotW = width - LABEL_W - VALUE_W - PAD * 2;
  const h = bars.length * (BAR + GAP) + PAD * 2;
  const x0 = LABEL_W + PAD;
  const sum2 = bars.reduce((t, b) => t + Math.max(0, b.value), 0);
  const share = (b) => sum2 > 0 ? `${Math.round(b.value / sum2 * 1e3) / 10}%` : "\u2014";
  const label = (b) => b.key === null ? "(empty)" : b.other ? `Other (${b.groups} groups)` : b.key;
  const summary = bars.length ? `${title}. ${bars.length} bars. Largest: ${label(bars.reduce((a, b) => b.value > a.value ? b : a))}.` : `${title}. No data.`;
  return /* @__PURE__ */ jsxs9("figure", { className: "chart", children: [
    /* @__PURE__ */ jsxs9("figcaption", { children: [
      /* @__PURE__ */ jsx10("span", { children: title }),
      /* @__PURE__ */ jsx10("button", { type: "button", className: "link", onClick: () => setAsTable((t) => !t), "aria-pressed": asTable, children: asTable ? "Show chart" : "Show as table" })
    ] }),
    !asTable && bars.length ? (
      // Hover/focus readout on its own line: it can never cover another bar's value.
      /* @__PURE__ */ jsx10("p", { className: "readout", "aria-live": "polite", children: hover !== null && bars[hover] ? /* @__PURE__ */ jsxs9(Fragment2, { children: [
        /* @__PURE__ */ jsx10("b", { children: label(bars[hover]) }),
        " \xB7 ",
        format(bars[hover].value),
        " \xB7 ",
        bars[hover].n.toLocaleString(),
        " rows \xB7 ",
        share(bars[hover]),
        " of the total"
      ] }) : /* @__PURE__ */ jsx10("span", { className: "hint", children: "Hover or Tab through the bars for row counts and shares." }) })
    ) : null,
    asTable || !bars.length ? /* @__PURE__ */ jsxs9("table", { className: "list chart-table", children: [
      /* @__PURE__ */ jsx10("thead", { children: /* @__PURE__ */ jsxs9("tr", { children: [
        /* @__PURE__ */ jsx10("th", { scope: "col", children: "Group" }),
        /* @__PURE__ */ jsx10("th", { scope: "col", className: "num", children: "Value" }),
        /* @__PURE__ */ jsx10("th", { scope: "col", className: "num", children: "Rows" })
      ] }) }),
      /* @__PURE__ */ jsx10("tbody", { children: bars.map((b) => /* @__PURE__ */ jsxs9("tr", { children: [
        /* @__PURE__ */ jsx10("td", { children: label(b) }),
        /* @__PURE__ */ jsx10("td", { className: "num", children: format(b.value) }),
        /* @__PURE__ */ jsx10("td", { className: "num", children: b.n.toLocaleString() })
      ] }, label(b))) })
    ] }) : /* @__PURE__ */ jsx10("div", { className: "chart-plot", children: /* @__PURE__ */ jsxs9("svg", { width, height: h, role: "img", "aria-label": summary, onMouseLeave: () => setHover(null), children: [
      /* @__PURE__ */ jsx10("line", { x1: x0, x2: x0, y1: PAD - 2, y2: h - PAD + 2, className: "axis" }),
      bars.map((b, i) => {
        const y = PAD + i * (BAR + GAP);
        const w = max > 0 ? Math.max(0, b.value / max * plotW) : 0;
        return /* @__PURE__ */ jsxs9(
          "g",
          {
            tabIndex: 0,
            role: "img",
            "aria-label": `${label(b)}: ${format(b.value)}, ${b.n} rows`,
            onMouseEnter: () => setHover(i),
            onFocus: () => setHover(i),
            onBlur: () => setHover(null),
            className: hover === i ? "on" : "",
            children: [
              /* @__PURE__ */ jsx10("rect", { x: 0, y: y - GAP / 2, width, height: BAR + GAP, className: "hit" }),
              /* @__PURE__ */ jsx10("text", { x: LABEL_W, y: y + BAR / 2, className: "lab", textAnchor: "end", dominantBaseline: "central", children: trim(label(b), 22) }),
              /* @__PURE__ */ jsx10("path", { d: barPath(x0, y, w, BAR), className: b.other ? "bar other" : "bar" }),
              /* @__PURE__ */ jsx10("text", { x: x0 + w + 6, y: y + BAR / 2, className: "val", dominantBaseline: "central", children: format(b.value) })
            ]
          },
          label(b)
        );
      })
    ] }) })
  ] });
}
var trim = (s, n) => s.length > n ? `${s.slice(0, n - 1)}\u2026` : s;

// ../lattice/apps/web/src/components/ChartPanel.jsx
import { jsx as jsx11, jsxs as jsxs10 } from "react/jsx-runtime";
var AGG = { count: "Number of rows", sum: "Total", avg: "Average" };
function ChartPanel({ tableId, columns, query, store, initial, onSave, onClose }) {
  const groupable = columns.filter((c) => ["text", "select", "checkbox", "date"].includes(typeOfCol(c)));
  const numeric = columns.filter((c) => typeOfCol(c) === "number");
  const [cfg, setCfg] = useState8(initial || { groupBy: groupable.find((c) => c.type === "select")?.id || groupable[0]?.id, measure: numeric[0]?.id || null, agg: "count" });
  const [data, setData] = useState8(null);
  const [error, setError] = useState8(null);
  const version = useSyncExternalStore2((cb) => store.subscribe(cb), () => store.dataVersion || 0);
  const [tick, setTick] = useState8(0);
  useEffect6(() => {
    const t = setTimeout(() => setTick((x) => x + 1), 1500);
    return () => clearTimeout(t);
  }, [version]);
  useEffect6(() => {
    if (!cfg.groupBy) return;
    let live = true;
    api(`/tables/${tableId}/aggregate`, { method: "POST", body: { ...cfg, measure: cfg.agg === "count" ? null : cfg.measure, filters: query.filters } }).then((d) => {
      if (live) {
        setData(d);
        setError(null);
      }
    }).catch((e) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [tableId, cfg, query.filters, tick]);
  const g = columns.find((c) => c.id === cfg.groupBy);
  const m = columns.find((c) => c.id === cfg.measure);
  const title = `${AGG[cfg.agg]}${cfg.agg !== "count" && m ? ` of ${m.name}` : ""} by ${g?.name || "\u2026"}${typeOfCol(g || {}) === "date" ? " (month)" : ""}`;
  const format = (v) => formatNumberDisplay(v, { precision: cfg.agg === "count" ? 0 : m?.options?.percent ? 1 : 2, percent: cfg.agg !== "count" && m?.options?.percent });
  return /* @__PURE__ */ jsxs10("aside", { className: "panel wide", role: "dialog", "aria-label": "Chart", onKeyDown: (e) => e.key === "Escape" && onClose(), children: [
    /* @__PURE__ */ jsxs10("header", { children: [
      /* @__PURE__ */ jsx11("h2", { children: "Chart" }),
      /* @__PURE__ */ jsx11("button", { type: "button", onClick: onClose, "aria-label": "Close chart", children: "\xD7" })
    ] }),
    /* @__PURE__ */ jsxs10("div", { className: "frow", children: [
      /* @__PURE__ */ jsx11("select", { "aria-label": "Measure", value: cfg.agg, onChange: (e) => setCfg({ ...cfg, agg: e.target.value }), children: Object.entries(AGG).map(([k, l]) => /* @__PURE__ */ jsx11("option", { value: k, disabled: k !== "count" && !numeric.length, children: l }, k)) }),
      cfg.agg !== "count" ? /* @__PURE__ */ jsx11("select", { "aria-label": "Of column", value: cfg.measure || "", onChange: (e) => setCfg({ ...cfg, measure: e.target.value }), children: numeric.map((c) => /* @__PURE__ */ jsx11("option", { value: c.id, children: c.name }, c.id)) }) : null,
      /* @__PURE__ */ jsx11("span", { children: "by" }),
      /* @__PURE__ */ jsx11("select", { "aria-label": "Group by", value: cfg.groupBy || "", onChange: (e) => setCfg({ ...cfg, groupBy: e.target.value }), children: groupable.map((c) => /* @__PURE__ */ jsx11("option", { value: c.id, children: c.name }, c.id)) })
    ] }),
    query.filters.length ? /* @__PURE__ */ jsxs10("p", { className: "hint", children: [
      "Using this view\u2019s ",
      query.filters.length,
      " filter",
      query.filters.length > 1 ? "s" : "",
      "."
    ] }) : null,
    error ? /* @__PURE__ */ jsx11("p", { className: "error", children: error }) : null,
    data ? /* @__PURE__ */ jsx11(BarChart, { title, bars: data.bars, format }) : /* @__PURE__ */ jsx11("p", { children: "Loading\u2026" }),
    /* @__PURE__ */ jsx11("button", { type: "button", onClick: () => onSave(cfg), children: "Save chart with this view" })
  ] });
}

// ../lattice/apps/web/src/components/ImportDialog.jsx
import { useState as useState9 } from "react";

// ../lattice/packages/shared/src/import/zip.js
var ImportError = class extends Error {
};
var MAX_UNCOMPRESSED = 150 * 1024 * 1024;
function listEntries(buf) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (dv.getUint32(i, true) === 101010256) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new ImportError("This is not an .xlsx file (no zip directory found)");
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const out = /* @__PURE__ */ new Map();
  const dec = new TextDecoder();
  for (let n = 0; n < count; n++) {
    if (dv.getUint32(p, true) !== 33639248) throw new ImportError("Damaged zip directory");
    const method = dv.getUint16(p + 10, true);
    const csize = dv.getUint32(p + 20, true);
    const usize = dv.getUint32(p + 24, true);
    const nameLen = dv.getUint16(p + 28, true);
    const extraLen = dv.getUint16(p + 30, true);
    const commentLen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const name = dec.decode(buf.subarray(p + 46, p + 46 + nameLen));
    out.set(name, { method, csize, usize, local });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}
async function readEntry(buf, entry, budget = { left: MAX_UNCOMPRESSED }) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const start = entry.local + 30 + dv.getUint16(entry.local + 26, true) + dv.getUint16(entry.local + 28, true);
  const data = buf.subarray(start, start + entry.csize);
  if (entry.usize > budget.left) throw new ImportError("The file expands to more than 150 MB; split it into smaller files");
  budget.left -= entry.usize;
  if (entry.method === 0) return new TextDecoder().decode(data);
  if (entry.method !== 8) throw new ImportError(`Unsupported compression in the file (${entry.method})`);
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  const out = new Uint8Array(await new Response(stream).arrayBuffer());
  if (out.length > entry.usize + 1024) throw new ImportError("The file is not what its directory says it is");
  return new TextDecoder().decode(out);
}

// ../lattice/packages/shared/src/import/xlsx.js
var MAX_ROWS = 5e4;
var MAX_COLS = 300;
var DATE_IDS = /* @__PURE__ */ new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47]);
var ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
var unxml = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENT[e] ?? m);
var attr = (tag, name) => {
  const m = new RegExp(`\\s${name}="([^"]*)"`).exec(tag);
  return m ? unxml(m[1]) : null;
};
var texts = (xml) => [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>|<t\s*\/>/g)].map((m) => unxml(m[1] || "")).join("");
function colIndex(ref2) {
  const letters = (/^[A-Z]+/.exec(ref2) || [""])[0];
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}
function serialToISO(serial, date1904 = false) {
  const days2 = Math.floor(serial) + (date1904 ? 1462 : 0);
  const ms = Date.UTC(1899, 11, 30) + days2 * 864e5;
  return new Date(ms).toISOString().slice(0, 10);
}
function dateStyles(stylesXml) {
  if (!stylesXml) return [];
  const custom = /* @__PURE__ */ new Map();
  for (const m of stylesXml.matchAll(/<numFmt\s[^>]*>/g)) {
    const code = (attr(m[0], "formatCode") || "").replace(/"[^"]*"|\[[^\]]*\]|\\./g, "");
    custom.set(Number(attr(m[0], "numFmtId")), /[dmy]/i.test(code) && !/^[hms:.\s]*$/i.test(code));
  }
  const xfs = /<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/.exec(stylesXml);
  if (!xfs) return [];
  return [...xfs[1].matchAll(/<xf\s[^>]*?\/?>/g)].map((m) => {
    const id = Number(attr(m[0], "numFmtId") || 0);
    return DATE_IDS.has(id) || custom.get(id) === true;
  });
}
async function readXlsx(bytes) {
  const buf = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const entries = listEntries(buf);
  const budget = { left: 150 * 1024 * 1024 };
  const get = async (name) => entries.has(name) ? readEntry(buf, entries.get(name), budget) : null;
  const workbook = await get("xl/workbook.xml");
  if (!workbook) throw new ImportError("This zip is not an Excel workbook");
  const date1904 = /date1904="(1|true)"/.test(workbook);
  const sheetName = attr(/<sheet\s[^>]*>/.exec(workbook)?.[0] || "", "name") || "Sheet1";
  const rels = await get("xl/_rels/workbook.xml.rels") || "";
  const rid = attr(/<sheet\s[^>]*>/.exec(workbook)?.[0] || "", "r:id");
  const target = [...rels.matchAll(/<Relationship\s[^>]*>/g)].map((m) => m[0]).find((t) => attr(t, "Id") === rid);
  const path = target ? `xl/${attr(target, "Target").replace(/^\/?xl\//, "")}` : "xl/worksheets/sheet1.xml";
  const sheet = await get(path);
  if (!sheet) throw new ImportError("The first worksheet is missing");
  const shared = [...(await get("xl/sharedStrings.xml") || "").matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => texts(m[1]));
  const isDate = dateStyles(await get("xl/styles.xml"));
  const rows = [];
  let width = 0;
  for (const rm of sheet.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>|<row\b([^>]*)\/>/g)) {
    const rr = Number(attr(rm[1] || rm[3] || "", "r")) - 1;
    const r = Number.isInteger(rr) && rr >= 0 ? rr : rows.length;
    if (r >= MAX_ROWS + 1) throw new ImportError(`More than ${MAX_ROWS.toLocaleString()} rows; split the file`);
    const row = [];
    for (const cm of (rm[2] || "").matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref2 = attr(cm[1], "r");
      const t = attr(cm[1], "t");
      const s = Number(attr(cm[1], "s") || 0);
      const ci = ref2 ? colIndex(ref2) : -1;
      const c = ci < 0 ? row.length : ci;
      if (c >= MAX_COLS) throw new ImportError(`More than ${MAX_COLS} columns`);
      const body = cm[2] || "";
      const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1];
      let val = "";
      if (t === "s") val = shared[Number(v)] ?? "";
      else if (t === "inlineStr") val = texts(body);
      else if (t === "str") val = unxml(v ?? "");
      else if (t === "b") val = v === "1" ? "TRUE" : "FALSE";
      else if (t === "e") val = unxml(v ?? "");
      else if (v !== void 0) val = isDate[s] ? serialToISO(Number(v), date1904) : String(Number(v));
      row[c] = val;
      width = Math.max(width, c + 1);
    }
    rows[r] = row;
  }
  const matrix = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i] || [];
    matrix.push(Array.from({ length: width }, (_, j) => row[j] ?? ""));
  }
  while (matrix.length && matrix[matrix.length - 1].every((x) => x === "")) matrix.pop();
  return { sheet: sheetName, rows: matrix };
}

// ../lattice/packages/shared/src/import/plan.js
var norm2 = (s) => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "");
function parseCsv(text2) {
  const first = text2.split(/\r?\n/, 1)[0] || "";
  const delim = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ";" : first.includes("	") ? "	" : ",";
  return parseDelimited(text2.replace(/^﻿/, ""), delim);
}
function autoMap(header, columns) {
  const writable = columns.filter((c) => c.access === "write" && !["formula", "link"].includes(c.type));
  const used = /* @__PURE__ */ new Set();
  return header.map((h) => {
    const c = writable.find((x) => !used.has(x.id) && norm2(x.name) === norm2(h));
    if (c) {
      used.add(c.id);
      return c.id;
    }
    return null;
  });
}
function planImport(rows, mapping, columns, { hasHeader = true } = {}) {
  const byId = new Map(columns.map((c) => [c.id, c]));
  const body = hasHeader ? rows.slice(1) : rows;
  const stats = mapping.map((id) => id ? { col: id, ok: 0, empty: 0, failed: 0, examples: [] } : null);
  const data = body.map((row, i) => {
    const d = {};
    mapping.forEach((id, j) => {
      if (!id) return;
      const raw = row[j] ?? "";
      const st = stats[j];
      if (String(raw).trim() === "") {
        st.empty++;
        return;
      }
      const r = parseInput(byId.get(id), raw);
      if (r.ok) {
        if (r.value !== null) d[id] = r.value;
        st.ok++;
      } else {
        st.failed++;
        if (st.examples.length < 5) st.examples.push({ row: i + (hasHeader ? 2 : 1), value: String(raw).slice(0, 60), reason: r.reason });
      }
    });
    return d;
  }).filter((d) => Object.keys(d).length > 0);
  return { data, stats, skippedEmptyRows: body.length - data.length, failed: stats.reduce((n, s) => n + (s?.failed || 0), 0) };
}

// ../lattice/apps/web/src/components/ImportDialog.jsx
import { Fragment as Fragment3, jsx as jsx12, jsxs as jsxs11 } from "react/jsx-runtime";
var MAX_BYTES = 20 * 1024 * 1024;
var BATCH = 1e3;
function ImportDialog({ ctl, columns, onClose, onDone }) {
  const [file, setFile] = useState9(null);
  const [map, setMap] = useState9([]);
  const [hasHeader, setHasHeader] = useState9(true);
  const [busy, setBusy] = useState9(null);
  const [error, setError] = useState9(null);
  const targets = columns.filter((c) => c.access === "write" && !["formula", "link"].includes(c.type));
  async function pick(e) {
    const f = e.target.files?.[0];
    setError(null);
    setFile(null);
    if (!f) return;
    if (f.size > MAX_BYTES) {
      setError("The file is larger than 20 MB. Split it, or save only the sheet you need.");
      return;
    }
    try {
      const rows = /\.xlsx$/i.test(f.name) ? (await readXlsx(new Uint8Array(await f.arrayBuffer()))).rows : parseCsv(await f.text());
      if (!rows.length) throw new ImportError("The file is empty");
      setFile({ name: f.name, rows });
      setMap(autoMap(rows[0], columns));
    } catch (x) {
      setError(x instanceof ImportError ? x.message : `Could not read the file: ${x.message}`);
    }
  }
  const plan = file ? planImport(file.rows, map, columns, { hasHeader }) : null;
  const header = file ? hasHeader ? file.rows[0] : file.rows[0].map((_, i) => `Column ${i + 1}`) : [];
  async function run() {
    const ids = [];
    try {
      for (let i = 0; i < plan.data.length; i += BATCH) {
        setBusy(`Importing\u2026 ${i.toLocaleString()} of ${plan.data.length.toLocaleString()} rows`);
        const chunk = plan.data.slice(i, i + BATCH);
        const res = await ctl.host.insertRows({ count: chunk.length, data: chunk });
        ids.push(...res.rows.map((r) => r.id));
      }
      ctl.undoStack.push({ label: `Import ${ids.length} rows`, cells: [], selBefore: ctl.sel, structural: {
        undo: () => ctl.host.deleteRows(ids).then(() => ctl.reload()),
        redo: () => ctl.host.restoreRows(ids).then(() => ctl.reload())
      } });
      await ctl.reload();
      onDone(`Imported ${ids.length.toLocaleString()} rows from ${file.name}${plan.failed ? ` \xB7 ${plan.failed} cells left empty because they did not fit` : ""}. Ctrl+Z undoes the import.`);
    } catch (x) {
      setBusy(null);
      setError(`Stopped after ${ids.length} rows: ${x.message}. ${ids.length ? "Ctrl+Z removes the rows already imported." : ""}`);
      if (ids.length) ctl.undoStack.push({ label: `Partial import`, cells: [], selBefore: ctl.sel, structural: { undo: () => ctl.host.deleteRows(ids).then(() => ctl.reload()), redo: () => ctl.host.restoreRows(ids).then(() => ctl.reload()) } });
    }
  }
  return /* @__PURE__ */ jsxs11("aside", { className: "panel wide", role: "dialog", "aria-label": "Import rows", onKeyDown: (e) => e.key === "Escape" && !busy && onClose(), children: [
    /* @__PURE__ */ jsxs11("header", { children: [
      /* @__PURE__ */ jsx12("h2", { children: "Import rows" }),
      /* @__PURE__ */ jsx12("button", { type: "button", onClick: onClose, disabled: !!busy, "aria-label": "Close", children: "\xD7" })
    ] }),
    /* @__PURE__ */ jsxs11("label", { children: [
      "File (.xlsx or .csv) ",
      /* @__PURE__ */ jsx12("input", { type: "file", accept: ".xlsx,.csv,.tsv,.txt", onChange: pick, disabled: !!busy })
    ] }),
    file ? /* @__PURE__ */ jsxs11(Fragment3, { children: [
      /* @__PURE__ */ jsxs11("label", { className: "check", children: [
        /* @__PURE__ */ jsx12("input", { type: "checkbox", checked: hasHeader, onChange: (e) => setHasHeader(e.target.checked) }),
        " First row is headers"
      ] }),
      /* @__PURE__ */ jsxs11("table", { className: "list", children: [
        /* @__PURE__ */ jsx12("thead", { children: /* @__PURE__ */ jsxs11("tr", { children: [
          /* @__PURE__ */ jsx12("th", { children: "In the file" }),
          /* @__PURE__ */ jsx12("th", { children: "Goes to" }),
          /* @__PURE__ */ jsx12("th", { className: "num", children: "OK" }),
          /* @__PURE__ */ jsx12("th", { className: "num", children: "Won\u2019t fit" })
        ] }) }),
        /* @__PURE__ */ jsx12("tbody", { children: header.map((h, j) => {
          const st = plan.stats[j];
          return /* @__PURE__ */ jsxs11("tr", { children: [
            /* @__PURE__ */ jsxs11("td", { children: [
              h || /* @__PURE__ */ jsx12("i", { children: "(no name)" }),
              /* @__PURE__ */ jsx12("br", {}),
              /* @__PURE__ */ jsx12("small", { className: "hint", children: String(file.rows[hasHeader ? 1 : 0]?.[j] ?? "").slice(0, 30) })
            ] }),
            /* @__PURE__ */ jsx12("td", { children: /* @__PURE__ */ jsxs11("select", { "aria-label": `Column for ${h}`, value: map[j] || "", onChange: (e) => setMap(map.map((x, k) => k === j ? e.target.value || null : x)), children: [
              /* @__PURE__ */ jsx12("option", { value: "", children: "Don\u2019t import" }),
              targets.map((c) => /* @__PURE__ */ jsxs11("option", { value: c.id, disabled: map.includes(c.id) && map[j] !== c.id, children: [
                c.name,
                " (",
                c.type,
                ")"
              ] }, c.id))
            ] }) }),
            /* @__PURE__ */ jsx12("td", { className: "num", children: st ? st.ok.toLocaleString() : "" }),
            /* @__PURE__ */ jsx12("td", { className: "num", children: st?.failed ? /* @__PURE__ */ jsx12("span", { className: "error", title: st.examples.map((x) => `row ${x.row}: ${x.reason}`).join("\n"), children: st.failed.toLocaleString() }) : st ? 0 : "" })
          ] }, j);
        }) })
      ] }),
      plan.failed ? /* @__PURE__ */ jsxs11("div", { className: "hint", children: [
        /* @__PURE__ */ jsxs11("p", { children: [
          plan.failed,
          " cells do not fit their column and will be left empty \u2014 for example:"
        ] }),
        /* @__PURE__ */ jsx12("ul", { children: plan.stats.filter((s) => s?.failed).flatMap((s) => s.examples.slice(0, 2)).slice(0, 5).map((x, i) => /* @__PURE__ */ jsxs11("li", { children: [
          "row ",
          x.row,
          ": ",
          x.reason
        ] }, i)) })
      ] }) : null,
      /* @__PURE__ */ jsx12("button", { type: "button", className: "primary", disabled: !plan.data.length || !!busy, onClick: run, children: busy || `Import ${plan.data.length.toLocaleString()} rows` })
    ] }) : null,
    error ? /* @__PURE__ */ jsx12("p", { className: "error", role: "alert", children: error }) : null
  ] });
}

// ../lattice/apps/web/src/components/FormatPanel.jsx
import { useState as useState10 } from "react";
import { jsx as jsx13, jsxs as jsxs12 } from "react/jsx-runtime";
var STYLES = [["bad", "Red tint + \u201C!\u201D"], ["warn", "Amber tint"], ["good", "Green tint"], ["bold", "Bold"], ["muted", "Greyed out"]];
function FormatPanel({ ctl, meta, rules, onSave, onClose }) {
  const schema = { tables: { [meta.table.id]: { id: meta.table.id, name: meta.table.name, columns: meta.columns } } };
  const [list, setList] = useState10(() => (rules || []).map((r) => ({ ...r, formula: toDisplay(r.formula, schema, meta.table.id) })));
  const [error, setError] = useState10(null);
  const set = (i, patch) => setList(list.map((r, j) => j === i ? { ...r, ...patch } : r));
  const check = (r) => {
    try {
      const st = toStorage(r.formula, schema, meta.table.id);
      if (st.unknown.length) return `No column called \u201C${st.unknown[0]}\u201D`;
      parse(st.text);
      return null;
    } catch (e) {
      return e.message;
    }
  };
  function preview2(next) {
    const stored = next.filter((r) => !check(r)).map((r) => ({ ...r, formula: toStorage(r.formula, schema, meta.table.id).text }));
    ctl.setRules(stored);
    void compileRules;
  }
  async function save() {
    const bad = list.map(check).findIndex(Boolean);
    if (bad >= 0) {
      setError(`Rule ${bad + 1}: ${check(list[bad])}`);
      return;
    }
    try {
      await onSave(list);
      setError(null);
    } catch (e) {
      setError(e.message);
    }
  }
  const update = (next) => {
    setList(next);
    preview2(next);
  };
  return /* @__PURE__ */ jsxs12("aside", { className: "panel wide", role: "dialog", "aria-label": "Conditional formatting", onKeyDown: (e) => e.key === "Escape" && onClose(), children: [
    /* @__PURE__ */ jsxs12("header", { children: [
      /* @__PURE__ */ jsx13("h2", { children: "Conditional formatting" }),
      /* @__PURE__ */ jsx13("button", { type: "button", onClick: onClose, "aria-label": "Close", children: "\xD7" })
    ] }),
    /* @__PURE__ */ jsxs12("p", { className: "hint", children: [
      "The first rule that matches a cell wins. Empty cells are never formatted. Conditions are formulas: ",
      /* @__PURE__ */ jsx13("code", { children: "{Margin %} < 15%" }),
      ", ",
      /* @__PURE__ */ jsx13("code", { children: "Delivery < TODAY()" }),
      "."
    ] }),
    list.map((r, i) => /* @__PURE__ */ jsxs12("div", { className: "rule-row", children: [
      /* @__PURE__ */ jsx13("select", { "aria-label": "Column", value: r.col, onChange: (e) => update(list.map((x, j) => j === i ? { ...x, col: e.target.value } : x)), children: meta.columns.map((c) => /* @__PURE__ */ jsx13("option", { value: c.id, children: c.name }, c.id)) }),
      /* @__PURE__ */ jsx13("input", { "aria-label": "Condition", className: "mono", value: r.formula, onChange: (e) => set(i, { formula: e.target.value }), onBlur: () => preview2(list) }),
      /* @__PURE__ */ jsx13("select", { "aria-label": "Style", value: r.style, onChange: (e) => update(list.map((x, j) => j === i ? { ...x, style: e.target.value } : x)), children: STYLES.map(([k, l]) => /* @__PURE__ */ jsx13("option", { value: k, children: l }, k)) }),
      /* @__PURE__ */ jsx13("input", { "aria-label": "Name (read by screen readers)", placeholder: "Name, e.g. Thin margin", value: r.name || "", onChange: (e) => set(i, { name: e.target.value }) }),
      /* @__PURE__ */ jsx13("button", { type: "button", onClick: () => update(list.filter((_, j) => j !== i)), "aria-label": `Remove rule ${i + 1}`, children: "Remove" }),
      check(r) ? /* @__PURE__ */ jsx13("span", { className: "error", children: check(r) }) : null
    ] }, i)),
    list.length < 10 ? /* @__PURE__ */ jsx13("button", { type: "button", onClick: () => update([...list, { col: meta.columns[0].id, formula: "", style: "bad", name: "" }]), children: "Add rule" }) : null,
    /* @__PURE__ */ jsx13("button", { type: "button", className: "primary", onClick: save, children: "Save rules with this view" }),
    error ? /* @__PURE__ */ jsx13("p", { className: "error", role: "alert", children: error }) : null
  ] });
}

// ../lattice/apps/web/src/components/FormDialog.jsx
import { useState as useState11 } from "react";
import { Fragment as Fragment4, jsx as jsx14, jsxs as jsxs13 } from "react/jsx-runtime";
var OK = /* @__PURE__ */ new Set(["text", "number", "date", "checkbox", "select"]);
function FormDialog({ tableId, columns, onClose }) {
  const usable = columns.filter((c) => c.access === "write" && OK.has(c.type));
  const [title, setTitle] = useState11("");
  const [intro, setIntro] = useState11("");
  const [picked, setPicked] = useState11(() => new Set(usable.slice(0, 5).map((c) => c.id)));
  const [required, setRequired] = useState11(() => new Set(usable.slice(0, 1).map((c) => c.id)));
  const [link, setLink] = useState11(null);
  const [error, setError] = useState11(null);
  const toggle2 = (set, setter, id) => {
    const n = new Set(set);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    setter(n);
  };
  async function create() {
    try {
      setLink(await api(`/tables/${tableId}/forms`, { method: "POST", body: { title, intro, columns: usable.filter((c) => picked.has(c.id)).map((c) => c.id), required: [...required] } }));
    } catch (e) {
      setError(e.message);
    }
  }
  return /* @__PURE__ */ jsxs13("aside", { className: "panel wide", role: "dialog", "aria-label": "Public form", onKeyDown: (e) => e.key === "Escape" && onClose(), children: [
    /* @__PURE__ */ jsxs13("header", { children: [
      /* @__PURE__ */ jsx14("h2", { children: "Public form" }),
      /* @__PURE__ */ jsx14("button", { type: "button", onClick: onClose, "aria-label": "Close", children: "\xD7" })
    ] }),
    link ? /* @__PURE__ */ jsxs13(Fragment4, { children: [
      /* @__PURE__ */ jsxs13("p", { children: [
        "Anyone with this link can ",
        /* @__PURE__ */ jsx14("b", { children: "add" }),
        " a row. They cannot see anything in the table."
      ] }),
      /* @__PURE__ */ jsx14("input", { readOnly: true, value: `${location.origin}/f/${link.token}`, onFocus: (e) => e.target.select(), "aria-label": "Form link" }),
      /* @__PURE__ */ jsx14("p", { className: "hint", children: "Copy it now \u2014 it is not shown again. Withdraw it from the workspace console." })
    ] }) : /* @__PURE__ */ jsxs13(Fragment4, { children: [
      /* @__PURE__ */ jsxs13("label", { children: [
        "Title ",
        /* @__PURE__ */ jsx14("input", { value: title, onChange: (e) => setTitle(e.target.value), placeholder: "Stand requirements" })
      ] }),
      /* @__PURE__ */ jsxs13("label", { children: [
        "Introduction ",
        /* @__PURE__ */ jsx14("textarea", { rows: 2, value: intro, onChange: (e) => setIntro(e.target.value) })
      ] }),
      /* @__PURE__ */ jsxs13("table", { className: "list", children: [
        /* @__PURE__ */ jsx14("thead", { children: /* @__PURE__ */ jsxs13("tr", { children: [
          /* @__PURE__ */ jsx14("th", { children: "Field" }),
          /* @__PURE__ */ jsx14("th", { children: "On the form" }),
          /* @__PURE__ */ jsx14("th", { children: "Required" })
        ] }) }),
        /* @__PURE__ */ jsx14("tbody", { children: usable.map((c) => /* @__PURE__ */ jsxs13("tr", { children: [
          /* @__PURE__ */ jsxs13("td", { children: [
            c.name,
            " ",
            /* @__PURE__ */ jsx14("small", { className: "hint", children: c.type })
          ] }),
          /* @__PURE__ */ jsx14("td", { children: /* @__PURE__ */ jsx14("input", { type: "checkbox", "aria-label": `${c.name} on the form`, checked: picked.has(c.id), onChange: () => toggle2(picked, setPicked, c.id) }) }),
          /* @__PURE__ */ jsx14("td", { children: /* @__PURE__ */ jsx14("input", { type: "checkbox", "aria-label": `${c.name} required`, disabled: !picked.has(c.id), checked: required.has(c.id), onChange: () => toggle2(required, setRequired, c.id) }) })
        ] }, c.id)) })
      ] }),
      /* @__PURE__ */ jsx14("p", { className: "hint", children: "Restricted and calculated columns cannot be on a public form." }),
      /* @__PURE__ */ jsx14("button", { type: "button", className: "primary", onClick: create, disabled: !title.trim() || !picked.size, children: "Create form link" })
    ] }),
    error ? /* @__PURE__ */ jsx14("p", { className: "error", role: "alert", children: error }) : null
  ] });
}

// ../lattice/apps/web/src/components/ColumnMenu.jsx
import { useEffect as useEffect7, useRef as useRef6 } from "react";
import { jsx as jsx15, jsxs as jsxs14 } from "react/jsx-runtime";
function ColumnMenu({ ctl, c, onClose, onSort, onDelete, onInsert, onRename }) {
  const ref2 = useRef6(null);
  const col = ctl.cols[c];
  useEffect7(() => {
    ref2.current?.querySelector("button")?.focus();
  }, []);
  if (!col) return null;
  const items = [
    ["Sort A \u2192 Z", () => onSort(col.id, "asc")],
    ["Sort Z \u2192 A", () => onSort(col.id, "desc")],
    ["Rename\u2026", () => onRename(col)],
    ["Wider (+20 px)", () => ctl.resizeColumn(col.id, col.width + 20)],
    ["Narrower (\u221220 px)", () => ctl.resizeColumn(col.id, col.width - 20)],
    ["Move left", () => c > 0 && ctl.moveColumn(col.id, c - 1)],
    ["Move right", () => c < ctl.cols.length - 1 && ctl.moveColumn(col.id, c + 1)],
    ["Freeze up to here", () => ctl.freezeThrough(col.id)],
    ["Hide column", () => ctl.hideColumn(col.id)],
    ["Insert column right\u2026", () => onInsert(c + 1)],
    ["Delete column\u2026", () => onDelete(col)]
  ];
  function onKeyDown(e) {
    const btns = [...ref2.current.querySelectorAll("button")];
    const i = btns.indexOf(document.activeElement);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      btns[(i + 1) % btns.length].focus();
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      btns[(i - 1 + btns.length) % btns.length].focus();
    }
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    }
  }
  return /* @__PURE__ */ jsxs14("div", { className: "menu", role: "menu", "aria-label": `${col.name} column`, ref: ref2, onKeyDown, children: [
    /* @__PURE__ */ jsx15("div", { className: "menu-title", children: col.name }),
    items.map(([label, fn]) => /* @__PURE__ */ jsx15("button", { type: "button", role: "menuitem", onClick: () => {
      fn();
      onClose();
    }, children: label }, label))
  ] });
}

// ../lattice/apps/web/src/components/AddColumnDialog.jsx
import { useState as useState12 } from "react";

// ../lattice/apps/web/src/components/rollup.js
var NUMERIC2 = (c) => c.type === "number" || c.type === "formula" && c.resultType === "number";
var OPERATIONS = [
  { id: "sum", label: "Sum", fn: "SUM", numeric: true, result: "number" },
  { id: "average", label: "Average", fn: "AVERAGE", numeric: true, result: "number" },
  { id: "min", label: "Smallest", fn: "MIN", numeric: true, result: "number" },
  { id: "max", label: "Largest", fn: "MAX", numeric: true, result: "number" },
  { id: "count", label: "Count of linked records", fn: "COUNT", numeric: false, result: "number" },
  { id: "lookup", label: "Show the values (lookup)", fn: "CONCAT", numeric: false, result: "text" }
];
function operationsFor(target) {
  if (!target) return [];
  return OPERATIONS.filter((o) => !o.numeric || NUMERIC2(target));
}
var ref = (name) => /[{}]/.test(name) ? null : `{${name}}`;
function buildRollup({ link, target, op }) {
  const o = OPERATIONS.find((x) => x.id === op);
  if (!link || !target || !o) return { error: "Choose a link, a column and what to do with it" };
  if (o.numeric && !NUMERIC2(target)) return { error: `${o.label} needs a number column` };
  const l = ref(link.name);
  const t = ref(target.name);
  if (!l || !t) return { error: "Column names with { or } cannot be used here; rename the column first" };
  return { formula: `${o.fn}(${l}.${t})`, resultType: o.result };
}
function suggestName({ link, target, op }) {
  if (!link || !target) return "";
  const word = { sum: "Total", average: "Average", min: "Min", max: "Max", count: "Number of" }[op];
  if (op === "count") return `${word} ${link.name}`;
  return op === "lookup" ? `${link.name} ${target.name}` : `${word} ${target.name}`;
}

// ../lattice/apps/web/src/components/AddColumnDialog.jsx
import { Fragment as Fragment5, jsx as jsx16, jsxs as jsxs15 } from "react/jsx-runtime";
var TYPES = [
  ["text", "Text"],
  ["number", "Number"],
  ["date", "Date"],
  ["checkbox", "Checkbox"],
  ["select", "Choice list"],
  ["formula", "Formula"],
  ["rollup", "Rollup / lookup from a linked table"]
];
function AddColumnDialog({ meta, onClose, onCreate }) {
  const links = (meta.columns || []).filter((c) => c.type === "link" && meta.linked?.[c.options?.linkTable]);
  const [name, setName] = useState12("");
  const [type, setType] = useState12("text");
  const [formula, setFormula] = useState12("");
  const [choices, setChoices] = useState12("");
  const [linkId, setLinkId] = useState12(links[0]?.id || "");
  const [targetId, setTargetId] = useState12("");
  const [op, setOp] = useState12("sum");
  const [error, setError] = useState12(null);
  const [busy, setBusy] = useState12(false);
  const link = links.find((c) => c.id === linkId) || null;
  const targets = link ? meta.linked[link.options.linkTable].columns.filter((c) => c.type !== "link") : [];
  const target = targets.find((c) => c.id === targetId) || null;
  const ops = operationsFor(target);
  const opNow = ops.some((o) => o.id === op) ? op : ops[0]?.id;
  const built = type === "rollup" ? buildRollup({ link, target, op: opNow }) : null;
  const finalName = name.trim() || (type === "rollup" ? suggestName({ link, target, op: opNow }) : "");
  function body() {
    if (type === "rollup") return { name: finalName, type: "formula", formula: built.formula, options: { resultType: built.resultType } };
    const b = { name: finalName, type };
    if (type === "formula") b.formula = formula;
    if (type === "select") b.options = { choices: choices.split(",").map((s) => s.trim()).filter(Boolean) };
    return b;
  }
  async function submit(e) {
    e.preventDefault();
    if (!finalName) return setError("Give the column a name");
    if (built?.error) return setError(built.error);
    setBusy(true);
    setError(null);
    try {
      await onCreate(body());
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }
  return /* @__PURE__ */ jsxs15("aside", { className: "panel wide", role: "dialog", "aria-label": "Add column", onKeyDown: (e) => e.key === "Escape" && onClose(), children: [
    /* @__PURE__ */ jsxs15("header", { children: [
      /* @__PURE__ */ jsx16("h2", { children: "Add column" }),
      /* @__PURE__ */ jsx16("button", { type: "button", onClick: onClose, "aria-label": "Close", children: "\xD7" })
    ] }),
    /* @__PURE__ */ jsxs15("form", { onSubmit: submit, children: [
      /* @__PURE__ */ jsxs15("label", { children: [
        "Type",
        /* @__PURE__ */ jsx16("select", { value: type, onChange: (e) => {
          setType(e.target.value);
          setError(null);
        }, children: TYPES.filter(([t]) => t !== "rollup" || links.length).map(([t, l]) => /* @__PURE__ */ jsx16("option", { value: t, children: l }, t)) })
      ] }),
      type === "rollup" ? /* @__PURE__ */ jsxs15("fieldset", { className: "rollup", children: [
        /* @__PURE__ */ jsx16("legend", { children: "From each row\u2019s linked records" }),
        /* @__PURE__ */ jsxs15("label", { children: [
          "Link column",
          /* @__PURE__ */ jsx16("select", { value: linkId, onChange: (e) => {
            setLinkId(e.target.value);
            setTargetId("");
          }, children: links.map((c) => /* @__PURE__ */ jsxs15("option", { value: c.id, children: [
            c.name,
            " \u2192 ",
            meta.linked[c.options.linkTable].name
          ] }, c.id)) })
        ] }),
        /* @__PURE__ */ jsxs15("label", { children: [
          "Column in ",
          link ? meta.linked[link.options.linkTable].name : "the linked table",
          /* @__PURE__ */ jsxs15("select", { value: targetId, onChange: (e) => setTargetId(e.target.value), children: [
            /* @__PURE__ */ jsx16("option", { value: "", children: "Choose\u2026" }),
            targets.map((c) => /* @__PURE__ */ jsx16("option", { value: c.id, children: c.name }, c.id))
          ] })
        ] }),
        /* @__PURE__ */ jsxs15("label", { children: [
          "Show",
          /* @__PURE__ */ jsx16("select", { value: opNow || "", onChange: (e) => setOp(e.target.value), disabled: !target, children: ops.map((o) => /* @__PURE__ */ jsx16("option", { value: o.id, children: o.label }, o.id)) })
        ] }),
        /* @__PURE__ */ jsx16("p", { className: "hint", "aria-live": "polite", children: built?.formula ? /* @__PURE__ */ jsxs15(Fragment5, { children: [
          "Formula: ",
          /* @__PURE__ */ jsx16("code", { children: built.formula }),
          " \u2014 you can edit it later in the formula bar."
        ] }) : "Pick a column to see the formula." })
      ] }) : null,
      type === "formula" ? /* @__PURE__ */ jsxs15("label", { children: [
        "Formula ",
        /* @__PURE__ */ jsx16("input", { value: formula, onChange: (e) => setFormula(e.target.value), placeholder: "ROUND(Qty * Rate, 2)", spellCheck: false })
      ] }) : null,
      type === "select" ? /* @__PURE__ */ jsxs15("label", { children: [
        "Choices ",
        /* @__PURE__ */ jsx16("input", { value: choices, onChange: (e) => setChoices(e.target.value), placeholder: "Draft, Sent, Won" })
      ] }) : null,
      /* @__PURE__ */ jsxs15("label", { children: [
        "Name ",
        /* @__PURE__ */ jsx16("input", { value: name, onChange: (e) => setName(e.target.value), placeholder: finalName || "Column name", autoFocus: true })
      ] }),
      error ? /* @__PURE__ */ jsx16("p", { className: "error", role: "alert", children: error }) : null,
      /* @__PURE__ */ jsxs15("footer", { children: [
        /* @__PURE__ */ jsx16("button", { type: "button", onClick: onClose, children: "Cancel" }),
        /* @__PURE__ */ jsx16("button", { type: "submit", className: "primary", disabled: busy, children: "Add column" })
      ] })
    ] })
  ] });
}

// ../lattice/apps/web/src/components/StatusBar.jsx
import { useEffect as useEffect8, useState as useState13, useSyncExternalStore as useSyncExternalStore3 } from "react";
import { jsx as jsx17, jsxs as jsxs16 } from "react/jsx-runtime";
function StatusBar({ session: session2 }) {
  const { ctl, queue, store } = session2;
  useSyncExternalStore3(ctl.subscribe, ctl.getVersion);
  const [q, setQ] = useState13(queue.status());
  useEffect8(() => queue.subscribe(setQ), [queue]);
  const [online, setOnline] = useState13(typeof navigator === "undefined" ? true : navigator.onLine);
  useEffect8(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  let sum2 = 0;
  let count = 0;
  let nums = 0;
  if (!isSingle(ctl.sel) && cellCount(ctl.sel, ctl.dims) <= 2e4) {
    for (const [r, c] of ctl.cellsInSelection(2e4)) {
      const v = ctl.get(r, c);
      if (v !== null && v !== void 0 && v !== "") count++;
      if (typeof v === "number") {
        sum2 += v;
        nums++;
      }
    }
  }
  const save = !online ? `Offline \u2014 ${q.waiting + q.inFlight} change(s) waiting` : q.inFlight || q.waiting ? `Saving ${q.waiting + q.inFlight} change(s)\u2026` : "All changes saved";
  return /* @__PURE__ */ jsxs16("footer", { className: "statusbar", children: [
    /* @__PURE__ */ jsx17("span", { className: !online ? "warn" : "", children: save }),
    /* @__PURE__ */ jsx17("span", { children: store.loadedOnce ? `${store.total.toLocaleString()} rows` : "Loading\u2026" }),
    count ? /* @__PURE__ */ jsxs16("span", { children: [
      "Count ",
      count.toLocaleString(),
      nums ? ` \xB7 Sum ${formatNumberDisplay(sum2, { precision: 2 })} \xB7 Average ${formatNumberDisplay(sum2 / nums, { precision: 2 })}` : ""
    ] }) : null
  ] });
}

// ../lattice/apps/web/src/components/ShareDialog.jsx
import { useState as useState14 } from "react";
import { Fragment as Fragment6, jsx as jsx18, jsxs as jsxs17 } from "react/jsx-runtime";
function ShareDialog({ tableId, views, onClose }) {
  const [viewId, setViewId] = useState14(views[0]?.id || "");
  const [days2, setDays] = useState14(30);
  const [link, setLink] = useState14(null);
  const [error, setError] = useState14(null);
  async function create() {
    try {
      setLink(await api(`/tables/${tableId}/shares`, { method: "POST", body: { viewId, days: days2 } }));
    } catch (e) {
      setError(e.message);
    }
  }
  const url = link ? `${location.origin}/s/${link.token}` : "";
  return /* @__PURE__ */ jsxs17("div", { className: "panel", role: "dialog", "aria-label": "Share a read-only link", onKeyDown: (e) => e.key === "Escape" && onClose(), children: [
    /* @__PURE__ */ jsxs17("header", { children: [
      /* @__PURE__ */ jsx18("h2", { children: "Share a read-only link" }),
      /* @__PURE__ */ jsx18("button", { type: "button", onClick: onClose, "aria-label": "Close", children: "\xD7" })
    ] }),
    !link ? /* @__PURE__ */ jsxs17(Fragment6, { children: [
      /* @__PURE__ */ jsxs17("label", { children: [
        "View ",
        /* @__PURE__ */ jsx18("select", { value: viewId, onChange: (e) => setViewId(e.target.value), children: views.map((v) => /* @__PURE__ */ jsx18("option", { value: v.id, children: v.name }, v.id)) })
      ] }),
      /* @__PURE__ */ jsxs17("label", { children: [
        "Expires after ",
        /* @__PURE__ */ jsx18("input", { type: "number", min: "1", max: "90", value: days2, onChange: (e) => setDays(Number(e.target.value)) }),
        " days"
      ] }),
      /* @__PURE__ */ jsx18("p", { className: "hint", children: "The link shows this view\u2019s columns, filters and sort. Columns restricted for anyone in the workspace (margins, costs) are never included." }),
      /* @__PURE__ */ jsx18("button", { type: "button", className: "primary", onClick: create, disabled: !viewId, children: "Create link" })
    ] }) : /* @__PURE__ */ jsxs17(Fragment6, { children: [
      /* @__PURE__ */ jsx18("p", { children: "Copy it now \u2014 it will not be shown again." }),
      /* @__PURE__ */ jsx18("input", { readOnly: true, value: url, onFocus: (e) => e.target.select(), "aria-label": "Share link" }),
      link.excluded?.length ? /* @__PURE__ */ jsxs17("p", { className: "hint", children: [
        "Not shared (restricted): ",
        link.excluded.length,
        " column(s)."
      ] }) : null,
      /* @__PURE__ */ jsxs17("p", { className: "hint", children: [
        "Expires ",
        new Date(link.expires_at).toLocaleDateString(),
        ". Revoke it any time from the workspace console."
      ] })
    ] }),
    error ? /* @__PURE__ */ jsx18("p", { className: "error", children: error }) : null
  ] });
}

// ../lattice/apps/web/src/data/rowStore.js
var BLOCK = 200;
var RowStore = class {
  constructor({ fetchBlock, maxBlocks = 40 }) {
    this.fetchBlock = fetchBlock;
    this.maxBlocks = maxBlocks;
    this.columns = [];
    this.colIndex = /* @__PURE__ */ new Map();
    this.total = 0;
    this.loadedOnce = false;
    this.blocks = /* @__PURE__ */ new Map();
    this.byId = /* @__PURE__ */ new Map();
    this.listeners = /* @__PURE__ */ new Set();
    this.version = 0;
    this.generation = 0;
    this.error = null;
    this.tick = 0;
    this.notifyScheduled = false;
  }
  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  notify() {
    this.version++;
    if (this.notifyScheduled) return;
    this.notifyScheduled = true;
    queueMicrotask(() => {
      this.notifyScheduled = false;
      for (const fn of this.listeners) fn(this.version);
    });
  }
  rowAt(r) {
    const b = this.blocks.get(Math.floor(r / BLOCK));
    if (!b || b.status !== "ready") return null;
    b.used = ++this.tick;
    return b.rows[r % BLOCK] || null;
  }
  indexOfId(id) {
    const p = this.byId.get(id);
    return p ? p.k * BLOCK + p.i : -1;
  }
  rowById(id) {
    const p = this.byId.get(id);
    return p ? this.blocks.get(p.k)?.rows[p.i] || null : null;
  }
  // Make sure rows r0..r1 (plus one block of margin each side) are loaded or loading.
  ensure(r0, r1) {
    if (!this.loadedOnce) {
      const k = Math.max(0, Math.floor(r0 / BLOCK));
      if (![...this.blocks.values()].some((b) => b.status === "loading")) this.load(k);
      return;
    }
    const last = this.loadedOnce ? Math.max(0, Math.ceil(this.total / BLOCK) - 1) : 0;
    const k0 = Math.max(0, Math.floor(r0 / BLOCK) - 1);
    const k1 = Math.min(last, Math.floor(Math.max(r1, 0) / BLOCK) + 1);
    for (let k = k0; k <= k1; k++) if (!this.blocks.has(k)) this.load(k);
  }
  async load(k) {
    const gen = this.generation;
    this.blocks.set(k, { status: "loading", rows: [], used: ++this.tick });
    try {
      const res = await this.fetchBlock(k * BLOCK, BLOCK, !this.loadedOnce || k === 0);
      if (gen !== this.generation) return;
      if (res.columns) {
        this.columns = res.columns;
        this.colIndex = new Map(res.columns.map((c, i) => [c, i]));
      }
      if (typeof res.total === "number") this.total = res.total;
      if (k * BLOCK >= this.total && this.total > 0) {
        this.blocks.delete(k);
        this.loadedOnce = true;
        this.notify();
        return;
      }
      this.loadedOnce = true;
      const rows = res.rows.map(([id, version, cells], i) => {
        this.byId.set(id, { k, i });
        return { id, version, cells };
      });
      this.blocks.set(k, { status: "ready", rows, used: ++this.tick });
      this.error = null;
      this.evict();
    } catch (e) {
      if (gen !== this.generation) return;
      this.blocks.delete(k);
      this.error = e;
    }
    this.notify();
  }
  evict() {
    if (this.blocks.size <= this.maxBlocks) return;
    const list = [...this.blocks.entries()].filter(([, b]) => b.status === "ready").sort((a, b) => a[1].used - b[1].used);
    for (const [k, b] of list.slice(0, this.blocks.size - this.maxBlocks)) {
      if (b.rows.some((r) => r.pending && r.pending.size)) continue;
      for (const r of b.rows) this.byId.delete(r.id);
      this.blocks.delete(k);
    }
  }
  // Apply values locally: [{ rowId, colId, value, pending? }]. One notification.
  patch(changes, { pending = false, remote = false } = {}) {
    const touched = /* @__PURE__ */ new Map();
    for (const ch of changes) {
      const p = this.byId.get(ch.rowId);
      const ci = this.colIndex.get(ch.colId);
      if (!p || ci === void 0) continue;
      const block = this.blocks.get(p.k);
      const key2 = `${p.k}:${p.i}`;
      let row = touched.get(key2);
      if (!row) {
        const old = block.rows[p.i];
        row = { ...old, cells: old.cells.slice(), pending: new Set(old.pending || []), remote: remote ? /* @__PURE__ */ new Set() : old.remote };
        touched.set(key2, row);
        block.rows[p.i] = row;
      }
      row.cells[ci] = ch.value ?? null;
      if (pending) row.pending.add(ci);
      else row.pending.delete(ci);
      if (remote && ch.remote) row.remote.add(ci);
      else if (row.remote?.has(ci)) {
        row.remote = new Set(row.remote);
        row.remote.delete(ci);
      }
    }
    if (touched.size) {
      this.dataVersion = (this.dataVersion || 0) + 1;
      this.notify();
    }
    return touched.size;
  }
  get(rowId, colId) {
    const row = this.rowById(rowId);
    const ci = this.colIndex.get(colId);
    if (!row || ci === void 0) return void 0;
    return row.cells[ci] ?? null;
  }
  // Filter/sort changed or rows inserted elsewhere: drop everything and reload around r.
  invalidate() {
    this.generation++;
    this.blocks.clear();
    this.byId.clear();
    this.loadedOnce = false;
    this.notify();
  }
};

// ../lattice/apps/web/src/data/editQueue.js
var CHUNK = 5e3;
var EditQueue = class {
  constructor({ send, onResult, onError, delay = 400 }) {
    this.send = send;
    this.onResult = onResult;
    this.onError = onError;
    this.delay = delay;
    this.pending = /* @__PURE__ */ new Map();
    this.timer = null;
    this.inFlight = 0;
    this.listeners = /* @__PURE__ */ new Set();
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) this.flush();
      });
      window.addEventListener("pagehide", () => this.flush({ beacon: true }));
    }
  }
  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  emit() {
    for (const fn of this.listeners) fn(this.status());
  }
  status() {
    return { waiting: this.pending.size, inFlight: this.inFlight, offline: typeof navigator !== "undefined" && !navigator.onLine };
  }
  push(ops, { immediate = false } = {}) {
    for (const op of ops) {
      const k = `${op.row}|${op.col}`;
      const prev = this.pending.get(k);
      this.pending.set(k, prev ? { ...op, base: prev.base } : op);
    }
    clearTimeout(this.timer);
    if (immediate) this.flush();
    else this.timer = setTimeout(() => this.flush(), this.delay);
    this.emit();
  }
  async flush({ beacon = false } = {}) {
    clearTimeout(this.timer);
    if (!this.pending.size) return;
    const ops = [...this.pending.values()];
    this.pending.clear();
    for (let i = 0; i < ops.length; i += CHUNK) {
      const chunk = ops.slice(i, i + CHUNK);
      const opId = crypto.randomUUID();
      this.inFlight += chunk.length;
      this.emit();
      try {
        const res = await this.send(chunk, opId, { beacon });
        this.onResult(chunk, res);
      } catch (e) {
        if (e && e.offline) {
          for (const op of chunk) this.pending.set(`${op.row}|${op.col}`, op);
          this.retrySoon();
        } else this.onError(chunk, e);
      } finally {
        this.inFlight -= chunk.length;
        this.emit();
      }
    }
  }
  // Resolves once nothing is waiting or in flight (used before reloading rows).
  async idle() {
    await this.flush();
    while (this.inFlight || this.pending.size) await new Promise((r) => setTimeout(r, 30));
  }
  retrySoon() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), 3e3);
  }
};

// ../lattice/apps/web/src/grid/undo.js
var same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
var UndoStack = class {
  constructor(limit = 100) {
    this.limit = limit;
    this.done = [];
    this.undone = [];
  }
  push(entry) {
    if (!entry.structural && (!entry.cells || entry.cells.length === 0)) return;
    this.done.push(entry);
    if (this.done.length > this.limit) this.done.shift();
    this.undone = [];
  }
  get canUndo() {
    return this.done.length > 0;
  }
  get canRedo() {
    return this.undone.length > 0;
  }
  // read(rowId, colId) -> current value; write(changes[]) applies values.
  // Cells someone else changed since our edit are left alone and reported.
  undo(read, write) {
    const e = this.done.pop();
    if (!e) return null;
    const r = this.#apply(e, read, write, "after", "before");
    this.undone.push(e);
    return { ...r, entry: e, sel: e.selBefore };
  }
  redo(read, write) {
    const e = this.undone.pop();
    if (!e) return null;
    const r = this.#apply(e, read, write, "before", "after");
    this.done.push(e);
    return { ...r, entry: e, sel: e.selAfter || e.selBefore };
  }
  #apply(e, read, write, expectKey, targetKey) {
    if (e.structural && !(e.cells && e.cells.length)) {
      (targetKey === "before" ? e.structural.undo : e.structural.redo)();
      return { applied: 1, skipped: 0 };
    }
    if (e.structural) (targetKey === "before" ? e.structural.undo : e.structural.redo)();
    const changes = [];
    let skipped = 0;
    for (const c of e.cells) {
      const cur = read(c.rowId, c.colId);
      if (cur === void 0) {
        skipped++;
        continue;
      }
      if (same(cur, c[expectKey])) changes.push({ rowId: c.rowId, colId: c.colId, value: c[targetKey] ?? null });
      else skipped++;
    }
    if (changes.length) write(changes);
    return { applied: changes.length, skipped };
  }
};

// ../lattice/apps/web/src/grid/controllerEdits.js
var editsMixin = {
  // changes: [{ rowId, colId, value, before }] -> local apply, recalc row formulas, queue, undo.
  applyChanges(changes, label, { selBefore = this.sel, selAfter = this.sel, undoable = true, structural } = {}) {
    const real = changes.filter((ch) => JSON.stringify(ch.before ?? null) !== JSON.stringify(ch.value ?? null));
    if (!real.length) {
      if (structural && undoable) this.undoStack.push({ label, selBefore, selAfter, cells: [], structural });
      return 0;
    }
    this.store.patch(real, { pending: true });
    this.recalcLocal(real);
    this.queue.push(
      real.map((ch) => ({ row: ch.rowId, col: ch.colId, value: ch.value, base: ch.before ?? null })),
      { immediate: real.length > 50 }
    );
    if (undoable) {
      this.undoStack.push({
        label,
        selBefore,
        selAfter,
        structural,
        cells: real.map(({ rowId, colId, before, value }) => ({ rowId, colId, before: before ?? null, after: value ?? null }))
      });
    }
    return real.length;
  },
  // Optimistic formula values for same-table formulas (rollups wait for the server).
  recalcLocal(changes) {
    if (!this.engine) return;
    const byRow = /* @__PURE__ */ new Map();
    for (const ch of changes) {
      if (!byRow.has(ch.rowId)) byRow.set(ch.rowId, /* @__PURE__ */ new Set());
      byRow.get(ch.rowId).add(ch.colId);
    }
    const out = [];
    for (const [rowId, cols] of byRow) {
      const row = this.store.rowById(rowId);
      if (!row) continue;
      const data = {};
      this.store.columns.forEach((id, i) => {
        if (row.cells[i] !== null && row.cells[i] !== void 0) data[id] = row.cells[i];
      });
      const f = this.engine.recalcRow(this.tableId, data, [...cols], () => []);
      for (const [colId, value] of Object.entries(f)) {
        if (!this.meta.get(colId)?.formula?.includes("}.{")) out.push({ rowId, colId, value });
      }
    }
    if (out.length) this.store.patch(out);
  },
  commitEdit(text2, { dr = 0, dc = 0, all = false } = {}) {
    const ed = this.editing;
    if (!ed) return;
    const col = this.cols[ed.c];
    const res = parseInput(col, text2);
    if (!res.ok) {
      this.announce(`Not saved: ${res.reason}`);
      this.flashCells({ r0: ed.r, c0: ed.c, r1: ed.r, c1: ed.c }, "rejected");
      return false;
    }
    this.editing = null;
    const targets = all ? this.cellsInSelection().filter(([, c]) => this.cols[c].id === col.id || this.canEdit(c)) : [[ed.r, ed.c]];
    const changes = [];
    for (const [r, c] of targets) {
      const tc = this.cols[c];
      const v = tc.id === col.id ? res : parseInput(tc, text2);
      const row = this.rowAt(r);
      if (!row || !v.ok || !this.canEdit(c)) continue;
      changes.push({ rowId: row.id, colId: tc.id, value: v.value, before: this.get(r, c) });
    }
    this.applyChanges(changes, all ? "Fill selection" : `Edit ${col.name}`);
    if (!all) {
      if (dc) this.tab(dc > 0);
      else if (dr) this.enter(dr > 0);
    }
    this.emit();
    return true;
  },
  cellsInSelection(limit = 2e5) {
    const out = [];
    for (const g of ranges(this.sel, this.dims)) {
      for (let r = g.r0; r <= g.r1; r++) for (let c = g.c0; c <= g.c1; c++) {
        out.push([r, c]);
        if (out.length >= limit) return out;
      }
    }
    return out;
  },
  clearSelection(label = "Clear") {
    const changes = [];
    for (const [r, c] of this.cellsInSelection()) {
      const row = this.rowAt(r);
      if (row && this.canEdit(c)) changes.push({ rowId: row.id, colId: this.cols[c].id, value: null, before: this.get(r, c) });
    }
    const n = this.applyChanges(changes, label);
    if (n) this.announce(`${n} cell${n === 1 ? "" : "s"} cleared`);
    return n;
  },
  // matrix from readClipboardEvent. Applies locally in one transition, one undo step.
  paste(matrix) {
    if (this.readOnly || !matrix || !matrix.length) return null;
    const t0 = performance.now();
    const target = primary(this.sel, this.dims);
    const plan = planPasteOps(matrix, target, this.cols, (r) => this.rowAt(r)?.id ?? null, this.rowCount, (r, c) => this.get(r, c));
    const ops = plan.ops.filter((o) => o.rowId !== null);
    const extra = plan.addRows && this.host?.insertRows && !this.groupState ? this.pasteNewRows(plan) : null;
    const selBefore = this.sel;
    const selAfter = { ...extendTo(collapse(plan.rect.r0, plan.rect.c0), Math.min(plan.rect.r1, this.dims.rows - 1), plan.rect.c1), active: this.sel.active };
    const n = this.applyChanges(
      ops.map((o) => ({ rowId: o.rowId, colId: o.colId, value: o.value, before: o.before })),
      `Paste ${ops.length} cells`,
      { selBefore, selAfter, structural: extra?.structural }
    );
    this.select(selAfter);
    if (this.cutRect) {
      this.cutRect = null;
    }
    const ms = performance.now() - t0;
    if (plan.rejected.length) this.flashCells(plan.rect, "rejected");
    const parts = [`Pasted ${n} cell${n === 1 ? "" : "s"}`];
    if (plan.rejected.length) parts.push(`${plan.rejected.length} rejected: ${plan.rejected[0].reason}`);
    if (plan.addRows && extra) parts.push(`${plan.addRows} new row${plan.addRows === 1 ? "" : "s"} added at the end`);
    else if (plan.addRows) parts.push(`${plan.addRows} rows did not fit \u2014 this table cannot grow here`);
    if (plan.notice === "size-mismatch") parts.push("selection is not a multiple of the copied block, pasted once");
    this.announce(parts.join(" \xB7 "));
    return { n, rejected: plan.rejected, ms, addRows: plan.addRows };
  },
  flashCells(rect, kind) {
    this.flash = { rect, kind, until: Date.now() + 2e3 };
    clearTimeout(this.flashTimer);
    this.flashTimer = setTimeout(() => {
      this.flash = null;
      this.emit();
    }, 2e3);
    this.emit();
  }
};
editsMixin.undoRedo = function undoRedo(kind) {
  const read = (rowId, colId) => this.store.get(rowId, colId);
  const write = (changes) => {
    const withBefore = changes.map((ch) => ({ ...ch, before: read(ch.rowId, ch.colId) }));
    this.applyChanges(withBefore, kind, { undoable: false });
  };
  const res = this.undoStack[kind](read, write);
  if (!res) {
    this.announce(kind === "undo" ? "Nothing to undo" : "Nothing to redo");
    return null;
  }
  if (res.sel) this.select(res.sel);
  const what = res.entry.label.toLowerCase();
  this.announce(`${kind === "undo" ? "Undid" : "Redid"} ${what}${res.skipped ? ` \xB7 ${res.skipped} cell(s) left alone: someone changed them after you` : ""}`);
  return res;
};
editsMixin.undo = function undo() {
  return this.undoRedo("undo");
};
editsMixin.redo = function redo() {
  return this.undoRedo("redo");
};

// ../lattice/apps/web/src/grid/controllerColumns.js
var columnsMixin = {
  activeColId() {
    return this.cols[this.sel.active.c]?.id;
  },
  // Re-anchor the active cell to a column id after the visible order changed.
  reanchor(colId) {
    const c = this.cols.findIndex((x) => x.id === colId);
    if (c >= 0) this.select(collapse(this.sel.active.r, c));
  },
  structural(label, doIt, undoIt) {
    doIt();
    this.undoStack.push({ label, structural: { undo: undoIt, redo: doIt }, selBefore: this.sel });
    this.onColumnsChanged?.(this);
  },
  resizeColumn(colId, width) {
    const before = this.widths.get(colId);
    const w = Math.max(40, Math.min(800, Math.round(width)));
    if (w === before) return;
    const set = (v) => () => {
      this.widths.set(colId, v);
      this.recomputeColumns();
    };
    this.structural("Resize column", set(w), set(before));
  },
  // Double-click on the resize handle: fit the widest loaded value (measured with canvas).
  fitColumn(colId, measure2) {
    const col = this.meta.get(colId);
    const ci = this.store.colIndex.get(colId);
    let max = measure2(col.name) + 44;
    for (const b of this.store.blocks.values()) {
      if (b.status !== "ready") continue;
      for (const row of b.rows) max = Math.max(max, measure2(formatCell(col, row.cells[ci])) + 20);
    }
    this.resizeColumn(colId, Math.min(480, max));
  },
  moveColumn(colId, toVisibleIndex) {
    const before = this.order.slice();
    const target = this.cols[toVisibleIndex]?.id;
    const next = before.filter((id) => id !== colId);
    const at = target ? next.indexOf(target) : next.length;
    next.splice(at < 0 ? next.length : at + (toVisibleIndex > this.cols.findIndex((c) => c.id === colId) ? 1 : 0), 0, colId);
    const set = (o) => () => {
      this.order = o;
      this.recomputeColumns();
      this.reanchor(colId);
    };
    this.structural("Move column", set(next), set(before));
  },
  hideColumn(colId) {
    if (this.cols.length <= 1) return;
    const show = () => {
      this.hidden.delete(colId);
      this.recomputeColumns();
    };
    const hide = () => {
      this.hidden.add(colId);
      this.recomputeColumns();
      this.select(collapse(this.sel.active.r, Math.min(this.sel.active.c, this.cols.length - 1)));
    };
    this.structural("Hide column", hide, show);
    this.announce(`${this.meta.get(colId).name} hidden. Undo with Ctrl+Z, or show it from Columns.`);
  },
  showColumn(colId) {
    const hide = () => {
      this.hidden.add(colId);
      this.recomputeColumns();
    };
    const show = () => {
      this.hidden.delete(colId);
      this.recomputeColumns();
    };
    this.structural("Show column", show, hide);
  },
  // Freeze every column up to and including this one (frozen columns lead the order).
  freezeThrough(colId) {
    const before = new Map([...this.meta].map(([id, m]) => [id, !!m.frozen]));
    const idx = this.cols.findIndex((c) => c.id === colId);
    const ids = new Set(this.cols.slice(0, idx + 1).map((c) => c.id));
    const apply = (fn) => () => {
      for (const [id, m] of this.meta) this.meta.set(id, { ...m, frozen: fn(id) });
      this.recomputeColumns();
    };
    this.structural("Freeze columns", apply((id) => ids.has(id)), apply((id) => before.get(id)));
  }
};

// ../lattice/apps/web/src/grid/controllerFill.js
var fillMixin = {
  fillDown() {
    const g = primary(this.sel, this.dims);
    if (g.r1 === g.r0) return 0;
    return this.fillRange({ ...g, r1: g.r0 }, g);
  },
  // Drag-fill from the handle: src rect grows to dst rect (downwards or rightwards).
  fillRange(src, dst, { series = false } = {}) {
    const changes = [];
    const down = dst.r1 > src.r1;
    const lines = down ? [src.c0, src.c1] : [src.r0, src.r1];
    for (let k = lines[0]; k <= lines[1]; k++) {
      const vals = [];
      const n2 = down ? dst.r1 - src.r1 : dst.c1 - src.c1;
      const len = down ? src.r1 - src.r0 + 1 : src.c1 - src.c0 + 1;
      for (let i = 0; i < len; i++) vals.push(down ? this.get(src.r0 + i, k) : this.get(k, src.c0 + i));
      if (vals.some((v) => v === void 0)) continue;
      const next = fillSeries(vals.filter((v) => v !== null), n2, { series });
      for (let i = 0; i < n2; i++) {
        const r = down ? src.r1 + 1 + i : k;
        const c = down ? k : src.c1 + 1 + i;
        const row = this.rowAt(r);
        if (!row || !this.canEdit(c)) continue;
        const res = next[i] === null ? { ok: true, value: null } : parseInput(this.cols[c], String(next[i]));
        if (res.ok) changes.push({ rowId: row.id, colId: this.cols[c].id, value: res.value, before: this.get(r, c) });
      }
    }
    const n = this.applyChanges(changes, "Fill", { selAfter: extendTo(collapse(dst.r0, dst.c0), dst.r1, dst.c1) });
    this.select(extendTo(collapse(dst.r0, dst.c0), dst.r1, dst.c1));
    this.flashCells(dst, "filled");
    return n;
  }
};

// ../lattice/apps/web/src/grid/controllerRows.js
var rowsMixin = {
  // Wait for our own unsaved edits to reach the server, then reload rows from it.
  async reload() {
    await this.queue.idle?.();
    this.store.invalidate();
  },
  selectedRowSpan() {
    const g = primary(this.sel, this.dims);
    return { r0: g.r0, r1: Math.min(g.r1, this.rowCount - 1) };
  },
  selectedRowIds(limit = 5e3) {
    const ids = /* @__PURE__ */ new Set();
    for (const g of ranges(this.sel, this.dims)) {
      for (let r = g.r0; r <= Math.min(g.r1, this.rowCount - 1) && ids.size < limit; r++) {
        const row = this.rowAt(r);
        if (row) ids.add(row.id);
      }
    }
    return [...ids];
  },
  // Insert as many rows as are selected, above or below the selection (Ctrl+Alt+=).
  async insertRowsAt(side = "above") {
    if (this.readOnly || !this.host?.insertRows) return;
    const { r0, r1 } = this.selectedRowSpan();
    const anchor = this.rowAt(side === "above" ? r0 : r1);
    if (!anchor && this.rowCount) {
      this.announce("Select a row (not a group heading) to insert next to");
      return;
    }
    const count = Math.max(1, r1 - r0 + 1);
    try {
      const res = await this.host.insertRows(anchor ? { count, [side === "above" ? "before" : "after"]: anchor.id } : { count });
      const ids = res.rows.map((r) => r.id);
      const at = side === "above" ? r0 : r1 + 1;
      const structural = {
        undo: () => this.host.deleteRows(ids).then(() => this.reload()),
        redo: () => this.host.restoreRows(ids).then(() => this.reload())
      };
      this.undoStack.push({ label: `Insert ${count} row${count > 1 ? "s" : ""}`, cells: [], structural, selBefore: this.sel });
      this.reload();
      this.select(extendTo(collapse(at, this.sel.active.c), at + count - 1, this.sel.active.c));
      this.announce(`${count} row${count > 1 ? "s" : ""} inserted ${side} row ${(side === "above" ? r0 : r1) + 1}`);
    } catch (e) {
      this.announce(`Rows not inserted: ${e.message}`);
    }
  },
  async deleteSelectedRows({ confirm = () => true } = {}) {
    if (this.readOnly || !this.host?.deleteRows) return;
    const ids = this.selectedRowIds();
    if (!ids.length || !confirm(ids.length)) return;
    try {
      await this.host.deleteRows(ids);
      const structural = {
        undo: () => this.host.restoreRows(ids).then(() => this.reload()),
        redo: () => this.host.deleteRows(ids).then(() => this.reload())
      };
      this.undoStack.push({ label: `Delete ${ids.length} rows`, cells: [], structural, selBefore: this.sel });
      const r = Math.min(this.sel.active.r, Math.max(0, this.rowCount - ids.length - 1));
      this.reload();
      this.select(collapse(r, this.sel.active.c));
      this.announce(`${ids.length} row${ids.length > 1 ? "s" : ""} deleted. Ctrl+Z brings them back.`);
    } catch (e) {
      this.announce(`Rows not deleted: ${e.message}`);
    }
  },
  // Paste that runs past the last row: the extra rows are created with their values, and
  // the whole paste (existing cells + new rows) stays ONE undo step.
  pasteNewRows(plan) {
    const byRow = /* @__PURE__ */ new Map();
    for (const o of plan.ops) {
      if (o.rowId !== null || o.r < this.rowCount) continue;
      if (!byRow.has(o.r)) byRow.set(o.r, {});
      byRow.get(o.r)[o.colId] = o.value;
    }
    const data = [...byRow.keys()].sort((a, b) => a - b).map((r) => byRow.get(r));
    const made = { ids: null };
    const last = this.store.total ? this.store.rowAt(this.store.total - 1) : null;
    const req = this.host.insertRows(last ? { count: data.length, after: last.id, data } : { count: data.length, data }).then((res) => {
      made.ids = res.rows.map((r) => r.id);
      return this.reload();
    }).catch((e) => this.announce(`New rows were not added: ${e.message}`));
    const structural = {
      undo: () => req.then(() => made.ids && this.host.deleteRows(made.ids)).then(() => this.reload()),
      redo: () => req.then(() => made.ids && this.host.restoreRows(made.ids)).then(() => this.reload())
    };
    return { structural, request: req };
  }
};

// ../lattice/apps/web/src/grid/groupLayout.js
function identityLayout(total) {
  return {
    grouped: false,
    count: total,
    groups: [],
    at: (d) => ({ kind: "row", data: d, g: -1 }),
    displayOf: (i) => i,
    headerAt: () => -1
  };
}
function buildLayout(groups, collapsed) {
  const n = groups.length;
  const dStart = new Array(n);
  const dataStart = new Array(n);
  let d = 0;
  let data = 0;
  for (let g = 0; g < n; g++) {
    dStart[g] = d;
    dataStart[g] = data;
    d += 1 + (collapsed.has(groups[g].key) ? 0 : groups[g].count);
    data += groups[g].count;
  }
  const findBy = (arr, x) => {
    let lo = 0;
    let hi = n - 1;
    while (lo < hi) {
      const m = lo + hi + 1 >> 1;
      if (arr[m] <= x) lo = m;
      else hi = m - 1;
    }
    return lo;
  };
  return {
    grouped: true,
    count: d,
    groups,
    dStart,
    dataStart,
    at(di) {
      if (!n || di < 0 || di >= d) return null;
      const g = findBy(dStart, di);
      const off = di - dStart[g];
      return off === 0 ? { kind: "header", g } : { kind: "row", data: dataStart[g] + off - 1, g };
    },
    displayOf(i) {
      if (!n) return -1;
      const g = findBy(dataStart, i);
      return collapsed.has(groups[g].key) ? dStart[g] : dStart[g] + 1 + (i - dataStart[g]);
    },
    headerAt: (g) => dStart[g]
  };
}

// ../lattice/apps/web/src/grid/controllerGroups.js
var groupsMixin = {
  // Whole-table recalculation in progress: formula cells of rows past the cursor are stale.
  setRecalc(r) {
    const was = this.recalc?.active;
    this.recalc = r && r.active ? { active: true, cursor: r.cursor ?? 0 } : { active: false };
    if (was && !this.recalc.active) {
      this.reload();
      this.announce("Recalculation finished");
    }
    this.emit();
  },
  staleAfter() {
    return this.recalc?.active ? this.recalc.cursor : null;
  },
  // Conditional formatting: compiled once per (rules, column order); null when there are none.
  setRules(rules) {
    this.rules = rules || [];
    this.ruleCache = null;
    this.emit();
  },
  ruleFn() {
    if (!this.rules?.length || !this.store.columns.length) return null;
    if (this.ruleCache?.cols !== this.store.columns) {
      this.ruleCache = { cols: this.store.columns, fn: compileRules(this.rules, [...this.meta.values()], this.store.columns) };
    }
    return this.ruleCache.fn;
  },
  get layout() {
    return this.groupState ? this.groupState.layout : identityLayout(this.store.total);
  },
  get rowCount() {
    return this.layout.count;
  },
  get loaded() {
    return this.store.loadedOnce && (!this.groupMode || !!this.groupState);
  },
  rowAt(r) {
    const e = this.layout.at(r);
    return e && e.kind === "row" ? this.store.rowAt(e.data) : null;
  },
  isHeader(r) {
    return this.layout.at(r)?.kind === "header";
  },
  groupAt(r) {
    const e = this.layout.at(r);
    return e ? this.groupState?.groups[e.g] ?? null : null;
  },
  dataIndex(r) {
    const e = this.layout.at(r);
    return e && e.kind === "row" ? e.data : -1;
  },
  displayOfId(id) {
    const i = this.store.indexOfId(id);
    return i < 0 ? -1 : this.layout.displayOf(i);
  },
  // Load only the data rows actually behind display rows r0..r1. With groups collapsed, the
  // screen can span tens of thousands of data rows; loading that span would thrash the cache.
  ensureDisplay(r0, r1) {
    if (!this.groupState) {
      this.store.ensure(r0, r1);
      return;
    }
    const L = this.groupState.layout;
    let runStart = -1;
    let prev = -2;
    const flush = () => {
      if (runStart >= 0) this.store.ensure(runStart, prev);
    };
    for (let r = Math.max(0, r0); r <= Math.min(r1, L.count - 1); r++) {
      const e = L.at(r);
      if (e?.kind !== "row") continue;
      if (e.data !== prev + 1) {
        flush();
        runStart = e.data;
      }
      prev = e.data;
    }
    flush();
    if (runStart < 0 && !this.store.loadedOnce) this.store.ensure(0, 0);
  },
  // groups: [{ key, label, count, sums }] in server order. Keeps the active record selected.
  setGroups(summary) {
    const activeId = this.rowAt(this.sel.active.r)?.id;
    const collapsed = this.groupState?.collapsed || new Set(this.initialCollapsed || []);
    this.groupState = summary ? { ...summary, collapsed, layout: buildLayout(summary.groups, collapsed) } : null;
    this.reselect(activeId);
    this.emit();
  },
  toggleGroup(r, open) {
    const gs = this.groupState;
    const e = this.layout.at(r);
    if (!gs || !e) return;
    const key2 = gs.groups[e.g].key;
    const cur = this.layout.at(this.sel.active.r);
    const keepId = cur?.kind === "row" && cur.g !== e.g ? this.rowAt(this.sel.active.r)?.id : void 0;
    const willOpen = open ?? gs.collapsed.has(key2);
    if (willOpen) gs.collapsed.delete(key2);
    else gs.collapsed.add(key2);
    gs.layout = buildLayout(gs.groups, gs.collapsed);
    if (keepId !== void 0) {
      this.reselect(keepId);
      this.emit();
    } else this.select(collapse(gs.layout.headerAt(e.g), this.sel.active.c));
    this.announce(`${gs.groups[e.g].label ?? gs.groups[e.g].key ?? "Empty"}: ${willOpen ? "expanded" : "collapsed"}, ${gs.groups[e.g].count} rows`);
  },
  setAllGroups(open) {
    const gs = this.groupState;
    if (!gs) return;
    const activeId = this.rowAt(this.sel.active.r)?.id;
    gs.collapsed = open ? /* @__PURE__ */ new Set() : new Set(gs.groups.map((g) => g.key));
    gs.layout = buildLayout(gs.groups, gs.collapsed);
    this.reselect(activeId);
    this.emit();
  },
  // Go to a record anywhere in the view (e.g. from a mention email): ask the server where it
  // is, open its group if collapsed, select the cell; the grid scrolls it into view.
  async goToRow(rowId, colId) {
    let res;
    try {
      res = await this.host.locate(rowId);
    } catch (e) {
      this.announce(`Could not find that row: ${e.message}`);
      return false;
    }
    if (!res.visible) {
      this.announce("That row is hidden by this view's filters");
      return false;
    }
    const gs = this.groupState;
    if (gs) {
      const g = gs.layout.dataStart.findLastIndex((start) => start <= res.index);
      if (g >= 0 && gs.collapsed.has(gs.groups[g].key)) {
        gs.collapsed.delete(gs.groups[g].key);
        gs.layout = buildLayout(gs.groups, gs.collapsed);
      }
    }
    const d = this.layout.displayOf(res.index);
    const c = Math.max(0, this.cols.findIndex((x) => x.id === colId));
    this.store.ensure(res.index, res.index);
    this.select(collapse(d, c));
    this.announce(`Row ${res.index + 1}${colId ? `, ${this.cols[c]?.name}` : ""}`);
    return true;
  },
  reselect(rowId) {
    const d = rowId === void 0 ? -1 : this.displayOfId(rowId);
    const r = d >= 0 ? d : Math.min(this.sel.active.r, Math.max(0, this.rowCount - 1));
    this.sel = collapse(r, this.sel.active.c);
  }
};

// ../lattice/apps/web/src/grid/controller.js
var GridController = class {
  constructor({ store, queue, columns, tableId, schema, readOnly = false, announce = () => {
  }, host = null }) {
    this.store = store;
    this.queue = queue;
    this.tableId = tableId;
    this.readOnly = readOnly;
    this.host = host;
    this.announce = announce;
    this.undoStack = new UndoStack(100);
    this.listeners = /* @__PURE__ */ new Set();
    this.version = 0;
    this.sel = collapse(0, 0);
    this.editing = null;
    this.tabStartCol = null;
    this.cutRect = null;
    this.flash = null;
    this.setColumns(columns);
    this.engine = schema ? safeEngine(schema) : null;
    store.subscribe(() => this.emit());
  }
  subscribe = (fn) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getVersion = () => this.version;
  emit() {
    this.version++;
    for (const fn of this.listeners) fn();
  }
  // ---- columns -------------------------------------------------------------
  setColumns(columns) {
    this.meta = new Map(columns.map((c) => [c.id, c]));
    this.order = columns.map((c) => c.id);
    this.hidden = new Set(columns.filter((c) => c.hiddenInView).map((c) => c.id));
    this.widths = new Map(columns.map((c) => [c.id, c.width || 140]));
    this.recomputeColumns();
  }
  recomputeColumns() {
    this.cols = this.order.filter((id) => !this.hidden.has(id)).map((id) => ({ ...this.meta.get(id), width: this.widths.get(id) }));
    this.frozen = 0;
    while (this.frozen < this.cols.length && this.cols[this.frozen].frozen) this.frozen++;
    this.xs = prefix(this.cols.map((c) => c.width));
    this.emit();
  }
  get dims() {
    return { rows: Math.max(1, this.rowCount), cols: Math.max(1, this.cols.length) };
  }
  // Raw value at view coordinates; undefined when the row is not loaded.
  get(r, c) {
    const row = this.rowAt(r);
    const col = this.cols[c];
    if (!row || !col) return void 0;
    const ci = this.store.colIndex.get(col.id);
    return ci === void 0 ? void 0 : row.cells[ci] ?? null;
  }
  // Rows not loaded yet count as data, so Ctrl+arrow runs through them (see GRID.md).
  isBlankAt = (r, c) => {
    const v = this.get(r, c);
    return v === null || v === "";
  };
  // ---- selection -----------------------------------------------------------
  select(sel, { keepTab = false } = {}) {
    this.sel = sel;
    if (!keepTab) this.tabStartCol = null;
    this.emit();
  }
  move(dr, dc, { jump = false, extend: extend2 = false } = {}) {
    const d = this.dims;
    if (jump) {
      const from = extend2 ? this.sel.focus : this.sel.active;
      const t = jumpTarget(from, Math.sign(dr), Math.sign(dc), d, this.isBlankAt);
      return this.select(extend2 ? { ...extendTo(this.sel, t.r, t.c), kind: "cells", extra: [] } : collapse(t.r, t.c));
    }
    this.select(extend2 ? extend(this.sel, dr, dc, d) : move(this.sel, dr, dc, d));
  }
  // Tab moves right and remembers where a Tab run started; Enter returns there (Excel).
  tab(forward) {
    const start = this.tabStartCol ?? this.sel.active.c;
    this.move(0, forward ? 1 : -1);
    this.tabStartCol = start;
  }
  enter(forward) {
    const col = this.tabStartCol;
    const { r } = this.sel.active;
    const d = this.dims;
    const nr = Math.max(0, Math.min(d.rows - 1, r + (forward ? 1 : -1)));
    this.select(collapse(nr, col ?? this.sel.active.c));
  }
  isMulti() {
    return !isSingle(this.sel);
  }
  // ---- editing -------------------------------------------------------------
  canEdit(c) {
    const col = this.cols[c];
    return !this.readOnly && col && col.access === "write" && col.type !== "formula" && col.type !== "link";
  }
  startEdit(mode, text2) {
    const { r, c } = this.sel.active;
    if (!this.canEdit(c)) {
      this.announce(`${this.cols[c]?.name || "This column"} is read-only`);
      return false;
    }
    if (this.isHeader(r)) return false;
    if (this.get(r, c) === void 0 && r < this.rowCount) return false;
    const current = this.get(r, c);
    this.editing = { r, c, mode: mode === "replace" ? "enter" : "edit", text: mode === "replace" ? text2 : editText(this.cols[c], current) };
    this.emit();
    return true;
  }
  cancelEdit() {
    this.editing = null;
    this.emit();
  }
};
function editText(col, v) {
  if (v === null || v === void 0) return "";
  if (col.type === "checkbox") return v ? "TRUE" : "FALSE";
  return String(v);
}
function safeEngine(schema) {
  try {
    return createEngine(schema);
  } catch {
    return null;
  }
}
for (const m of [editsMixin, columnsMixin, fillMixin, rowsMixin, groupsMixin]) {
  Object.defineProperties(GridController.prototype, Object.getOwnPropertyDescriptors(m));
}

// ../lattice/apps/web/src/data/tableSession.js
function createTableSession({ meta, view, schema, announce, readOnly }) {
  const tableId = meta.table.id;
  const cfg = view?.config || {};
  const query = { columns: void 0, filters: cfg.filters || [], sorts: cfg.sorts || [], groupBy: cfg.groupBy || void 0 };
  const store = new RowStore({
    fetchBlock: (offset, limit, withTotal) => api(`/tables/${tableId}/query`, {
      method: "POST",
      body: { ...query, offset, limit, withTotal }
    })
  });
  const queue = new EditQueue({
    send: (ops, opId, { beacon }) => beacon ? apiKeepalive(`/tables/${tableId}/cells`, { ops, opId }) : api(`/tables/${tableId}/cells`, { method: "POST", body: { ops, opId } }),
    onResult: (ops, res) => {
      const settled = ops.filter((o) => !res.rejected?.some((x) => String(x.row) === String(o.row) && x.col === o.col));
      store.patch(settled.map((o) => ({ rowId: o.row, colId: o.col, value: o.value })));
      const computed = [];
      for (const [rowId, vals] of Object.entries(res.computed || {})) {
        for (const [colId, value] of Object.entries(vals)) computed.push({ rowId: Number(rowId), colId, value });
      }
      if (computed.length) store.patch(computed);
      if (res.rejected?.length) {
        store.patch(res.rejected.map((x) => ({ rowId: Number(x.row), colId: x.col, value: ops.find((o) => String(o.row) === String(x.row) && o.col === x.col)?.base ?? null })));
        announce(`${res.rejected.length} change(s) were refused by the server: ${res.rejected[0].reason}`);
      }
      if (res.overwrote?.length) {
        const o = res.overwrote[0];
        announce(`You overwrote a change made by someone else (it was ${JSON.stringify(o.theirs)}). Ctrl+Z puts it back.`);
      }
      if (res.missing?.length) {
        announce("Some rows were deleted by someone else; your edits to them were dropped.");
        store.invalidate();
      }
    },
    onError: (ops, e) => {
      store.patch(ops.map((o) => ({ rowId: o.row, colId: o.col, value: o.base ?? null })));
      announce(`Not saved: ${e.message}. Your ${ops.length} change(s) were rolled back.`);
    }
  });
  const hidden = new Set(cfg.hidden || []);
  const order = cfg.columns?.length ? cfg.columns : meta.columns.map((c) => c.id);
  const byId = new Map(meta.columns.map((c) => [c.id, c]));
  const columns = order.filter((id) => byId.has(id)).map((id) => ({
    ...byId.get(id),
    width: cfg.widths?.[id] || byId.get(id).width,
    hiddenInView: hidden.has(id)
  }));
  const host = {
    insertRows: (body) => api(`/tables/${tableId}/rows`, { method: "POST", body }),
    deleteRows: (ids) => api(`/tables/${tableId}/rows/delete`, { method: "POST", body: { ids } }),
    restoreRows: (ids) => api(`/tables/${tableId}/rows/restore`, { method: "POST", body: { ids } }),
    locate: (row) => api(`/tables/${tableId}/locate`, { method: "POST", body: { filters: query.filters, sorts: query.sorts, groupBy: query.groupBy, row } })
  };
  const ctl = new GridController({ store, queue, columns, tableId, schema, host, readOnly: readOnly || meta.access !== "write", announce });
  if (query.groupBy) {
    ctl.groupMode = true;
    let last = "";
    const refresh = async () => {
      try {
        const s = await api(`/tables/${tableId}/groups`, { method: "POST", body: { groupBy: query.groupBy, filters: query.filters } });
        const counts = s.groups.map((g) => `${g.key}:${g.count}`).join("|");
        if (last && counts !== last) {
          await queue.idle();
          store.invalidate();
        }
        last = counts;
        ctl.setGroups(s);
      } catch (e) {
        announce(`Grouping unavailable: ${e.message}`);
        ctl.groupMode = false;
        ctl.setGroups(null);
      }
    };
    refresh();
    let t = null;
    let seen = 0;
    store.subscribe(() => {
      if ((store.dataVersion || 0) !== seen) {
        seen = store.dataVersion;
        clearTimeout(t);
        t = setTimeout(refresh, 1500);
      }
    });
  }
  ctl.setRules(cfg.rules || []);
  ctl.setRecalc(meta.recalc);
  ctl.initialCollapsed = cfg.groupBy === query.groupBy ? cfg.collapsed || [] : [];
  ctl.confirmDelete = (n) => window.confirm(`Delete ${n} row${n > 1 ? "s" : ""}? Ctrl+Z brings them back.`);
  ctl.emptyMessage = query.filters.length ? `No records match ${query.filters.length} filter${query.filters.length > 1 ? "s" : ""}. Clear filters to see all rows.` : "No rows yet. Add a row to start.";
  return { store, queue, ctl, query };
}

// ../lattice/apps/web/src/pages/liveTable.jsx
import { useEffect as useEffect9, useSyncExternalStore as useSyncExternalStore4 } from "react";

// ../lattice/apps/web/src/data/livePoll.js
var LivePoll = class {
  constructor({ fetch: fetch2, onChanges, interval = 5e3, hiddenInterval = 6e4 }) {
    this.fetch = fetch2;
    this.onChanges = onChanges;
    this.interval = interval;
    this.hiddenInterval = hiddenInterval;
    this.cursor = null;
    this.timer = null;
    this.stopped = false;
    this.onVis = () => {
      if (!document.hidden) this.tick();
    };
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", this.onVis);
  }
  start() {
    this.tick();
    return this;
  }
  stop() {
    this.stopped = true;
    clearTimeout(this.timer);
    if (typeof document !== "undefined") document.removeEventListener("visibilitychange", this.onVis);
  }
  async tick() {
    clearTimeout(this.timer);
    if (this.stopped) return;
    try {
      const res = await this.fetch(this.cursor || {});
      if (this.stopped) return;
      const r = res.first ? null : this.onChanges(res);
      const structure = r?.kind === "deferred" ? this.cursor?.structure : res.structure;
      this.cursor = { since: res.cursor, at: res.at, structure };
    } catch {
    }
    const hidden = typeof document !== "undefined" && document.hidden;
    this.timer = setTimeout(() => this.tick(), hidden ? this.hiddenInterval : this.interval);
  }
};
function applyRemoteChanges(ctl, res, { onStructure } = {}) {
  if (res.presence) setPresence(ctl, res.presence);
  if (res.recalc && (res.recalc.active || ctl.recalc?.active)) ctl.setRecalc(res.recalc);
  let deferred = false;
  if (res.structureChanged) {
    if (onStructure?.(res) !== false) return { kind: "structure" };
    deferred = true;
  }
  if (res.reload) {
    ctl.reload();
    if (deferred) return { kind: "deferred" };
    const parts = [];
    if (res.added) parts.push(`${res.added} row${res.added > 1 ? "s" : ""} added`);
    if (res.deleted) parts.push(`${res.deleted} deleted`);
    if (res.restored) parts.push(`${res.restored} restored`);
    if (parts.length) ctl.announce(`Someone else changed this table: ${parts.join(", ")}`);
    return { kind: "reload" };
  }
  const store = ctl.store;
  const changed = new Set(res.cells.map((c) => `${c.row}|${c.col}`));
  const patch = [];
  for (const [rowId, , values] of res.rows) {
    const row = store.rowById(rowId);
    if (!row) continue;
    store.columns.forEach((colId, ci) => {
      if (row.pending?.has(ci)) return;
      const v = values[colId] ?? null;
      if (JSON.stringify(row.cells[ci] ?? null) !== JSON.stringify(v)) patch.push({ rowId, colId, value: v, remote: changed.has(`${rowId}|${colId}`) });
    });
  }
  if (patch.length) store.patch(patch, { remote: true });
  const people = [...new Set(res.cells.map((c) => c.by).filter(Boolean))];
  if (res.cells.length) ctl.announce(`${people.join(", ") || "Someone"} changed ${res.cells.length} cell${res.cells.length > 1 ? "s" : ""}`);
  return { kind: deferred ? "deferred" : "cells", applied: patch.length };
}
function setPresence(ctl, presence) {
  const key2 = JSON.stringify(presence);
  if (key2 === ctl.peersKey) return;
  ctl.peersKey = key2;
  ctl.peers = presence;
  ctl.emit();
}
function myCell(ctl) {
  const row = ctl.rowAt(ctl.sel.active.r);
  const col = ctl.cols[ctl.sel.active.c];
  return row && col ? { row: row.id, col: col.id } : void 0;
}

// ../lattice/apps/web/src/pages/liveTable.jsx
import { jsx as jsx19, jsxs as jsxs18 } from "react/jsx-runtime";
function useLiveTable({ session: session2, tableId, load, setMsg, setMeta }) {
  useEffect9(() => {
    if (!session2) return void 0;
    const { ctl } = session2;
    const onStructure = () => {
      const ed = ctl.editing;
      if (!ed) {
        load();
        return true;
      }
      const col = ctl.cols[ed.c];
      api(`/tables/${tableId}`).then((m) => {
        if (!m.columns.some((c) => c.id === col.id) && ctl.editing) {
          const text2 = ctl.editing.draft ?? ctl.editing.text;
          ctl.cancelEdit();
          setMsg(`Someone deleted the column \u201C${col.name}\u201D while you were editing it. Your text was not saved: \u201C${text2}\u201D`);
          setMeta(m);
        }
      }).catch(() => {
      });
      return false;
    };
    let commentsCursor = null;
    const poll = new LivePoll({
      fetch: async (cursor) => {
        const res = await api(`/tables/${tableId}/changes`, { method: "POST", body: { ...cursor, cell: myCell(ctl) } });
        if (res.comments !== commentsCursor) {
          commentsCursor = res.comments;
          loadCommentIndex(ctl);
        }
        return res;
      },
      onChanges: (res) => applyRemoteChanges(ctl, res, { onStructure })
    }).start();
    return () => poll.stop();
  }, [session2, tableId, load]);
}
function loadCommentIndex(ctl) {
  api(`/tables/${ctl.tableId}/comments`).then((r) => {
    ctl.commentCells = new Set(r.cells.map((x) => `${x.row}|${x.col}`));
    ctl.emit();
  }).catch(() => {
  });
}
function Peers({ ctl }) {
  useSyncExternalStore4(ctl.subscribe, ctl.getVersion);
  const peers = ctl.peers || [];
  if (!peers.length) return null;
  return /* @__PURE__ */ jsx19("ul", { className: "peers", "aria-label": "Also in this table", children: peers.map((p) => /* @__PURE__ */ jsxs18("li", { style: { "--peer": peerColor(p.user) }, title: p.name, children: [
    p.name.split(" ")[0],
    p.row && ctl.store.indexOfId(p.row) >= 0 ? /* @__PURE__ */ jsxs18("small", { children: [
      " \xB7 row ",
      ctl.store.indexOfId(p.row) + 1
    ] }) : null
  ] }, p.user)) });
}

// ../lattice/apps/web/src/pages/useTableActions.js
function useTableActions({ tableId, meta, session: session2, setMsg, reload, setPanel }) {
  if (!session2) return { toolbar: {}, columnMenu: {}, views: {} };
  const { ctl, store } = session2;
  const fail = (e) => setMsg(e.message);
  async function recalcAll() {
    let r;
    do {
      r = await api(`/tables/${tableId}/recalc`, { method: "POST", body: {} });
      ctl.setRecalc(r);
      if (r.active && r.total) setMsg(`Calculating\u2026 ${r.done.toLocaleString()} of ${r.total.toLocaleString()} rows`);
    } while (r.active && !r.busy);
    if (!r.active) setMsg("Recalculation finished");
  }
  async function saveFormula(col, text2) {
    const r = await api(`/tables/${tableId}/columns/${col.id}`, { method: "PATCH", body: { version: col.version, formula: text2 } });
    await reload();
    if (r.needsRecalc) await recalcAll();
    store.invalidate();
  }
  const toolbar = {
    onInsertAbove: () => ctl.insertRowsAt("above"),
    onInsertBelow: () => ctl.insertRowsAt("below"),
    onDeleteRows: () => ctl.deleteSelectedRows({ confirm: ctl.confirmDelete }),
    async onAddColumn() {
      await addColumn();
    },
    async onSnapshot() {
      const name = window.prompt("Name this snapshot (e.g. \u201CQuote sent 14 March\u201D)");
      if (!name) return;
      try {
        const s = await api(`/tables/${tableId}/snapshots`, { method: "POST", body: { name } });
        setMsg(`Snapshot \u201C${s.name}\u201D saved (${s.bytes} bytes)`);
      } catch (e) {
        fail(e);
      }
    }
  };
  function addColumn() {
    setPanel({ kind: "addColumn" });
  }
  async function createColumn(body) {
    const r = await api(`/tables/${tableId}/columns`, { method: "POST", body });
    setPanel(null);
    await reload();
    setMsg(`Column \u201C${body.name}\u201D added`);
    if (r.needsRecalc) await recalcAll();
  }
  const columnMenu = {
    onInsert: () => addColumn(),
    async onDelete(col) {
      if (!window.confirm(`Delete the column \u201C${col.name}\u201D? Formulas that use it will show #REF!. This is recorded in the audit log.`)) return;
      try {
        await api(`/tables/${tableId}/columns/${col.id}`, { method: "DELETE" });
        await reload();
        await recalcAll();
      } catch (e) {
        fail(e);
      }
    },
    async onRename(col) {
      const name = window.prompt("New name", col.name);
      if (!name || name === col.name) return;
      try {
        await api(`/tables/${tableId}/columns/${col.id}`, { method: "PATCH", body: { version: col.version, name } });
        await reload();
      } catch (e) {
        fail(e);
      }
    }
  };
  const displayRule = (f) => toDisplay(f, { tables: { [tableId]: { id: tableId, name: "", columns: meta?.columns || [] } } }, tableId);
  function viewConfig(query, view) {
    return {
      charts: view?.config?.charts || [],
      rules: (view?.config?.rules || []).map((r) => ({ ...r, formula: displayRule(r.formula) })),
      columns: ctl.order.slice(),
      hidden: [...ctl.hidden],
      widths: Object.fromEntries(ctl.widths),
      filters: query.filters,
      sorts: query.sorts,
      groupBy: query.groupBy || null,
      collapsed: ctl.groupState ? [...ctl.groupState.collapsed] : []
    };
  }
  const views = {
    async save(view, query, extra = {}) {
      try {
        await api(`/tables/${tableId}/views/${view.id}`, { method: "PATCH", body: { version: view.version, name: view.name, config: { ...viewConfig(query, view), ...extra } } });
        await reload();
        setMsg(`View \u201C${view.name}\u201D saved`);
        return view.id;
      } catch (e) {
        fail(e.code === "view_changed" ? new Error("Someone changed this view first. Save as a new view, or reload to see theirs.") : e);
        return null;
      }
    },
    async saveAs(query, { shared }) {
      const name = window.prompt("Name for the new view");
      if (!name) return null;
      try {
        const v = await api(`/tables/${tableId}/views`, { method: "POST", body: { name, shared, config: viewConfig(query) } });
        await reload();
        setMsg(`View \u201C${v.name}\u201D created${shared ? " for everyone" : " (only you see it)"}`);
        return v.id;
      } catch (e) {
        fail(e);
        return null;
      }
    }
  };
  function openHistory(r, c) {
    const row = ctl.rowAt(r);
    const col = ctl.cols[c];
    if (row && col) setPanel({ kind: "history", r, rowId: row.id, col });
  }
  void meta;
  return { recalcAll, createColumn, toolbar, columnMenu, saveFormula, openHistory, views };
}

// ../lattice/apps/web/src/pages/TablePage.jsx
import { jsx as jsx20, jsxs as jsxs19 } from "react/jsx-runtime";
var compactQuery = typeof window !== "undefined" ? window.matchMedia("(max-width: 700px)") : null;
function TablePage() {
  const { tableId } = useParams();
  const [params, setParams] = useSearchParams();
  const [meta, setMeta] = useState15(null);
  const [error, setError] = useState15(null);
  const [msg, setMsg] = useState15("");
  const [query, setQuery] = useState15(null);
  const [panel, setPanel] = useState15(null);
  const compact = useSyncExternalStore5((cb) => {
    compactQuery?.addEventListener("change", cb);
    return () => compactQuery?.removeEventListener("change", cb);
  }, () => !!compactQuery?.matches);
  const load = useCallback2(async () => {
    try {
      setMeta(await api(`/tables/${tableId}`));
    } catch (e) {
      setError(e);
    }
  }, [tableId]);
  useEffect10(() => {
    load();
  }, [load]);
  const views = meta?.views || [];
  const view = views.find((v) => v.id === params.get("view")) || views[0];
  useEffect10(() => {
    if (!view) return;
    const q = params.get("q");
    try {
      setQuery(q ? JSON.parse(q) : { filters: view.config.filters || [], sorts: view.config.sorts || [], groupBy: view.config.groupBy || void 0 });
    } catch {
      setQuery({ filters: [], sorts: [] });
    }
  }, [view?.id]);
  const schema = useMemo3(() => meta ? { tables: { [tableId]: { id: tableId, name: meta.table.name, columns: meta.columns } } } : null, [meta, tableId]);
  const session2 = useMemo3(() => {
    if (!meta || !query) return null;
    return createTableSession({ meta, view: { ...view, config: { ...view?.config, ...query } }, schema, announce: setMsg, readOnly: compact });
  }, [meta, query, view, schema, compact]);
  const [anchorRow, setAnchorRow] = useState15(null);
  useEffect10(() => {
    if (!session2 || anchorRow === null) return void 0;
    return session2.store.subscribe(() => {
      if (!session2.store.loadedOnce) return;
      const i = session2.ctl.displayOfId(anchorRow.id);
      session2.ctl.select(collapse(i >= 0 ? i : 0, Math.min(anchorRow.c, session2.ctl.cols.length - 1)));
      if (i < 0 && session2.store.total) setMsg(`Row ${anchorRow.index + 1} is no longer visible with this filter`);
      setAnchorRow(null);
    });
  }, [session2, anchorRow]);
  useLiveTable({ session: session2, tableId, load, setMsg, setMeta });
  useEffect10(() => {
    const row = Number(params.get("row"));
    const col = meta?.columns.find((c) => c.id === params.get("col"));
    if (!session2 || !row || !col) return;
    session2.ctl.goToRow(row, col.id).then(() => setPanel({ kind: "comments", rowId: row, r: session2.ctl.displayOfId(row), col }));
  }, [session2]);
  const actions = useTableActions({ tableId, meta, session: session2, setMsg, reload: load, setPanel });
  useEffect10(() => {
    if (session2 && meta?.recalc?.active && meta.access === "write") actions.recalcAll?.().catch(() => {
    });
  }, [session2]);
  if (error) return /* @__PURE__ */ jsxs19("main", { className: "page", children: [
    /* @__PURE__ */ jsx20("p", { className: "error", children: error.message }),
    /* @__PURE__ */ jsx20(Link, { to: "/", children: "Back" })
  ] });
  if (!meta || !session2) return /* @__PURE__ */ jsx20("main", { className: "page", children: /* @__PURE__ */ jsx20("p", { children: "Loading\u2026" }) });
  const { ctl } = session2;
  function changeQuery(q) {
    const row = ctl.rowAt(ctl.sel.active.r);
    if (row) setAnchorRow({ id: row.id, index: ctl.sel.active.r, c: ctl.sel.active.c });
    setQuery(q);
    const next = new URLSearchParams(params);
    next.set("q", JSON.stringify(q));
    setParams(next, { replace: true });
  }
  const dirty = JSON.stringify({ f: query.filters, s: query.sorts, g: query.groupBy || null }) !== JSON.stringify({ f: view?.config.filters || [], s: view?.config.sorts || [], g: view?.config.groupBy || null });
  const goView = (id) => {
    if (id) setParams({ view: id });
  };
  const viewActions = compact || !view ? null : {
    dirty,
    canSave: !!view.owner_id || meta.role !== "viewer",
    save: async () => goView(await actions.views.save(view, query)),
    saveAs: async () => goView(await actions.views.saveAs(query, { shared: meta.role !== "viewer" && window.confirm("Share this view with everyone on the table? (Cancel = only you)") }))
  };
  return /* @__PURE__ */ jsxs19("main", { className: "workbench", children: [
    /* @__PURE__ */ jsxs19("header", { className: "topbar", children: [
      /* @__PURE__ */ jsx20(Link, { to: "/", className: "crumb", children: "Lattice" }),
      " ",
      /* @__PURE__ */ jsx20("span", { "aria-hidden": "true", children: "/" }),
      " ",
      /* @__PURE__ */ jsx20("h1", { children: meta.table.name }),
      /* @__PURE__ */ jsx20(Peers, { ctl: session2.ctl }),
      compact ? /* @__PURE__ */ jsx20("span", { className: "badge", children: "Read-only on small screens" }) : null
    ] }),
    /* @__PURE__ */ jsx20(
      Toolbar,
      {
        meta,
        views,
        viewId: view?.id,
        query,
        ctl,
        compact,
        onView: (id) => setParams({ view: id }),
        onQuery: changeQuery,
        viewActions,
        onShare: () => setPanel({ kind: "share" }),
        onChart: () => setPanel({ kind: "chart" }),
        onImport: () => setPanel({ kind: "import" }),
        onFormat: () => setPanel({ kind: "format" }),
        onForm: () => setPanel({ kind: "form" }),
        ...actions.toolbar
      }
    ),
    /* @__PURE__ */ jsx20(FormulaBar, { ctl, schema, tableId, onSaveFormula: actions.saveFormula }),
    /* @__PURE__ */ jsxs19("div", { className: "grid-wrap", children: [
      /* @__PURE__ */ jsx20(
        Grid,
        {
          ctl,
          sorts: query.sorts,
          label: `${meta.table.name}, ${view?.name || ""} view`,
          onHistory: (r, c) => actions.openHistory(r, c),
          onMenu: (c) => setPanel({ kind: "menu", c }),
          onComments: (r, c) => {
            const row = ctl.rowAt(r);
            if (row) setPanel({ kind: "comments", r, rowId: row.id, col: ctl.cols[c] });
          }
        }
      ),
      panel?.kind === "comments" ? /* @__PURE__ */ jsx20(
        CommentsPanel,
        {
          tableId,
          rowId: panel.rowId,
          rowIndex: panel.r,
          col: panel.col,
          onClose: () => {
            setPanel(null);
            ctl.refocus();
          },
          onChanged: () => loadCommentIndex(ctl)
        }
      ) : null,
      panel?.kind === "history" ? /* @__PURE__ */ jsx20(
        HistoryPanel,
        {
          tableId,
          rowId: panel.rowId,
          rowIndex: panel.r,
          col: panel.col,
          onClose: () => {
            setPanel(null);
            ctl.refocus();
          },
          onRestored: () => {
            session2.store.invalidate();
            setMsg("Value restored");
          }
        }
      ) : null,
      panel?.kind === "menu" ? /* @__PURE__ */ jsx20(
        ColumnMenu,
        {
          ctl,
          c: panel.c,
          onClose: () => {
            setPanel(null);
            ctl.refocus();
          },
          onSort: (col, dir) => changeQuery({ ...query, sorts: [{ col, dir }] }),
          ...actions.columnMenu
        }
      ) : null,
      panel?.kind === "chart" ? /* @__PURE__ */ jsx20(
        ChartPanel,
        {
          tableId,
          columns: meta.columns,
          query,
          store: session2.store,
          initial: view?.config.charts?.[0],
          onClose: () => setPanel(null),
          onSave: (cfg) => actions.views.save(view, query, { charts: [cfg, ...(view.config.charts || []).filter((c) => JSON.stringify(c) !== JSON.stringify(cfg))].slice(0, 4) })
        }
      ) : null,
      panel?.kind === "format" ? /* @__PURE__ */ jsx20(
        FormatPanel,
        {
          ctl,
          meta,
          rules: view?.config.rules,
          onClose: () => {
            setPanel(null);
            ctl.setRules(view?.config.rules || []);
          },
          onSave: async (rules) => {
            await actions.views.save(view, query, { rules });
            setPanel(null);
          }
        }
      ) : null,
      panel?.kind === "addColumn" ? /* @__PURE__ */ jsx20(AddColumnDialog, { meta, onClose: () => {
        setPanel(null);
        ctl.refocus();
      }, onCreate: actions.createColumn }) : null,
      panel?.kind === "import" ? /* @__PURE__ */ jsx20(ImportDialog, { ctl, columns: meta.columns, onClose: () => setPanel(null), onDone: (m) => {
        setPanel(null);
        setMsg(m);
      } }) : null,
      panel?.kind === "form" ? /* @__PURE__ */ jsx20(FormDialog, { tableId, columns: meta.columns, onClose: () => setPanel(null) }) : null,
      panel?.kind === "share" ? /* @__PURE__ */ jsx20(ShareDialog, { tableId, views: views.filter((v) => !v.owner_id), onClose: () => setPanel(null) }) : null
    ] }),
    /* @__PURE__ */ jsx20(StatusBar, { session: session2 }),
    /* @__PURE__ */ jsx20("div", { className: "sr-only", role: "status", "aria-live": "polite", children: msg }),
    msg ? /* @__PURE__ */ jsx20("div", { className: "toast", "aria-hidden": "true", children: msg }) : null
  ] });
}

// ../lattice/apps/web/src/pages/FormPage.jsx
import { useEffect as useEffect11, useState as useState16 } from "react";
import { useParams as useParams2 } from "react-router-dom";
import { Fragment as Fragment7, jsx as jsx21, jsxs as jsxs20 } from "react/jsx-runtime";
function FormPage() {
  const { token } = useParams2();
  const [form, setForm] = useState16(null);
  const [values, setValues] = useState16({});
  const [errors, setErrors] = useState16({});
  const [state, setState] = useState16("loading");
  useEffect11(() => {
    api(`/form/${token}`, { auth: false }).then((f) => {
      setForm(f);
      setState("open");
    }).catch(() => setState("closed"));
  }, [token]);
  function check() {
    const e = {};
    for (const f of form.fields) {
      const v = values[f.id];
      const text2 = v === void 0 || v === null ? "" : String(v);
      if (!text2.trim()) {
        if (f.required) e[f.id] = "Required";
        continue;
      }
      const r = parseInput({ type: f.type, options: { choices: f.choices, order: f.order } }, text2);
      if (!r.ok) e[f.id] = r.reason;
    }
    return e;
  }
  async function submit(ev) {
    ev.preventDefault();
    const e = check();
    setErrors(e);
    if (Object.keys(e).length) {
      document.getElementById(`f-${Object.keys(e)[0]}`)?.focus();
      return;
    }
    setState("sending");
    try {
      await api(`/form/${token}`, { method: "POST", body: { values, website: ev.target.website.value }, auth: false });
      setState("sent");
    } catch (x) {
      setErrors(x.details?.errors || { _: x.status === 429 ? "Too many submissions from here - try again in an hour." : x.message });
      setState("open");
    }
  }
  if (state === "loading") return /* @__PURE__ */ jsx21("main", { className: "page narrow", children: /* @__PURE__ */ jsx21("p", { children: "Loading\u2026" }) });
  if (state === "closed") return /* @__PURE__ */ jsxs20("main", { className: "page narrow", children: [
    /* @__PURE__ */ jsx21("h1", { children: "This form is closed" }),
    /* @__PURE__ */ jsx21("p", { children: "The link has expired or was withdrawn." })
  ] });
  if (state === "sent") return /* @__PURE__ */ jsxs20("main", { className: "page narrow", children: [
    /* @__PURE__ */ jsx21("h1", { children: "Thank you" }),
    /* @__PURE__ */ jsx21("p", { children: "Your answers were sent." }),
    /* @__PURE__ */ jsx21("button", { type: "button", onClick: () => {
      setValues({});
      setState("open");
    }, children: "Send another" })
  ] });
  const set = (id, v) => setValues({ ...values, [id]: v });
  return /* @__PURE__ */ jsxs20("main", { className: "page narrow", children: [
    /* @__PURE__ */ jsx21("h1", { children: form.title }),
    form.intro ? /* @__PURE__ */ jsx21("p", { className: "intro", children: form.intro }) : null,
    /* @__PURE__ */ jsxs20("form", { onSubmit: submit, className: "stack", noValidate: true, children: [
      form.fields.map((f) => {
        const id = `f-${f.id}`;
        const err = errors[f.id];
        const common = { id, "aria-invalid": !!err, "aria-describedby": err ? `${id}-err` : void 0 };
        return /* @__PURE__ */ jsxs20("div", { className: "field", children: [
          f.type === "checkbox" ? /* @__PURE__ */ jsxs20("label", { className: "check", children: [
            /* @__PURE__ */ jsx21("input", { type: "checkbox", ...common, checked: !!values[f.id], onChange: (e) => set(f.id, e.target.checked) }),
            " ",
            f.name
          ] }) : /* @__PURE__ */ jsxs20(Fragment7, { children: [
            /* @__PURE__ */ jsxs20("label", { htmlFor: id, children: [
              f.name,
              f.required ? /* @__PURE__ */ jsx21("span", { "aria-hidden": "true", children: " *" }) : null,
              f.required ? /* @__PURE__ */ jsx21("span", { className: "sr-only", children: " (required)" }) : null
            ] }),
            f.type === "select" ? /* @__PURE__ */ jsxs20("select", { ...common, value: values[f.id] || "", onChange: (e) => set(f.id, e.target.value), children: [
              /* @__PURE__ */ jsx21("option", { value: "", children: "Choose\u2026" }),
              f.choices.map((c) => /* @__PURE__ */ jsx21("option", { children: c }, c))
            ] }) : f.type === "text" ? /* @__PURE__ */ jsx21("textarea", { ...common, rows: 2, value: values[f.id] || "", onChange: (e) => set(f.id, e.target.value) }) : /* @__PURE__ */ jsx21(
              "input",
              {
                ...common,
                type: f.type === "date" ? "date" : "text",
                inputMode: f.type === "number" ? "decimal" : void 0,
                value: values[f.id] || "",
                onChange: (e) => set(f.id, e.target.value)
              }
            )
          ] }),
          err ? /* @__PURE__ */ jsx21("p", { className: "error", id: `${id}-err`, children: err }) : null
        ] }, f.id);
      }),
      /* @__PURE__ */ jsx21("div", { className: "hp", "aria-hidden": "true", children: /* @__PURE__ */ jsxs20("label", { children: [
        "Website ",
        /* @__PURE__ */ jsx21("input", { name: "website", tabIndex: -1, autoComplete: "off" })
      ] }) }),
      errors._ ? /* @__PURE__ */ jsx21("p", { className: "error", role: "alert", children: errors._ }) : null,
      /* @__PURE__ */ jsx21("button", { type: "submit", className: "primary", disabled: state === "sending", children: state === "sending" ? "Sending\u2026" : "Send" })
    ] })
  ] });
}

// ../lattice/apps/web/src/pages/OtherPages.jsx
import { useEffect as useEffect12, useMemo as useMemo4, useState as useState17 } from "react";
import { Link as Link2, useNavigate, useParams as useParams3 } from "react-router-dom";
import { jsx as jsx22, jsxs as jsxs21 } from "react/jsx-runtime";
function LoginPage() {
  const nav = useNavigate();
  const [email, setEmail] = useState17("");
  const [password, setPassword] = useState17("");
  const [error, setError] = useState17(null);
  async function submit(e) {
    e.preventDefault();
    setError(null);
    try {
      const r = await api("/auth/login", { method: "POST", body: { email, password }, auth: false });
      session.token = r.token;
      nav("/");
    } catch (err) {
      setError(err.status === 401 ? "That email and password do not match." : err.message);
    }
  }
  return /* @__PURE__ */ jsxs21("main", { className: "page narrow", children: [
    /* @__PURE__ */ jsx22("h1", { children: "Lattice" }),
    /* @__PURE__ */ jsxs21("form", { onSubmit: submit, className: "stack", children: [
      /* @__PURE__ */ jsxs21("label", { children: [
        "Email ",
        /* @__PURE__ */ jsx22("input", { type: "email", autoComplete: "username", value: email, onChange: (e) => setEmail(e.target.value), required: true })
      ] }),
      /* @__PURE__ */ jsxs21("label", { children: [
        "Password ",
        /* @__PURE__ */ jsx22("input", { type: "password", autoComplete: "current-password", value: password, onChange: (e) => setPassword(e.target.value), required: true })
      ] }),
      error ? /* @__PURE__ */ jsx22("p", { className: "error", role: "alert", children: error }) : null,
      /* @__PURE__ */ jsx22("button", { type: "submit", className: "primary", children: "Sign in" })
    ] }),
    /* @__PURE__ */ jsx22("p", { className: "hint", children: "Demo: owner@lattice.test / lattice-demo (also estimator@, production@, viewer@)." })
  ] });
}
function HomePage() {
  const [data, setData] = useState17(null);
  const [error, setError] = useState17(null);
  useEffect12(() => {
    (async () => {
      try {
        const me = await api("/me");
        const ws = me.workspaces[0];
        const t = ws ? await api(`/workspaces/${ws.id}/tables`) : { tables: [] };
        const m = await api("/me/mentions").catch(() => ({ mentions: [] }));
        setData({ me, ws, tables: t.tables, mentions: m.mentions });
      } catch (e) {
        setError(e);
      }
    })();
  }, []);
  if (error) return /* @__PURE__ */ jsxs21("main", { className: "page", children: [
    /* @__PURE__ */ jsx22("p", { className: "error", children: error.message }),
    /* @__PURE__ */ jsx22(Link2, { to: "/login", children: "Sign in" })
  ] });
  if (!data) return /* @__PURE__ */ jsx22("main", { className: "page", children: /* @__PURE__ */ jsx22("p", { children: "Loading\u2026" }) });
  return /* @__PURE__ */ jsxs21("main", { className: "page", children: [
    /* @__PURE__ */ jsx22("h1", { children: data.ws?.name || "No workspace" }),
    /* @__PURE__ */ jsxs21("p", { className: "hint", children: [
      "Signed in as ",
      data.me.user.name,
      " \xB7 ",
      data.ws?.role,
      " \xB7 ",
      /* @__PURE__ */ jsx22(Link2, { to: "/settings", children: "Settings" })
    ] }),
    data.mentions?.length ? /* @__PURE__ */ jsxs21("section", { "aria-label": "Mentions", children: [
      /* @__PURE__ */ jsx22("h2", { children: "Mentioned you" }),
      /* @__PURE__ */ jsx22("ul", { className: "tables", children: data.mentions.map((m) => /* @__PURE__ */ jsxs21("li", { children: [
        /* @__PURE__ */ jsxs21("span", { children: [
          /* @__PURE__ */ jsx22("b", { children: m.author }),
          " in ",
          m.table_name,
          ": ",
          m.body
        ] }),
        /* @__PURE__ */ jsx22(Link2, { to: `/t/${m.table_id}`, children: "Open" })
      ] }, m.id)) })
    ] }) : null,
    /* @__PURE__ */ jsx22("ul", { className: "tables", children: data.tables.map((t) => /* @__PURE__ */ jsxs21("li", { children: [
      /* @__PURE__ */ jsx22(Link2, { to: `/t/${t.id}`, children: t.name }),
      " ",
      /* @__PURE__ */ jsxs21("span", { children: [
        t.row_count.toLocaleString(),
        " rows"
      ] })
    ] }, t.id)) })
  ] });
}
function SharePage() {
  const { token } = useParams3();
  const [first, setFirst] = useState17(null);
  const [error, setError] = useState17(null);
  const [msg, setMsg] = useState17("");
  useEffect12(() => {
    api(`/share/${token}/query`, { method: "POST", body: { offset: 0, limit: 200 }, auth: false }).then(setFirst).catch(() => setError("This link has expired or been revoked."));
  }, [token]);
  const ctl = useMemo4(() => {
    if (!first) return null;
    const store = new RowStore({ fetchBlock: (offset, limit) => api(`/share/${token}/query`, { method: "POST", body: { offset, limit }, auth: false }) });
    const columns = first.columnsMeta.map((c, i) => ({ ...c, access: "read", frozen: i === 0 }));
    return new GridController({ store, queue: { push() {
    } }, columns, tableId: "share", readOnly: true, announce: setMsg });
  }, [first, token]);
  useEffect12(() => {
    if (!ctl) return void 0;
    const poll = new LivePoll({
      interval: 15e3,
      fetch: (cursor) => api(`/share/${token}/changes`, { method: "POST", body: cursor, auth: false }),
      onChanges: (res) => applyRemoteChanges(ctl, res, { onStructure: () => {
        setFirst(null);
        api(`/share/${token}/query`, { method: "POST", body: { offset: 0, limit: 200 }, auth: false }).then(setFirst).catch(() => setError("This link has expired or been revoked."));
      } })
    }).start();
    return () => poll.stop();
  }, [ctl, token]);
  if (error) return /* @__PURE__ */ jsxs21("main", { className: "page narrow", children: [
    /* @__PURE__ */ jsx22("h1", { children: "Link unavailable" }),
    /* @__PURE__ */ jsx22("p", { children: error })
  ] });
  if (!ctl) return /* @__PURE__ */ jsx22("main", { className: "page", children: /* @__PURE__ */ jsx22("p", { children: "Loading\u2026" }) });
  return /* @__PURE__ */ jsxs21("main", { className: "workbench share", children: [
    /* @__PURE__ */ jsxs21("header", { className: "topbar", children: [
      /* @__PURE__ */ jsxs21("h1", { children: [
        first.table,
        " \u2014 ",
        first.view
      ] }),
      /* @__PURE__ */ jsx22("span", { className: "badge", children: "Read-only \xB7 updates live" })
    ] }),
    /* @__PURE__ */ jsx22("div", { className: "grid-wrap", children: /* @__PURE__ */ jsx22(Grid, { ctl, label: `${first.table}, shared view` }) }),
    /* @__PURE__ */ jsx22("div", { className: "sr-only", role: "status", "aria-live": "polite", children: msg })
  ] });
}
function SettingsPage() {
  const [on, setOn] = useState17(null);
  const [msg, setMsg] = useState17("");
  useEffect12(() => {
    api("/me").then((m) => setOn(m.user.email_mentions !== false));
  }, []);
  async function toggle2(v) {
    try {
      await api("/me/settings", { method: "PATCH", body: { emailMentions: v } });
      setOn(v);
      setMsg(v ? "You will get an email when someone mentions you." : "Mention emails are off.");
    } catch (e) {
      setMsg(e.message);
    }
  }
  return /* @__PURE__ */ jsxs21("main", { className: "page narrow", children: [
    /* @__PURE__ */ jsx22("h1", { children: "Settings" }),
    on === null ? /* @__PURE__ */ jsx22("p", { children: "Loading\u2026" }) : /* @__PURE__ */ jsxs21("label", { className: "check", children: [
      /* @__PURE__ */ jsx22("input", { type: "checkbox", checked: on, onChange: (e) => toggle2(e.target.checked) }),
      " Email me when someone mentions me in a comment (at most one email every 10 minutes)"
    ] }),
    /* @__PURE__ */ jsx22("p", { role: "status", className: "hint", children: msg }),
    /* @__PURE__ */ jsx22(Link2, { to: "/", children: "Back" })
  ] });
}

// ../lattice/apps/web/src/App.jsx
import { jsx as jsx23, jsxs as jsxs22 } from "react/jsx-runtime";
function Protected({ children }) {
  const nav = useNavigate2();
  useEffect13(() => {
    const out = () => nav("/login");
    window.addEventListener("lattice:signedout", out);
    return () => window.removeEventListener("lattice:signedout", out);
  }, [nav]);
  return session.token ? children : /* @__PURE__ */ jsx23(Navigate, { to: "/login", replace: true });
}
function App() {
  return /* @__PURE__ */ jsx23(BrowserRouter, { children: /* @__PURE__ */ jsxs22(Routes, { children: [
    /* @__PURE__ */ jsx23(Route, { path: "/login", element: /* @__PURE__ */ jsx23(LoginPage, {}) }),
    /* @__PURE__ */ jsx23(Route, { path: "/s/:token", element: /* @__PURE__ */ jsx23(SharePage, {}) }),
    /* @__PURE__ */ jsx23(Route, { path: "/f/:token", element: /* @__PURE__ */ jsx23(FormPage, {}) }),
    /* @__PURE__ */ jsx23(Route, { path: "/", element: /* @__PURE__ */ jsx23(Protected, { children: /* @__PURE__ */ jsx23(HomePage, {}) }) }),
    /* @__PURE__ */ jsx23(Route, { path: "/t/:tableId", element: /* @__PURE__ */ jsx23(Protected, { children: /* @__PURE__ */ jsx23(TablePage, {}) }) }),
    /* @__PURE__ */ jsx23(Route, { path: "/settings", element: /* @__PURE__ */ jsx23(Protected, { children: /* @__PURE__ */ jsx23(SettingsPage, {}) }) }),
    /* @__PURE__ */ jsx23(Route, { path: "*", element: /* @__PURE__ */ jsx23(Navigate, { to: "/", replace: true }) })
  ] }) });
}

// ../lattice/apps/web/src/main.jsx
import { jsx as jsx24 } from "react/jsx-runtime";
createRoot(document.getElementById("root")).render(/* @__PURE__ */ jsx24(StrictMode, { children: /* @__PURE__ */ jsx24(App, {}) }));
