#!/usr/bin/env node
/* ==========================================================================================
   perft-oracle.js — INDEPENDENT Los Alamos (6x6) chess implementation.

   Purpose: ground-truth oracle for the in-game engine in ../index.html. It is written
   as differently as is convenient on purpose:

     in-game engine                         this oracle
     -----------------------------------    -------------------------------------------
     flat 36-int array (rank*6+file)        10x10 mailbox of CHARS with a 2-wide '#'
                                            guard ring (so knight offsets never wrap)
     copy-on-make (board.slice())           in-place make()/unmake()
     legality via a ray-based attacked()    legality via FULL ENUMERATION of every
     scan from the king square              opponent pseudo-move ("does any reply land
                                            on my king?")

   It ALSO carries a second, internal legality routine (its own ray scan, `legalRay`)
   and asserts that BOTH oracle methods agree at EVERY node visited during perft.
   Any disagreement throws immediately. So a perft number printed by this file has been
   confirmed by two methods inside the oracle, and verify-chess.js then confirms the
   in-game engine matches it too (three independent legality routines in total).

   Los Alamos rules implemented:
     - 6x6; back rank R N Q K N R; 6 pawns; NO bishops
     - pawns: single step only (no double step => no en passant); promote on the last
       rank to Q, R or N only (never bishop)
     - NO castling. Everything else is standard chess.

   Usage:
     node perft-oracle.js                 -> prints the full perft table for every
                                             named position (start + the unit FENs)
     node perft-oracle.js <fen> <depth>   -> perft + divide for an arbitrary FEN
   It is also require()-able: { parse, fen, legal, make, unmake, perft, divide,
                                inCheck, result, POSITIONS, run }
   ========================================================================================== */
'use strict';

/* ---------------- mailbox geometry ---------------- */
/* mailbox index = mr*10 + mc.  Real squares: mr 2..7 (= ranks 1..6), mc 2..7 (= files a..f).
   Everything else is the '#' guard ring (2 cells wide, so every knight offset from a real
   square still lands inside the 100-cell array). Empty real square = '.'                */
var SENT = '#', EMP = '.';
var KNO = [21, 19, 12, 8, -8, -12, -19, -21];
var KGO = [11, 10, 9, 1, -1, -9, -10, -11];
var ROO = [10, 1, -10, -1];
var DIO = [11, 9, -9, -11];
var START = 'rnqknr/pppppp/6/6/PPPPPP/RNQKNR w - - 0 1';

function mb(file, rank) { return (rank + 2) * 10 + (file + 2); }   /* file 0..5, rank 0..5 */
function isReal(i) { var mr = (i / 10) | 0, mc = i % 10; return mr >= 2 && mr <= 7 && mc >= 2 && mc <= 7; }
function algOf(i) { return String.fromCharCode(97 + (i % 10) - 2) + String.fromCharCode(49 + ((i / 10) | 0) - 2); }
function isWhite(p) { return p >= 'A' && p <= 'Z'; }
function up(p) { return p <= 'Z' ? p : String.fromCharCode(p.charCodeAt(0) - 32); }

function newBoard() {
  var bd = new Array(100), i;
  for (i = 0; i < 100; i++) bd[i] = isReal(i) ? EMP : SENT;
  return bd;
}

