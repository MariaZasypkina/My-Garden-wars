"use strict";
/* ================= Иконки (SVG) ================= */
function pipsSVG(level, x, y, color) {
  var s = "";
  for (var i = 0; i < level; i++)
    s += '<circle cx="' + (x + i * 9 - (level - 1) * 4.5) + '" cy="' + y + '" r="3" fill="' + color + '" stroke="rgba(0,0,0,.25)" stroke-width="0.7"/>';
  return s;
}
var SHIRT = ["", "#7fb069", "#4c7a1f", "#bc5a28", "#5b4a8a"];
function gardenerSVG(level) {
  return '<g>'
    + '<path d="M-6.5 13 L-4.5 1 Q0 -3.5 4.5 1 L6.5 13 Z" fill="' + SHIRT[level] + '"/>'
    + '<circle cx="0" cy="-5" r="4.6" fill="#f2c79b"/>'
    + '<path d="M-5.2 -8.4 Q0 -13.5 5.2 -8.4 Z" fill="#e3b341"/>'
    + '<ellipse cx="0" cy="-8.2" rx="8.6" ry="2.4" fill="#d99a26"/>'
    + '<path d="M6.5 3 L12 -6" stroke="#8a5a2b" stroke-width="1.8" stroke-linecap="round"/>'
    + '<path d="M12 -6 l-2.6 0.4 M12 -6 l-0.4 -2.6 M12 -6 l1.8 -1.8" stroke="#8a5a2b" stroke-width="1.3" stroke-linecap="round"/>'
    + '</g>';
}
function caterpillarSVG(level) {
  var sc = 0.82 + level * 0.09, s = '<g transform="scale(' + sc.toFixed(2) + ')">';
  var n = 2 + level;
  for (var i = 0; i < n; i++) {
    var x = -11 + i * (21 / Math.max(n - 1, 1));
    var y = 8 - Math.sin(i / Math.max(n - 1, 1) * Math.PI) * 3;
    s += '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="6" fill="' + (i % 2 ? "#86b04a" : "#779c3e") + '" stroke="#5d7d2e" stroke-width="0.8"/>';
  }
  s += '<circle cx="13.5" cy="2.5" r="5.2" fill="#a8c256" stroke="#5d7d2e" stroke-width="0.8"/>'
    + '<path d="M11 -1.5 q-2 -5 -5 -6.5 M16 -1.5 q2 -5 5 -6.5" stroke="#5d7d2e" stroke-width="1.4" fill="none" stroke-linecap="round"/>'
    + '<circle cx="12" cy="1.5" r="0.95" fill="#2e3a1e"/><circle cx="15.6" cy="1.5" r="0.95" fill="#2e3a1e"/>';
  if (level >= 3) s += '<path d="M-8 0 l-2.5 -4.5 M0 -1.5 l0 -5.5 M7 0 l2.5 -4.5" stroke="#5d7d2e" stroke-width="1.3" stroke-linecap="round"/>';
  return s + '</g>';
}
var BIRD_COL = ["", "#96795a", "#46525f", "#26262b", "#8a5a33"];
function birdSVG(level) {
  var col = BIRD_COL[level], sc = 0.8 + level * 0.1;
  return '<g transform="scale(' + sc.toFixed(2) + ')">'
    + '<path d="M-12 7 L-3 1 L-12 -3 Z" fill="' + col + '"/>'
    + '<ellipse cx="0" cy="3" rx="11" ry="7" fill="' + col + '"/>'
    + '<circle cx="9" cy="-3" r="5" fill="' + col + '"/>'
    + '<path d="M13.4 -3.2 L19.5 -1.4 L13.4 0.6 Z" fill="#e0a32e"/>'
    + '<path d="M-6 -0.5 q6 -6.5 12.5 -1.2 q-6.5 5.2 -12.5 1.2" fill="rgba(255,255,255,.28)"/>'
    + '<circle cx="10.4" cy="-4.2" r="1.05" fill="#10151a"/>'
    + '<path d="M-2 9.5 l0 3.2 M4 9.5 l0 3.2" stroke="#e0a32e" stroke-width="1.3" stroke-linecap="round"/>'
    + '</g>';
}
function raccoonSVG(level) {
  var sc = 0.82 + level * 0.09;
  return '<g transform="scale(' + sc.toFixed(2) + ')">'
    + '<path d="M-11 -6 L-13.5 -13 L-5.5 -10 Z" fill="#8d8378"/><path d="M11 -6 L13.5 -13 L5.5 -10 Z" fill="#8d8378"/>'
    + '<circle cx="0" cy="0" r="11.5" fill="#a39a8d"/>'
    + '<path d="M-11 -3.5 Q0 -7.5 11 -3.5 L10 1.5 Q0 -1.8 -10 1.5 Z" fill="#3c3630"/>'
    + '<circle cx="-4.6" cy="-2.4" r="1.5" fill="#f4efe4"/><circle cx="4.6" cy="-2.4" r="1.5" fill="#f4efe4"/>'
    + '<circle cx="-4.6" cy="-2.4" r="0.8" fill="#14100c"/><circle cx="4.6" cy="-2.4" r="0.8" fill="#14100c"/>'
    + '<ellipse cx="0" cy="5.5" rx="5" ry="3.6" fill="#cfc6b8"/>'
    + '<ellipse cx="0" cy="4" rx="1.9" ry="1.3" fill="#2c2620"/>'
    + '<path d="M0 5.2 q0 2 -2.4 2.4 M0 5.2 q0 2 2.4 2.4" stroke="#2c2620" stroke-width="0.9" fill="none"/>'
    + '</g>';
}
var SLUG_COL = ["", "#c9b458", "#a8a04c", "#8f8544", "#77683f"];
function slugSVG(level) {
  var col = SLUG_COL[level], sc = 0.82 + level * 0.1;
  return '<g transform="scale(' + sc.toFixed(2) + ')">'
    + '<ellipse cx="0" cy="11" rx="14" ry="2.6" fill="rgba(190,205,140,.5)"/>'
    + '<path d="M-14 10 Q-15 0 -6 -2 Q2 -9 8 -5 Q15 -2 14 6 Q13.5 10 8 10 Z" fill="' + col + '" stroke="rgba(90,80,30,.35)" stroke-width="0.8"/>'
    + '<path d="M6 -5 L9 -13 M10 -4 L14 -11" stroke="' + col + '" stroke-width="2" stroke-linecap="round"/>'
    + '<circle cx="9.4" cy="-13.6" r="1.7" fill="' + col + '" stroke="rgba(90,80,30,.35)" stroke-width="0.7"/><circle cx="14.4" cy="-11.6" r="1.7" fill="' + col + '" stroke="rgba(90,80,30,.35)" stroke-width="0.7"/>'
    + '<circle cx="9.4" cy="-13.6" r="0.7" fill="#2e2a16"/><circle cx="14.4" cy="-11.6" r="0.7" fill="#2e2a16"/>'
    + '<path d="M-9 5 q3 -2 6 0 M-2 7.5 q3 -2 6 0" stroke="rgba(90,80,30,.4)" stroke-width="1.1" fill="none"/>'
    + '</g>';
}
function creatureSVG(fid, level) {
  if (fid === "player") return gardenerSVG(level);
  if (fid === "gus") return caterpillarSVG(level);
  if (fid === "bird") return birdSVG(level);
  if (fid === "rak") return raccoonSVG(level);
  return slugSVG(level);
}
function scarecrowSVG() {
  return '<g>'
    + '<path d="M0 15 L0 -3" stroke="#7a5a30" stroke-width="2.6" stroke-linecap="round"/>'
    + '<path d="M-11 -0.5 L11 -0.5" stroke="#7a5a30" stroke-width="2.4" stroke-linecap="round"/>'
    + '<path d="M-6.5 -0.5 L0 -8 L6.5 -0.5 L4.8 12 L-4.8 12 Z" fill="#b3562f"/>'
    + '<path d="M-4.8 12 l-1.2 3.4 M4.8 12 l1.2 3.4" stroke="#caa64f" stroke-width="1.6" stroke-linecap="round"/>'
    + '<circle cx="0" cy="-10.5" r="4.6" fill="#e8cf8f"/>'
    + '<path d="M-5.8 -13 Q0 -17.5 5.8 -13 Z" fill="#caa64f"/>'
    + '<ellipse cx="0" cy="-12.8" rx="8.4" ry="1.9" fill="#b8933f"/>'
    + '<circle cx="-1.6" cy="-10.8" r="0.65" fill="#5a4632"/><circle cx="1.6" cy="-10.8" r="0.65" fill="#5a4632"/>'
    + '</g>';
}
function stumpSVG() {
  return '<g>'
    + '<path d="M-8 0 L8 0 L7 11 Q0 13 -7 11 Z" fill="#9c743f"/>'
    + '<ellipse cx="0" cy="0" rx="8" ry="3.4" fill="#cfa96a"/>'
    + '<ellipse cx="0" cy="0" rx="5" ry="2" fill="none" stroke="#a97f45" stroke-width="1"/>'
    + '<ellipse cx="0" cy="0" rx="2.2" ry="0.9" fill="none" stroke="#a97f45" stroke-width="0.9"/>'
    + '<path d="M7 3 q4 -1 5 -5" stroke="#7d9b4e" stroke-width="1.6" fill="none" stroke-linecap="round"/>'
    + '</g>';
}
function lairSVG(fid) {
  if (fid === "player") return '<g><rect x="-10" y="-2" width="20" height="13" rx="1.5" fill="#c98d5e"/>'
    + '<path d="M-13 -2 L0 -13 L13 -2 Z" fill="#a34d2a"/>'
    + '<rect x="-3" y="3" width="6" height="8" fill="#7a4a22"/>'
    + '<rect x="5" y="-11" width="4" height="6" fill="#8a8a7a"/></g>';
  if (fid === "gus") return '<g><path d="M-12 -13 q6 3 12 1" stroke="#7a5a30" stroke-width="2" fill="none"/>'
    + '<path d="M0 -12 L0 -7" stroke="#a98f5f" stroke-width="1.4"/>'
    + '<ellipse cx="0" cy="3" rx="7" ry="10" fill="#e6ddc4" stroke="#bfae83" stroke-width="1"/>'
    + '<path d="M-6.8 -1 Q0 2 6.8 -1 M-7 4.5 Q0 7.5 7 4.5 M-5.8 9.5 Q0 12 5.8 9.5" stroke="#bfae83" stroke-width="1.1" fill="none"/></g>';
  if (fid === "bird") return '<g><path d="M-13 6 Q0 14 13 6 L11 1 Q0 8 -11 1 Z" fill="#8a6b48"/>'
    + '<path d="M-11 2 q4 -3 8 -1 M-3 5 q4 -3 9 -1 M3 1 q4 -2 7 1" stroke="#6e5136" stroke-width="1.4" fill="none"/>'
    + '<ellipse cx="-3.5" cy="0" rx="3.4" ry="4" fill="#cfe0ea"/><ellipse cx="3.8" cy="0.5" rx="3" ry="3.6" fill="#bcd2e2"/></g>';
  if (fid === "rak") return '<g><path d="M-14 11 Q-13 -4 0 -5 Q13 -4 14 11 Z" fill="#8a6b48"/>'
    + '<ellipse cx="0" cy="7" rx="5.5" ry="4.5" fill="#332619"/>'
    + '<path d="M-10 -1 q2 -3 5 -3 M6 -3 q3 0 5 2" stroke="#5d8a38" stroke-width="1.8" fill="none" stroke-linecap="round"/></g>';
  return '<g><path d="M-13 9 Q-14 0 -6 -1 Q-3 -7 3 -5 Q11 -6 12 1 Q14 7 9 10 Q0 13 -13 9 Z" fill="#9db86a" opacity="0.9"/>'
    + '<circle cx="-5" cy="3" r="2" fill="#c4d79b"/><circle cx="4" cy="0" r="1.5" fill="#c4d79b"/><circle cx="7" cy="5" r="1.2" fill="#c4d79b"/></g>';
}
function weedSVG(type) {
  if (type === "oduv") return '<g>'
    + '<path d="M0 12 Q1 4 0 -2" stroke="#5d7d2e" stroke-width="1.7" fill="none"/>'
    + '<circle cx="0" cy="-6" r="4.6" fill="#f6f2df"/>'
    + '<path d="M0 -6 l-4 -3 M0 -6 l4 -3.4 M0 -6 l0.6 -5 M0 -6 l-4.8 0.4 M0 -6 l4.8 -0.6 M0 -6 l-3 4 M0 -6 l3.4 3.6" stroke="#ddd6ba" stroke-width="0.9"/>'
    + '<circle cx="0" cy="-6" r="1.1" fill="#e8e0c2"/>'
    + '<path d="M-1 12 q-5 -1 -7 -5 q5 0 7 3 q1 -4 5 -5 q-1 5 -4 7" fill="#67784a"/></g>';
  return '<g fill="#67784a">'
    + '<path d="M0 12 C-0.8 5 -3.5 1 -7 -3 C-3 -2 -0.8 1 0.4 5 C0.6 -1 -1 -6 -4 -10 C0.5 -7 2 -3 2.2 2 C3 -3 6 -7 10 -9 C7.5 -4 5.5 0 4.2 5 C5.8 1 8.5 -1 11 -1.5 C7.5 2.5 4 6 2 12 Z"/></g>';
}
function boulderSVG() {
  return '<g>'
    + '<path d="M-14 10 L-11 -4 L-4 -11 L6 -12 L13 -5 L14 10 Q0 14 -14 10 Z" fill="#9a9184" stroke="#6f675c" stroke-width="1.2"/>'
    + '<path d="M-11 -4 L-2 1 L6 -12 M-2 1 L0 10 M-2 1 L-14 10" stroke="#7d766a" stroke-width="1" fill="none"/>'
    + '<ellipse cx="-5" cy="-6" rx="3.4" ry="1.8" fill="rgba(255,255,255,.28)"/>'
    + '</g>';
}
function waterSVG() {
  return '<g fill="none" stroke="#e8f6fb" stroke-width="1.7" stroke-linecap="round" opacity="0.85">'
    + '<path d="M-13 -4 q4 -3.4 8 0 q4 3.4 8 0 q3 -2.4 6 -0.6"/>'
    + '<path d="M-11 4 q4 -3.4 8 0 q4 3.4 8 0 q3 -2.4 5 -0.8"/>'
    + '</g><circle cx="8" cy="-9" r="1.6" fill="rgba(255,255,255,.55)"/><circle cx="-9" cy="9" r="1.2" fill="rgba(255,255,255,.45)"/>';
}
function pieceSVG(occ, owner) {
  if (!occ) return "";
  if (occ.kind === "unit") return creatureSVG(owner, occ.level) + pipsSVG(occ.level, 0, 21, "#fffdf2");
  if (occ.kind === "scarecrow") return scarecrowSVG();
  if (occ.kind === "stump") return stumpSVG();
  return "";
}

