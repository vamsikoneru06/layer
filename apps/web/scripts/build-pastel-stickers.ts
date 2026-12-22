/**
 * Writes 33 crisp pastel bold-outline SVG stickers (200x200) matching the VASH hand-drawn aesthetic.
 *   corepack pnpm --filter @vash/web exec tsx scripts/build-pastel-stickers.ts
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const OUT = join(import.meta.dirname, "..", "public", "stickers");
mkdirSync(OUT, { recursive: true });

const svgWrap = (inner: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200" fill="none">${inner}</svg>`;

const S = `stroke="#141416" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"`;
const S5 = `stroke="#141416" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"`;

const STICKERS: Record<string, string> = {
  // Botanical & Nature
  "pastel-daisy": svgWrap(
    `<path d="M100 108V174" ${S}/><path d="M100 150C78 148 66 132 68 118C86 118 98 130 100 150Z" fill="#BBF7D0" ${S5}/>` +
      `<ellipse cx="100" cy="48" rx="16" ry="24" fill="#FFFFFF" ${S5}/><ellipse cx="100" cy="112" rx="16" ry="24" fill="#FFFFFF" ${S5}/>` +
      `<ellipse cx="68" cy="80" rx="24" ry="16" fill="#FFFFFF" ${S5}/><ellipse cx="132" cy="80" rx="24" ry="16" fill="#FFFFFF" ${S5}/>` +
      `<ellipse cx="76" cy="56" rx="16" ry="20" transform="rotate(-45 76 56)" fill="#FFFBEB" ${S5}/>` +
      `<ellipse cx="124" cy="56" rx="16" ry="20" transform="rotate(45 124 56)" fill="#FFFBEB" ${S5}/>` +
      `<ellipse cx="76" cy="104" rx="16" ry="20" transform="rotate(45 76 104)" fill="#FFFBEB" ${S5}/>` +
      `<ellipse cx="124" cy="104" rx="16" ry="20" transform="rotate(-45 124 104)" fill="#FFFBEB" ${S5}/>` +
      `<circle cx="100" cy="80" r="20" fill="#FDE047" ${S}/>`,
  ),
  "pastel-sunflower": svgWrap(
    `<path d="M100 118V176" ${S}/><path d="M100 156C124 156 136 140 134 124C116 124 104 136 100 156Z" fill="#86EFAC" ${S5}/>` +
      `<circle cx="100" cy="40" r="14" fill="#FACC15" ${S5}/><circle cx="100" cy="124" r="14" fill="#FACC15" ${S5}/>` +
      `<circle cx="58" cy="82" r="14" fill="#FACC15" ${S5}/><circle cx="142" cy="82" r="14" fill="#FACC15" ${S5}/>` +
      `<circle cx="70" cy="52" r="14" fill="#FDE047" ${S5}/><circle cx="130" cy="52" r="14" fill="#FDE047" ${S5}/>` +
      `<circle cx="70" cy="112" r="14" fill="#FDE047" ${S5}/><circle cx="130" cy="112" r="14" fill="#FDE047" ${S5}/>` +
      `<circle cx="100" cy="82" r="28" fill="#92400E" ${S}/><circle cx="92" cy="76" r="3" fill="#FEF3C7"/><circle cx="108" cy="86" r="3" fill="#FEF3C7"/>`,
  ),
  "pastel-sakura": svgWrap(
    `<path d="M34 154Q96 116 168 46" ${S}/>` +
      `<circle cx="78" cy="86" r="22" fill="#FECDD3" ${S5}/><circle cx="78" cy="86" r="7" fill="#FB7185"/>` +
      `<circle cx="128" cy="72" r="19" fill="#FFE4E6" ${S5}/><circle cx="128" cy="72" r="6" fill="#FB7185"/>` +
      `<circle cx="144" cy="124" r="16" fill="#FECDD3" ${S5}/><circle cx="144" cy="124" r="5" fill="#FB7185"/>` +
      `<path d="M104 108C98 92 108 78 120 76" ${S5}/>`,
  ),
  "pastel-lavender": svgWrap(
    `<path d="M100 44V176" ${S}/><path d="M100 144C78 142 66 126 70 112C86 114 96 126 100 144Z" fill="#BBF7D0" ${S5}/>` +
      `<ellipse cx="86" cy="54" rx="10" ry="14" transform="rotate(-24 86 54)" fill="#F5CED6" ${S5}/>` +
      `<ellipse cx="114" cy="54" rx="10" ry="14" transform="rotate(24 114 54)" fill="#F5CED6" ${S5}/>` +
      `<ellipse cx="84" cy="82" rx="11" ry="15" transform="rotate(-24 84 82)" fill="#FBCFE8" ${S5}/>` +
      `<ellipse cx="116" cy="82" rx="11" ry="15" transform="rotate(24 116 82)" fill="#FBCFE8" ${S5}/>` +
      `<ellipse cx="100" cy="36" rx="11" ry="14" fill="#FDA4AF" ${S5}/>`,
  ),
  "pastel-monstera": svgWrap(
    `<path d="M100 176V90" ${S}/>` +
      `<path d="M100 32C64 32 40 62 42 100C44 134 72 152 100 144C128 152 156 134 158 100C160 62 136 32 100 32Z" fill="#86EFAC" ${S}/>` +
      `<path d="M46 84H78M122 84H154M52 114H82M118 114H148" stroke="#FAF7F2" stroke-width="7" stroke-linecap="round"/>` +
      `<path d="M100 50V140" stroke="#141416" stroke-width="5" stroke-linecap="round"/>`,
  ),
  "pastel-cactus": svgWrap(
    `<rect x="64" y="132" width="72" height="40" rx="8" fill="#FDBA74" ${S}/><rect x="56" y="124" width="88" height="14" rx="6" fill="#FB923C" ${S5}/>` +
      `<path d="M84 124V58A16 16 0 0 1 116 58V124Z" fill="#86EFAC" ${S}/>` +
      `<path d="M84 96H68A12 12 0 0 1 56 84V70A10 10 0 0 1 76 70V84H84" fill="#BBF7D0" ${S5}/>` +
      `<path d="M116 88H132A12 12 0 0 0 144 76V62A10 10 0 0 0 124 62V76H116" fill="#BBF7D0" ${S5}/>` +
      `<circle cx="100" cy="36" r="10" fill="#FECDD3" ${S5}/>`,
  ),
  "pastel-mushroom": svgWrap(
    `<path d="M80 108H120L128 168A8 8 0 0 1 120 176H80A8 8 0 0 1 72 168Z" fill="#FEF3C7" ${S}/>` +
      `<path d="M36 112C36 62 66 36 100 36C134 36 164 62 164 112Z" fill="#FCA5A5" ${S}/>` +
      `<circle cx="72" cy="76" r="10" fill="#FFFBEB"/><circle cx="122" cy="68" r="12" fill="#FFFBEB"/><circle cx="136" cy="94" r="7" fill="#FFFBEB"/>`,
  ),

  // Wedding, Love & Family
  "occ-rings": svgWrap(
    `<circle cx="78" cy="112" r="38" stroke="#141416" stroke-width="10"/><circle cx="78" cy="112" r="38" stroke="#FACC15" stroke-width="4.5"/>` +
      `<circle cx="122" cy="112" r="38" stroke="#141416" stroke-width="10"/><circle cx="122" cy="112" r="38" stroke="#FDE047" stroke-width="4.5"/>` +
      `<polygon points="100,44 116,58 100,72 84,58" fill="#BAE6FD" ${S5}/><path d="M100 28V36M72 34L77 39M128 34L123 39" ${S5}/>`,
  ),
  "occ-wax-letter": svgWrap(
    `<rect x="30" y="54" width="140" height="96" rx="14" fill="#FAF7F2" ${S}/>` +
      `<path d="M34 58L100 108L166 58" ${S}/><circle cx="100" cy="108" r="18" fill="#FDA4AF" ${S5}/><path d="M94 108L100 114L108 102" ${S5}/>`,
  ),
  "occ-champagne": svgWrap(
    `<path d="M54 44H88L84 90A17 17 0 0 1 58 90Z" fill="#FEF08A" ${S5}/><path d="M71 106V154M56 156H86" ${S5}/>` +
      `<path d="M112 44H146L142 90A17 17 0 0 1 116 90Z" fill="#FECDD3" ${S5}/><path d="M129 106V154M114 156H144" ${S5}/>` +
      `<circle cx="96" cy="28" r="4" fill="#FACC15"/><circle cx="108" cy="22" r="3" fill="#FACC15"/>`,
  ),
  "occ-dove": svgWrap(
    `<path d="M46 116C56 76 92 64 116 86C136 62 158 70 158 92C146 124 112 146 70 142L46 154L54 134C42 128 42 120 46 116Z" fill="#FFFFFF" ${S}/>` +
      `<path d="M158 88L172 82M116 86C106 56 80 42 62 46C68 68 84 82 104 92" ${S5}/><path d="M162 94C170 100 178 96 178 88" stroke="#4ADE80" stroke-width="5" stroke-linecap="round"/><circle cx="144" cy="84" r="3.5" fill="#141416"/>`,
  ),
  "occ-floral-heart": svgWrap(
    `<path d="M100 162C100 162 36 122 36 78A34 34 0 0 1 100 62A34 34 0 0 1 164 78C164 122 100 162 100 162Z" fill="#FECDD3" ${S}/>` +
      `<circle cx="46" cy="68" r="12" fill="#FFFBEB" ${S5}/><circle cx="154" cy="68" r="12" fill="#BBF7D0" ${S5}/><circle cx="100" cy="48" r="10" fill="#FDE68A" ${S5}/>`,
  ),

  // Birthday, Graduation & Parties
  "occ-tier-cake": svgWrap(
    `<rect x="44" y="114" width="112" height="50" rx="12" fill="#FECDD3" ${S}/>` +
      `<rect x="64" y="74" width="72" height="40" rx="10" fill="#FEF3C7" ${S}/>` +
      `<path d="M84 74V52M100 74V46M116 74V52" ${S5}/><circle cx="84" cy="44" r="5" fill="#FACC15"/><circle cx="100" cy="38" r="5" fill="#FB923C"/><circle cx="116" cy="44" r="5" fill="#FACC15"/>` +
      `<path d="M48 134Q68 148 88 134T128 134T154 134" ${S5}/>`,
  ),
  "occ-balloons": svgWrap(
    `<ellipse cx="68" cy="76" rx="28" ry="34" fill="#FECDD3" ${S}/><ellipse cx="132" cy="84" rx="28" ry="34" fill="#BAE6FD" ${S}/>` +
      `<ellipse cx="100" cy="58" rx="30" ry="36" fill="#FDE68A" ${S}/>` +
      `<path d="M68 110Q78 142 96 172M132 118Q120 146 102 172M100 94V174" ${S5}/>`,
  ),
  "occ-popper": svgWrap(
    `<polygon points="44,160 76,82 122,128" fill="#FDE047" ${S}/>` +
      `<path d="M60 120L88 148M70 100L106 136" ${S5}/><circle cx="128" cy="64" r="7" fill="#FB7185"/><circle cx="152" cy="96" r="7" fill="#4ADE80"/><circle cx="106" cy="46" r="6" fill="#38BDF8"/>` +
      `<path d="M126 84L146 66M142 114L168 112" ${S5}/>`,
  ),
  "occ-party-hat": svgWrap(
    `<polygon points="100,36 46,158 154,158" fill="#BAE6FD" ${S}/><circle cx="100" cy="34" r="14" fill="#FECDD3" ${S5}/>` +
      `<path d="M74 96H126M58 132H142" stroke="#FACC15" stroke-width="8" stroke-linecap="round"/><ellipse cx="100" cy="158" rx="54" ry="10" fill="#FFFBEB" ${S5}/>`,
  ),
  "occ-wrapped-gift": svgWrap(
    `<rect x="44" y="84" width="112" height="82" rx="12" fill="#FECDD3" ${S}/><rect x="36" y="64" width="128" height="26" rx="8" fill="#FFE4E6" ${S}/>` +
      `<rect x="90" y="64" width="20" height="102" fill="#FACC15" ${S5}/><path d="M100 64C76 34 54 44 68 64M100 64C124 34 146 44 132 64" fill="#FDE047" ${S5}/>`,
  ),
  "occ-bunting": svgWrap(
    `<path d="M24 54Q100 84 176 54" ${S}/><polygon points="36,59 68,67 48,108" fill="#FECDD3" ${S5}/><polygon points="82,70 118,70 100,114" fill="#FDE68A" ${S5}/><polygon points="132,67 164,59 152,108" fill="#BBF7D0" ${S5}/>`,
  ),
  "occ-grad-cap": svgWrap(
    `<polygon points="100,48 28,84 100,120 172,84" fill="#18181B" ${S}/>` +
      `<path d="M56 100V136C56 150 144 150 144 136V100" fill="#3F3F46" ${S}/>` +
      `<path d="M158 92V140" stroke="#FACC15" stroke-width="6" stroke-linecap="round"/><circle cx="158" cy="144" r="7" fill="#FACC15"/>`,
  ),
  "occ-diploma": svgWrap(
    `<rect x="34" y="76" width="132" height="48" rx="22" fill="#FAF7F2" ${S}/>` +
      `<rect x="86" y="74" width="28" height="52" rx="6" fill="#F59E0B" ${S5}/><path d="M92 126L84 158L100 146L116 158L108 126" fill="#FACC15" ${S5}/>`,
  ),
  "occ-rosette": svgWrap(
    `<path d="M74 128L62 176L86 164L96 176V132M126 128L138 176L114 164L104 176V132" fill="#BAE6FD" ${S5}/>` +
      `<circle cx="100" cy="84" r="46" fill="#FDE047" ${S}/><circle cx="100" cy="84" r="30" fill="#FFFBEB" ${S5}/>` +
      `<polygon points="100,64 106,77 120,79 110,88 112,102 100,95 88,102 90,88 80,79 94,77" fill="#F59E0B"/>`,
  ),

  // Festivals & Baby Shower
  "occ-diya": svgWrap(
    `<path d="M100 38C116 58 116 78 100 88C84 78 84 58 100 38Z" fill="#FDE047" ${S5}/>` +
      `<path d="M36 98H164C158 144 134 164 100 164C66 164 42 144 36 98Z" fill="#FDBA74" ${S}/>` +
      `<ellipse cx="100" cy="98" rx="64" ry="12" fill="#FED7AA" ${S5}/>`,
  ),
  "occ-lantern": svgWrap(
    `<path d="M100 22V44" ${S}/><rect x="74" y="44" width="52" height="14" rx="5" fill="#18181B" ${S5}/>` +
      `<ellipse cx="100" cy="108" rx="48" ry="52" fill="#FDE68A" ${S}/>` +
      `<ellipse cx="100" cy="108" rx="22" ry="52" stroke="#F59E0B" stroke-width="5"/><rect x="74" y="156" width="52" height="14" rx="5" fill="#18181B" ${S5}/>`,
  ),
  "occ-mandala": svgWrap(
    `<circle cx="100" cy="100" r="64" fill="#FAF7F2" ${S}/><circle cx="100" cy="100" r="46" fill="#FDE68A" ${S5}/>` +
      `<polygon points="100,48 116,84 152,100 116,116 100,152 84,116 48,100 84,84" fill="#FECDD3" ${S5}/><circle cx="100" cy="100" r="14" fill="#FFFFFF" ${S5}/>`,
  ),
  "occ-rattle": svgWrap(
    `<circle cx="122" cy="78" r="34" fill="#FECDD3" ${S}/><path d="M98 102L58 142" stroke="#141416" stroke-width="10" stroke-linecap="round"/>` +
      `<circle cx="52" cy="148" r="14" fill="#BBF7D0" ${S5}/><path d="M100 66L134 100" stroke="#FFFBEB" stroke-width="7" stroke-linecap="round"/>`,
  ),
  "occ-onesie": svgWrap(
    `<path d="M72 44H128L162 72L144 96L134 88V148C134 162 114 170 100 170C86 170 66 162 66 148V88L56 96L38 72Z" fill="#BAE6FD" ${S}/>` +
      `<circle cx="100" cy="104" r="14" fill="#FECDD3" ${S5}/>`,
  ),

  // Cafe, Travel & Creative Pastel Craft
  "pastel-croissant": svgWrap(
    `<path d="M36 126C36 86 68 62 100 62C132 62 164 86 164 126C164 142 146 150 132 138C124 146 112 148 100 144C88 148 76 146 68 138C54 150 36 142 36 126Z" fill="#FDBA74" ${S}/>` +
      `<path d="M78 66L68 138M122 66L132 138" ${S5}/>`,
  ),
  "pastel-boba": svgWrap(
    `<path d="M114 28L104 64" stroke="#141416" stroke-width="8" stroke-linecap="round"/><rect x="54" y="64" width="92" height="16" rx="8" fill="#BBF7D0" ${S5}/>` +
      `<path d="M62 80H138L128 164A12 12 0 0 1 116 174H84A12 12 0 0 1 72 164Z" fill="#FEF3C7" ${S}/>` +
      `<circle cx="84" cy="154" r="7" fill="#18181B"/><circle cx="100" cy="158" r="7" fill="#18181B"/><circle cx="116" cy="154" r="7" fill="#18181B"/>`,
  ),
  "pastel-teapot": svgWrap(
    `<ellipse cx="104" cy="116" rx="50" ry="44" fill="#BBF7D0" ${S}/><circle cx="104" cy="64" r="12" fill="#FECDD3" ${S5}/>` +
      `<path d="M56 106L34 86M152 94C172 94 176 132 152 134" ${S}/><rect x="74" y="72" width="60" height="12" rx="6" fill="#FFFFFF" ${S5}/>`,
  ),
  "pastel-suitcase": svgWrap(
    `<path d="M78 64V48A8 8 0 0 1 86 40H114A8 8 0 0 1 122 48V64" ${S}/>` +
      `<rect x="38" y="64" width="124" height="96" rx="18" fill="#FDE68A" ${S}/>` +
      `<path d="M72 64V160M128 64V160" ${S5}/><rect x="86" y="102" width="28" height="20" rx="4" fill="#FECDD3" ${S5}/>`,
  ),
  "pastel-palette": svgWrap(
    `<path d="M100 40C56 40 32 72 34 108C36 144 68 164 100 156C116 152 114 134 128 130C144 126 168 122 168 96C168 62 138 40 100 40Z" fill="#FAF7F2" ${S}/>` +
      `<circle cx="68" cy="86" r="11" fill="#FECDD3" ${S5}/><circle cx="100" cy="68" r="11" fill="#FDE047" ${S5}/><circle cx="132" cy="84" r="11" fill="#BBF7D0" ${S5}/><circle cx="72" cy="122" r="10" fill="#BAE6FD" ${S5}/>`,
  ),
  "pastel-headphones": svgWrap(
    `<path d="M44 114V100A56 56 0 0 1 156 100V114" stroke="#141416" stroke-width="10" stroke-linecap="round"/>` +
      `<rect x="30" y="104" width="26" height="52" rx="12" fill="#FECDD3" ${S}/><rect x="144" y="104" width="26" height="52" rx="12" fill="#BAE6FD" ${S}/>`,
  ),
};

for (const [slug, content] of Object.entries(STICKERS)) {
  writeFileSync(join(OUT, `${slug}.svg`), content, "utf8");
}
console.log(`Wrote ${Object.keys(STICKERS).length} pastel outline SVG stickers.`);
