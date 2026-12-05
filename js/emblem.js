/* Team emblems: 64 templates (assets/emblems/NN.webp) with the team name set on each one's banner.
   Shared by the site (views.js) and the application form (apply.js). Plain script: defines globals. */
// id: [banner centre x, y, width, height, tilt in degrees, bend in px (+ = ends lower), banner colour]
// in the 512×512 space of the template images.
var EMBLEM_SLOTS = {
  "01": [256, 390, 400, 62, 0, 0, "#001a3e"],
  "02": [256, 318, 360, 70, 0, 1.3, "#f7e7cd"],
  "03": [254, 328, 408, 66, 0, 0, "#012e14"],
  "04": [255, 297, 345, 60, 0, 0, "#002f70"],
  "05": [256, 327, 372, 80, 0, 1.7, "#131312"],
  "06": [255, 276, 382, 68, 0, 6.3, "#700414"],
  "07": [256, 355, 324, 60, 0, -0.8, "#27292f"],
  "08": [254, 351, 328, 52, 0, 0, "#001e3f"],
  "09": [254, 341, 296, 44, 0, 0, "#283c0d"],
  "10": [251, 345, 354, 56, 0, 0, "#20201f"],
  "11": [256, 356, 352, 58, 0, 0, "#171614"],
  "12": [254, 352, 380, 68, 0, -2.8, "#610510"],
  "13": [258, 397, 312, 48, 0, 20.1, "#fbeed8"],
  "14": [258, 343, 360, 56, 0, 0, "#032b1a"],
  "15": [253, 328, 314, 46, 0.1, 27.4, "#f9f1e3"],
  "16": [255, 344, 294, 42, 0, -1.1, "#fbead1"],
  "17": [252, 360, 284, 44, 0.1, 22.9, "#faebd4"],
  "18": [255, 340, 370, 58, 0.1, 24.8, "#faebd2"],
  "19": [256, 355, 296, 46, 0.1, 19.3, "#f8e8ca"],
  "20": [255, 332, 358, 58, 0, 0, "#151c16"],
  "21": [255, 345, 373, 48, 0, 0, "#cb5114"],
  "22": [253, 316, 290, 46, -0.2, 15.2, "#efe1d0"],
  "23": [258, 369, 300, 46, 0, 0, "#081e3c"],
  "24": [254, 344, 380, 58, 0, -0.8, "#2a1140"],
  "25": [255, 348, 358, 52, 0, 8.4, "#001a35"],
  "26": [254, 336, 328, 48, 0.1, 6.8, "#fae7ca"],
  "27": [255, 284, 374, 66, -0.1, 0, "#faebd3"],
  "28": [254, 333, 352, 58, 0, 3.9, "#662217"],
  "29": [254, 338, 372, 58, 0, -0.5, "#013368"],
  "30": [255, 317, 346, 60, 0, 0, "#5c0b11"],
  "31": [256, 345, 328, 46, 0, 5.3, "#181817"],
  "32": [255, 344, 374, 66, 0, 0, "#012041"],
  "33": [255, 332, 387, 50, -10.4, 0.7, "#f2e7d4"],
  "34": [255, 340, 338, 58, 0, 1.5, "#013821"],
  "35": [254, 356, 284, 48, 0, 18.6, "#081729"],
  "36": [257, 342, 358, 50, 0, 0, "#29221d"],
  "37": [256, 343, 364, 56, 0, 0, "#5b0112"],
  "38": [255, 344, 350, 54, 0, 0, "#0c1f31"],
  "39": [256, 329, 373, 54, -9.8, 20.5, "#f8edd6"],
  "40": [254, 290, 288, 48, 0.1, 30.3, "#fbedd7"],
  "41": [248, 356, 364, 50, -0.6, -0.3, "#091844"],
  "42": [255, 350, 342, 50, 0, 10.2, "#1f1f20"],
  "43": [256, 332, 348, 50, 0, 0, "#022b10"],
  "44": [255, 332, 358, 50, 0, 0, "#022861"],
  "45": [250, 322, 340, 44, 0, 0, "#121212"],
  "46": [256, 331, 340, 52, 0.1, 13.7, "#361144"],
  "47": [254, 361, 368, 56, 0, 0, "#001c38"],
  "48": [256, 327, 288, 48, 0, 0, "#5b0012"],
  "49": [256, 345, 352, 60, 0, -0.3, "#02302c"],
  "50": [256, 347, 348, 56, 0, 1.1, "#0f0c0c"],
  "51": [250, 365, 304, 52, 0, 0, "#f9ead0"],
  "52": [255, 345, 402, 56, 0, 0, "#f8eedf"],
  "53": [256, 343, 316, 46, 0, 23.9, "#fbefd9"],
  "54": [255, 350, 358, 50, 0, 0, "#311340"],
  "55": [255, 358, 386, 54, 0, 0, "#012815"],
  "56": [254, 350, 387, 46, 0, -0.3, "#001e3a"],
  "57": [240, 354, 360, 54, 0, 0, "#6e0a1e"],
  "58": [252, 338, 360, 62, 0, 0.8, "#161616"],
  "59": [255, 355, 350, 52, 0, 1.2, "#45081a"],
  "60": [254, 358, 372, 50, -0.1, 1.6, "#002859"],
  "61": [254, 344, 348, 54, 0, 1.4, "#011c36"],
  "62": [237, 359, 341, 49, -7.6, 1.5, "#fae6ce"],
  "63": [255, 347, 334, 48, 0, 0, "#faeed7"],
  "64": [259, 352, 290, 42, 0, 0, "#022a2d"]

};
var EMBLEM_IDS = Object.keys(EMBLEM_SLOTS).sort();
var EMBLEM_FONT = "'Pretendard Variable', Pretendard, sans-serif";
var _emCtx = null, _emSeq = 0;

