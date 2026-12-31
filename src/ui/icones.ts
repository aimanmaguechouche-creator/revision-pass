// Icônes fines d'un seul jeu (Lucide, open source, intégré au projet).
import { ArrowRight, CalendarPlus, Sun, Scale, Folder, CircleHelp, Key, Gauge, User, History, Share, Import, RefreshCw, Info, Copy, Trash2, AlignLeft, Ban, Check, ChevronDown, Clock, ClipboardCheck, Lock, Moon, ChevronRight, Zap, Atom, Bone, BookOpen, Brain, Calendar, ChartNoAxesColumn, ChevronLeft, Cloud, CloudAlert, CloudCheck, CloudOff, CloudUpload, Dna, Download, Ellipsis, ExternalLink, FileText, GraduationCap, House, Layers, Maximize, Microscope, Minimize, Minus, NotebookPen, Pencil, Play, Plus, Search, Settings, Shapes, Sigma, SlidersHorizontal, SquareCheck, Trash, Undo2, Video, X } from 'lucide';

type Noeud = [string, Record<string, string>][];
const JEU: Record<string, Noeud> = {
  ArrowRight: ArrowRight as Noeud,
  CalendarPlus: CalendarPlus as Noeud,
  House: House as Noeud,
  Check: Check as Noeud,
  Ban: Ban as Noeud,
  ChevronDown: ChevronDown as Noeud,
  Clock: Clock as Noeud,
  ClipboardCheck: ClipboardCheck as Noeud,
  Lock: Lock as Noeud,
  Moon: Moon as Noeud,
  ChevronRight: ChevronRight as Noeud,
  Zap: Zap as Noeud,
  AlignLeft: AlignLeft as Noeud,
  Calendar: Calendar as Noeud,
  BookOpen: BookOpen as Noeud,
  Maximize: Maximize as Noeud,
  Minimize: Minimize as Noeud,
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
  Atom: Atom as Noeud,
  Bone: Bone as Noeud,
  Brain: Brain as Noeud,
  Dna: Dna as Noeud,
  Ellipsis: Ellipsis as Noeud,
  GraduationCap: GraduationCap as Noeud,
  Microscope: Microscope as Noeud,
  NotebookPen: NotebookPen as Noeud,
  Play: Play as Noeud,
  Shapes: Shapes as Noeud,
  Sigma: Sigma as Noeud,
  SlidersHorizontal: SlidersHorizontal as Noeud,
  Trash: Trash as Noeud,
  Undo2: Undo2 as Noeud,
  X: X as Noeud,
  Sun: Sun as Noeud,
  Scale: Scale as Noeud,
  Folder: Folder as Noeud,
  CircleHelp: CircleHelp as Noeud,
  Key: Key as Noeud,
  Gauge: Gauge as Noeud,
  User: User as Noeud,
  History: History as Noeud,
  Share: Share as Noeud,
  Import: Import as Noeud,
  RefreshCw: RefreshCw as Noeud,
  Info: Info as Noeud,
  Copy: Copy as Noeud,
  Trash2: Trash2 as Noeud,
  // Deux dessins de l'utilisateur (docs/style.md) : ni la reproduction ni l'abdomen n'ont d'icône dans Lucide.
  Reproduction: [['circle', { cx: '12', cy: '12', r: '9.5' }], ['circle', { cx: '12', cy: '8.7', r: '2.7' }], ['circle', { cx: '8.9', cy: '14', r: '2.7' }], ['circle', { cx: '15.1', cy: '14', r: '2.7' }]],
  Abdomen: [['path', { d: 'M8 2v5c0 1.5-.6 2.5-1.7 3.8C5 12.3 4 13.8 4 16v5h4v-3.5c0-1 .8-1.5 1.8-1.1 1.2.5 2.3.7 3.7.7 4 0 7-3.1 7-7.3C20.5 6.5 18.6 4.5 16.2 4.5 14.4 4.5 13 5.6 12 7V2' }]],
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
