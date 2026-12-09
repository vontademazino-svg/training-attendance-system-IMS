// =====================================================================
// 3D ICONS for the dashboard (drawn here, no outside images).
// Each icon is a soft "clay" tile with depth, a light reflection and a
// shadow, in the system colours, with a white symbol on top.
//   icon3d("calendar", "blue", 56) → an <svg> element
// =====================================================================

const ICON3D_TONES = {
    blue:  ["#6aa6e8", "#2f6fb3", "#1f5592"],   // sky blue (accent)
    navy:  ["#4a6fae", "#1d3a6e", "#132a52"],   // uniform navy
    green: ["#6cc59a", "#2f8a5f", "#226a48"],   // present / approved
    amber: ["#f4c66b", "#d89a2b", "#b07a17"],   // waiting
    teal:  ["#6fd0d6", "#2a9aa3", "#1d7880"],
    rose:  ["#f09a9a", "#c95a5a", "#a24343"]
};

// White symbols, drawn on a 64 × 64 grid (centre 32, 32)
const ICON3D_GLYPHS = {
    calendar:
        '<rect x="19" y="22" width="26" height="23" rx="4" fill="#fff"/>' +
        '<rect x="19" y="22" width="26" height="7" rx="3" fill="#dbe8f7"/>' +
        '<rect x="24" y="18" width="3" height="8" rx="1.5" fill="#fff"/>' +
        '<rect x="37" y="18" width="3" height="8" rx="1.5" fill="#fff"/>' +
        '<g fill="currentColor" opacity=".55"><circle cx="25.5" cy="34" r="2"/><circle cx="32" cy="34" r="2"/>' +
        '<circle cx="38.5" cy="34" r="2"/><circle cx="25.5" cy="40" r="2"/><circle cx="32" cy="40" r="2"/></g>',
    people:
        '<circle cx="26" cy="26" r="5.5" fill="#fff"/>' +
        '<path d="M16 44c0-6.5 4.5-10 10-10s10 3.5 10 10z" fill="#fff"/>' +
        '<circle cx="39.5" cy="28" r="4.5" fill="#dbe8f7"/>' +
        '<path d="M33 44c.6-5.6 3.2-8.4 6.5-8.4 4.2 0 8.5 2.8 8.5 8.4z" fill="#dbe8f7"/>',
    photo:
        '<rect x="17" y="20" width="30" height="24" rx="4" fill="#fff"/>' +
        '<circle cx="38.5" cy="27.5" r="3" fill="#f4c66b"/>' +
        '<path d="M20 41l8-9 6 6 4-4 6 7z" fill="currentColor" opacity=".55"/>',
    folder:
        '<path d="M16 24a3 3 0 0 1 3-3h8l3 3h15a3 3 0 0 1 3 3v14a3 3 0 0 1-3 3H19a3 3 0 0 1-3-3z" fill="#dbe8f7"/>' +
        '<path d="M16 29a3 3 0 0 1 3-3h26a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H19a3 3 0 0 1-3-3z" fill="#fff"/>',
    check:
        '<circle cx="32" cy="32" r="13" fill="#fff"/>' +
        '<path d="M25.5 32.5l4.5 4.5 8.5-9" fill="none" stroke="currentColor" stroke-width="3.6" ' +
        'stroke-linecap="round" stroke-linejoin="round" opacity=".8"/>',
    clock:
        '<circle cx="32" cy="32" r="13" fill="#fff"/>' +
        '<path d="M32 24.5V32l5 3.5" fill="none" stroke="currentColor" stroke-width="3.2" ' +
        'stroke-linecap="round" stroke-linejoin="round" opacity=".8"/>',
    target:
        '<circle cx="32" cy="32" r="13" fill="#fff"/>' +
        '<circle cx="32" cy="32" r="8.5" fill="currentColor" opacity=".35"/>' +
        '<circle cx="32" cy="32" r="4" fill="#fff"/>',
    coins:
        '<ellipse cx="32" cy="40" rx="11" ry="4" fill="#dbe8f7"/>' +
        '<rect x="21" y="33" width="22" height="7" fill="#dbe8f7"/>' +
        '<ellipse cx="32" cy="33" rx="11" ry="4" fill="#fff"/>' +
        '<rect x="21" y="26" width="22" height="7" fill="#fff"/>' +
        '<ellipse cx="32" cy="26" rx="11" ry="4" fill="#fff"/>' +
        '<ellipse cx="32" cy="26" rx="6" ry="1.8" fill="currentColor" opacity=".3"/>',
    file:
        '<path d="M22 17h14l8 8v20a3 3 0 0 1-3 3H22a3 3 0 0 1-3-3V20a3 3 0 0 1 3-3z" fill="#fff"/>' +
        '<path d="M36 17v6a2 2 0 0 0 2 2h6z" fill="#dbe8f7"/>' +
        '<g fill="currentColor" opacity=".45"><rect x="24" y="30" width="15" height="2.5" rx="1.2"/>' +
        '<rect x="24" y="36" width="11" height="2.5" rx="1.2"/></g>',
    chart:
        '<rect x="19" y="33" width="6" height="12" rx="2" fill="#fff"/>' +
        '<rect x="29" y="25" width="6" height="20" rx="2" fill="#fff"/>' +
        '<rect x="39" y="19" width="6" height="26" rx="2" fill="#dbe8f7"/>',
    heart:
        '<path d="M32 45s-13-7.6-13-16.4A7.1 7.1 0 0 1 32 24.6a7.1 7.1 0 0 1 13 4C45 37.4 32 45 32 45z" fill="#fff"/>',
    leaf:
        '<path d="M21 43c0-14 9-22 24-23 0 15-8 24-22 24" fill="#fff"/>' +
        '<path d="M22 43c5-7 10-12 17-16" fill="none" stroke="currentColor" stroke-width="2.4" ' +
        'stroke-linecap="round" opacity=".5"/>',
    truck:
        '<rect x="15" y="24" width="21" height="15" rx="2.5" fill="#fff"/>' +
        '<path d="M36 28h6l5 5v6H36z" fill="#dbe8f7"/>' +
        '<circle cx="22" cy="41" r="3.5" fill="#fff" stroke="currentColor" stroke-width="2" stroke-opacity=".5"/>' +
        '<circle cx="41" cy="41" r="3.5" fill="#fff" stroke="currentColor" stroke-width="2" stroke-opacity=".5"/>',
    book:
        '<path d="M32 23c-4-3-9-3-14-2v21c5-1 10-1 14 2z" fill="#fff"/>' +
        '<path d="M32 23c4-3 9-3 14-2v21c-5-1-10-1-14 2z" fill="#dbe8f7"/>',
    shield:
        '<path d="M32 17l12 4.5v9c0 8-5.4 13.6-12 16-6.6-2.4-12-8-12-16v-9z" fill="#fff"/>' +
        '<path d="M27 31.5l3.5 3.5 6.5-7" fill="none" stroke="currentColor" stroke-width="3" ' +
        'stroke-linecap="round" stroke-linejoin="round" opacity=".7"/>',
    plus:
        '<circle cx="32" cy="32" r="13" fill="#fff"/>' +
        '<path d="M32 25.5v13M25.5 32h13" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" opacity=".8"/>'
};