function emblemSrc(id, small) { return "assets/emblems/" + id + (small ? "-s" : "") + ".webp"; }
function emblemValid(id) { return Object.prototype.hasOwnProperty.call(EMBLEM_SLOTS, id); }

function _emText(s) {
  return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; });
}
function _emWidth(text, px) {
  if (!_emCtx) _emCtx = document.createElement("canvas").getContext("2d");
  _emCtx.font = "800 " + px + "px " + EMBLEM_FONT;
  return _emCtx.measureText(text).width;
}
function _emLight(hex) {
  var n = parseInt(hex.slice(1), 16);
  return (0.299 * (n >> 16 & 255) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255 > 0.5;
}

// The emblem as an inline SVG string. small: use the 160px image (bracket, lists).
function emblemSvg(id, name, small, cls) {
  var s = EMBLEM_SLOTS[id];
  if (!s) return "";
  var out = '<svg class="' + (cls || "emb") + '" viewBox="0 0 512 512" aria-hidden="true">'
    + '<image href="' + emblemSrc(id, small) + '" width="512" height="512"/>';
  name = String(name || "").trim();
  if (name) {
    var x = s[0], y = s[1], w = s[2], h = s[3], a = s[4], b = s[5], light = _emLight(s[6]);
    var maxW = w * 0.86, fs = Math.min(h * 0.68, 44), minFs = h * 0.32;
    var tw = _emWidth(name, fs);
    if (tw > maxW) { fs = Math.max(minFs, fs * maxW / tw); tw = _emWidth(name, fs); }
    var fit = tw > maxW ? ' textLength="' + maxW.toFixed(1) + '" lengthAdjust="spacingAndGlyphs"' : "";
    var font = ' font-family="' + EMBLEM_FONT.replace(/"/g, "") + '" font-weight="800" font-size="' + fs.toFixed(1) + '"';
    var ink = light ? "#2b1d14" : "#f6ecd4", shade = light ? "rgba(255,255,255,.4)" : "rgba(0,0,0,.55)";
    var dy = (fs * 0.04).toFixed(1), t = _emText(name);
    function line(fill, off) {
      if (Math.abs(b) < 3) {
        return '<text x="0" y="' + off + '" dy="' + dy + '" fill="' + fill + '" text-anchor="middle" dominant-baseline="central"' + font + fit + ">" + t + "</text>";
      }
      return '<text fill="' + fill + '" dy="' + dy + '" dominant-baseline="central"' + font + ' transform="translate(0 ' + off + ')">'
        + '<textPath href="#' + pid + '" startOffset="50%" text-anchor="middle"' + fit + ">" + t + "</textPath></text>";
    }
    var pid = "emp" + (++_emSeq), L = w / 2;
    out += '<g transform="translate(' + x + " " + y + ") rotate(" + a + ')">';
    // ribbon bend: a quadratic through both ends and the middle of the banner
    if (Math.abs(b) >= 3) out += '<path id="' + pid + '" d="M' + (-L) + " " + b + " Q0 " + (-b) + " " + L + " " + b + '" fill="none"/>';
    out += line(shade, light ? 1 : 1.5) + line(ink, 0) + "</g>";
  }
  return out + "</svg>";
}
