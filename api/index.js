// Bundled from apps/api/src (Lattice monorepo) for a single Vercel function.
var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res, err) => function __init() {
  if (err) throw err[0];
  try {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  } catch (e) {
    throw err = [e], e;
  }
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// ../api/src/db/pool.js
async function defaultDriver() {
  const { default: pg } = await import("pg");
  pg.types.setTypeParser(20, (v) => Number(v));
  const pool = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    max: Number(process.env.PG_POOL_MAX || 3),
    idleTimeoutMillis: 1e4,
    connectionTimeoutMillis: 5e3,
    ssl: process.env.DATABASE_URL?.includes("localhost") ? false : { rejectUnauthorized: true }
  });
  return {
    query: (text2, params) => pool.query(text2, params),
    connect: async () => {
      const c = await pool.connect();
      return { query: (t2, p) => c.query(t2, p), release: () => c.release() };
    }
  };
}
async function get() {
  if (!driver) driver = await defaultDriver();
  return driver;
}
async function query(text2, params = []) {
  const d = await get();
  return d.query(text2, params);
}
async function tx(fn) {
  const d = await get();
  const c = await d.connect();
  try {
    await c.query("BEGIN");
    const out = await fn(c);
    await c.query("COMMIT");
    return out;
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {
    });
    throw e;
  } finally {
    c.release();
  }
}
var driver;
var init_pool = __esm({
  "../api/src/db/pool.js"() {
    driver = null;
  }
});

// ../api/src/lib/errors.js
var HttpError, badRequest, forbidden, notFound, conflict, unauthorized;
var init_errors = __esm({
  "../api/src/lib/errors.js"() {
    HttpError = class extends Error {
      constructor(status3, code, message, details) {
        super(message);
        this.status = status3;
        this.code = code;
        this.details = details;
      }
    };
    badRequest = (code, message, details) => new HttpError(400, code, message, details);
    forbidden = (message = "You do not have access to this") => new HttpError(403, "forbidden", message);
    notFound = (what = "Not found") => new HttpError(404, "not_found", what);
    conflict = (code, message, details) => new HttpError(409, code, message, details);
    unauthorized = () => new HttpError(401, "unauthorized", "Sign in first");
  }
});

// ../api/src/repos/tablesRepo.js
async function getTable(id) {
  const { rows } = await query(
    "SELECT id, workspace_id, name, primary_column_id FROM tables WHERE id = $1 AND archived_at IS NULL",
    [id]
  );
  return rows[0] || null;
}
async function listTables(workspaceId) {
  const { rows } = await query(
    `SELECT t.id, t.name, t.primary_column_id,
            (SELECT count(*) FROM rows r WHERE r.table_id = t.id AND r.deleted_at IS NULL)::int AS row_count
     FROM tables t WHERE t.workspace_id = $1 AND t.archived_at IS NULL ORDER BY t.created_at, t.name`,
    [workspaceId]
  );
  return rows;
}
async function getColumns(tableId) {
  const { rows } = await query(
    `SELECT ${COLS} FROM columns WHERE table_id = $1 AND deleted_at IS NULL ORDER BY position`,
    [tableId]
  );
  return rows;
}
async function getWorkspaceSchema(workspaceId) {
  const { rows } = await query(
    `SELECT t.id AS tid, t.name AS tname, c.id, c.name, c.type, c.options, c.formula, c.position
     FROM tables t JOIN columns c ON c.table_id = t.id AND c.deleted_at IS NULL
     WHERE t.workspace_id = $1 AND t.archived_at IS NULL ORDER BY t.id, c.position`,
    [workspaceId]
  );
  const tables = {};
  for (const r of rows) {
    if (!tables[r.tid]) tables[r.tid] = { id: r.tid, name: r.tname, columns: [] };
    tables[r.tid].columns.push({ id: r.id, name: r.name, type: r.type, options: r.options, formula: r.formula });
  }
  return { tables };
}
async function insertColumn(c, db = { query }) {
  const { rows } = await db.query(
    `INSERT INTO columns (id, table_id, name, type, options, formula, width, position, read_only)
     VALUES ($1, $2, $3, $4, $5, $6, $7,
             COALESCE((SELECT max(position) + 1 FROM columns WHERE table_id = $2), 0), $8)
     RETURNING ${COLS}`,
    [c.id, c.table_id, c.name, c.type, c.options || {}, c.formula || null, c.width || 140, c.type === "formula"]
  );
  return rows[0];
}
async function updateColumn(id, version, patch, db = { query }) {
  const sets = [];
  const params = [id, version];
  for (const k of ["name", "type", "options", "formula", "width", "frozen", "position"]) {
    if (patch[k] !== void 0) {
      params.push(patch[k]);
      sets.push(`${k} = $${params.length}`);
    }
  }
  const { rows } = await db.query(
    `UPDATE columns SET ${sets.join(", ")}, version = version + 1
     WHERE id = $1 AND version = $2 AND deleted_at IS NULL RETURNING ${COLS}`,
    params
  );
  return rows[0] || null;
}
async function softDeleteColumn(id, db = { query }) {
  const { rowCount } = await db.query(
    "UPDATE columns SET deleted_at = now() WHERE id = $1 AND deleted_at IS NULL",
    [id]
  );
  return rowCount > 0;
}
var COLS;
var init_tablesRepo = __esm({
  "../api/src/repos/tablesRepo.js"() {
    init_pool();
    COLS = `id, table_id, name, type, options, formula, width, position, frozen, read_only, version`;
  }
});

// ../api/src/repos/accessRepo.js
async function membership(workspaceId, userId) {
  const { rows } = await query(
    `SELECT m.role, coalesce(array_agg(g.id) FILTER (WHERE g.id IS NOT NULL), '{}') AS groups
     FROM members m
     LEFT JOIN group_members gm ON gm.user_id = m.user_id
     LEFT JOIN groups g ON g.id = gm.group_id AND g.workspace_id = m.workspace_id
     WHERE m.workspace_id = $1 AND m.user_id = $2
     GROUP BY m.role`,
    [workspaceId, userId]
  );
  return rows[0] || null;
}
async function tableRules(tableId, principals) {
  const { rows } = await query(
    "SELECT access FROM table_acl WHERE table_id = $1 AND principal = ANY($2::text[])",
    [tableId, principals]
  );
  return rows.map((r) => r.access);
}
async function columnRules(tableId) {
  const { rows } = await query(
    `SELECT a.column_id, a.principal, a.access FROM column_acl a
     JOIN columns c ON c.id = a.column_id WHERE c.table_id = $1`,
    [tableId]
  );
  return rows;
}
async function setColumnRule(columnId, principal, access) {
  if (access === "inherit") {
    await query("DELETE FROM column_acl WHERE column_id = $1 AND principal = $2", [columnId, principal]);
    return;
  }
  await query(
    `INSERT INTO column_acl (column_id, principal, access) VALUES ($1, $2, $3)
     ON CONFLICT (column_id, principal) DO UPDATE SET access = EXCLUDED.access`,
    [columnId, principal, access]
  );
}
async function workspaceMembers(workspaceId) {
  const { rows } = await query(
    `SELECT u.id, u.name, u.email, m.role,
            coalesce(array_agg(g.id) FILTER (WHERE g.id IS NOT NULL), '{}') AS groups
     FROM members m JOIN users u ON u.id = m.user_id
     LEFT JOIN group_members gm ON gm.user_id = u.id
     LEFT JOIN groups g ON g.id = gm.group_id AND g.workspace_id = m.workspace_id
     WHERE m.workspace_id = $1 GROUP BY u.id, m.role ORDER BY u.name`,
    [workspaceId]
  );
  return rows;
}
async function workspaceGroups(workspaceId) {
  const { rows } = await query("SELECT id, name FROM groups WHERE workspace_id = $1 ORDER BY name", [workspaceId]);
  return rows;
}
var init_accessRepo = __esm({
  "../api/src/repos/accessRepo.js"() {
    init_pool();
  }
});

// ../api/src/services/accessService.js
function principalsFor(userId, role, groups3) {
  if (role === "owner") return [];
  return [`user:${userId}`, `role:${role}`, ...groups3.map((g) => `group:${g}`)];
}
function columnAccess(columns, rules, principals, tableAccess, { strict = false } = {}) {
  const set = new Set(principals);
  return columns.map((c) => {
    const mine = rules.filter((r) => r.column_id === c.id && (strict || set.has(r.principal)));
    let access = tableAccess;
    for (const r of mine) access = min(access, r.access);
    if (c.type === "formula" || c.read_only) access = min(access, "read");
    return { ...c, access };
  });
}
async function forTable(user, tableId) {
  const table = await getTable(tableId);
  if (!table) throw notFound("Table not found");
  const m = await membership(table.workspace_id, user.id);
  if (!m) throw notFound("Table not found");
  const principals = principalsFor(user.id, m.role, m.groups);
  let tableAccess = ROLE_ACCESS[m.role];
  if (principals.length) {
    for (const a of await tableRules(tableId, principals)) tableAccess = min(tableAccess, a);
  }
  if (tableAccess === "none") throw notFound("Table not found");
  const [columns, rules] = await Promise.all([getColumns(tableId), columnRules(tableId)]);
  const all = columnAccess(columns, rules, principals, tableAccess);
  return {
    kind: "user",
    user,
    role: m.role,
    table,
    principals,
    tableAccess,
    strict: false,
    columns: all.filter((c) => c.access !== "none"),
    // what this user may know exists
    hiddenIds: new Set(all.filter((c) => c.access === "none").map((c) => c.id))
  };
}
async function forShare(share) {
  const table = await getTable(share.table_id);
  if (!table) throw notFound("Link not found");
  const [columns, rules] = await Promise.all([getColumns(share.table_id), columnRules(share.table_id)]);
  const allowed = new Set(share.columns);
  const all = columnAccess(columns.filter((c) => allowed.has(c.id)), rules, [], "read", { strict: true });
  return {
    kind: "share",
    share,
    role: "share",
    table,
    principals: [],
    tableAccess: "read",
    strict: true,
    columns: all.filter((c) => c.access !== "none"),
    hiddenIds: /* @__PURE__ */ new Set()
  };
}
function requireWrite(access) {
  if (access.tableAccess !== "write") throw forbidden("You can view this table but not edit it");
}
function requireRole(access, ...roles) {
  if (!roles.includes(access.role)) throw forbidden(`This needs the ${roles.join(" or ")} role`);
}
async function forWorkspace(user, workspaceId) {
  const m = await membership(workspaceId, user.id);
  if (!m) throw notFound("Workspace not found");
  return { user, role: m.role, workspaceId, principals: principalsFor(user.id, m.role, m.groups) };
}
var RANK, min, ROLE_ACCESS;
var init_accessService = __esm({
  "../api/src/services/accessService.js"() {
    init_tablesRepo();
    init_accessRepo();
    init_errors();
    RANK = { none: 0, read: 1, write: 2 };
    min = (a, b) => RANK[a] <= RANK[b] ? a : b;
    ROLE_ACCESS = { owner: "write", editor: "write", viewer: "read" };
  }
});

