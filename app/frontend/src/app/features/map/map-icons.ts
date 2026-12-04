import { House, Leaf, LucideIconData, MapPin, School, TriangleAlert } from 'lucide-angular';

/**
 * Lucide icons as raw SVG elements, for the DOM markers MapLibre owns (outside Angular
 * templates). Same stroke as <ui-icon> (1.75 px), always aria-hidden.
 */
const ICONS: Record<string, LucideIconData> = {
  leaf: Leaf,
  'triangle-alert': TriangleAlert,
  house: House,
  school: School,
  'map-pin': MapPin,
};

const SVG_NS = 'http://www.w3.org/2000/svg';

export function iconSvg(name: keyof typeof ICONS | string, size = 18, stroke = 1.75): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  for (const [k, v] of Object.entries({
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': stroke,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
    focusable: 'false',
  })) {
    svg.setAttribute(k, String(v));
  }
  for (const [tag, attrs] of ICONS[name] ?? ICONS['map-pin']) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    svg.appendChild(el);
  }
  return svg;
}