/* ---------------- FEN ---------------- */
function parse(fenStr) {
  var parts = String(fenStr).trim().split(/\s+/);
  if (parts.length < 2) throw new Error('oracle: bad FEN ' + fenStr);
  var ranks = parts[0].split('/');
  if (ranks.length !== 6) throw new Error('oracle: FEN needs 6 ranks');
  var bd = newBoard(), r, k, ch, f;
  for (r = 0; r < 6; r++) {
    var row = ranks[r], rank = 5 - r; f = 0;
    for (k = 0; k < row.length; k++) {
      ch = row[k];
      if (ch >= '1' && ch <= '6') f += (+ch);
      else {
        if ('PNRQKpnrqk'.indexOf(ch) < 0) throw new Error('oracle: bad piece ' + ch);
        if (f > 5) throw new Error('oracle: FEN rank overflow');
        bd[mb(f, rank)] = ch; f++;
      }
    }
    if (f !== 6) throw new Error('oracle: FEN rank "' + row + '" is not 6 wide');
  }
  return {
    bd: bd,
    side: parts[1] === 'b' ? 'b' : 'w',
    half: isNaN(parseInt(parts[4], 10)) ? 0 : parseInt(parts[4], 10),
    full: isNaN(parseInt(parts[5], 10)) ? 1 : parseInt(parts[5], 10)
  };
}
function fen(st) {
  var s = '', r, f, e, p;
  for (r = 5; r >= 0; r--) {
    e = 0;
    for (f = 0; f < 6; f++) {
      p = st.bd[mb(f, r)];
      if (p === EMP) e++; else { if (e) { s += e; e = 0; } s += p; }
    }
    if (e) s += e;
    if (r) s += '/';
  }
  return s + ' ' + st.side + ' - - ' + st.half + ' ' + st.full;
}

/* ---------------- pseudo-legal move generation ---------------- */
function pushP(out, f, t, lastRow) {
  if ((((t / 10) | 0)) === lastRow) { out.push({ f: f, t: t, p: 'q' }); out.push({ f: f, t: t, p: 'r' }); out.push({ f: f, t: t, p: 'n' }); }
  else out.push({ f: f, t: t, p: '' });
}
function gen(bd, side) {
  var W = side === 'w', out = [], i, p, u, d, k, t, q, dirs;
  var fwd = W ? 10 : -10, lastRow = W ? 7 : 2;
  for (i = 22; i <= 77; i++) {
    p = bd[i]; if (p === EMP || p === SENT) continue;
    if (W !== isWhite(p)) continue;
    u = up(p);
    if (u === 'P') {
      t = i + fwd;
      if (bd[t] === EMP) pushP(out, i, t, lastRow);
      var caps = [fwd - 1, fwd + 1];
      for (k = 0; k < 2; k++) {
        t = i + caps[k]; q = bd[t];
        if (q !== EMP && q !== SENT && (W !== isWhite(q))) pushP(out, i, t, lastRow);
      }
    } else if (u === 'N' || u === 'K') {
      dirs = (u === 'N') ? KNO : KGO;
      for (k = 0; k < 8; k++) {
        t = i + dirs[k]; q = bd[t];
        if (q === SENT) continue;
        if (q === EMP || (W !== isWhite(q))) out.push({ f: i, t: t, p: '' });
      }
    } else {
      dirs = (u === 'R') ? ROO : KGO;                 /* queen slides in all 8 directions */
      for (k = 0; k < dirs.length; k++) {
        d = dirs[k]; t = i;
        for (;;) {
          t += d; q = bd[t];
          if (q === SENT) break;
          if (q === EMP) { out.push({ f: i, t: t, p: '' }); continue; }
          if (W !== isWhite(q)) out.push({ f: i, t: t, p: '' });
          break;
        }
      }
    }
  }
  return out;
}

/* ---------------- make / unmake (in place) ---------------- */
function make(bd, m) {
  var u = { f: m.f, t: m.t, cap: bd[m.t], was: bd[m.f] };
  bd[m.t] = m.p ? (isWhite(u.was) ? m.p.toUpperCase() : m.p) : u.was;
  bd[m.f] = EMP;
  return u;
}
function unmake(bd, u) { bd[u.f] = u.was; bd[u.t] = u.cap; }

function kingSq(bd, side) {
  var k = side === 'w' ? 'K' : 'k', i;
  for (i = 22; i <= 77; i++) if (bd[i] === k) return i;
  return -1;
}

/* ---------------- legality method A: FULL OPPONENT-MOVE ENUMERATION ----------------
   "Is `side`'s king attacked?" answered by generating every opponent pseudo-move and
   asking if any lands on the king square. (A pawn's straight push can never land on
   an occupied king square, so this is exactly the attack set.)                       */
function inCheckEnum(bd, side) {
  var ks = kingSq(bd, side);
  if (ks < 0) return false;
  var opp = side === 'w' ? 'b' : 'w';
  var reps = gen(bd, opp), i;
  for (i = 0; i < reps.length; i++) if (reps[i].t === ks) return true;
  return false;
}

