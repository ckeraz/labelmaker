import { contextField, type BindingContext } from "@/domain/binding";
import { joinOptions } from "@/domain/product";

/**
 * `{{ ... }}` binding expressions — deliberately NOT JavaScript.
 *
 * Grammar:
 *   expression  := field-ref | helper-call
 *   field-ref   := IDENT
 *   helper-call := IDENT arg (arg)*
 *   arg         := value | IDENT "=" value
 *   value       := "..." | '...' | BARE
 *
 * There are no escape sequences: embed the other quote style if a literal
 * needs one. Malformed expressions (unterminated quotes, stray `=`/braces)
 * are emitted verbatim so a printed label degrades to literal text instead
 * of breaking; unknown fields and helpers resolve to empty.
 */

type ArgToken = { quoted: boolean; text: string };
type ExprArg = { name: string | undefined; value: ArgToken };

const SEPARATORS: Record<string, true> = {
  " ": true,
  "\t": true,
  "\r": true,
  "\n": true,
  ",": true,
};
const BARE_STOP: Record<string, true> = {
  ...SEPARATORS,
  "=": true,
  '"': true,
  "'": true,
  "{": true,
  "}": true,
};
const NUMERIC_LITERAL = /^-?\d+(\.\d+)?$/;

export function resolveText(content: string, ctx: BindingContext): string {
  let out = "";
  let i = 0;
  while (i < content.length) {
    const open = content.indexOf("{{", i);
    if (open < 0) return out + content.slice(i);
    out += content.slice(i, open);
    const close = findClose(content, open + 2);
    if (close < 0) return out + content.slice(open); // unclosed → verbatim
    out += renderExpr(content.slice(open + 2, close), ctx);
    i = close + 2;
  }
  return out;
}

/** Index of the `}}` closing an expression, ignoring `}}` inside quotes. */
function findClose(src: string, from: number): number {
  let quote: string | undefined;
  for (let i = from; i < src.length; i++) {
    const c = src[i];
    if (quote !== undefined) {
      if (c === quote) quote = undefined;
    } else if (c === '"' || c === "'") {
      quote = c;
    } else if (c === "}" && src[i + 1] === "}") {
      return i;
    }
  }
  return -1;
}

function renderExpr(body: string, ctx: BindingContext): string {
  const args = parseExpr(body);
  if (args === null) return `{{${body}}}`;
  const first = args[0];
  if (first === undefined) return "";
  if (args.length === 1 && first.name === undefined) {
    return first.value.quoted
      ? first.value.text
      : String(contextField(ctx, first.value.text) ?? "");
  }
  const head = first.value;
  if (first.name !== undefined || head.quoted) return `{{${body}}}`;
  return evalHelper(head.text, args.slice(1), ctx);
}

function parseExpr(src: string): ExprArg[] | null {
  const args: ExprArg[] = [];
  let i = 0;
  for (;;) {
    while (i < src.length && src[i]! in SEPARATORS) i++;
    if (i >= src.length) return args;
    const tok = readToken(src, i);
    if (tok === null) return null;
    i = tok.next;
    let j = i;
    while (j < src.length && (src[j] === " " || src[j] === "\t")) j++;
    if (src[j] === "=" && !tok.value.quoted) {
      let v = j + 1;
      while (v < src.length && src[v]! in SEPARATORS) v++;
      const val = readToken(src, v);
      if (val === null) return null;
      args.push({ name: tok.value.text, value: val.value });
      i = val.next;
    } else {
      args.push({ name: undefined, value: tok.value });
    }
  }
}

function readToken(src: string, start: number): { value: ArgToken; next: number } | null {
  const quote = src[start];
  if (quote === '"' || quote === "'") {
    let i = start + 1;
    while (i < src.length && src[i] !== quote) i++;
    if (i >= src.length) return null; // unterminated quote
    return { value: { quoted: true, text: src.slice(start + 1, i) }, next: i + 1 };
  }
  let i = start;
  while (i < src.length && !(src[i]! in BARE_STOP)) i++;
  if (i === start) return null;
  return { value: { quoted: false, text: src.slice(start, i) }, next: i };
}

/** Resolves a helper argument: literals as-is, bare names as context fields. */
function argValue(token: ArgToken, ctx: BindingContext): string {
  if (token.quoted || NUMERIC_LITERAL.test(token.text)) return token.text;
  return String(contextField(ctx, token.text) ?? "");
}

function positionalValues(args: ExprArg[], ctx: BindingContext): string[] {
  return args
    .filter((a) => a.name === undefined)
    .map((a) => argValue(a.value, ctx));
}

function evalHelper(name: string, args: ExprArg[], ctx: BindingContext): string {
  switch (name) {
    case "join":
    case "joinOptions": {
      const sepArg = args.find((a) => a.name === "separator");
      const sep = sepArg ? argValue(sepArg.value, ctx) : " / ";
      return joinOptions(positionalValues(args, ctx), sep);
    }
    case "upper":
      return positionalValues(args, ctx)[0]?.toUpperCase() ?? "";
    case "lower":
      return positionalValues(args, ctx)[0]?.toLowerCase() ?? "";
    case "trim":
      return positionalValues(args, ctx)[0]?.trim() ?? "";
    case "default": {
      for (const a of args) {
        const v = argValue(a.value, ctx).trim();
        if (v !== "") return v;
      }
      return "";
    }
    case "number": {
      const raw = positionalValues(args, ctx)[0] ?? "";
      if (raw.trim() === "") return "";
      const num = Number(raw);
      if (!Number.isFinite(num)) return raw; // fail-safe: print as-is
      const decArg = args.find((a) => a.name === "decimals");
      const digits = decArg ? Number(argValue(decArg.value, ctx)) : NaN;
      return Number.isFinite(digits)
        ? num.toFixed(Math.min(100, Math.max(0, Math.trunc(digits))))
        : String(num);
    }
    default:
      return "";
  }
}
