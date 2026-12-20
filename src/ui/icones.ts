// Icônes fines d'un seul jeu (Lucide, open source, intégré au projet).
import { AlignLeft, Calendar, ChartNoAxesColumn, ChevronLeft, Cloud, CloudAlert, CloudCheck, CloudOff, CloudUpload, Download, ExternalLink, FileText, House, Layers, Minus, Pencil, Plus, Search, Settings, Square, SquareCheck, Video } from 'lucide';

type Noeud = [string, Record<string, string>][];
const JEU: Record<string, Noeud> = {
  House: House as Noeud,
  AlignLeft: AlignLeft as Noeud,
  Calendar: Calendar as Noeud,
  Square: Square as Noeud,
  Layers: Layers as Noeud,
  SquareCheck: SquareCheck as Noeud,
  Pencil: Pencil as Noeud,
  ChartNoAxesColumn: ChartNoAxesColumn as Noeud,
  Settings: Settings as Noeud,
  Search: Search as Noeud,
  Cloud: Cloud as Noeud,
  CloudAlert: CloudAlert as Noeud,
  CloudCheck: CloudCheck as Noeud,
  CloudOff: CloudOff as Noeud,
  CloudUpload: CloudUpload as Noeud,
  ChevronLeft: ChevronLeft as Noeud,
  Download: Download as Noeud,
  ExternalLink: ExternalLink as Noeud,
  FileText: FileText as Noeud,
  Minus: Minus as Noeud,
  Plus: Plus as Noeud,
  Video: Video as Noeud,
};

const NS = 'http://www.w3.org/2000/svg';

export function icone(nom: string, taille = 20): SVGSVGElement {
  const svg = document.createElementNS(NS, 'svg');
  for (const [k, v] of Object.entries({
    width: String(taille),
    height: String(taille),
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '1.75',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
  })) svg.setAttribute(k, v);
  for (const [tag, attrs] of JEU[nom] ?? []) {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    svg.append(el);
  }
  return svg;
}