/* ---------------- legality method B: an INDEPENDENT ray scan (oracle-internal) ---- */
function attackedRay(bd, t, bySide) {
  var W = bySide === 'w', i, d, s, q;
  /* pawn: a `bySide` pawn one row "behind" t (in its own advance direction) and one
     column either way attacks t */
  var pawnDirs = W ? [-9, -11] : [9, 11];             /* from t, where would the pawn be? */
  var pawnCh = W ? 'P' : 'p';
  for (i = 0; i < 2; i++) if (bd[t + pawnDirs[i]] === pawnCh) return true;
  var nCh = W ? 'N' : 'n', kCh = W ? 'K' : 'k';
  for (i = 0; i < 8; i++) if (bd[t + KNO[i]] === nCh) return true;
  for (i = 0; i < 8; i++) if (bd[t + KGO[i]] === kCh) return true;
  var rCh = W ? 'R' : 'r', qCh = W ? 'Q' : 'q';
  for (i = 0; i < 4; i++) {
    d = ROO[i]; s = t;
    for (;;) { s += d; q = bd[s]; if (q === SENT) break; if (q === EMP) continue; if (q === rCh || q === qCh) return true; break; }
  }
  for (i = 0; i < 4; i++) {
    d = DIO[i]; s = t;
    for (;;) { s += d; q = bd[s]; if (q === SENT) break; if (q === EMP) continue; if (q === qCh) return true; break; }
  }
  return false;
}
function inCheckRay(bd, side) {
  var ks = kingSq(bd, side);
  return ks >= 0 && attackedRay(bd, ks, side === 'w' ? 'b' : 'w');
}

/* Every legality decision uses BOTH methods and throws on disagreement. */
var crossChecked = 0;
function inCheck(bd, side) {
  var a = inCheckEnum(bd, side), b = inCheckRay(bd, side);
  crossChecked++;
  if (a !== b) throw new Error('ORACLE INTERNAL DISAGREEMENT: enum=' + a + ' ray=' + b +
    ' for ' + side + ' in ' + fen({ bd: bd, side: side, half: 0, full: 1 }));
  return a;
}

function legal(bd, side) {
  var ps = gen(bd, side), out = [], i, u;
  for (i = 0; i < ps.length; i++) {
    u = make(bd, ps[i]);
    if (!inCheck(bd, side)) out.push(ps[i]);
    unmake(bd, u);
  }
  return out;
}

/* ---------------- result (for the unit positions) ---------------- */
function insufficient(bd) {
  var i, p, u, n = 0, other = 0;
  for (i = 22; i <= 77; i++) {
    p = bd[i]; if (p === EMP || p === SENT) continue;
    u = up(p);
    if (u === 'K') continue;
    if (u === 'N') n++; else other++;
  }
  return other === 0 && n <= 1;
}
function result(st) {
  var lm = legal(st.bd, st.side);
  if (lm.length === 0) return inCheck(st.bd, st.side) ? 'checkmate' : 'stalemate';
  if (insufficient(st.bd)) return 'drawmat';
  if (st.half >= 120) return 'draw50';
  return null;                                         /* repetition needs game history */
}

/* ---------------- perft / divide ---------------- */
function perft(bd, side, d) {
  var lm = legal(bd, side), n = 0, i, u;
  if (d <= 1) return lm.length;
  var opp = side === 'w' ? 'b' : 'w';
  for (i = 0; i < lm.length; i++) {
    u = make(bd, lm[i]);
    n += perft(bd, opp, d - 1);
    unmake(bd, u);
  }
  return n;
}
function divide(bd, side, d) {
  var lm = legal(bd, side), out = {}, i, u;
  var opp = side === 'w' ? 'b' : 'w';
  for (i = 0; i < lm.length; i++) {
    var nm = algOf(lm[i].f) + algOf(lm[i].t) + lm[i].p;
    if (d <= 1) out[nm] = 1;
    else { u = make(bd, lm[i]); out[nm] = perft(bd, opp, d - 1); unmake(bd, u); }
  }
  return out;
}