let icon3dCounter = 0;

function icon3d(name, tone, size) {
    const c = ICON3D_TONES[tone] || ICON3D_TONES.blue;
    const id = "i3d" + (++icon3dCounter);
    const glyph = ICON3D_GLYPHS[name] || ICON3D_GLYPHS.chart;
    const holder = document.createElement("span");
    holder.className = "icon3d";
    holder.setAttribute("aria-hidden", "true");
    holder.innerHTML =
        '<svg viewBox="0 0 64 64" width="' + (size || 56) + '" height="' + (size || 56) + '" style="color:' + c[2] + '">' +
        '<defs>' +
        '<linearGradient id="' + id + 'g" x1="0" y1="0" x2="1" y2="1">' +
        '<stop offset="0" stop-color="' + c[0] + '"/><stop offset="1" stop-color="' + c[1] + '"/></linearGradient>' +
        '<linearGradient id="' + id + 's" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>' +
        '<filter id="' + id + 'f" x="-20%" y="-20%" width="140%" height="150%">' +
        '<feDropShadow dx="0" dy="2.2" stdDeviation="1.4" flood-color="' + c[2] + '" flood-opacity=".45"/></filter>' +
        '</defs>' +
        // shadow on the "floor"
        '<ellipse cx="32" cy="58" rx="19" ry="3.2" fill="' + c[2] + '" opacity=".22"/>' +
        // the side (depth) of the tile
        '<rect x="6" y="9" width="52" height="47" rx="15" fill="' + c[2] + '"/>' +
        // the face of the tile
        '<rect x="6" y="5" width="52" height="47" rx="15" fill="url(#' + id + 'g)"/>' +
        // light reflection
        '<rect x="10" y="8" width="44" height="20" rx="10" fill="url(#' + id + 's)"/>' +
        '<g transform="translate(0 -3.5)" filter="url(#' + id + 'f)">' + glyph + '</g>' +
        '</svg>';
    return holder;
}

// The icon and colour for each kind of activity
const TYPE_ICON = {
    training:     ["book", "blue"],
    distribution: ["truck", "navy"],
    health:       ["heart", "rose"],
    education:    ["book", "teal"],
    relief:       ["shield", "amber"],
    environment:  ["leaf", "green"],
    volunteer:    ["people", "blue"],
    meeting:      ["calendar", "navy"],
    other:        ["file", "teal"]
};
