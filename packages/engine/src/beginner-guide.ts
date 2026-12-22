import type { Doc, NodeId } from "@vash/schema";

export interface BeginnerGuideTopic {
  id: string;
  title: string;
  what: string;
  why: string;
  how: readonly [string, string, string];
  tip: string;
}

export const BEGINNER_GUIDE_TOPICS: ReadonlyArray<BeginnerGuideTopic> = [
  {
    id: "canvas",
    title: "Your Canvas (Artboard)",
    what: "The white or coloured rectangle in the middle is your page. Anything placed inside it is included when you download or print.",
    why: "Choosing the right canvas size (like an Instagram post, Invitation, or Poster) ensures your words and photos never get cut off when you share them.",
    how: [
      "Click the empty background anywhere outside your boxes to see Canvas settings on the right.",
      "Pick a ready Occasion Template on the left rail, or change Background colour on the right.",
      "Made a mistake? Press Ctrl+Z (or Cmd+Z on Mac) anytime to undo step by step.",
    ],
    tip: "Everything you build saves automatically in this browser even without an account.",
  },
  {
    id: "occasion-templates",
    title: "Occasion Templates & Themes",
    what: "Ready-made designs organized by life events and businesses (Weddings, Birthdays, Festivals, Restaurants, Podcasts, and more), each with 5 switchable colour and font themes.",
    why: "Instead of staring at a blank page, you start with balanced spacing, matching fonts, and artwork that you can customize in seconds.",
    how: [
      "Click the Templates button in the left toolbar (or Add -> Templates on a phone) to browse all 15 occasions and domains.",
      "Click a theme pill like Botanical Ivory or Midnight Gold to preview how the mood changes.",
      "Click Use template to fill the page, then double-click any text to write your own words.",
    ],
    tip: "You can switch themes even after editing your text and your custom words stay intact.",
  },
  {
    id: "text",
    title: "Text & Headlines",
    what: "Text layers hold titles, dates, descriptions, and buttons you can type directly on the page.",
    why: "Clear size contrast (a large headline plus smaller readable details) helps viewers understand your message in two seconds.",
    how: [
      "Double-click any words on the page (or click Add Text on the left) to start typing.",
      "While a text box is selected, use the right panel to change Font, Size, Colour, or Alignment.",
      "Drag the side handles of a text box to make lines wrap cleanly.",
    ],
    tip: "Use the Contrast badge in the right panel to check that your words are easy to read.",
  },
  {
    id: "shape",
    title: "Shapes, Cards & Vectors",
    what: "Shapes are rectangles, circles, lines, badges, and illustrations (like flowers or icons) used as cards, frames, buttons, and accents.",
    why: "Soft cards, borders, and pastel accents organize your words into tidy sections and make invitations look finished.",
    how: [
      "Click any shape or flower motif on the canvas to select it and drag it where you want.",
      "In the right panel, change Fill colour (inside) and Border stroke (outline thickness).",
      "Drag Corner radius to turn sharp rectangles into soft rounded cards.",
    ],
    tip: "Open the Shapes tab on the left to search icons, arrows, banners, and botanical artwork.",
  },
  {
    id: "frame",
    title: "Photos & Picture Frames",
    what: "A Photo Frame is a window (square, circle, or arch) that holds a photograph neatly cropped to fit.",
    why: "Frames let you swap photos without breaking your layout, adjust zoom/crop, or apply film looks cleanly.",
    how: [
      "Open the Photos tab on the left and click a photo or drag your own image file onto any frame.",
      "Double-click inside a photo frame to pan or zoom the picture inside its border.",
      "Use Filters in the right panel to brighten, warm up, or style the photo.",
    ],
    tip: "Remove background turns portraits into clean transparent cutouts.",
  },
  {
    id: "layers",
    title: "Layers Stack (Front to Back)",
    what: "Layers work like clear plastic sheets stacked on top of each other: items higher in the Layers list sit in front.",
    why: "If text disappears behind a background card, or you need to click something covered up, the Layers panel lets you pick or reorder it.",
    how: [
      "Open Layers to see every piece of your design listed from top to bottom.",
      "Click the Eye icon to temporarily hide a layer, or Lock to stop accidental moves.",
      "Drag a layer up or down in the list (or use Bring forward) to change what sits on top.",
    ],
    tip: "Use Auto-name in the Layers panel to give messy layers clear human names automatically.",
  },
  {
    id: "arrange",
    title: "Align, Group & Spacing",
    what: "Alignment and Grouping tools line up multiple selected items cleanly or lock several elements together as one unit.",
    why: "Clean centering and equal spacing are the single biggest secret behind designs that look handcrafted and calm.",
    how: [
      "Hold Shift and click 2 or more layers (or drag a box around them) to select them together.",
      "Use Align center / middle buttons on the right panel to snap them neatly.",
      "Press Ctrl+G (Cmd+G on Mac) to Group selected layers so they move together.",
    ],
    tip: "Try Push overlaps or 12-col snap when items accidentally overlap each other.",
  },
  {
    id: "export",
    title: "Saving & Downloading",
    what: "Export turns your editable canvas into a crisp image (PNG, JPG, WebP), printable PDF, or scalable SVG.",
    why: "Use PNG for crisp graphics or transparent backgrounds, JPG for lightweight photos, and PDF for local printers or print shops.",
    how: [
      "Click Export in the top-right corner when your design looks ready.",
      "Choose PNG (2x scale is crisp for phones and Instagram) or PDF for printing.",
      "Check Print & Bleed inside Studio Hub anytime to verify inches, millimeters, and print clarity.",
    ],
    tip: "Press Present in the header to preview your pages full screen before exporting.",
  },
];

/** Returns the exact plain-English What / Why / How guide matching the user's current selection on canvas. */
export function beginnerGuideForSelection(doc: Doc, selection: readonly NodeId[]): BeginnerGuideTopic {
  if (selection.length > 1) return BEGINNER_GUIDE_TOPICS.find((t) => t.id === "arrange")!;
  if (selection.length === 1) {
    const node = doc.nodes[selection[0]!];
    if (node?.type === "text") return BEGINNER_GUIDE_TOPICS.find((t) => t.id === "text")!;
    if (node?.type === "frame") return BEGINNER_GUIDE_TOPICS.find((t) => t.id === "frame")!;
    if (node?.type === "shape" || node?.type === "sticker") return BEGINNER_GUIDE_TOPICS.find((t) => t.id === "shape")!;
  }
  if (doc.root.length === 0) return BEGINNER_GUIDE_TOPICS.find((t) => t.id === "occasion-templates")!;
  return BEGINNER_GUIDE_TOPICS[0]!;
}