/* ==========================================================================================
   THE NAMED POSITIONS — shared with verify-chess.js (it require()s POSITIONS so the two
   files can never drift). Each has a name + FEN + what it exists to prove.
   ========================================================================================== */
var POSITIONS = [
  { name: 'start',       fen: START,
    note: 'Los Alamos starting position', maxDepth: 5 },
  { name: 'pin',         fen: 'k2r2/6/6/3N2/6/3K2 w - - 0 1',
    note: 'Nd3 absolutely pinned by Rd6 -> the knight has 0 legal moves', maxDepth: 4 },
  { name: 'check-block', fen: 'k5/2q3/6/5R/6/2K3 w - - 0 1',
    note: 'Qc5 checks Kc1; only 4 king escapes + the one block Rf3-c3', maxDepth: 4 },
  { name: 'promo',       fen: '5k/1P4/6/6/6/K5 w - - 0 1',
    note: 'b5-b6 promotes (Q/R/N, never B) -> 3 promo moves + 3 king moves', maxDepth: 4 },
  { name: 'king-only',   fen: '3k2/6/3K2/6/6/r4r w - - 0 1',
    note: 'white has ONLY king moves (5 of them)', maxDepth: 4 },
  { name: 'mate0',       fen: '5k/6/6/6/PP4/K3r1 w - - 0 1',
    note: 'white is already checkmated (perft 0 at every depth)', maxDepth: 4 },
  { name: 'stalemate',   fen: '5k/6/6/6/2q3/K5 w - - 0 1',
    note: 'white is stalemated (perft 0 at every depth)', maxDepth: 4 },
  { name: 'midgame',     fen: 'r1qk1r/pppppp/2nn2/2NN2/PPPPPP/R1QK1R w - - 4 3',
    note: 'busy: 4 knights centralized, mutual captures and checks available', maxDepth: 4 }
];

function run(maxDepthOverride) {
  var rows = [];
  for (var i = 0; i < POSITIONS.length; i++) {
    var P = POSITIONS[i], st = parse(P.fen);
    var md = maxDepthOverride || P.maxDepth, counts = [], d;
    for (d = 1; d <= md; d++) counts.push(perft(st.bd, st.side, d));
    /* round-trip the FEN serializer too */
    if (fen(parse(P.fen)) !== fen(st)) throw new Error('oracle FEN round-trip failed for ' + P.name);
    rows.push({ name: P.name, fen: P.fen, counts: counts, note: P.note });
  }
  return rows;
}

module.exports = {
  parse: parse, fen: fen, gen: gen, legal: legal, make: make, unmake: unmake,
  inCheck: inCheck, inCheckEnum: inCheckEnum, inCheckRay: inCheckRay,
  attackedRay: attackedRay, result: result, insufficient: insufficient,
  perft: perft, divide: divide, algOf: algOf, mb: mb,
  POSITIONS: POSITIONS, START: START, run: run,
  crossChecked: function () { return crossChecked; }
};

/* ---------------- CLI ---------------- */
if (require.main === module) {
  var argv = process.argv.slice(2);
  if (argv.length >= 2) {
    var st = parse(argv[0]), depth = parseInt(argv[1], 10) || 1;
    console.log('FEN   :', argv[0]);
    console.log('perft(' + depth + ') =', perft(st.bd, st.side, depth));
    var dv = divide(st.bd, st.side, depth), keys = Object.keys(dv).sort();
    for (var i = 0; i < keys.length; i++) console.log('  ' + keys[i] + ': ' + dv[keys[i]]);
  } else {
    console.log('=== perft-oracle.js — Los Alamos 6x6 ground truth ===');
    console.log('(legality cross-checked by two independent methods at EVERY node)\n');
    var rows = run();
    for (var k = 0; k < rows.length; k++) {
      var R = rows[k];
      console.log(R.name.padEnd(12) + ' ' + R.fen);
      console.log(' '.repeat(13) + R.note);
      console.log(' '.repeat(13) + R.counts.map(function (c, j) { return 'perft(' + (j + 1) + ')=' + c; }).join('  '));
      console.log('');
    }
    console.log('legality cross-checks performed: ' + crossChecked + ' (0 disagreements)');
  }
}