// ../../packages/shared/src/formula/limits.js
var LIMITS, LimitError;
var init_limits = __esm({
  "../../packages/shared/src/formula/limits.js"() {
    LIMITS = Object.freeze({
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
    LimitError = class extends Error {
      /** @param {string} message @param {number} [pos] */
      constructor(message, pos = 0) {
        super(message);
        this.pos = pos;
        this.name = "LimitError";
      }
    };
  }
});

// ../../packages/shared/src/formula/tokenizer.js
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
var SyntaxErr, OPS2, OPS1, isDigit, isIdStart, isIdPart, ESCAPES;
var init_tokenizer = __esm({
  "../../packages/shared/src/formula/tokenizer.js"() {
    init_limits();
    SyntaxErr = class extends Error {
      /** @param {string} message @param {number} pos */
      constructor(message, pos) {
        super(message);
        this.pos = pos;
        this.name = "SyntaxErr";
      }
    };
    OPS2 = ["<=", ">=", "<>"];
    OPS1 = ["+", "-", "*", "/", "^", "&", "=", "<", ">", "%"];
    isDigit = (c) => c >= "0" && c <= "9";
    isIdStart = (c) => /[A-Za-z_]/.test(c);
    isIdPart = (c) => /[A-Za-z0-9_]/.test(c);
    ESCAPES = { '"': '"', "\\": "\\", n: "\n", t: "	" };
  }
});

// ../../packages/shared/src/formula/parser.js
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
    const t2 = next();
    if (t2.type !== type) throw new SyntaxErr(`Expected ${what} but found ${describe(t2)}`, t2.pos);
    return t2;
  };
  function expr(minBp, depth) {
    let left = prefix(depth);
    for (; ; ) {
      const t2 = peek();
      if (t2.type === "op" && t2.value === "%" && POSTFIX_BP >= minBp) {
        next();
        left = node({ k: "pct", a: left }, depth, t2.pos);
        continue;
      }
      if (t2.type !== "op" || !INFIX[t2.value]) break;
      const [bp, assoc] = INFIX[t2.value];
      if (bp < minBp) break;
      next();
      const right = expr(assoc === "L" ? bp + 1 : bp, depth + 1);
      left = node({ k: "bin", op: t2.value, a: left, b: right }, depth, t2.pos);
    }
    return left;
  }
  function prefix(depth) {
    const t2 = next();
    switch (t2.type) {
      case "num":
        return node({ k: "num", v: t2.value }, depth, t2.pos);
      case "str":
        return node({ k: "str", v: t2.value }, depth, t2.pos);
      case "op":
        if (t2.value === "-" || t2.value === "+") {
          const a = expr(UNARY_BP, depth + 1);
          return node({ k: "un", op: t2.value, a }, depth, t2.pos);
        }
        throw new SyntaxErr(`Operator "${t2.value}" needs a value before it`, t2.pos);
      case "lparen": {
        const inner = expr(0, depth + 1);
        expect("rparen", "a closing )");
        return inner;
      }
      case "ref":
        return maybeLink(refNode(t2, depth), depth);
      case "ident": {
        const up = t2.value.toUpperCase();
        if (peek().type === "lparen") return call2(t2, up, depth);
        if (up === "TRUE" || up === "FALSE") return node({ k: "bool", v: up === "TRUE" }, depth, t2.pos);
        return maybeLink(node({ k: "ref", name: t2.value }, depth, t2.pos), depth);
      }
      case "eof":
        throw new SyntaxErr("Formula ends where a value was expected", t2.pos);
      default:
        throw new SyntaxErr(`Unexpected ${describe(t2)}`, t2.pos);
    }
  }
  function refNode(t2, depth) {
    return t2.value.startsWith("#") ? node({ k: "ref", id: t2.value.slice(1) }, depth, t2.pos) : node({ k: "ref", name: t2.value }, depth, t2.pos);
  }
  function maybeLink(ref, depth) {
    if (peek().type !== "dot") return ref;
    const dot = next();
    const t2 = next();
    let target;
    if (t2.type === "ref") target = refNode(t2, depth);
    else if (t2.type === "ident") target = node({ k: "ref", name: t2.value }, depth, t2.pos);
    else throw new SyntaxErr('Expected a column of the linked table after "."', dot.pos);
    return node({ k: "link", link: ref, target }, depth, dot.pos);
  }
  function call2(t2, name, depth) {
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
    return node({ k: "call", name, args }, depth, t2.pos);
  }
  const ast = expr(0, 0);
  const end = peek();
  if (end.type !== "eof") {
    if (end.type === "rparen") throw new SyntaxErr("There is a ) without a matching (", end.pos);
    throw new SyntaxErr(`Unexpected ${describe(end)} - is an operator missing?`, end.pos);
  }
  return ast;
}
function describe(t2) {
  switch (t2.type) {
    case "eof":
      return "the end of the formula";
    case "num":
      return `number ${t2.value}`;
    case "str":
      return "text";
    case "ref":
      return `column {${t2.value}}`;
    case "ident":
      return `"${t2.value}"`;
    default:
      return `"${t2.value}"`;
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
var INFIX, UNARY_BP, POSTFIX_BP;
var init_parser = __esm({
  "../../packages/shared/src/formula/parser.js"() {
    init_tokenizer();
    init_limits();
    INFIX = {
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
    UNARY_BP = 5;
    POSTFIX_BP = 7;
  }
});

// ../../packages/shared/src/formula/values.js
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
var LDate, ERR, FormulaError, isError, isBlank;
var init_values = __esm({
  "../../packages/shared/src/formula/values.js"() {
    LDate = class _LDate {
      /** @param {number} days */
      constructor(days) {
        this.days = days;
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
    ERR = {
      VALUE: "#VALUE!",
      DIV0: "#DIV/0!",
      REF: "#REF!",
      NAME: "#NAME?",
      NUM: "#NUM!",
      NA: "#N/A",
      CYCLE: "#CYCLE!",
      ERROR: "#ERROR!"
    };
    FormulaError = class {
      /** @param {string} code one of ERR @param {string} message */
      constructor(code, message) {
        this.code = code;
        this.message = message;
      }
      toString() {
        return this.code;
      }
    };
    isError = (v) => v instanceof FormulaError;
    isBlank = (v) => v === null || v === void 0;
  }
});

// ../../packages/shared/src/formula/coerce.js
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
var NUMERIC_TEXT;
var init_coerce = __esm({
  "../../packages/shared/src/formula/coerce.js"() {
    init_values();
    NUMERIC_TEXT = /^\s*[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?\s*$/;
  }
});

// ../../packages/shared/src/formula/functions/math.js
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
function pow(a, b) {
  if (a === 0 && b < 0) return new FormulaError(ERR.DIV0, "Cannot raise 0 to a negative power");
  const r = a ** b;
  if (Number.isNaN(r)) return new FormulaError(ERR.NUM, "Power of a negative number to a fractional exponent");
  return num(r);
}
var num, math;
var init_math = __esm({
  "../../packages/shared/src/formula/functions/math.js"() {
    init_values();
    num = (n) => Number.isFinite(n) ? n : new FormulaError(ERR.NUM, "Result is too large");
    math = {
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
  }
});

// ../../packages/shared/src/formula/functions/text.js
var capped, nonNeg, text;
var init_text = __esm({
  "../../packages/shared/src/formula/functions/text.js"() {
    init_values();
    init_limits();
    init_math();
    capped = (s) => s.length > LIMITS.maxTextLength ? new FormulaError(ERR.VALUE, `Text result is longer than ${LIMITS.maxTextLength} characters`) : s;
    nonNeg = (n, fname) => n < 0 ? new FormulaError(ERR.VALUE, `${fname}: the count cannot be negative`) : null;
    text = {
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
  }
});

// ../../packages/shared/src/formula/functions/logic.js
var logic;
var init_logic = __esm({
  "../../packages/shared/src/formula/functions/logic.js"() {
    init_values();
    init_coerce();
    logic = {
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
  }
});

// ../../packages/shared/src/formula/functions/date.js
function addMonths(d, n) {
  const { y, m, d: day } = d.parts();
  const total = y * 12 + (m - 1) + Math.trunc(n);
  const ny = Math.floor(total / 12);
  const nm = total - ny * 12 + 1;
  const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  return LDate.fromParts(ny, nm, Math.min(day, last));
}
var date;
var init_date = __esm({
  "../../packages/shared/src/formula/functions/date.js"() {
    init_values();
    date = {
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
  }
});

// ../../packages/shared/src/formula/functions/aggregate.js
function numbers(args, fname) {
  const out = [];
  for (const a of args) {
    const list6 = Array.isArray(a) ? a : [a];
    const fromList = Array.isArray(a);
    for (const v of list6) {
      if (fromList && (isBlank(v) || v === "")) continue;
      if (fromList && typeof v === "string") continue;
      const n = toNumber(v, fname);
      if (n instanceof FormulaError) return n;
      out.push(n);
    }
  }
  return out;
}
function sum(ns) {
  let s = 0;
  let c = 0;
  for (const n of ns) {
    const y = n - c;
    const t2 = s + y;
    c = t2 - s - y;
    s = t2;
  }
  return s;
}
var agg, aggregate;
var init_aggregate = __esm({
  "../../packages/shared/src/formula/functions/aggregate.js"() {
    init_values();
    init_coerce();
    agg = (fname, reduce, sig, desc, emptyValue) => ({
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
    aggregate = {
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
  }
});

// ../../packages/shared/src/formula/functions/index.js
var FUNCTIONS, FUNCTION_GROUPS;
var init_functions = __esm({
  "../../packages/shared/src/formula/functions/index.js"() {
    init_math();
    init_text();
    init_logic();
    init_date();
    init_aggregate();
    FUNCTIONS = Object.freeze({ ...math, ...text, ...logic, ...date, ...aggregate });
    FUNCTION_GROUPS = {
      Arithmetic: Object.keys(math),
      Text: Object.keys(text),
      Logic: Object.keys(logic),
      Dates: Object.keys(date),
      Aggregates: Object.keys(aggregate)
    };
  }
});

// ../../packages/shared/src/formula/compare.js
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
var rank;
var init_compare = __esm({
  "../../packages/shared/src/formula/compare.js"() {
    init_values();
    rank = (v) => typeof v === "number" || v instanceof LDate ? 0 : typeof v === "string" ? 1 : 2;
  }
});

// ../../packages/shared/src/formula/evaluator.js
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
      const list6 = ctx.getLinked(n.link.id, n.target.id);
      if (isError(list6)) return list6;
      if (list6.length > LIMITS.maxArrayLength) return new FormulaError(ERR.NUM, "Too many linked records to aggregate");
      return list6;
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
    const t2 = types[i] || types[types.length - 1];
    const spread = t2 && t2.endsWith("*");
    const items = spread && Array.isArray(vals[i]) ? vals[i] : [vals[i]];
    for (const raw of items) {
      if (isError(raw)) return raw;
      if (Array.isArray(raw)) return new FormulaError(ERR.VALUE, `${n.name}: argument ${i + 1} is a list - aggregate it first`);
      const conv = t2 ? COERCE[t2[0]](raw, n.name) : raw;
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
var StepLimit, COERCE;
var init_evaluator = __esm({
  "../../packages/shared/src/formula/evaluator.js"() {
    init_values();
    init_coerce();
    init_functions();
    init_math();
    init_compare();
    init_limits();
    StepLimit = class extends Error {
    };
    COERCE = { n: toNumber, t: toText, b: toBool, d: toDate };
  }
});

// ../../packages/shared/src/formula/references.js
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
    const t2 = toks[i];
    const isRef = t2.type === "ref" || t2.type === "ident" && toks[i + 1].type !== "lparen" && !RESERVED.has(t2.value.toUpperCase());
    if (!isRef) {
      if (t2.type !== "dot") linkCtx = null;
      continue;
    }
    const columns = linkCtx || table.columns;
    const already = t2.type === "ref" && t2.value.startsWith("#");
    const col = already ? columns.find((c) => c.id === t2.value.slice(1)) : byName(columns, t2.value);
    out += src.slice(last, t2.pos);
    if (col) out += `{#${col.id}}`;
    else {
      unknown.push(t2.value);
      out += src.slice(t2.pos, t2.end);
    }
    last = t2.end;
    linkCtx = toks[i + 1].type === "dot" && !linkCtx ? linkedColumns(schema, table, col) : null;
  }
  out += src.slice(last);
  return { text: out, unknown };
}
var RESERVED;
var init_references = __esm({
  "../../packages/shared/src/formula/references.js"() {
    init_tokenizer();
    init_functions();
    RESERVED = /* @__PURE__ */ new Set(["TRUE", "FALSE"]);
  }
});

// ../../packages/shared/src/formula/graph.js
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
  for (const t2 of Object.values(schema.tables)) {
    for (const c of t2.columns) {
      const k = key(t2.id, c.id);
      names.set(k, `${t2.name}.${c.name}`);
      const d = formulaDeps(schema, t2.id, c);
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
  const order2 = [];
  for (let i = 0; i < queue.length; i++) {
    const n = queue[i];
    order2.push(n);
    for (const u of users.get(n) || []) {
      indeg.set(u, indeg.get(u) - 1);
      if (indeg.get(u) === 0) queue.push(u);
    }
  }
  if (order2.length !== indeg.size) {
    const stuck = new Set([...indeg].filter(([, v]) => v > 0).map(([k]) => k));
    throw new CycleError(findCycle(deps, stuck));
  }
  return order2;
}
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
function checkCycle(schema, tableId, colId, formula) {
  const next = structuredClone(schema);
  const col = next.tables[tableId].columns.find((c) => c.id === colId);
  col.formula = formula;
  try {
    buildGraph(next);
    return null;
  } catch (e) {
    if (!(e instanceof CycleError)) throw e;
    const g = { names: /* @__PURE__ */ new Map() };
    for (const t2 of Object.values(next.tables)) for (const c of t2.columns) g.names.set(key(t2.id, c.id), c.name);
    let p = e.path.slice(0, -1);
    const at = p.indexOf(key(tableId, colId));
    if (at > 0) p = [...p.slice(at), ...p.slice(0, at)];
    return [...p, p[0]].map((k) => g.names.get(k) || k);
  }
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
var key, CycleError;
var init_graph = __esm({
  "../../packages/shared/src/formula/graph.js"() {
    init_parser();
    key = (t2, c) => `${t2}.${c}`;
    CycleError = class extends Error {
      constructor(path) {
        super(`Circular reference: ${path.join(" \u2192 ")}`);
        this.path = path;
      }
    };
  }
});

// ../../packages/shared/src/formula/engine.js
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
function createEngine(schema, { today: today4 } = {}) {
  const graph = buildGraph(schema);
  const colIndex = /* @__PURE__ */ new Map();
  for (const t2 of Object.values(schema.tables)) {
    for (const c of t2.columns) colIndex.set(key(t2.id, c.id), { table: t2.id, col: c });
  }
  const todayValue = today4 || new LDate(Math.floor(Date.now() / 864e5));
  let evaluated = 0;
  function recalcRow(tableId, data, changedCols, getLinked = () => []) {
    const changedKeys = [...changedCols].map((c) => c.includes(".") ? c : key(tableId, c));
    const order2 = affected(graph, changedKeys).filter((k) => colIndex.get(k).table === tableId);
    const changes3 = {};
    for (const k of order2) {
      const { col } = colIndex.get(k);
      const v = evalCell(tableId, col, data, getLinked);
      data[col.id] = encodeValue(v);
      changes3[col.id] = data[col.id];
    }
    return changes3;
  }
  function recalcAll(tableId, data, getLinked = () => []) {
    for (const k of graph.order) {
      const entry = colIndex.get(k);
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
        const cc = colIndex.get(key(tableId, id))?.col;
        if (!cc) return new FormulaError(ERR.REF, "A column this formula used has been deleted");
        return readCell(cc, data[id]);
      },
      getLinked: (linkId, targetId) => {
        const lc = colIndex.get(key(tableId, linkId))?.col;
        const other = lc && lc.options && schema.tables[lc.options.linkTable];
        const tc = other && colIndex.get(key(other.id, targetId))?.col;
        if (!tc) return new FormulaError(ERR.REF, "A linked column this formula used has been deleted");
        const ids = Array.isArray(data[linkId]) ? data[linkId] : [];
        return getLinked(other.id, ids, targetId).map((raw) => readCell(tc, raw));
      }
    };
    return evaluate(c.ast, ctx);
  }
  function downstream(tableId, colIds) {
    return affected(graph, colIds.map((c) => key(tableId, c))).map((k) => colIndex.get(k));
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
var astCache;
var init_engine = __esm({
  "../../packages/shared/src/formula/engine.js"() {
    init_parser();
    init_evaluator();
    init_graph();
    init_values();
    astCache = /* @__PURE__ */ new Map();
  }
});

// ../../packages/shared/src/formula/rules.js
var RULE_STYLES, MAX_RULES;
var init_rules = __esm({
  "../../packages/shared/src/formula/rules.js"() {
    init_parser();
    init_evaluator();
    init_engine();
    init_coerce();
    init_values();
    RULE_STYLES = ["bad", "warn", "good", "bold", "muted"];
    MAX_RULES = 10;
  }
});

// ../../packages/shared/src/formula/index.js
var init_formula = __esm({
  "../../packages/shared/src/formula/index.js"() {
    init_tokenizer();
    init_parser();
    init_evaluator();
    init_references();
    init_graph();
    init_engine();
    init_functions();
    init_values();
    init_coerce();
    init_limits();
    init_compare();
    init_rules();
  }
});

// ../api/src/repos/sqlExpr.js
function valueExpr(col, k) {
  const rt = col.type === "formula" ? col.options?.resultType || "text" : col.type;
  switch (rt) {
    case "number":
      return `(CASE WHEN jsonb_typeof(r.data->${k}) = 'number' THEN (r.data->>${k})::numeric END)`;
    case "date":
      return col.type === "formula" ? `(r.data->${k}->>'d')` : `(r.data->>${k})`;
    case "checkbox":
      return `(r.data->${k} = 'true'::jsonb)`;
    default:
      return `(CASE WHEN jsonb_typeof(r.data->${k}) = 'string' THEN r.data->>${k} END)`;
  }
}
function filterSQL(col, f, p) {
  const k = p.add(col.id);
  const v = valueExpr(col, k);
  const t2 = filterType(col);
  if (f.op === "empty") return EMPTY(k);
  if (f.op === "not_empty") return `NOT ${EMPTY(k)}`;
  switch (t2) {
    case "number":
      return `${v} ${CMP[f.op]} ${p.add(Number(f.value))}::numeric`;
    case "date":
      return f.op === "is" ? `${v} = ${p.add(String(f.value))}` : `${v} ${CMP[f.op]} ${p.add(String(f.value))}`;
    case "checkbox":
      return f.value ? `${v}` : `NOT COALESCE(${v}, false)`;
    case "link":
      return `r.data->${k} @> ${p.add(JSON.stringify([Number(f.value)]))}::jsonb`;
    case "select":
      if (f.op === "any_of") return `${v} = ANY(${p.add(f.value.map(String))}::text[])`;
      return f.op === "is" ? `${v} = ${p.add(String(f.value))}` : `${v} IS DISTINCT FROM ${p.add(String(f.value))}`;
    default: {
      const val = String(f.value);
      if (f.op === "is") return `lower(${v}) = lower(${p.add(val)})`;
      if (f.op === "is_not") return `lower(${v}) IS DISTINCT FROM lower(${p.add(val)})`;
      const like = val.replace(/[\\%_]/g, (m) => `\\${m}`);
      if (f.op === "starts") return `${v} ILIKE ${p.add(`${like}%`)}`;
      const e = `${v} ILIKE ${p.add(`%${like}%`)}`;
      return f.op === "contains" ? e : `NOT COALESCE(${e}, false)`;
    }
  }
}
function sortSQL(col, s, p) {
  const k = p.add(col.id);
  const dir = s.dir === "desc" ? "DESC" : "ASC";
  const nulls = s.dir === "desc" ? "NULLS LAST" : "NULLS LAST";
  if (col.type === "select") {
    return `array_position(${p.add(col.options?.choices || [])}::text[], r.data->>${k}) ${dir} ${nulls}`;
  }
  const t2 = filterType(col);
  if (t2 === "text") return `lower(${valueExpr(col, k)}) COLLATE "C" ${dir} ${nulls}`;
  return `${valueExpr(col, k)} ${dir} ${nulls}`;
}
function groupSQL(col, p) {
  const k = p.add(col.id);
  const t2 = filterType(col);
  if (t2 === "select") {
    const key3 = `(r.data->>${k})`;
    return { key: key3, order: [`array_position(${p.add(col.options?.choices || [])}::text[], ${key3}) NULLS LAST`, `${key3} COLLATE "C" NULLS LAST`] };
  }
  if (t2 === "checkbox") {
    const key3 = `COALESCE(${valueExpr(col, k)}, false)`;
    return { key: key3, order: [`${key3} DESC`] };
  }
  if (t2 === "date") {
    const key3 = `substr(${valueExpr(col, k)}, 1, 7)`;
    return { key: key3, order: [`${key3} NULLS LAST`] };
  }
  const key2 = `lower(${valueExpr(col, k)})`;
  return { key: key2, order: [`${key2} COLLATE "C" NULLS LAST`] };
}
var Params, EMPTY, OPERATORS, filterType, CMP, GROUPABLE;
var init_sqlExpr = __esm({
  "../api/src/repos/sqlExpr.js"() {
    Params = class {
      constructor(start = []) {
        this.list = [...start];
      }
      add(v) {
        this.list.push(v);
        return `$${this.list.length}`;
      }
    };
    EMPTY = (k) => `(r.data->${k} IS NULL OR r.data->${k} IN ('null'::jsonb, '""'::jsonb, '[]'::jsonb))`;
    OPERATORS = {
      text: ["contains", "not_contains", "is", "is_not", "starts", "empty", "not_empty"],
      number: ["eq", "ne", "lt", "le", "gt", "ge", "empty", "not_empty"],
      date: ["is", "before", "after", "on_or_before", "on_or_after", "empty", "not_empty"],
      checkbox: ["is"],
      select: ["is", "is_not", "any_of", "empty", "not_empty"],
      link: ["has", "empty", "not_empty"]
    };
    filterType = (col) => col.type === "formula" ? ["number", "date"].includes(col.options?.resultType) ? col.options.resultType : "text" : col.type;
    CMP = { eq: "=", ne: "<>", lt: "<", le: "<=", gt: ">", ge: ">=", before: "<", after: ">", on_or_before: "<=", on_or_after: ">=" };
    GROUPABLE = /* @__PURE__ */ new Set(["text", "select", "checkbox", "date"]);
  }
});

// ../api/src/repos/rowQuery.js
function buildRowWindow(input, colById) {
  const p = new Params();
  const t2 = p.add(input.tableId);
  const cols = p.add(input.colIds);
  const principals = p.add(input.principals || []);
  const strict = p.add(!!input.strict);
  const where = [`r.table_id = ${t2}`, "r.deleted_at IS NULL"];
  for (const f of input.filters || []) where.push(filterSQL(colById.get(f.col), f, p));
  const order2 = input.groupBy ? groupSQL(colById.get(input.groupBy), p).order : [];
  order2.push(...(input.sorts || []).map((s) => sortSQL(colById.get(s.col), s, p)));
  order2.push("r.position", "r.id");
  const limit = p.add(Math.min(Math.max(1, input.limit | 0), 1e3));
  const offset = p.add(Math.max(0, input.offset | 0));
  const whereSQL = where.join(" AND ");
  const text2 = `
WITH cols AS (
  SELECT u.k, u.o
  FROM unnest(${cols}::text[]) WITH ORDINALITY AS u(k, o)
  JOIN columns c ON c.id = u.k AND c.table_id = ${t2} AND c.deleted_at IS NULL
  WHERE NOT EXISTS (
    SELECT 1 FROM column_acl a
    WHERE a.column_id = u.k AND a.access = 'none'
      AND (a.principal = ANY(${principals}::text[]) OR ${strict}::boolean)
  )
),
-- Sort only ids (small tuples, in-memory sort), then fetch the 200 full rows by id.
ids AS (
  SELECT array_agg(s.id) AS ids FROM (
    SELECT r.id FROM rows r
    WHERE ${whereSQL}
    ORDER BY ${order2.join(", ")}
    LIMIT ${limit} OFFSET ${offset}
  ) s
),
page AS (
  SELECT r.id, r.version, u.n, (SELECT jsonb_agg(r.data->cols.k ORDER BY cols.o) FROM cols) AS cells
  FROM ids, unnest(ids.ids) WITH ORDINALITY AS u(id, n)
  JOIN rows r ON r.id = u.id
)
SELECT
  (SELECT coalesce(jsonb_agg(k ORDER BY o), '[]') FROM cols) AS columns,
  ${input.withTotal ? `(SELECT count(*) FROM rows r WHERE ${whereSQL})::int` : "NULL::int"} AS total,
  (SELECT coalesce(jsonb_agg(jsonb_build_array(id, version, cells) ORDER BY n), '[]') FROM page) AS rows`;
  return { text: text2, params: p.list };
}
function buildBatchWrite(tableId, patches, userId, batchId) {
  const text2 = `
WITH input AS (
  SELECT x.id, x.patch FROM jsonb_to_recordset($2::jsonb) AS x(id bigint, patch jsonb)
),
old AS (
  SELECT r.id, r.data FROM rows r JOIN input i ON i.id = r.id
  WHERE r.table_id = $1 AND r.deleted_at IS NULL
  FOR UPDATE OF r
),
upd AS (
  UPDATE rows r SET data = jsonb_strip_nulls(r.data || i.patch), version = r.version + 1,
         updated_at = now(), updated_by = $3
  FROM input i WHERE r.id = i.id AND r.table_id = $1 AND r.deleted_at IS NULL
  RETURNING r.id, r.version, r.data
),
hist AS (
  INSERT INTO cell_history (table_id, row_id, column_id, old, new, user_id, batch_id)
  SELECT $1, o.id, e.key, o.data->e.key, nullif(e.value, 'null'::jsonb), $3, $4
  FROM old o JOIN input i ON i.id = o.id CROSS JOIN LATERAL jsonb_each(i.patch) e
  WHERE (o.data->e.key) IS DISTINCT FROM nullif(e.value, 'null'::jsonb)
  RETURNING 1
)
SELECT (SELECT count(*) FROM hist)::int AS changed,
       coalesce((SELECT jsonb_agg(jsonb_build_array(id, version)) FROM upd), '[]') AS versions`;
  return { text: text2, params: [tableId, JSON.stringify(patches), userId, batchId] };
}
function buildCellHistory(rowId, colId, limit = 50) {
  return {
    text: `SELECT h.id, h.old, h.new, h.at, h.batch_id, u.name AS user_name
           FROM cell_history h LEFT JOIN users u ON u.id = h.user_id
           WHERE h.row_id = $1 AND h.column_id = $2 ORDER BY h.id DESC LIMIT $3`,
    params: [rowId, colId, limit]
  };
}
function buildLocate(input, colById, rowId) {
  const p = new Params();
  const t2 = p.add(input.tableId);
  const where = [`r.table_id = ${t2}`, "r.deleted_at IS NULL"];
  for (const f of input.filters || []) where.push(filterSQL(colById.get(f.col), f, p));
  const order2 = input.groupBy ? groupSQL(colById.get(input.groupBy), p).order : [];
  order2.push(...(input.sorts || []).map((s) => sortSQL(colById.get(s.col), s, p)));
  order2.push("r.position", "r.id");
  const id = p.add(Number(rowId));
  return {
    text: `SELECT n::int AS n FROM (
             SELECT r.id, row_number() OVER (ORDER BY ${order2.join(", ")}) - 1 AS n
             FROM rows r WHERE ${where.join(" AND ")}
           ) x WHERE x.id = ${id}`,
    params: p.list
  };
}
var init_rowQuery = __esm({
  "../api/src/repos/rowQuery.js"() {
    init_sqlExpr();
  }
});

// ../api/src/repos/rowsRepo.js
async function window(input, colById) {
  const { text: text2, params } = buildRowWindow(input, colById);
  const { rows } = await query(text2, params);
  return rows[0];
}
async function lockRows(db, tableId, ids) {
  const { rows } = await db.query(
    `SELECT id, version, data FROM rows
     WHERE table_id = $1 AND id = ANY($2::bigint[]) AND deleted_at IS NULL FOR UPDATE`,
    [tableId, ids]
  );
  return rows;
}
async function rowsData(db, ids) {
  if (!ids.length) return [];
  const { rows } = await db.query(
    "SELECT id, table_id, data FROM rows WHERE id = ANY($1::bigint[]) AND deleted_at IS NULL",
    [ids]
  );
  return rows;
}
async function batchWrite(db, tableId, patches, userId, batchId, noHistoryCols = []) {
  const q = buildBatchWrite(tableId, patches, userId, batchId);
  if (noHistoryCols.length) {
    q.text = q.text.replace(
      "WHERE (o.data->e.key) IS DISTINCT FROM",
      `WHERE NOT (e.key = ANY($5::text[])) AND (o.data->e.key) IS DISTINCT FROM`
    );
    q.params.push(noHistoryCols);
  }
  const { rows } = await db.query(q.text, q.params);
  return rows[0];
}
async function parentsOf(db, linkColId, childIds) {
  const { rows } = await db.query(
    "SELECT DISTINCT from_row AS id FROM links WHERE column_id = $1 AND to_row = ANY($2::bigint[])",
    [linkColId, childIds]
  );
  return rows.map((r) => r.id);
}
async function replaceLinks(db, linkColId, fromRow, toRows) {
  await db.query("DELETE FROM links WHERE column_id = $1 AND from_row = $2", [linkColId, fromRow]);
  if (toRows.length) {
    await db.query(
      `INSERT INTO links (column_id, from_row, to_row)
       SELECT $1, $2, x FROM unnest($3::bigint[]) x ON CONFLICT DO NOTHING`,
      [linkColId, fromRow, toRows]
    );
  }
}
async function insertBounds(db, tableId, anchorId, side) {
  const { rows } = await db.query(
    `WITH a AS (SELECT position AS p FROM rows WHERE id = $2 AND table_id = $1 AND deleted_at IS NULL)
     SELECT (SELECT p FROM a) AS anchor,
            (SELECT max(position) FROM rows WHERE table_id = $1 AND deleted_at IS NULL) AS last,
            (SELECT min(position) FROM rows WHERE table_id = $1 AND deleted_at IS NULL AND position > (SELECT p FROM a)) AS next,
            (SELECT max(position) FROM rows WHERE table_id = $1 AND deleted_at IS NULL AND position < (SELECT p FROM a)) AS prev`,
    [tableId, anchorId ?? 0]
  );
  const r = rows[0];
  if (anchorId && r.anchor === null) return null;
  if (!anchorId) return { lo: r.last ?? 0, hi: null };
  return side === "before" ? { lo: r.prev, hi: r.anchor } : { lo: r.anchor, hi: r.next };
}
async function renumber(db, tableId) {
  await db.query(
    `UPDATE rows r SET position = x.n * 1024 FROM (
       SELECT id, row_number() OVER (ORDER BY position, id) AS n FROM rows WHERE table_id = $1
     ) x WHERE r.id = x.id`,
    [tableId]
  );
}
async function insertRows(db, tableId, datas, positions, userId) {
  const { rows } = await db.query(
    `INSERT INTO rows (table_id, position, data, updated_by)
     SELECT $1, x.p, x.d, $3 FROM jsonb_to_recordset($2::jsonb) AS x(p double precision, d jsonb)
     RETURNING id, version, position, data`,
    [tableId, JSON.stringify(datas.map((d, i) => ({ p: positions[i], d }))), userId]
  );
  return rows;
}
async function softDeleteRows(db, tableId, ids, userId) {
  const { rows } = await db.query(
    `UPDATE rows SET deleted_at = now(), updated_by = $3 WHERE table_id = $1 AND id = ANY($2::bigint[])
     AND deleted_at IS NULL RETURNING id`,
    [tableId, ids, userId]
  );
  return rows.map((r) => r.id);
}
async function restoreRows(db, tableId, ids, userId) {
  await db.query(`UPDATE rows SET deleted_at = NULL, restored_at = now(), updated_by = $3
                  WHERE table_id = $1 AND id = ANY($2::bigint[])`, [tableId, ids, userId ?? null]);
}
async function rowsAfter(db, tableId, afterId, limit) {
  const { rows } = await db.query(
    `SELECT id, version, data FROM rows WHERE table_id = $1 AND id > $2 AND deleted_at IS NULL
     ORDER BY id LIMIT $3 FOR UPDATE`,
    [tableId, afterId, limit]
  );
  return rows;
}
async function setFormulaValues(db, tableId, updates) {
  if (!updates.length) return;
  await db.query(
    `UPDATE rows r SET data = jsonb_strip_nulls(r.data || x.patch)
     FROM jsonb_to_recordset($2::jsonb) AS x(id bigint, patch jsonb)
     WHERE r.id = x.id AND r.table_id = $1`,
    [tableId, JSON.stringify(updates)]
  );
}
async function locate(input, colById, rowId) {
  const { text: text2, params } = buildLocate(input, colById, rowId);
  const { rows } = await query(text2, params);
  return rows[0] ? rows[0].n : null;
}
var init_rowsRepo = __esm({
  "../api/src/repos/rowsRepo.js"() {
    init_pool();
    init_rowQuery();
  }
});

// ../api/src/services/recalcService.js
async function linkedLoader(db, schema, tableId, rows) {
  const linkCols = schema.tables[tableId].columns.filter((c) => c.type === "link");
  const ids = /* @__PURE__ */ new Set();
  for (const r of rows) for (const lc of linkCols) for (const id of r.data[lc.id] || []) ids.add(id);
  const data = new Map((await rowsData(db, [...ids])).map((r) => [r.id, r.data]));
  return (_t, list6, col) => list6.map((id) => data.has(id) ? data.get(id)[col] ?? null : null).filter((_, i) => data.has(list6[i]));
}
async function writeWithRecalc(db, schema, tableId, patches, { userId, batchId, today: today4 }) {
  const engine = createEngine(schema, { today: today4 });
  const ids = [...patches.keys()];
  const current = await lockRows(db, tableId, ids);
  const found = new Map(current.map((r) => [r.id, r]));
  const merged = current.map((r) => {
    const data = { ...r.data };
    for (const [k, v] of Object.entries(patches.get(r.id))) {
      if (v === null) delete data[k];
      else data[k] = v;
    }
    return { id: r.id, data };
  });
  const getLinked = await linkedLoader(db, schema, tableId, merged);
  const out = [];
  const computed = {};
  const changedCols = /* @__PURE__ */ new Set();
  for (const r of merged) {
    const patch = patches.get(r.id);
    Object.keys(patch).forEach((k) => changedCols.add(k));
    const f = engine.recalcRow(tableId, r.data, Object.keys(patch), getLinked);
    computed[r.id] = f;
    out.push({ id: r.id, patch: { ...patch, ...f } });
  }
  const res = out.length ? await batchWrite(db, tableId, out, userId, batchId, formulaIds(schema, tableId)) : { changed: 0, versions: [] };
  for (const lc of schema.tables[tableId].columns.filter((c) => c.type === "link" && changedCols.has(c.id))) {
    for (const r of merged) if (lc.id in patches.get(r.id)) await replaceLinks(db, lc.id, r.id, r.data[lc.id] || []);
  }
  const propagated = await propagate(db, engine, schema, tableId, ids.filter((id) => found.has(id)), [...changedCols], 0);
  return { ...res, computed, missing: ids.filter((id) => !found.has(id)), current: found, propagated };
}
async function propagate(db, engine, schema, tableId, childIds, changedCols, depth) {
  if (!childIds.length || depth >= MAX_DEPTH) return 0;
  const down = engine.downstream(tableId, changedCols).filter((d) => d.table !== tableId);
  const byTable = /* @__PURE__ */ new Map();
  for (const d of down) byTable.set(d.table, true);
  let count = 0;
  for (const parentTable of byTable.keys()) {
    const links = schema.tables[parentTable].columns.filter((c) => c.type === "link" && c.options?.linkTable === tableId);
    const parentIds = /* @__PURE__ */ new Set();
    for (const lc of links) for (const id of await parentsOf(db, lc.id, childIds)) parentIds.add(id);
    if (!parentIds.size) continue;
    const parents = await lockRows(db, parentTable, [...parentIds]);
    const getLinked = await linkedLoader(db, schema, parentTable, parents);
    const updates = [];
    const keys = changedCols.map((c) => `${tableId}.${c}`);
    const outCols = /* @__PURE__ */ new Set();
    for (const p of parents) {
      const f = engine.recalcRow(parentTable, p.data, keys, getLinked);
      Object.keys(f).forEach((k) => outCols.add(k));
      updates.push({ id: p.id, patch: f });
    }
    await setFormulaValues(db, parentTable, updates);
    count += updates.length;
    count += await propagate(db, engine, schema, parentTable, [...parentIds], [...outCols], depth + 1);
  }
  return count;
}
async function recalcColumns(db, schema, tableId, afterId, limit = 2e3, today4) {
  const engine = createEngine(schema, { today: today4 });
  const rows = await rowsAfter(db, tableId, afterId, limit);
  const getLinked = await linkedLoader(db, schema, tableId, rows);
  const fids = formulaIds(schema, tableId);
  const updates = rows.map((r) => {
    const data = { ...r.data };
    engine.recalcAll(tableId, data, getLinked);
    const patch = {};
    for (const id of fids) patch[id] = data[id] ?? null;
    return { id: r.id, patch };
  });
  await setFormulaValues(db, tableId, updates);
  return { done: rows.length, next: rows.length === limit ? rows[rows.length - 1].id : null };
}
var MAX_DEPTH, formulaIds;
var init_recalcService = __esm({
  "../api/src/services/recalcService.js"() {
    init_formula();
    init_rowsRepo();
    MAX_DEPTH = 4;
    formulaIds = (schema, tableId) => schema.tables[tableId].columns.filter((c) => c.type === "formula").map((c) => c.id);
  }
});

// ../api/src/repos/recalcJobsRepo.js
async function enqueue(tableId, reason, db = { query }) {
  const { rows } = await db.query(
    `INSERT INTO recalc_jobs (table_id, reason) VALUES ($1, $2)
     ON CONFLICT (table_id) WHERE finished_at IS NULL
     DO UPDATE SET cursor = 0, rows_done = 0, reason = EXCLUDED.reason, restarted_at = now()
     RETURNING id`,
    [tableId, reason]
  );
  return rows[0].id;
}
async function lockOpen(db, tableId) {
  const open = await db.query("SELECT id FROM recalc_jobs WHERE table_id = $1 AND finished_at IS NULL", [tableId]);
  if (!open.rows.length) return null;
  const { rows } = await db.query(
    "SELECT id, cursor, rows_done FROM recalc_jobs WHERE id = $1 FOR UPDATE SKIP LOCKED",
    [open.rows[0].id]
  );
  return rows[0] || "busy";
}
async function advance(db, id, cursor, n, finished) {
  await db.query(
    `UPDATE recalc_jobs SET cursor = $2, rows_done = rows_done + $3, finished_at = CASE WHEN $4 THEN now() END WHERE id = $1`,
    [id, cursor, n, finished]
  );
}
async function status(tableId) {
  const { rows } = await query(
    `SELECT cursor, rows_done, (SELECT count(*) FROM rows WHERE table_id = $1 AND deleted_at IS NULL)::int AS total
     FROM recalc_jobs WHERE table_id = $1 AND finished_at IS NULL`,
    [tableId]
  );
  return rows[0] ? { active: true, cursor: Number(rows[0].cursor), done: rows[0].rows_done, total: rows[0].total } : { active: false };
}
async function openTables() {
  const { rows } = await query("SELECT table_id FROM recalc_jobs WHERE finished_at IS NULL ORDER BY created_at");
  return rows.map((r) => r.table_id);
}
var init_recalcJobsRepo = __esm({
  "../api/src/repos/recalcJobsRepo.js"() {
    init_pool();
  }
});

// ../api/src/services/recalcJob.js
var recalcJob_exports = {};
__export(recalcJob_exports, {
  drainAll: () => drainAll,
  enqueue: () => enqueue2,
  recalcTable: () => recalcTable,
  status: () => status2,
  step: () => step
});
function dependentTables(schema, tableId) {
  const g = buildGraph(schema);
  const out = /* @__PURE__ */ new Set();
  for (const [node, users] of g.rdeps) {
    if (!node.startsWith(`${tableId}.`)) continue;
    for (const u of users) {
      const t2 = u.split(".")[0];
      if (t2 !== tableId) out.add(t2);
    }
  }
  return [...out];
}
async function step(tableId) {
  const table = await getTable(tableId);
  if (!table) return { active: false };
  const schema = await getWorkspaceSchema(table.workspace_id);
  const out = await tx(async (db) => {
    const job = await lockOpen(db, tableId);
    if (!job) return { active: false };
    if (job === "busy") return { busy: true, active: true };
    const r = await recalcColumns(db, schema, tableId, Number(job.cursor), BATCH, today3());
    const finished = r.next === null;
    await advance(db, job.id, r.next ?? Number(job.cursor), r.done, finished);
    if (finished) for (const t2 of dependentTables(schema, tableId)) await enqueue(t2, `rollup of ${table.name}`, db);
    return { active: !finished, cursor: r.next };
  });
  return out.active ? { ...out, ...await status(tableId) } : out;
}
async function recalcTable(access) {
  requireWrite(access);
  const t0 = Date.now();
  return { ...await step(access.table.id), ms: Date.now() - t0 };
}
async function drainAll(budgetMs = 2e4) {
  const t0 = Date.now();
  let batches = 0;
  for (let pass = 0; pass < 100 && Date.now() - t0 < budgetMs; pass++) {
    const open = await openTables();
    if (!open.length) break;
    for (const t2 of open) {
      if (Date.now() - t0 >= budgetMs) break;
      await step(t2);
      batches++;
    }
  }
  return { batches, open: (await openTables()).length, ms: Date.now() - t0 };
}
var BATCH, today3, enqueue2, status2;
var init_recalcJob = __esm({
  "../api/src/services/recalcJob.js"() {
    init_formula();
    init_tablesRepo();
    init_recalcJobsRepo();
    init_pool();
    init_accessService();
    init_recalcService();
    BATCH = 2e3;
    today3 = () => new LDate(Math.floor(Date.now() / 864e5));
    enqueue2 = (tableId, reason, db) => enqueue(tableId, reason, db);
    status2 = (tableId) => status(tableId);
  }
});

// ../api/src/lib/mailer.js
function defaultTransport() {
  if (process.env.MAIL_TRANSPORT === "resend") {
    return async (msg) => {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: process.env.MAIL_FROM, to: [msg.to], subject: msg.subject, text: msg.text, html: msg.html })
      });
      if (!res.ok) throw new Error(`mail provider answered ${res.status}`);
    };
  }
  return async (msg) => {
    console.log(`[mail] to=${msg.to} subject=${msg.subject}`);
  };
}
async function send(msg) {
  if (!transport) transport = defaultTransport();
  return transport(msg);
}
var transport;
var init_mailer = __esm({
  "../api/src/lib/mailer.js"() {
    transport = null;
  }
});

// ../api/src/services/notifyService.js
var notifyService_exports = {};
__export(notifyService_exports, {
  drain: () => drain
});
async function drain({ appUrl = process.env.WEB_ORIGIN || "http://localhost:5173", limit = 200 } = {}) {
  return tx(async (db) => {
    const { rows } = await db.query(
      `SELECT n.id, n.user_id, n.attempts, u.email, u.name AS recipient, u.email_mentions,
              c.table_id, c.row_id, c.column_id, c.body, c.resolved_at, a.name AS author, t.name AS table_name, col.name AS column_name
       FROM notifications n JOIN users u ON u.id = n.user_id JOIN comments c ON c.id = n.comment_id
       JOIN users a ON a.id = c.user_id JOIN tables t ON t.id = c.table_id JOIN columns col ON col.id = c.column_id
       WHERE n.sent_at IS NULL AND n.dropped_reason IS NULL AND n.attempts < $1
       ORDER BY n.id LIMIT $2 FOR UPDATE OF n SKIP LOCKED`,
      [MAX_ATTEMPTS, limit]
    );
    const byUser = /* @__PURE__ */ new Map();
    const dropped = [];
    for (const n of rows) {
      if (!n.email_mentions) {
        dropped.push([n.id, "opted out"]);
        continue;
      }
      if (n.resolved_at) {
        dropped.push([n.id, "resolved before sending"]);
        continue;
      }
      const access = await forTable({ id: n.user_id }, n.table_id).catch(() => null);
      if (!access || !access.columns.some((c) => c.id === n.column_id)) {
        dropped.push([n.id, "no longer has access"]);
        continue;
      }
      if (!byUser.has(n.user_id)) byUser.set(n.user_id, []);
      byUser.get(n.user_id).push(n);
    }
    for (const [id, reason] of dropped) await db.query("UPDATE notifications SET dropped_reason = $2 WHERE id = $1", [id, reason]);
    let sent = 0;
    let failed = 0;
    for (const list6 of byUser.values()) {
      const first = list6[0];
      const link = (n) => `${appUrl}/t/${n.table_id}?row=${n.row_id}&col=${n.column_id}`;
      const msg = {
        to: first.email,
        subject: list6.length === 1 ? `${first.author} mentioned you in ${first.table_name}` : `${list6.length} mentions in Lattice`,
        text: list6.map((n) => `${n.author} on ${n.table_name} \xB7 ${n.column_name}:
${n.body}
${link(n)}`).join("\n\n") + `

Turn these emails off: ${appUrl}/settings`,
        html: list6.map((n) => `<p><b>${esc(n.author)}</b> on ${esc(n.table_name)} \xB7 ${esc(n.column_name)}</p><blockquote>${esc(n.body).replace(/\n/g, "<br>")}</blockquote><p><a href="${esc(link(n))}">Open the cell</a></p>`).join("<hr>") + `<p style="color:#6B675D">Turn these emails off in <a href="${esc(appUrl)}/settings">settings</a>.</p>`
      };
      try {
        await send(msg);
        await db.query("UPDATE notifications SET sent_at = now() WHERE id = ANY($1::bigint[])", [list6.map((n) => n.id)]);
        sent += list6.length;
      } catch (e) {
        await db.query("UPDATE notifications SET attempts = attempts + 1, last_error = $2 WHERE id = ANY($1::bigint[])", [list6.map((n) => n.id), String(e.message).slice(0, 300)]);
        failed += list6.length;
      }
    }
    return { sent, failed, dropped: dropped.length, emails: [...byUser.keys()].length };
  });
}
var MAX_ATTEMPTS, esc;
var init_notifyService = __esm({
  "../api/src/services/notifyService.js"() {
    init_pool();
    init_mailer();
    init_accessService();
    MAX_ATTEMPTS = 5;
    esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
});

// ../api/src/app.js
import express from "express";

// ../api/src/routes/index.js
import { Router } from "express";

// ../api/src/services/authService.js
init_pool();

// ../api/src/lib/password.js
import { scrypt, randomBytes, timingSafeEqual } from "node:crypto";
var N = 16384;
var run = (pw, salt) => new Promise((res, rej) => {
  scrypt(pw, salt, 32, { N, r: 8, p: 1 }, (e, k) => e ? rej(e) : res(k));
});
async function verifyPassword(pw, stored) {
  const [alg, n, salt, key2] = String(stored).split("$");
  if (alg !== "scrypt" || Number(n) !== N || !salt || !key2) return false;
  const got = await run(pw, Buffer.from(salt, "base64url"));
  const want = Buffer.from(key2, "base64url");
  return want.length === got.length && timingSafeEqual(got, want);
}

// ../api/src/lib/ids.js
import { randomBytes as randomBytes2, createHash } from "node:crypto";
var B36 = "abcdefghijklmnopqrstuvwxyz0123456789";
function newColumnId() {
  const bytes = randomBytes2(10);
  let s = "c_";
  for (const b of bytes) s += B36[b % 36];
  return s;
}
var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
var hashToken = (t2) => createHash("sha256").update(String(t2)).digest("base64url");
function newToken() {
  const token = randomBytes2(32).toString("base64url");
  return { token, hash: hashToken(token) };
}

// ../api/src/services/authService.js
init_errors();
var SESSION_DAYS = 14;
async function login(email, password) {
  if (typeof email !== "string" || typeof password !== "string" || password.length > 200) throw badRequest("bad_login", "Email and password required");
  const { rows } = await query("SELECT id, name, email, password_hash FROM users WHERE email = $1", [email.trim().toLowerCase()]);
  const u = rows[0];
  const ok2 = await verifyPassword(password, u ? u.password_hash : "scrypt$16384$AAAAAAAAAAAAAAAAAAAAAA$AAAA");
  if (!u || !ok2) throw unauthorized();
  const { token, hash } = newToken();
  await query("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + $3::interval)", [hash, u.id, `${SESSION_DAYS} days`]);
  const ws = await query("SELECT w.id, w.name, m.role FROM members m JOIN workspaces w ON w.id = m.workspace_id WHERE m.user_id = $1", [u.id]);
  return { token, user: { id: u.id, name: u.name, email: u.email }, workspaces: ws.rows };
}
async function userForToken(token) {
  if (typeof token !== "string" || token.length < 20 || token.length > 100) return null;
  const { rows } = await query(
    `SELECT u.id, u.name, u.email, u.email_mentions FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [hashToken(token)]
  );
  return rows[0] || null;
}
async function logout(token) {
  await query("DELETE FROM sessions WHERE token_hash = $1", [hashToken(token)]);
}
async function me(user) {
  const ws = await query("SELECT w.id, w.name, m.role FROM members m JOIN workspaces w ON w.id = m.workspace_id WHERE m.user_id = $1", [user.id]);
  return { user, workspaces: ws.rows };
}

// ../api/src/middleware/auth.js
init_accessService();
init_errors();
init_errors();
var h = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
var bearer = (req) => {
  const m = /^Bearer (.+)$/.exec(req.headers.authorization || "");
  return m ? m[1] : null;
};
var requireUser = h(async (req, _res, next) => {
  const user = await userForToken(bearer(req));
  if (!user) throw unauthorized();
  req.user = user;
  req.token = bearer(req);
  next();
});
var withTable = h(async (req, _res, next) => {
  if (!UUID.test(req.params.tableId)) throw notFound("Table not found");
  req.access = await forTable(req.user, req.params.tableId);
  next();
});
var withWorkspace = h(async (req, _res, next) => {
  if (!UUID.test(req.params.wsId)) throw notFound("Workspace not found");
  req.ws = await forWorkspace(req.user, req.params.wsId);
  next();
});

// ../api/src/services/rowsService.js
import { randomUUID } from "node:crypto";

// ../../packages/shared/src/index.js
init_formula();

// ../../packages/shared/src/types/parse.js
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

// ../../packages/shared/src/types/index.js
init_values();
init_coerce();
var COLUMN_TYPES = ["text", "number", "date", "checkbox", "select", "link", "formula"];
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

// ../api/src/services/rowsService.js
init_formula();
init_rowsRepo();
init_tablesRepo();
init_sqlExpr();
init_pool();
init_errors();
init_accessService();
init_recalcService();

// ../api/src/services/rowsInsertService.js
init_formula();
init_rowsRepo();
init_tablesRepo();
init_pool();
init_errors();
init_accessService();
var today = () => new LDate(Math.floor(Date.now() / 864e5));
async function insertRows2(access, { count = 1, after = null, before = null, data = [] }) {
  requireWrite(access);
  const n = Math.min(Math.max(1, count | 0), 5e3);
  const schema = await getWorkspaceSchema(access.table.workspace_id);
  const engine = createEngine(schema, { today: today() });
  const writable = new Map(access.columns.filter((c) => c.access === "write").map((c) => [c.id, c]));
  const rejected = [];
  const datas = Array.from({ length: n }, (_, i) => {
    const d = {};
    for (const [k, v] of Object.entries(data[i] || {})) {
      const col = writable.get(k);
      if (col && validateStored(col, v).ok) {
        if (v !== null) d[k] = v;
      } else rejected.push({ index: i, col: k });
    }
    return engine.recalcAll(access.table.id, d);
  });
  const anchor = before ?? after;
  const side = before !== null && before !== void 0 ? "before" : "after";
  return tx(async (db) => {
    let b = await insertBounds(db, access.table.id, anchor === null ? null : Number(anchor), side);
    if (!b) throw badRequest("anchor_gone", "The row you inserted next to was deleted by someone else");
    const positions = (bounds) => {
      const lo = bounds.lo ?? bounds.hi - n - 1;
      if (bounds.hi === null) return datas.map((_, i) => lo + 1 + i);
      const step2 = (bounds.hi - lo) / (n + 1);
      return step2 > 1e-6 ? datas.map((_, i) => lo + step2 * (i + 1)) : null;
    };
    let pos = positions(b);
    if (!pos) {
      await renumber(db, access.table.id);
      b = await insertBounds(db, access.table.id, Number(anchor), side);
      pos = positions(b);
    }
    const rows = await insertRows(db, access.table.id, datas, pos, access.user.id);
    const visible = new Set(access.columns.map((c) => c.id));
    const strip = (d) => Object.fromEntries(Object.entries(d).filter(([k]) => visible.has(k)));
    return { rows: rows.map((r) => ({ ...r, data: strip(r.data) })), rejected };
  });
}

// ../api/src/services/rowsService.js
var MAX_CELLS_PER_REQUEST = 5e3;
var today2 = () => new LDate(Math.floor(Date.now() / 864e5));
function validateQuery(access, q) {
  const visible = new Map(access.columns.map((c) => [c.id, c]));
  const colIds = q.columns && q.columns.length ? q.columns : access.columns.map((c) => c.id);
  for (const id of colIds) if (!visible.has(id)) throw badRequest("unknown_column", `Unknown column ${String(id).slice(0, 40)}`);
  const filters = (q.filters || []).slice(0, 20).map((f) => {
    const col = visible.get(f.col);
    if (!col) throw badRequest("unknown_column", `Cannot filter by ${String(f.col).slice(0, 40)}`);
    const ops = OPERATORS[filterType(col)] || [];
    if (!ops.includes(f.op)) throw badRequest("bad_operator", `"${f.op}" is not a filter for ${col.name}`);
    if (["eq", "ne", "lt", "le", "gt", "ge"].includes(f.op) && !Number.isFinite(Number(f.value))) {
      throw badRequest("bad_value", `${col.name}: "${f.value}" is not a number`);
    }
    if (f.op === "any_of" && !Array.isArray(f.value)) throw badRequest("bad_value", "any_of needs a list");
    return { col: col.id, op: f.op, value: f.value };
  });
  const sorts = (q.sorts || []).slice(0, 5).map((s) => {
    if (!visible.has(s.col)) throw badRequest("unknown_column", `Cannot sort by ${String(s.col).slice(0, 40)}`);
    return { col: s.col, dir: s.dir === "desc" ? "desc" : "asc" };
  });
  let groupBy = null;
  if (q.groupBy) {
    const g = visible.get(q.groupBy);
    if (!g) throw badRequest("unknown_column", `Cannot group by ${String(q.groupBy).slice(0, 40)}`);
    if (!GROUPABLE.has(filterType(g))) throw badRequest("bad_group", "Group by a text, choice, checkbox or date column");
    groupBy = g.id;
  }
  return { colIds, filters, sorts, colById: visible, groupBy };
}
async function locate2(access, q, rowId) {
  const id = Number(rowId);
  if (!Number.isSafeInteger(id)) throw badRequest("bad_row", "Bad row id");
  const v = validateQuery(access, q);
  const n = await locate({ tableId: access.table.id, filters: v.filters, sorts: v.sorts, groupBy: v.groupBy }, v.colById, id);
  return { row: id, index: n, visible: n !== null };
}
async function readWindow(access, q) {
  const v = validateQuery(access, q);
  const res = await window({
    tableId: access.table.id,
    colIds: v.colIds,
    filters: v.filters,
    sorts: v.sorts,
    groupBy: v.groupBy,
    offset: q.offset,
    limit: q.limit || 200,
    withTotal: !!q.withTotal,
    principals: access.principals,
    strict: access.strict
  }, v.colById);
  return { columns: res.columns, total: res.total, rows: res.rows };
}
async function writeCells(access, ops, { opId } = {}) {
  requireWrite(access);
  if (!Array.isArray(ops) || ops.length === 0) throw badRequest("empty", "Nothing to write");
  if (ops.length > MAX_CELLS_PER_REQUEST) throw badRequest("too_many", `At most ${MAX_CELLS_PER_REQUEST} cells per request`);
  const cols = new Map(access.columns.map((c) => [c.id, c]));
  const patches = /* @__PURE__ */ new Map();
  const rejected = [];
  for (const op of ops) {
    const col = cols.get(op.col);
    if (!col || col.access !== "write") {
      rejected.push({ row: op.row, col: op.col, reason: "not editable" });
      continue;
    }
    const value = op.value === void 0 ? null : op.value;
    const check = validateStored(col, value);
    if (!check.ok) {
      rejected.push({ row: op.row, col: op.col, reason: check.reason });
      continue;
    }
    const id = Number(op.row);
    if (!Number.isSafeInteger(id)) {
      rejected.push({ row: op.row, col: op.col, reason: "bad row" });
      continue;
    }
    if (!patches.has(id)) patches.set(id, {});
    patches.get(id)[col.id] = value;
  }
  if (!patches.size) return { changed: 0, versions: [], computed: {}, rejected, overwrote: [] };
  const schema = await getWorkspaceSchema(access.table.workspace_id);
  const batchId = opId && /^[0-9a-f-]{36}$/i.test(opId) ? opId : randomUUID();
  const res = await tx((db) => writeWithRecalc(db, schema, access.table.id, patches, {
    userId: access.user.id,
    batchId,
    today: today2()
  }));
  const overwrote = [];
  for (const op of ops) {
    if (op.base === void 0) continue;
    const cur = res.current.get(Number(op.row));
    const before = cur ? cur.data[op.col] ?? null : null;
    if (JSON.stringify(before) !== JSON.stringify(op.base)) overwrote.push({ row: op.row, col: op.col, theirs: before });
  }
  const visible = new Set(access.columns.map((c) => c.id));
  const computed = {};
  for (const [rowId, vals] of Object.entries(res.computed)) {
    computed[rowId] = Object.fromEntries(Object.entries(vals).filter(([k]) => visible.has(k)));
  }
  return {
    changed: res.changed,
    versions: res.versions,
    computed,
    rejected,
    overwrote,
    missing: res.missing,
    propagated: res.propagated
  };
}
async function deleteRows(access, ids) {
  requireWrite(access);
  const list6 = (ids || []).map(Number).filter(Number.isSafeInteger).slice(0, 5e3);
  const schema = await getWorkspaceSchema(access.table.workspace_id);
  return tx(async (db) => {
    const deleted = await softDeleteRows(db, access.table.id, list6, access.user.id);
    const engine = createEngine(schema, { today: today2() });
    const allCols = schema.tables[access.table.id].columns.map((c) => c.id);
    const propagated = await propagate(db, engine, schema, access.table.id, deleted, allCols, 0);
    return { deleted, propagated };
  });
}
async function restoreRows2(access, ids) {
  requireWrite(access);
  await tx((db) => restoreRows(db, access.table.id, ids.map(Number), access.user.id));
  return { restored: ids.length };
}

// ../api/src/repos/miscRepo.js
init_pool();
init_rowQuery();
var views = {
  async list(tableId, userId) {
    const { rows } = await query(
      `SELECT id, name, owner_id, config, version FROM views
       WHERE table_id = $1 AND (owner_id IS NULL OR owner_id = $2) ORDER BY owner_id NULLS FIRST, created_at`,
      [tableId, userId]
    );
    return rows;
  },
  async get(id) {
    const { rows } = await query("SELECT id, table_id, name, owner_id, config, version FROM views WHERE id = $1", [id]);
    return rows[0] || null;
  },
  async create(v) {
    const { rows } = await query(
      "INSERT INTO views (table_id, name, owner_id, config) VALUES ($1, $2, $3, $4) RETURNING id, name, owner_id, config, version",
      [v.table_id, v.name, v.owner_id, v.config]
    );
    return rows[0];
  },
  async update(id, version, name, config) {
    const { rows } = await query(
      `UPDATE views SET name = $3, config = $4, version = version + 1 WHERE id = $1 AND version = $2
       RETURNING id, name, owner_id, config, version`,
      [id, version, name, config]
    );
    return rows[0] || null;
  },
  async remove(id) {
    await query("DELETE FROM views WHERE id = $1", [id]);
  }
};
var shares = {
  async create(s) {
    const { rows } = await query(
      `INSERT INTO share_links (token_hash, view_id, table_id, columns, created_by, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, view_id, table_id, columns, created_at, expires_at`,
      [s.token_hash, s.view_id, s.table_id, s.columns, s.created_by, s.expires_at]
    );
    return rows[0];
  },
  // Single lookup by hash; validity is checked in SQL so a revoked link fails immediately.
  async resolve(hash) {
    const { rows } = await query(
      `UPDATE share_links SET last_used_at = now()
       WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > now()
       RETURNING id, view_id, table_id, columns`,
      [hash]
    );
    return rows[0] || null;
  },
  async list(workspaceId) {
    const { rows } = await query(
      `SELECT s.id, s.columns, s.created_at, s.expires_at, s.revoked_at, s.last_used_at,
              t.name AS table_name, v.name AS view_name, u.name AS created_by
       FROM share_links s JOIN tables t ON t.id = s.table_id JOIN views v ON v.id = s.view_id
       JOIN users u ON u.id = s.created_by WHERE t.workspace_id = $1 ORDER BY s.created_at DESC`,
      [workspaceId]
    );
    return rows;
  },
  async get(id) {
    const { rows } = await query("SELECT id, table_id FROM share_links WHERE id = $1", [id]);
    return rows[0] || null;
  },
  async revoke(id) {
    await query("UPDATE share_links SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL", [id]);
  }
};
var history = {
  async cell(rowId, colId) {
    const { text: text2, params } = buildCellHistory(rowId, colId);
    return (await query(text2, params)).rows;
  },
  async entry(id) {
    const { rows } = await query("SELECT id, table_id, row_id, column_id, old, new FROM cell_history WHERE id = $1", [id]);
    return rows[0] || null;
  },
  async watermark() {
    const { rows } = await query("SELECT coalesce(max(id), 0)::bigint AS w FROM cell_history");
    return rows[0].w;
  },
  // First change after the watermark, per cell: its "old" is the value at snapshot time.
  async revertAfter(tableId, watermark, rowIds) {
    const { rows } = await query(
      `SELECT DISTINCT ON (row_id, column_id) row_id, column_id, old FROM cell_history
       WHERE table_id = $1 AND id > $2 AND row_id = ANY($3::bigint[]) ORDER BY row_id, column_id, id`,
      [tableId, watermark, rowIds]
    );
    return rows;
  }
};
var snapshots = {
  async create(s) {
    const { rows } = await query(
      `INSERT INTO snapshots (table_id, name, history_watermark, columns, created_by) VALUES ($1, $2, $3, $4, $5)
       RETURNING id, name, history_watermark, created_at, pg_column_size(columns) AS bytes`,
      [s.table_id, s.name, s.watermark, JSON.stringify(s.columns), s.created_by]
    );
    return rows[0];
  },
  async get(id) {
    const { rows } = await query("SELECT id, table_id, name, history_watermark, columns FROM snapshots WHERE id = $1", [id]);
    return rows[0] || null;
  },
  async list(tableId) {
    const { rows } = await query(
      "SELECT id, name, created_at, pg_column_size(columns) AS bytes FROM snapshots WHERE table_id = $1 ORDER BY created_at DESC",
      [tableId]
    );
    return rows;
  }
};
var audit = {
  async log(e, db = { query }) {
    await db.query(
      `INSERT INTO audit_log (workspace_id, user_id, action, severity, target_type, target_id, detail)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [e.workspace_id, e.user_id, e.action, e.severity || "info", e.target_type, String(e.target_id), e.detail || {}]
    );
  },
  async list(workspaceId, { severity, limit = 100 } = {}) {
    const { rows } = await query(
      `SELECT a.id, a.action, a.severity, a.target_type, a.target_id, a.detail, a.at, u.name AS user_name
       FROM audit_log a LEFT JOIN users u ON u.id = a.user_id
       WHERE a.workspace_id = $1 AND ($2::text IS NULL OR a.severity = $2) ORDER BY a.id DESC LIMIT $3`,
      [workspaceId, severity || null, Math.min(limit, 500)]
    );
    return rows;
  }
};

// ../api/src/services/viewsService.js
init_errors();
init_formula();
function cleanRules(access, rules = []) {
  const schema = { tables: { [access.table.id]: { id: access.table.id, name: access.table.name, columns: access.columns } } };
  const visible = new Set(access.columns.map((c) => c.id));
  return rules.slice(0, MAX_RULES).map((r, i) => {
    if (!visible.has(r.col)) throw badRequest("unknown_column", `Rule ${i + 1}: unknown column`);
    if (!RULE_STYLES.includes(r.style)) throw badRequest("bad_rule", `Rule ${i + 1}: unknown style`);
    let stored;
    try {
      stored = toStorage(String(r.formula || ""), schema, access.table.id);
    } catch (e) {
      throw badRequest("bad_rule", `Rule ${i + 1}: ${e.message}`);
    }
    if (stored.unknown.length) throw badRequest("bad_rule", `Rule ${i + 1}: there is no column called "${stored.unknown[0]}"`);
    let refs;
    try {
      refs = collectRefs(parse(stored.text));
    } catch (e) {
      throw badRequest("bad_rule", `Rule ${i + 1}: ${e.message}`);
    }
    if (refs.links.length) throw badRequest("bad_rule", `Rule ${i + 1}: rules cannot use linked records`);
    if ([...refs.cols].some((id) => !visible.has(id))) throw badRequest("bad_rule", `Rule ${i + 1}: unknown column`);
    return { col: r.col, formula: stored.text, style: r.style, name: String(r.name || "").slice(0, 60) };
  });
}
function cleanConfig(access, config = {}) {
  const v = validateQuery(access, { columns: config.columns, filters: config.filters, sorts: config.sorts, groupBy: config.groupBy || void 0 });
  const hidden = (config.hidden || []).filter((id) => v.colById.has(id));
  const widths = {};
  for (const [k, w2] of Object.entries(config.widths || {})) if (v.colById.has(k)) widths[k] = Math.max(40, Math.min(800, w2 | 0));
  const charts = (config.charts || []).slice(0, 4).filter((c) => v.colById.has(c.groupBy) && (!c.measure || v.colById.has(c.measure))).map((c) => ({ groupBy: c.groupBy, measure: c.measure || null, agg: ["count", "sum", "avg"].includes(c.agg) ? c.agg : "count" }));
  return {
    columns: v.colIds,
    filters: v.filters,
    sorts: v.sorts,
    hidden,
    widths,
    charts,
    groupBy: v.groupBy,
    rules: cleanRules(access, config.rules),
    collapsed: v.groupBy ? (config.collapsed || []).slice(0, 1e3).map((k) => k === null ? null : String(k).slice(0, 200)) : [],
    rowHeight: config.rowHeight === 24 ? 24 : 28
  };
}
function viewForCaller(access, view) {
  const visible = new Set(access.columns.map((c2) => c2.id));
  const c = view.config || {};
  return {
    ...view,
    config: {
      ...c,
      columns: (c.columns || []).filter((id) => visible.has(id)),
      filters: (c.filters || []).filter((f) => visible.has(f.col)),
      sorts: (c.sorts || []).filter((s) => visible.has(s.col)),
      hidden: (c.hidden || []).filter((id) => visible.has(id)),
      charts: (c.charts || []).filter((x) => visible.has(x.groupBy) && (!x.measure || visible.has(x.measure))),
      groupBy: c.groupBy && visible.has(c.groupBy) ? c.groupBy : null,
      // A rule that reads a column you cannot see is dropped for you (its result would leak it).
      rules: (c.rules || []).filter((r) => visible.has(r.col) && [...(r.formula || "").matchAll(/\{#(c_[a-z0-9]+)\}/g)].every((m) => visible.has(m[1])))
    }
  };
}
async function list(access) {
  return (await views.list(access.table.id, access.user.id)).map((v) => viewForCaller(access, v));
}
async function get2(access, id) {
  const v = await views.get(id);
  if (!v || v.table_id !== access.table.id) throw notFound("View not found");
  if (v.owner_id && (access.kind !== "user" || v.owner_id !== access.user.id)) throw notFound("View not found");
  return viewForCaller(access, v);
}
async function create(access, body) {
  const name = String(body.name || "").trim().slice(0, 80);
  if (!name) throw badRequest("bad_name", "A view needs a name");
  const shared = !!body.shared;
  if (shared && access.role === "viewer") throw forbidden("Viewers can only save personal views");
  return views.create({ table_id: access.table.id, name, owner_id: shared ? null : access.user.id, config: cleanConfig(access, body.config) });
}
async function update(access, id, body) {
  const v = await get2(access, id);
  if (!v.owner_id && access.role === "viewer") throw forbidden("Viewers cannot change shared views");
  const out = await views.update(id, body.version, String(body.name || v.name).slice(0, 80), cleanConfig(access, body.config));
  if (!out) throw conflict("view_changed", "Someone changed this view first", { theirs: await views.get(id) });
  return out;
}
async function remove(access, id) {
  const v = await get2(access, id);
  if (!v.owner_id && access.role === "viewer") throw forbidden("Viewers cannot delete shared views");
  await views.remove(id);
  return { deleted: id };
}

// ../api/src/services/exportService.js
init_errors();
var MAX_EXPORT = 5e4;
var safe = (s) => /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
var csvCell = (s) => /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
async function csv(access, q = {}) {
  const cols = new Map(access.columns.map((c) => [c.id, c]));
  const out = [];
  let header = null;
  for (let offset = 0; offset < MAX_EXPORT; offset += 1e3) {
    const page = await readWindow(access, { offset, limit: 1e3, filters: q.filters ? JSON.parse(q.filters) : [] });
    if (!header) {
      header = page.columns;
      out.push(header.map((id) => csvCell(safe(cols.get(id).name))).join(","));
    }
    for (const [, , cells] of page.rows) {
      out.push(cells.map((v, i) => csvCell(safe(clipboardText(cols.get(header[i]), v)))).join(","));
    }
    if (page.rows.length < 1e3) break;
  }
  return `\uFEFF${out.join("\r\n")}\r
`;
}
var filename = (name) => `${name.replace(/[^\w\- ]+/g, "").trim() || "table"}.csv`;
async function search(access, q, limit = 50) {
  const term = String(q || "").trim();
  if (term.length < 2 || term.length > 100) throw badRequest("bad_query", "Search needs 2 to 100 characters");
  const textCols = access.columns.filter((c) => c.type === "text" || c.type === "select").slice(0, 6);
  const hits = /* @__PURE__ */ new Map();
  for (const c of textCols) {
    const page = await readWindow(access, { filters: [{ col: c.id, op: "contains", value: term }], limit: Math.min(limit, 100) });
    for (const r of page.rows) if (!hits.has(r[0])) hits.set(r[0], { row: r[0], col: c.id, columns: page.columns, cells: r[2] });
    if (hits.size >= limit) break;
  }
  return { results: [...hits.values()].slice(0, limit) };
}

// ../api/src/controllers/tablesController.js
init_recalcJob();
init_tablesRepo();

// ../api/src/services/columnsService.js
init_formula();
init_tablesRepo();
init_errors();
init_accessService();
init_recalcJob();
async function prepareFormula(access, colId, text2) {
  const schema = await getWorkspaceSchema(access.table.workspace_id);
  const visible = new Set(access.columns.map((c) => c.id));
  const own = schema.tables[access.table.id];
  const scoped = { tables: { ...schema.tables, [own.id]: { ...own, columns: own.columns.filter((c) => visible.has(c.id) || c.id === colId) } } };
  let stored;
  try {
    stored = toStorage(text2, scoped, access.table.id);
  } catch (e) {
    throw badRequest("formula_syntax", e.message, { pos: e.pos });
  }
  if (stored.unknown.length) throw badRequest("formula_unknown", `There is no column called "${stored.unknown[0]}"`, { names: stored.unknown });
  try {
    collectRefs(parse(stored.text));
  } catch (e) {
    throw badRequest("formula_syntax", e.message, { pos: e.pos });
  }
  if (!own.columns.some((c) => c.id === colId)) own.columns.push({ id: colId, name: "(new column)", type: "formula" });
  const cycle = checkCycle(schema, access.table.id, colId, stored.text);
  if (cycle) throw conflict("formula_cycle", `Circular reference: ${cycle.join(" \u2192 ")}`, { cycle });
  return stored.text;
}
async function addColumn(access, body) {
  requireWrite(access);
  const type = COLUMN_TYPES.includes(body.type) ? body.type : null;
  if (!type) throw badRequest("bad_type", "Unknown column type");
  const name = String(body.name || "").trim().slice(0, 80);
  if (!name) throw badRequest("bad_name", "A column needs a name");
  if (access.columns.length >= 300) throw badRequest("too_many_columns", "A table can have at most 300 columns");
  const id = newColumnId();
  const formula = type === "formula" ? await prepareFormula(access, id, String(body.formula || "")) : null;
  const options = sanitizeOptions(type, body.options);
  const col = await insertColumn({ id, table_id: access.table.id, name, type, options, formula });
  await audit.log({
    workspace_id: access.table.workspace_id,
    user_id: access.user.id,
    action: "column.add",
    severity: "structural",
    target_type: "column",
    target_id: id,
    detail: { name, type, table: access.table.name }
  });
  if (type === "formula") await enqueue2(access.table.id, `formula ${name} added`);
  return { column: col, needsRecalc: type === "formula" };
}
async function updateColumn2(access, colId, body) {
  requireWrite(access);
  const col = access.columns.find((c) => c.id === colId);
  if (!col) throw notFound("Column not found");
  const patch = {};
  if (body.name !== void 0) patch.name = String(body.name).trim().slice(0, 80) || col.name;
  if (body.width !== void 0) patch.width = Math.max(40, Math.min(800, body.width | 0));
  if (body.frozen !== void 0) patch.frozen = !!body.frozen;
  if (body.position !== void 0) patch.position = body.position | 0;
  if (body.options !== void 0) patch.options = sanitizeOptions(col.type, body.options);
  if (body.formula !== void 0 && col.type === "formula") patch.formula = await prepareFormula(access, colId, String(body.formula));
  const updated = await updateColumn(colId, body.version, patch);
  if (!updated) {
    const fresh = (await getColumns(access.table.id)).find((c) => c.id === colId);
    throw conflict("column_changed", "Someone changed this column first. Review their version.", { theirs: fresh });
  }
  if (patch.formula !== void 0 || patch.name !== void 0) {
    await audit.log({
      workspace_id: access.table.workspace_id,
      user_id: access.user.id,
      action: patch.formula !== void 0 ? "formula.edit" : "column.rename",
      severity: "structural",
      target_type: "column",
      target_id: colId,
      detail: { before: col.formula || col.name, after: patch.formula || patch.name }
    });
  }
  if (patch.formula !== void 0) await enqueue2(access.table.id, `formula ${updated.name} changed`);
  return { column: updated, needsRecalc: patch.formula !== void 0 };
}
async function deleteColumn(access, colId) {
  requireWrite(access);
  if (!access.columns.some((c) => c.id === colId)) throw notFound("Column not found");
  await softDeleteColumn(colId);
  await audit.log({
    workspace_id: access.table.workspace_id,
    user_id: access.user.id,
    action: "column.delete",
    severity: "structural",
    target_type: "column",
    target_id: colId,
    detail: {}
  });
  await enqueue2(access.table.id, "column deleted");
  return { deleted: colId, needsRecalc: true };
}
function sanitizeOptions(type, o = {}) {
  const out = {};
  if (type === "number") {
    if (o.precision !== void 0) out.precision = Math.max(0, Math.min(8, o.precision | 0));
    if (o.percent) out.percent = true;
    if (typeof o.currency === "string") out.currency = o.currency.slice(0, 3).toUpperCase();
    if (o.decimal === ",") out.decimal = ",";
  }
  if (type === "select") out.choices = [...new Set((o.choices || []).map((c) => String(c).slice(0, 60)))].slice(0, 200);
  if (type === "date") out.order = o.order === "MDY" ? "MDY" : "DMY";
  if (type === "link" && typeof o.linkTable === "string") out.linkTable = o.linkTable;
  if (type === "formula") {
    if (["number", "text", "date", "checkbox"].includes(o.resultType)) out.resultType = o.resultType;
    if (o.precision !== void 0) out.precision = Math.max(0, Math.min(8, o.precision | 0));
    if (o.percent) out.percent = true;
  }
  return out;
}
async function linkedTables(user, access) {
  const out = {};
  for (const c of access.columns) {
    const target = c.type === "link" && c.options && c.options.linkTable;
    if (!target || out[target]) continue;
    const a = await forTable(user, target).catch(() => null);
    if (a) out[target] = { name: a.table.name, columns: a.columns.map((x) => ({ id: x.id, name: x.name, type: x.type, resultType: x.options?.resultType || null })) };
  }
  return out;
}

// ../api/src/repos/changesRepo.js
init_pool();
async function changesSince(tableId, sinceId, sinceAt, excludeUser, limit) {
  const { rows } = await query(
    `WITH c AS (
       SELECT DISTINCT ON (h.row_id, h.column_id) h.row_id, h.column_id, h.user_id, h.id
       FROM cell_history h
       WHERE h.table_id = $1 AND h.id > $2 AND h.user_id IS DISTINCT FROM $4
       ORDER BY h.row_id, h.column_id, h.id DESC
       LIMIT $5 + 1
     )
     SELECT
       (SELECT coalesce(max(id), $2) FROM cell_history WHERE table_id = $1)::bigint AS cursor,
       now() AS at,
       (SELECT coalesce(max(id), 0) FROM comments WHERE table_id = $1)::bigint AS comments,
       (SELECT coalesce(jsonb_agg(jsonb_build_object('row', c.row_id, 'col', c.column_id, 'by', u.name)), '[]')
          FROM c LEFT JOIN users u ON u.id = c.user_id) AS cells,
       (SELECT count(*) FROM rows r WHERE r.table_id = $1 AND r.created_at > $3 AND r.updated_by IS DISTINCT FROM $4)::int AS added,
       (SELECT count(*) FROM rows r WHERE r.table_id = $1 AND r.deleted_at > $3 AND r.updated_by IS DISTINCT FROM $4)::int AS deleted,
       (SELECT count(*) FROM rows r WHERE r.table_id = $1 AND r.deleted_at IS NULL AND r.restored_at > $3 AND r.updated_by IS DISTINCT FROM $4)::int AS restored,
       (SELECT count(*) || ':' || coalesce(sum(version), 0) FROM columns WHERE table_id = $1 AND deleted_at IS NULL) AS structure`,
    [tableId, sinceId, sinceAt, excludeUser, limit]
  );
  return rows[0];
}
async function rowsValues(tableId, ids, colIds) {
  const { rows } = await query(
    `SELECT r.id, r.version, (SELECT jsonb_object_agg(k, r.data->k) FROM unnest($3::text[]) k WHERE r.data ? k) AS v
     FROM rows r WHERE r.table_id = $1 AND r.id = ANY($2::bigint[]) AND r.deleted_at IS NULL`,
    [tableId, ids, colIds]
  );
  return rows;
}
async function touchPresence(tableId, userId, rowId, colId) {
  const { rows } = await query(
    `WITH me AS (
       INSERT INTO presence (table_id, user_id, row_id, column_id, seen_at) VALUES ($1, $2, $3, $4, now())
       ON CONFLICT (table_id, user_id) DO UPDATE SET row_id = $3, column_id = $4, seen_at = now()
     )
     SELECT p.user_id, u.name, p.row_id, p.column_id FROM presence p JOIN users u ON u.id = p.user_id
     WHERE p.table_id = $1 AND p.user_id <> $2 AND p.seen_at > now() - interval '20 seconds'
     ORDER BY u.name`,
    [tableId, userId, rowId, colId]
  );
  return rows;
}

// ../api/src/services/changesService.js
init_recalcJob();
init_errors();
var MAX_CELLS = 2e3;
var MAX_ROWS = 500;
async function changes(access, body = {}) {
  const { since, at, structure } = body;
  const sinceId = Number(since ?? 0);
  if (!Number.isSafeInteger(sinceId) || sinceId < 0) throw badRequest("bad_cursor", "Bad cursor");
  const sinceAt = at && !Number.isNaN(Date.parse(at)) ? new Date(at) : /* @__PURE__ */ new Date();
  const me2 = access.kind === "user" ? access.user.id : null;
  const r = await changesSince(access.table.id, sinceId, sinceAt, me2, MAX_CELLS);
  const out = { cursor: r.cursor, at: r.at, structure: r.structure, comments: r.comments, presence: [], recalc: await status2(access.table.id) };
  if (me2) {
    const cell = presenceCell(body);
    const visible2 = new Set(access.columns.map((c) => c.id));
    const others = await touchPresence(access.table.id, me2, cell.row, cell.col);
    out.presence = others.map((p) => ({ user: p.user_id, name: p.name, row: p.row_id, col: visible2.has(p.column_id) ? p.column_id : null }));
  }
  if (since === void 0 || since === null) return { ...out, first: true };
  const visible = new Set(access.columns.map((c) => c.id));
  const cells = r.cells.filter((c) => visible.has(c.col));
  const rowIds = [...new Set(cells.map((c) => c.row))];
  const reload = r.cells.length > MAX_CELLS || rowIds.length > MAX_ROWS || r.added > 0 || r.deleted > 0 || r.restored > 0;
  const rows = reload || !rowIds.length ? [] : await rowsValues(access.table.id, rowIds, [...visible]);
  return {
    ...out,
    structureChanged: structure !== void 0 && structure !== r.structure,
    reload,
    added: r.added,
    deleted: r.deleted,
    restored: r.restored,
    cells: reload ? [] : cells,
    rows: rows.map((x) => [x.id, x.version, x.v || {}])
  };
}
function presenceCell(body) {
  const row = Number(body.cell?.row);
  const col = typeof body.cell?.col === "string" && /^c_[a-z0-9]{3,16}$/.test(body.cell.col) ? body.cell.col : null;
  return { row: Number.isSafeInteger(row) && row > 0 ? row : null, col };
}

// ../api/src/services/aggregateService.js
init_pool();
init_sqlExpr();
init_errors();
var GROUPABLE2 = /* @__PURE__ */ new Set(["text", "select", "checkbox", "date"]);
var MAX_BARS = 12;
async function aggregate2(access, { groupBy, measure, agg: agg2 = "count", filters = [] }) {
  const v = validateQuery(access, { columns: [groupBy, ...measure ? [measure] : []].filter(Boolean), filters });
  const g = v.colById.get(groupBy);
  if (!g || !GROUPABLE2.has(filterType(g))) throw badRequest("bad_group", "Group by a text, choice, checkbox or date column");
  if (!["count", "sum", "avg"].includes(agg2)) throw badRequest("bad_agg", "Use count, sum or avg");
  const m = measure ? v.colById.get(measure) : null;
  if (agg2 !== "count" && (!m || filterType(m) !== "number")) throw badRequest("bad_measure", "Sum and average need a number column");
  const p = new Params([access.table.id]);
  const gk = p.add(g.id);
  let key2 = valueExpr(g, gk);
  if (filterType(g) === "date") key2 = `substr(${key2}, 1, 7)`;
  const val = agg2 === "count" ? "count(*)" : `${agg2}(${valueExpr(m, p.add(m.id))})`;
  const where = ["r.table_id = $1", "r.deleted_at IS NULL", ...v.filters.map((f) => filterSQL(v.colById.get(f.col), f, p))];
  const { rows } = await query(
    `SELECT ${key2} AS k, ${val}::float8 AS v, count(*)::int AS n FROM rows r WHERE ${where.join(" AND ")}
     GROUP BY 1 ORDER BY 2 DESC NULLS LAST LIMIT 500`,
    p.list
  );
  return { groupBy: g.id, measure: m?.id || null, agg: agg2, bars: order(g, rows) };
}
function order(col, rows) {
  const t2 = filterType(col);
  let list6 = rows.map((r) => ({ key: r.k === null ? null : String(r.k), value: r.v ?? 0, n: r.n }));
  if (list6.length > MAX_BARS) {
    const top = list6.slice(0, MAX_BARS - 1);
    const rest = list6.slice(MAX_BARS - 1);
    top.push({ key: "Other", other: true, groups: rest.length, value: rest.reduce((s, x) => s + x.value, 0), n: rest.reduce((s, x) => s + x.n, 0) });
    list6 = top;
  }
  if (t2 === "select") {
    const ch = col.options?.choices || [];
    const rank2 = (k) => k === null ? 1e6 : ch.indexOf(k) < 0 ? 1e5 : ch.indexOf(k);
    list6.sort((a, b) => a.other ? 1 : b.other ? -1 : rank2(a.key) - rank2(b.key));
  } else if (t2 === "date") list6.sort((a, b) => a.other ? 1 : b.other ? -1 : String(a.key).localeCompare(String(b.key)));
  return list6;
}

// ../api/src/services/groupsService.js
init_pool();
init_sqlExpr();
init_errors();
var MAX_GROUPS = 1e3;
async function groups(access, { groupBy, filters = [] }) {
  const v = validateQuery(access, { filters, groupBy });
  if (!v.groupBy) throw badRequest("bad_group", "Choose a column to group by");
  const p = new Params([access.table.id]);
  const g = groupSQL(v.colById.get(v.groupBy), p);
  const numeric = access.columns.filter((c) => filterType(c) === "number").slice(0, 40);
  const sums = numeric.map((c) => `sum(${valueExpr(c, p.add(c.id))})::float8`);
  const where = ["r.table_id = $1", "r.deleted_at IS NULL", ...v.filters.map((f) => filterSQL(v.colById.get(f.col), f, p))];
  const { rows } = await query(
    `SELECT ${g.key} AS k, min(${g.key === `(r.data->>$2)` ? g.key : `(r.data->>$2)`}) AS label, count(*)::int AS n
            ${sums.length ? `, ARRAY[${sums.join(", ")}] AS sums` : ""}
     FROM rows r WHERE ${where.join(" AND ")}
     GROUP BY ${g.key} ORDER BY ${g.order.join(", ")} LIMIT ${MAX_GROUPS + 1}`,
    p.list
  );
  if (rows.length > MAX_GROUPS) throw badRequest("too_many_groups", `More than ${MAX_GROUPS} groups \u2014 group by a column with fewer distinct values`);
  return {
    groupBy: v.groupBy,
    sumColumns: numeric.map((c) => c.id),
    groups: rows.map((r) => ({ key: r.k === null ? null : String(r.k), label: r.label ?? null, count: r.n, sums: r.sums || [] }))
  };
}

// ../api/src/controllers/tablesController.js
var columnMeta = (c) => ({
  id: c.id,
  name: c.name,
  type: c.type,
  options: c.options,
  formula: c.formula,
  width: c.width,
  position: c.position,
  frozen: c.frozen,
  access: c.access,
  version: c.version
});
async function listTables2(req, res) {
  res.json({ tables: await listTables(req.ws.workspaceId) });
}
async function meta(req, res) {
  const a = req.access;
  const recalc2 = await status2(a.table.id);
  res.json({
    table: { id: a.table.id, name: a.table.name, primaryColumn: a.table.primary_column_id, workspaceId: a.table.workspace_id },
    access: a.tableAccess,
    role: a.role,
    recalc: recalc2,
    columns: a.columns.map(columnMeta),
    views: await list(a),
    linked: await linkedTables(req.user, a)
  });
}
async function query2(req, res) {
  res.json(await readWindow(req.access, req.body || {}));
}
async function writeCells2(req, res) {
  res.json(await writeCells(req.access, req.body.ops, { opId: req.body.opId }));
}
async function locate3(req, res) {
  res.json(await locate2(req.access, req.body || {}, req.body?.row));
}
async function insertRows3(req, res) {
  res.status(201).json(await insertRows2(req.access, req.body || {}));
}
async function deleteRows2(req, res) {
  res.json(await deleteRows(req.access, req.body.ids));
}
async function restoreRows3(req, res) {
  res.json(await restoreRows2(req.access, req.body.ids || []));
}
async function recalc(req, res) {
  res.json(await recalcTable(req.access));
}
async function search2(req, res) {
  res.json(await search(req.access, req.body.q, req.body.limit));
}
async function exportCsv(req, res) {
  const csv2 = await csv(req.access, req.query);
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${filename(req.access.table.name)}"`);
  res.send(csv2);
}
async function changes2(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.json(await changes(req.access, req.body || {}));
}
async function aggregate3(req, res) {
  res.json(await aggregate2(req.access, req.body || {}));
}
async function groups2(req, res) {
  res.json(await groups(req.access, req.body || {}));
}

// ../api/src/services/typeChangeService.js
init_pool();
init_errors();
init_accessService();
async function typeChangePreview(access, colId, newType, options = {}) {
  requireWrite(access);
  const col = access.columns.find((c) => c.id === colId);
  if (!col || col.type === "formula" || col.type === "link") throw badRequest("bad_column", "This column cannot change type");
  const target = { type: newType, options: sanitizeOptions(newType, options) };
  const { rows } = await query(
    `SELECT id, data->${"$2"} AS v FROM rows WHERE table_id = $1 AND deleted_at IS NULL AND data ? $2`,
    [access.table.id, colId]
  );
  let ok2 = 0;
  const failed = [];
  for (const r of rows) {
    const res = parseInput(target, typeof r.v === "string" ? r.v : String(r.v));
    if (res.ok) ok2++;
    else failed.push({ row: r.id, value: r.v, reason: res.reason });
  }
  return { column: col.name, from: col.type, to: newType, convertible: ok2, failing: failed.length, examples: failed.slice(0, 20) };
}
async function typeChangeApply(access, colId, newType, options, onFail) {
  const preview = await typeChangePreview(access, colId, newType, options);
  if (preview.failing && onFail !== "clear") throw conflict("type_change_failures", `${preview.failing} values would not convert`, preview);
  const target = { type: newType, options: sanitizeOptions(newType, options) };
  return tx(async (db) => {
    const { rows } = await db.query("SELECT id, data->$2 AS v FROM rows WHERE table_id = $1 AND data ? $2 FOR UPDATE", [access.table.id, colId]);
    const updates = rows.map((r) => {
      const res = parseInput(target, typeof r.v === "string" ? r.v : String(r.v));
      return { id: r.id, patch: { [colId]: res.ok ? res.value : null }, old: r.v };
    });
    await db.query(
      `UPDATE rows r SET data = jsonb_strip_nulls(r.data || x.patch) FROM jsonb_to_recordset($2::jsonb) x(id bigint, patch jsonb) WHERE r.id = x.id AND r.table_id = $1`,
      [access.table.id, JSON.stringify(updates.map(({ id, patch }) => ({ id, patch })))]
    );
    await db.query(
      `INSERT INTO cell_history (table_id, row_id, column_id, old, new, user_id)
      SELECT $1, x.id, $3, x.old, x.patch->$3, $4 FROM jsonb_to_recordset($2::jsonb) x(id bigint, patch jsonb, old jsonb)`,
      [access.table.id, JSON.stringify(updates), colId, access.user.id]
    );
    await db.query("UPDATE columns SET type = $2, options = $3, version = version + 1 WHERE id = $1", [colId, newType, target.options]);
    await audit.log({
      workspace_id: access.table.workspace_id,
      user_id: access.user.id,
      action: "column.type_change",
      severity: "structural",
      target_type: "column",
      target_id: colId,
      detail: { from: preview.from, to: newType, converted: preview.convertible, cleared: preview.failing }
    }, db);
    return { converted: preview.convertible, cleared: preview.failing };
  });
}

// ../api/src/services/historyService.js
init_errors();
init_accessService();
var visibleCol = (access, colId) => {
  const c = access.columns.find((x) => x.id === colId);
  if (!c) throw notFound("Column not found");
  return c;
};
async function cellHistory(access, rowId, colId) {
  if (access.kind !== "user") throw notFound("Not found");
  visibleCol(access, colId);
  return history.cell(Number(rowId), colId);
}
async function restore(access, historyId) {
  requireWrite(access);
  const h2 = await history.entry(Number(historyId));
  if (!h2 || h2.table_id !== access.table.id) throw notFound("History entry not found");
  visibleCol(access, h2.column_id);
  return writeCells(access, [{ row: h2.row_id, col: h2.column_id, value: h2.old }]);
}
async function createSnapshot(access, name) {
  requireWrite(access);
  const watermark = await history.watermark();
  const snap = await snapshots.create({
    table_id: access.table.id,
    name: String(name || "Snapshot").slice(0, 80),
    watermark,
    columns: access.columns.map(({ id, name: n, type, options, formula }) => ({ id, name: n, type, options, formula })),
    created_by: access.user.id
  });
  await audit.log({
    workspace_id: access.table.workspace_id,
    user_id: access.user.id,
    action: "snapshot.create",
    severity: "info",
    target_type: "snapshot",
    target_id: snap.id,
    detail: { name: snap.name }
  });
  return snap;
}
var listSnapshots = (access) => snapshots.list(access.table.id);
async function readSnapshot(access, snapId, q) {
  const snap = await snapshots.get(snapId);
  if (!snap || snap.table_id !== access.table.id) throw notFound("Snapshot not found");
  const page = await readWindow(access, { ...q, filters: [], sorts: [] });
  const ids = page.rows.map((r) => r[0]);
  const reverts = await history.revertAfter(access.table.id, snap.history_watermark, ids);
  const at = new Map(page.columns.map((c, i) => [c, i]));
  const byRow = new Map(page.rows.map((r) => [r[0], r]));
  for (const rv of reverts) {
    const row = byRow.get(rv.row_id);
    if (row && at.has(rv.column_id)) row[2][at.get(rv.column_id)] = rv.old;
  }
  return { snapshot: { id: snap.id, name: snap.name }, ...page };
}

// ../api/src/services/sharesService.js
init_accessRepo();
init_errors();
init_accessService();
var MAX_DAYS = 90;
async function create2(access, { viewId, days = 30 }) {
  requireRole(access, "owner", "editor");
  const view = await views.get(viewId);
  if (!view || view.table_id !== access.table.id || view.owner_id) throw notFound("Shared view not found");
  const rules = await columnRules(access.table.id);
  const restricted = new Set(rules.filter((r) => r.access === "none").map((r) => r.column_id));
  const mine = viewForCaller(access, view).config;
  const hidden = new Set(mine.hidden || []);
  const wanted = mine.columns.filter((id) => !hidden.has(id));
  const columns = wanted.filter((id) => !restricted.has(id));
  const excluded = wanted.filter((id) => restricted.has(id));
  if (!columns.length) throw badRequest("nothing_to_share", "This view has no columns that can be shared publicly");
  const d = Math.max(1, Math.min(MAX_DAYS, days | 0));
  const { token, hash } = newToken();
  const link = await shares.create({
    token_hash: hash,
    view_id: view.id,
    table_id: access.table.id,
    columns,
    created_by: access.user.id,
    expires_at: new Date(Date.now() + d * 864e5)
  });
  await audit.log({
    workspace_id: access.table.workspace_id,
    user_id: access.user.id,
    action: "share.create",
    severity: "security",
    target_type: "share",
    target_id: link.id,
    detail: { view: view.name, columns: columns.length, excluded, days: d }
  });
  return { ...link, token, excluded };
}
async function resolve(token) {
  if (typeof token !== "string" || token.length < 20 || token.length > 100) throw notFound("Link not found");
  const link = await shares.resolve(hashToken(token));
  if (!link) throw notFound("Link not found or expired");
  return forShare(link);
}
async function readShared(shareAccess, { offset = 0, limit = 200, withTotal = false } = {}) {
  const view = await views.get(shareAccess.share.view_id);
  if (!view) throw notFound("Link not found");
  const cfg = viewForCaller(shareAccess, view).config;
  const meta2 = shareAccess.columns.map(({ id, name, type, options, width }) => ({ id, name, type, options, width }));
  const rows = await readWindow(shareAccess, { columns: meta2.map((c) => c.id), filters: cfg.filters, sorts: cfg.sorts, offset, limit, withTotal });
  return { table: shareAccess.table.name, view: view.name, columnsMeta: meta2, ...rows };
}
async function revoke(wsAccess, id) {
  requireRole(wsAccess, "owner", "editor");
  const link = await shares.get(id);
  if (!link) throw notFound("Link not found");
  await shares.revoke(id);
  await audit.log({
    workspace_id: wsAccess.workspaceId,
    user_id: wsAccess.user.id,
    action: "share.revoke",
    severity: "security",
    target_type: "share",
    target_id: id,
    detail: {}
  });
  return { revoked: id };
}
var list2 = (wsAccess) => shares.list(wsAccess.workspaceId);

// ../api/src/services/adminService.js
init_accessRepo();
init_tablesRepo();
init_pool();
init_errors();
init_accessService();

// ../api/src/services/exposureService.js
init_formula();
init_accessRepo();
init_tablesRepo();
init_accessService();
var ROLE = { owner: "write", editor: "write", viewer: "read" };
async function exposures(workspaceId) {
  const schema = await getWorkspaceSchema(workspaceId);
  const graph = buildGraph(schema);
  const members = await workspaceMembers(workspaceId);
  const names = /* @__PURE__ */ new Map();
  for (const t2 of Object.values(schema.tables)) for (const c of t2.columns) names.set(key(t2.id, c.id), { table: t2.name, tableId: t2.id, id: c.id, name: c.name });
  const accessOf = /* @__PURE__ */ new Map();
  for (const t2 of Object.values(schema.tables)) {
    const rules = await columnRules(t2.id);
    for (const m of members) {
      const p = principalsFor(m.id, m.role, m.groups);
      let ta = ROLE[m.role];
      for (const a of p.length ? await tableRules(t2.id, p) : []) if (a === "none" || a === "read" && ta === "write") ta = a;
      for (const c of columnAccess(t2.columns, rules, p, ta)) accessOf.set(`${m.id}|${t2.id}.${c.id}`, c.access);
    }
  }
  const out = [];
  for (const [k, src] of names) {
    const hiddenFrom = members.filter((m) => accessOf.get(`${m.id}|${k}`) === "none");
    if (!hiddenFrom.length) continue;
    for (const d of affected(graph, [k])) {
      const derived = names.get(d);
      const sees = hiddenFrom.filter((m) => accessOf.get(`${m.id}|${d}`) !== "none");
      if (sees.length) out.push({ source: src, derived, people: sees.map((m) => ({ id: m.id, name: m.name })) });
    }
  }
  return out;
}

// ../api/src/services/adminService.js
var ROLE_ACCESS2 = { owner: "write", editor: "write", viewer: "read" };
var RANK2 = { none: 0, read: 1, write: 2 };
async function tableInWorkspace(ws, tableId) {
  const t2 = await getTable(tableId);
  if (!t2 || t2.workspace_id !== ws.workspaceId) throw notFound("Table not found");
  return t2;
}
async function matrix(ws, tableId) {
  requireRole(ws, "owner");
  const table = await tableInWorkspace(ws, tableId);
  const [members, groups3, columns, colRules] = await Promise.all([
    workspaceMembers(ws.workspaceId),
    workspaceGroups(ws.workspaceId),
    getColumns(tableId),
    columnRules(tableId)
  ]);
  const out = [];
  for (const m of members) {
    const principals = principalsFor(m.id, m.role, m.groups);
    let tableAccess = ROLE_ACCESS2[m.role];
    for (const a of principals.length ? await tableRules(tableId, principals) : []) {
      if (RANK2[a] < RANK2[tableAccess]) tableAccess = a;
    }
    const cols = columnAccess(columns, colRules, principals, tableAccess);
    out.push({
      user: { id: m.id, name: m.name, role: m.role, groups: m.groups },
      table: tableAccess,
      columns: Object.fromEntries(cols.map((c) => [c.id, c.access]))
    });
  }
  return {
    table: { id: table.id, name: table.name },
    groups: groups3,
    columns: columns.map(({ id, name, type }) => ({ id, name, type })),
    rules: colRules,
    members: out
  };
}
async function whoCanSee(ws, tableId, colId) {
  const m = await matrix(ws, tableId);
  const col = m.columns.find((c) => c.id === colId);
  if (!col) throw notFound("Column not found");
  const rules = m.rules.filter((r) => r.column_id === colId);
  const derived = (await exposures(ws.workspaceId)).filter((x) => x.source.id === colId);
  return {
    column: col,
    rules,
    derived,
    // visible formulas computed from this column, and who sees them despite the rule
    canSee: m.members.filter((x) => x.columns[colId] !== "none").map((x) => ({ ...x.user, access: x.columns[colId] })),
    cannot: m.members.filter((x) => x.columns[colId] === "none").map((x) => x.user)
  };
}
async function setColumnRule2(ws, colId, principal, access) {
  requireRole(ws, "owner");
  if (!/^(role:(editor|viewer)|group:[0-9a-f-]{36}|user:[0-9a-f-]{36})$/.test(principal)) throw badRequest("bad_principal", "Unknown principal");
  if (!["none", "read", "inherit"].includes(access)) throw badRequest("bad_access", "access must be none, read or inherit");
  const { rows } = await query("SELECT c.id FROM columns c JOIN tables t ON t.id = c.table_id WHERE c.id = $1 AND t.workspace_id = $2", [colId, ws.workspaceId]);
  if (!rows.length) throw notFound("Column not found");
  await setColumnRule(colId, principal, access);
  await audit.log({
    workspace_id: ws.workspaceId,
    user_id: ws.user.id,
    action: "permission.column",
    severity: "security",
    target_type: "column",
    target_id: colId,
    detail: { principal, access }
  });
  return { ok: true };
}
async function usage(ws) {
  requireRole(ws, "owner");
  const tables = await listTables(ws.workspaceId);
  const { rows } = await query(`SELECT pg_database_size(current_database()) AS db,
      pg_total_relation_size('rows') AS rows_bytes, pg_total_relation_size('cell_history') AS history_bytes,
      (SELECT count(*) FROM cell_history)::int AS history_rows,
      (SELECT count(*) FROM cell_history WHERE at < now() - interval '90 days')::int AS history_past_retention`);
  const limit = 512 * 1024 * 1024;
  return {
    tables,
    ...rows[0],
    limit_bytes: limit,
    used_pct: Math.round(Number(rows[0].db) / limit * 1e3) / 10,
    retention: { full_days: 90, then: "last change per cell per day, 1 year" }
  };
}
var auditLog = (ws, q) => {
  requireRole(ws, "owner");
  return audit.list(ws.workspaceId, q);
};
async function listExposures(ws) {
  requireRole(ws, "owner");
  return exposures(ws.workspaceId);
}

// ../api/src/repos/commentsRepo.js
init_pool();
async function forCell(rowId, colId) {
  const { rows } = await query(
    `SELECT c.id, c.body, c.created_at, c.resolved_at, u.name AS author, c.user_id
     FROM comments c JOIN users u ON u.id = c.user_id
     WHERE c.row_id = $1 AND c.column_id = $2 ORDER BY c.id`,
    [rowId, colId]
  );
  return rows;
}
async function create3(c) {
  const { rows } = await query(
    `INSERT INTO comments (table_id, row_id, column_id, user_id, body, mentions)
     SELECT $1, r.id, $3, $4, $5, $6 FROM rows r WHERE r.id = $2 AND r.table_id = $1 AND r.deleted_at IS NULL
     RETURNING id, body, created_at, mentions`,
    [c.table_id, c.row_id, c.column_id, c.user_id, c.body, c.mentions]
  );
  return rows[0] || null;
}
async function get3(id) {
  const { rows } = await query("SELECT id, table_id, row_id, column_id, user_id FROM comments WHERE id = $1", [id]);
  return rows[0] || null;
}
async function resolve2(id) {
  await query("UPDATE comments SET resolved_at = now() WHERE id = $1 AND resolved_at IS NULL", [id]);
}
async function index(tableId, colIds) {
  const { rows } = await query(
    `SELECT row_id AS row, column_id AS col, count(*)::int AS n FROM comments
     WHERE table_id = $1 AND resolved_at IS NULL AND column_id = ANY($2::text[])
     GROUP BY row_id, column_id LIMIT 5000`,
    [tableId, colIds]
  );
  return rows;
}
async function mentionsOf(userId) {
  const { rows } = await query(
    `SELECT c.id, c.table_id, c.row_id, c.column_id, c.body, c.created_at, u.name AS author, t.name AS table_name
     FROM comments c JOIN users u ON u.id = c.user_id JOIN tables t ON t.id = c.table_id
     WHERE $1 = ANY(c.mentions) AND c.resolved_at IS NULL ORDER BY c.id DESC LIMIT 50`,
    [userId]
  );
  return rows;
}
async function queueMentions(commentId, userIds) {
  if (!userIds.length) return;
  await query(
    `INSERT INTO notifications (user_id, comment_id) SELECT x, $1 FROM unnest($2::uuid[]) x ON CONFLICT DO NOTHING`,
    [commentId, userIds]
  );
}
async function setEmailMentions(userId, on) {
  await query("UPDATE users SET email_mentions = $2 WHERE id = $1", [userId, !!on]);
}

// ../api/src/services/commentsService.js
init_accessRepo();
init_accessService();
init_errors();
var visibleCol2 = (access, colId) => {
  if (access.kind !== "user" || !access.columns.some((c) => c.id === colId)) throw notFound("Column not found");
};
async function list3(access, rowId, colId) {
  visibleCol2(access, colId);
  return forCell(Number(rowId), colId);
}
function parseMentions(body, members) {
  const out = /* @__PURE__ */ new Set();
  const lower = body.toLowerCase();
  for (const m of members) {
    const full = m.name.toLowerCase();
    const first = full.split(/[\s(]/)[0];
    if (lower.includes(`@${full}`) || new RegExp(`@${first.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\d])`, "u").test(lower)) out.add(m.id);
  }
  return [...out];
}
async function create4(access, { row, col, body }) {
  visibleCol2(access, col);
  const text2 = String(body || "").trim();
  if (!text2 || text2.length > 2e3) throw badRequest("bad_comment", "A comment needs 1 to 2,000 characters");
  const members = await workspaceMembers(access.table.workspace_id);
  const mentions = [];
  for (const id of parseMentions(text2, members)) {
    const other = await forTable({ id }, access.table.id).catch(() => null);
    if (other && other.columns.some((c2) => c2.id === col)) mentions.push(id);
  }
  const c = await create3({ table_id: access.table.id, row_id: Number(row), column_id: col, user_id: access.user.id, body: text2, mentions });
  if (!c) throw notFound("Row not found");
  await queueMentions(c.id, mentions.filter((id) => id !== access.user.id));
  return c;
}
async function resolve3(access, id) {
  const c = await get3(Number(id));
  if (!c || c.table_id !== access.table.id) throw notFound("Comment not found");
  visibleCol2(access, c.column_id);
  if (access.role === "viewer" && c.user_id !== access.user.id) throw forbidden("Only the author or an editor can resolve this");
  await resolve2(c.id);
  return { resolved: c.id };
}
async function index2(access) {
  if (access.kind !== "user") return [];
  return index(access.table.id, access.columns.map((c) => c.id));
}
async function myMentions(user) {
  const all = await mentionsOf(user.id);
  const out = [];
  const cache = /* @__PURE__ */ new Map();
  for (const m of all) {
    if (!cache.has(m.table_id)) cache.set(m.table_id, await forTable(user, m.table_id).catch(() => null));
    const a = cache.get(m.table_id);
    if (a && a.columns.some((c) => c.id === m.column_id)) out.push(m);
  }
  return out;
}
async function updateSettings(user, { emailMentions }) {
  if (typeof emailMentions !== "boolean") throw badRequest("bad_setting", "emailMentions must be true or false");
  await setEmailMentions(user.id, emailMentions);
  return { emailMentions };
}

// ../api/src/services/formsService.js
import { createHash as createHash2 } from "node:crypto";
init_formula();

// ../api/src/repos/formsRepo.js
init_pool();
var PUBLIC = "id, table_id, title, intro, columns, required, expires_at";
async function create5(f) {
  const { rows } = await query(
    `INSERT INTO forms (token_hash, table_id, title, intro, columns, required, created_by, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING ${PUBLIC}, created_at`,
    [f.token_hash, f.table_id, f.title, f.intro, f.columns, f.required, f.created_by, f.expires_at]
  );
  return rows[0];
}
async function resolve4(hash) {
  const { rows } = await query(
    `SELECT ${PUBLIC} FROM forms WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > now()`,
    [hash]
  );
  return rows[0] || null;
}
async function recentSubmits(formId, ipHash) {
  const { rows } = await query(
    `SELECT count(*)::int AS form, count(*) FILTER (WHERE ip_hash = $2)::int AS ip
     FROM form_submits WHERE form_id = $1 AND at > now() - interval '1 hour'`,
    [formId, ipHash]
  );
  return rows[0];
}
async function recordSubmit(db, formId, ipHash) {
  await db.query("INSERT INTO form_submits (form_id, ip_hash) VALUES ($1, $2)", [formId, ipHash]);
  await db.query("UPDATE forms SET submissions = submissions + 1, last_submit_at = now() WHERE id = $1", [formId]);
  await db.query("DELETE FROM form_submits WHERE at < now() - interval '1 day'");
}
async function list4(workspaceId) {
  const { rows } = await query(
    `SELECT f.id, f.title, f.columns, f.submissions, f.last_submit_at, f.created_at, f.expires_at, f.revoked_at,
            t.name AS table_name, u.name AS created_by
     FROM forms f JOIN tables t ON t.id = f.table_id JOIN users u ON u.id = f.created_by
     WHERE t.workspace_id = $1 ORDER BY f.created_at DESC`,
    [workspaceId]
  );
  return rows;
}
async function revoke2(id, workspaceId) {
  const { rowCount } = await query(
    `UPDATE forms f SET revoked_at = now() FROM tables t
     WHERE f.id = $1 AND t.id = f.table_id AND t.workspace_id = $2 AND f.revoked_at IS NULL`,
    [id, workspaceId]
  );
  return rowCount > 0;
}

// ../api/src/services/formsService.js
init_rowsRepo();
init_tablesRepo();
init_accessRepo();
init_pool();
init_errors();
init_accessService();
var FORM_TYPES = /* @__PURE__ */ new Set(["text", "number", "date", "checkbox", "select"]);
var LIMITS2 = { perFormPerHour: 120, perClientPerHour: 10, maxFields: 40 };
async function create6(access, { title, intro = "", columns = [], required = [], days = 30 }) {
  requireRole(access, "owner", "editor");
  const rules = await columnRules(access.table.id);
  const restricted = new Set(rules.filter((r) => r.access === "none").map((r) => r.column_id));
  const byId = new Map(access.columns.map((c) => [c.id, c]));
  const cols = [...new Set(columns)].slice(0, LIMITS2.maxFields);
  for (const id of cols) {
    const c = byId.get(id);
    if (!c || c.access !== "write" || !FORM_TYPES.has(c.type)) throw badRequest("bad_field", `${c?.name || "That column"} cannot be a form field`);
    if (restricted.has(id)) throw badRequest("bad_field", `${c.name} is restricted for some people, so it cannot be on a public form`);
  }
  if (!cols.length) throw badRequest("bad_field", "A form needs at least one field");
  const t2 = String(title || "").trim().slice(0, 120);
  if (!t2) throw badRequest("bad_title", "A form needs a title");
  const { token, hash } = newToken();
  const form = await create5({
    token_hash: hash,
    table_id: access.table.id,
    title: t2,
    intro: String(intro).slice(0, 2e3),
    columns: cols,
    required: required.filter((id) => cols.includes(id)),
    created_by: access.user.id,
    expires_at: new Date(Date.now() + Math.max(1, Math.min(180, days | 0)) * 864e5)
  });
  await audit.log({
    workspace_id: access.table.workspace_id,
    user_id: access.user.id,
    action: "form.create",
    severity: "security",
    target_type: "form",
    target_id: form.id,
    detail: { title: t2, fields: cols.length }
  });
  return { ...form, token };
}
async function resolve5(token) {
  if (typeof token !== "string" || token.length < 20 || token.length > 100) throw notFound("Form not found");
  const form = await resolve4(hashToken(token));
  if (!form) throw notFound("This form is closed");
  const columns = await getColumns(form.table_id);
  const rules = await columnRules(form.table_id);
  const restricted = new Set(rules.filter((r) => r.access === "none").map((r) => r.column_id));
  const byId = new Map(columns.map((c) => [c.id, c]));
  const fields = form.columns.map((id) => byId.get(id)).filter((c) => c && FORM_TYPES.has(c.type) && !restricted.has(c.id));
  return { form, fields };
}
async function describe2(token) {
  const { form, fields } = await resolve5(token);
  return {
    title: form.title,
    intro: form.intro,
    fields: fields.map((c) => ({
      id: c.id,
      name: c.name,
      type: c.type,
      required: form.required.includes(c.id),
      choices: c.type === "select" ? c.options?.choices || [] : void 0,
      order: c.options?.order
    }))
  };
}
async function submit(token, body, clientIp) {
  const { form, fields } = await resolve5(token);
  if (body?.website) return { ok: true };
  const ipHash = createHash2("sha256").update(`${form.id}|${clientIp || ""}`).digest("base64url");
  const recent = await recentSubmits(form.id, ipHash);
  if (recent.form >= LIMITS2.perFormPerHour || recent.ip >= LIMITS2.perClientPerHour) {
    throw new HttpError(429, "too_many", "Too many submissions - please try again later");
  }
  const values = body?.values && typeof body.values === "object" ? body.values : {};
  const data = {};
  const errors = {};
  for (const c of fields) {
    const raw = values[c.id];
    const text2 = raw === void 0 || raw === null ? "" : typeof raw === "boolean" ? String(raw) : String(raw).slice(0, 10001);
    if (!text2.trim()) {
      if (form.required.includes(c.id)) errors[c.id] = "Required";
      continue;
    }
    const r = parseInput(c, text2);
    if (!r.ok) errors[c.id] = r.reason;
    else if (r.value !== null) data[c.id] = r.value;
  }
  if (Object.keys(errors).length) throw badRequest("invalid", "Some answers need fixing", { errors });
  if (!Object.keys(data).length) throw badRequest("empty", "The form is empty");
  const table = await getTable(form.table_id);
  const schema = await getWorkspaceSchema(table.workspace_id);
  createEngine(schema, { today: new LDate(Math.floor(Date.now() / 864e5)) }).recalcAll(form.table_id, data);
  await tx(async (db) => {
    const b = await insertBounds(db, form.table_id, null, "after");
    await insertRows(db, form.table_id, [data], [b.lo + 1], null);
    await recordSubmit(db, form.id, ipHash);
  });
  return { ok: true };
}
var list5 = (ws) => {
  requireRole(ws, "owner", "editor");
  return list4(ws.workspaceId);
};
async function revoke3(ws, id) {
  requireRole(ws, "owner", "editor");
  if (!await revoke2(id, ws.workspaceId)) throw notFound("Form not found");
  await audit.log({ workspace_id: ws.workspaceId, user_id: ws.user.id, action: "form.revoke", severity: "security", target_type: "form", target_id: id, detail: {} });
  return { revoked: id };
}

// ../api/src/controllers/otherControllers.js
var columnsCtl = {
  add: async (req, res) => res.status(201).json(await addColumn(req.access, req.body)),
  update: async (req, res) => res.json(await updateColumn2(req.access, req.params.colId, req.body)),
  remove: async (req, res) => res.json(await deleteColumn(req.access, req.params.colId)),
  preview: async (req, res) => res.json(await typeChangePreview(req.access, req.params.colId, req.body.type, req.body.options)),
  apply: async (req, res) => res.json(await typeChangeApply(req.access, req.params.colId, req.body.type, req.body.options, req.body.onFail))
};
var viewsCtl = {
  list: async (req, res) => res.json({ views: await list(req.access) }),
  create: async (req, res) => res.status(201).json(await create(req.access, req.body)),
  update: async (req, res) => res.json(await update(req.access, req.params.viewId, req.body)),
  remove: async (req, res) => res.json(await remove(req.access, req.params.viewId))
};
var historyCtl = {
  cell: async (req, res) => res.json({ history: await cellHistory(req.access, req.params.rowId, req.params.colId) }),
  restore: async (req, res) => res.json(await restore(req.access, req.params.historyId)),
  snapshot: async (req, res) => res.status(201).json(await createSnapshot(req.access, req.body.name)),
  snapshots: async (req, res) => res.json({ snapshots: await listSnapshots(req.access) }),
  readSnapshot: async (req, res) => res.json(await readSnapshot(req.access, req.params.snapId, req.body || {}))
};
var sharesCtl = {
  create: async (req, res) => res.status(201).json(await create2(req.access, req.body)),
  read: async (req, res) => {
    const access = await resolve(req.params.token);
    res.setHeader("Cache-Control", "no-store");
    res.json(await readShared(access, { ...req.body, withTotal: true }));
  },
  changes: async (req, res) => {
    const access = await resolve(req.params.token);
    res.setHeader("Cache-Control", "no-store");
    res.json(await changes(access, req.body || {}));
  }
};
var adminCtl = {
  matrix: async (req, res) => res.json(await matrix(req.ws, req.params.tableId)),
  who: async (req, res) => res.json(await whoCanSee(req.ws, req.params.tableId, req.params.colId)),
  setRule: async (req, res) => res.json(await setColumnRule2(req.ws, req.params.colId, req.body.principal, req.body.access)),
  usage: async (req, res) => res.json(await usage(req.ws)),
  exposures: async (req, res) => res.json({ exposures: await listExposures(req.ws) }),
  audit: async (req, res) => res.json({ events: await auditLog(req.ws, { severity: req.query.severity, limit: Number(req.query.limit) || 100 }) }),
  shares: async (req, res) => res.json({ links: await list2(req.ws) }),
  revoke: async (req, res) => res.json(await revoke(req.ws, req.params.shareId))
};
var authCtl = {
  login: async (req, res) => res.json(await login(req.body.email, req.body.password)),
  logout: async (req, res) => {
    await logout(req.token);
    res.status(204).end();
  },
  me: async (req, res) => res.json(await me(req.user))
};
var commentsCtl = {
  index: async (req, res) => res.json({ cells: await index2(req.access) }),
  list: async (req, res) => res.json({ comments: await list3(req.access, req.params.rowId, req.params.colId) }),
  create: async (req, res) => res.status(201).json(await create4(req.access, req.body)),
  resolve: async (req, res) => res.json(await resolve3(req.access, req.params.commentId)),
  mentions: async (req, res) => res.json({ mentions: await myMentions(req.user) }),
  settings: async (req, res) => res.json(await updateSettings(req.user, req.body || {}))
};
var formsCtl = {
  create: async (req, res) => res.status(201).json(await create6(req.access, req.body || {})),
  describe: async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json(await describe2(req.params.token));
  },
  submit: async (req, res) => res.json(await submit(req.params.token, req.body, req.headers["x-forwarded-for"]?.split(",")[0] || req.socket?.remoteAddress)),
  list: async (req, res) => res.json({ forms: await list5(req.ws) }),
  revoke: async (req, res) => res.json(await revoke3(req.ws, req.params.formId))
};

// ../api/src/routes/index.js
init_pool();
var router = Router();
router.get("/health", h(async (_req, res) => {
  const t0 = Date.now();
  await query("SELECT 1");
  res.json({ ok: true, db_ms: Date.now() - t0 });
}));
router.post("/auth/login", h(authCtl.login));
router.post("/auth/logout", requireUser, h(authCtl.logout));
router.get("/me", requireUser, h(authCtl.me));
router.get("/me/mentions", requireUser, h(commentsCtl.mentions));
router.patch("/me/settings", requireUser, h(commentsCtl.settings));
router.get("/cron/recalc", h(async (req, res) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) return res.status(401).json({ error: { code: "unauthorized", message: "Cron only" } });
  const { drainAll: drainAll2 } = await Promise.resolve().then(() => (init_recalcJob(), recalcJob_exports));
  return res.json(await drainAll2());
}));
router.get("/cron/notifications", h(async (req, res) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) return res.status(401).json({ error: { code: "unauthorized", message: "Cron only" } });
  const { drain: drain2 } = await Promise.resolve().then(() => (init_notifyService(), notifyService_exports));
  return res.json(await drain2());
}));
router.post("/share/:token/query", h(sharesCtl.read));
router.post("/share/:token/changes", h(sharesCtl.changes));
router.get("/form/:token", h(formsCtl.describe));
router.post("/form/:token", h(formsCtl.submit));
var t = Router({ mergeParams: true });
router.use("/tables/:tableId", requireUser, withTable, t);
t.get("/", h(meta));
t.post("/query", h(query2));
t.post("/locate", h(locate3));
t.post("/cells", h(writeCells2));
t.post("/rows", h(insertRows3));
t.post("/rows/delete", h(deleteRows2));
t.post("/rows/restore", h(restoreRows3));
t.post("/recalc", h(recalc));
t.post("/search", h(search2));
t.post("/aggregate", h(aggregate3));
t.post("/groups", h(groups2));
t.post("/changes", h(changes2));
t.get("/comments", h(commentsCtl.index));
t.get("/comments/:rowId/:colId", h(commentsCtl.list));
t.post("/comments", h(commentsCtl.create));
t.post("/comments/:commentId/resolve", h(commentsCtl.resolve));
t.get("/export.csv", h(exportCsv));
t.post("/columns", h(columnsCtl.add));
t.patch("/columns/:colId", h(columnsCtl.update));
t.delete("/columns/:colId", h(columnsCtl.remove));
t.post("/columns/:colId/type-change/preview", h(columnsCtl.preview));
t.post("/columns/:colId/type-change", h(columnsCtl.apply));
t.get("/views", h(viewsCtl.list));
t.post("/views", h(viewsCtl.create));
t.patch("/views/:viewId", h(viewsCtl.update));
t.delete("/views/:viewId", h(viewsCtl.remove));
t.get("/history/:rowId/:colId", h(historyCtl.cell));
t.post("/history/:historyId/restore", h(historyCtl.restore));
t.get("/snapshots", h(historyCtl.snapshots));
t.post("/snapshots", h(historyCtl.snapshot));
t.post("/snapshots/:snapId/query", h(historyCtl.readSnapshot));
t.post("/shares", h(sharesCtl.create));
t.post("/forms", h(formsCtl.create));
var w = Router({ mergeParams: true });
router.use("/workspaces/:wsId", requireUser, withWorkspace, w);
w.get("/tables", h(listTables2));
w.get("/admin/matrix/:tableId", h(adminCtl.matrix));
w.get("/admin/who/:tableId/:colId", h(adminCtl.who));
w.put("/admin/columns/:colId/acl", h(adminCtl.setRule));
w.get("/admin/usage", h(adminCtl.usage));
w.get("/admin/exposures", h(adminCtl.exposures));
w.get("/admin/audit", h(adminCtl.audit));
w.get("/admin/shares", h(adminCtl.shares));
w.post("/admin/shares/:shareId/revoke", h(adminCtl.revoke));
w.get("/admin/forms", h(formsCtl.list));
w.post("/admin/forms/:formId/revoke", h(formsCtl.revoke));

// ../api/src/app.js
init_errors();
var PREVIEW = /^https:\/\/lattice-(web|admin)(-git-[a-z0-9-]+)?(-[a-z0-9]+)?\.vercel\.app$/;
function allowedOrigin(origin) {
  if (!origin) return false;
  const list6 = [process.env.WEB_ORIGIN, process.env.ADMIN_ORIGIN, "http://localhost:5173", "http://localhost:5174"].filter(Boolean);
  return list6.includes(origin) || PREVIEW.test(origin);
}
var app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use((req, res, next) => {
  const o = req.headers.origin;
  if (allowedOrigin(o)) {
    res.setHeader("Access-Control-Allow-Origin", o);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, PUT, DELETE");
    res.setHeader("Access-Control-Max-Age", "600");
  }
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method === "OPTIONS") return res.status(204).end();
  next();
});
app.use(express.json({ limit: "6mb" }));
app.use("/api", router);
app.use((_req, res) => res.status(404).json({ error: { code: "not_found", message: "No such endpoint" } }));
app.use((err, _req, res, _next) => {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details } });
  }
  if (err.type === "entity.too.large") {
    return res.status(413).json({ error: { code: "too_large", message: "Request is too large (max 6 MB). Paste in smaller blocks." } });
  }
  if (err.type === "entity.parse.failed") return res.status(400).json({ error: { code: "bad_json", message: "Malformed JSON" } });
  console.error(err);
  return res.status(500).json({ error: { code: "internal", message: "Something went wrong on our side" } });
});
var app_default = app;
export {
  allowedOrigin,
  app,
  app_default as default
};
