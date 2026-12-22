import type {
  AppConfig,
  CitationStyle,
  ColorTheme,
  Density,
  DocAlign,
  DocConfig,
  DocFont,
  Doc,
  DocKind,
  OutputFormat,
  PageSize,
  ReaderFont,
  ResolvedConverterSettings,
  ResolvedDocFormat,
  ResolvedReaderSettings,
  ResolvedSlideSettings,
  ThemeId,
} from '../types';
import { clamp } from './utils';

const CITATION_STYLES: CitationStyle[] = ['APA', 'MLA', 'Harvard', 'Chicago'];
const PAGE_SIZES: PageSize[] = ['Letter', 'A4'];
const DOC_FONTS: DocFont[] = ['serif', 'sans', 'mono'];
const DOC_ALIGNS: DocAlign[] = ['left', 'justify'];
const THEME_IDS: ThemeId[] = ['editorial', 'midnight', 'botanic', 'sunbeam', 'swiss'];
const DENSITIES: Density[] = ['concise', 'balanced', 'detailed'];
const OUTPUT_FORMATS: OutputFormat[] = ['docx', 'pdf', 'txt', 'md', 'html'];
const READER_FONTS: ReaderFont[] = ['sans', 'serif'];
const LINE_SPACINGS = [1, 1.15, 1.5, 2];
const COLOR_THEMES: ColorTheme[] = ['midnight', 'daylight', 'sage', 'ocean', 'lilac', 'ember'];

export const DEFAULT_CONFIG: AppConfig = {
  workspace: {
    ownerName: 'Maya Chen',
    theme: 'midnight',
  },
  documents: {
    mode: 'auto',
    pageSize: 'Letter',
    font: 'serif',
    fontSize: 12,
    lineSpacing: 1.5,
    margin: 1,
    align: 'left',
    citationStyle: 'APA',
    coverPage: false,
  },
  slides: {
    mode: 'auto',
    themeId: 'auto',
    density: 'balanced',
    maxSlides: 12,
    showSlideNumbers: true,
    showFooter: true,
    footerText: '',
  },
  reader: {
    mode: 'auto',
    font: 'sans',
    fontSize: 18,
    lineHeight: 1.8,
  },
  converter: {
    mode: 'auto',
    format: 'docx',
    pageSize: 'Letter',
    pageNumbers: true,
  },
};

/**
 * Smart, document-type-specific defaults used while the Documents
 * configuration is in "auto" mode.
 */
export const SMART_DOC_PRESETS: Record<DocKind, ResolvedDocFormat> = {
  essay: {
    pageSize: 'Letter',
    font: 'serif',
    fontSize: 12,
    lineSpacing: 2,
    margin: 1,
    align: 'justify',
    citationStyle: 'APA',
    coverPage: false,
  },
  lab: {
    pageSize: 'Letter',
    font: 'sans',
    fontSize: 11,
    lineSpacing: 1.5,
    margin: 1,
    align: 'left',
    citationStyle: 'APA',
    coverPage: false,
  },
  research: {
    pageSize: 'Letter',
    font: 'serif',
    fontSize: 12,
    lineSpacing: 2,
    margin: 1,
    align: 'left',
    citationStyle: 'APA',
    coverPage: true,
  },
  notes: {
    pageSize: 'A4',
    font: 'sans',
    fontSize: 11,
    lineSpacing: 1.5,
    margin: 0.75,
    align: 'left',
    citationStyle: 'APA',
    coverPage: false,
  },
  cover: {
    pageSize: 'Letter',
    font: 'serif',
    fontSize: 12,
    lineSpacing: 1.5,
    margin: 1,
    align: 'justify',
    citationStyle: 'APA',
    coverPage: true,
  },
  blank: {
    pageSize: 'Letter',
    font: 'sans',
    fontSize: 11,
    lineSpacing: 1.5,
    margin: 1,
    align: 'left',
    citationStyle: 'APA',
    coverPage: false,
  },
};

export const SMART_SLIDE_DEFAULTS: ResolvedSlideSettings = {
  themeId: 'auto',
  density: 'balanced',
  maxSlides: 12,
  showSlideNumbers: true,
  showFooter: true,
  footerText: '',
};

export const SMART_READER_DEFAULTS: ResolvedReaderSettings = {
  font: 'sans',
  fontSize: 18,
  lineHeight: 1.8,
};

export const SMART_CONVERTER_DEFAULTS: ResolvedConverterSettings = {
  format: 'docx',
  pageSize: 'Letter',
  pageNumbers: true,
};

function fieldsOf(format: ResolvedDocFormat | DocConfig): ResolvedDocFormat {
  return {
    pageSize: format.pageSize,
    font: format.font,
    fontSize: format.fontSize,
    lineSpacing: format.lineSpacing,
    margin: format.margin,
    align: format.align,
    citationStyle: format.citationStyle,
    coverPage: format.coverPage,
  };
}

export function resolveDocFormat(doc: Pick<Doc, 'format' | 'kind'>, config: AppConfig): ResolvedDocFormat {
  if (doc.format.mode === 'custom') return fieldsOf(doc.format);
  if (config.documents.mode === 'custom') return fieldsOf(config.documents);
  return { ...SMART_DOC_PRESETS[doc.kind] };
}

export function resolveSlideSettings(config: AppConfig): ResolvedSlideSettings {
  if (config.slides.mode === 'custom') {
    return {
      themeId: config.slides.themeId,
      density: config.slides.density,
      maxSlides: config.slides.maxSlides,
      showSlideNumbers: config.slides.showSlideNumbers,
      showFooter: config.slides.showFooter,
      footerText: config.slides.footerText,
    };
  }
  return { ...SMART_SLIDE_DEFAULTS };
}

export function resolveReaderSettings(config: AppConfig): ResolvedReaderSettings {
  if (config.reader.mode === 'custom') {
    return {
      font: config.reader.font,
      fontSize: config.reader.fontSize,
      lineHeight: config.reader.lineHeight,
    };
  }
  return { ...SMART_READER_DEFAULTS };
}

export function resolveConverterSettings(config: AppConfig): ResolvedConverterSettings {
  if (config.converter.mode === 'custom') {
    return {
      format: config.converter.format,
      pageSize: config.converter.pageSize,
      pageNumbers: config.converter.pageNumbers,
    };
  }
  return { ...SMART_CONVERTER_DEFAULTS };
}

export function autoDocConfigFor(kind: DocKind): DocConfig {
  return { mode: 'auto', ...SMART_DOC_PRESETS[kind] };
}

export function autoDocFormatFor(kind: DocKind): DocConfig {
  return autoDocConfigFor(kind);
}

export function lineSpacingLabel(value: number): string {
  if (value >= 1.95) return 'Double spaced';
  if (value === 1.5) return '1.5 spaced';
  if (value === 1.15) return '1.15 spaced';
  if (value <= 1.05) return 'Single spaced';
  return `${value} spaced`;
}

export function formatSummary(format: ResolvedDocFormat): string[] {
  return [
    format.pageSize,
    `${format.fontSize} pt ${format.font}`,
    lineSpacingLabel(format.lineSpacing),
    `${format.margin}" margins`,
    format.citationStyle,
  ];
}

export function fontCss(font: DocFont | ReaderFont): string {
  if (font === 'serif') return "'Fraunces Variable', Georgia, 'Times New Roman', serif";
  if (font === 'mono') return "'Courier New', ui-monospace, monospace";
  return "'DM Sans Variable', 'DM Sans', sans-serif";
}

export function fontExportName(font: DocFont): string {
  if (font === 'serif') return 'Georgia';
  if (font === 'mono') return 'Courier New';
  return 'Arial';
}

export function fontPdfName(font: DocFont): 'times' | 'helvetica' | 'courier' {
  if (font === 'serif') return 'times';
  if (font === 'mono') return 'courier';
  return 'helvetica';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

function pickNumber(value: unknown, fallback: number, min: number, max: number, step?: number): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  const clamped = clamp(n, min, max);
  if (!step) return clamped;
  return Math.round(clamped / step) * step;
}

function pickBool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function pickMode(value: unknown, fallback: 'auto' | 'custom'): 'auto' | 'custom' {
  return value === 'custom' || value === 'auto' ? value : fallback;
}

/** Merge untrusted JSON with the defaults and enforce valid ranges. */
export function sanitizeConfig(raw: unknown): AppConfig {
  const root = isRecord(raw) ? raw : {};
  const workspace = isRecord(root.workspace) ? root.workspace : {};
  const docs = isRecord(root.documents) ? root.documents : {};
  const slides = isRecord(root.slides) ? root.slides : {};
  const reader = isRecord(root.reader) ? root.reader : {};
  const converter = isRecord(root.converter) ? root.converter : {};
  const d = DEFAULT_CONFIG;

  const ownerName =
    typeof workspace.ownerName === 'string' && workspace.ownerName.trim()
      ? workspace.ownerName.trim().slice(0, 60)
      : d.workspace.ownerName;
  const theme = pick(workspace.theme, COLOR_THEMES, d.workspace.theme);

  const lineSpacingRaw = pickNumber(docs.lineSpacing, d.documents.lineSpacing, 1, 2);
  const lineSpacing = LINE_SPACINGS.reduce(
    (best, current) => (Math.abs(current - lineSpacingRaw) < Math.abs(best - lineSpacingRaw) ? current : best),
    d.documents.lineSpacing,
  );

  return {
    workspace: { ownerName, theme },
    documents: {
      mode: pickMode(docs.mode, d.documents.mode),
      pageSize: pick(docs.pageSize, PAGE_SIZES, d.documents.pageSize),
      font: pick(docs.font, DOC_FONTS, d.documents.font),
      fontSize: Math.round(pickNumber(docs.fontSize, d.documents.fontSize, 9, 18)),
      lineSpacing,
      margin: pickNumber(docs.margin, d.documents.margin, 0.5, 2, 0.25),
      align: pick(docs.align, DOC_ALIGNS, d.documents.align),
      citationStyle: pick(docs.citationStyle, CITATION_STYLES, d.documents.citationStyle),
      coverPage: pickBool(docs.coverPage, d.documents.coverPage),
    },
    slides: {
      mode: pickMode(slides.mode, d.slides.mode),
      themeId: pick(slides.themeId, [...THEME_IDS, 'auto'] as const, d.slides.themeId),
      density: pick(slides.density, DENSITIES, d.slides.density),
      maxSlides: Math.round(pickNumber(slides.maxSlides, d.slides.maxSlides, 5, 30)),
      showSlideNumbers: pickBool(slides.showSlideNumbers, d.slides.showSlideNumbers),
      showFooter: pickBool(slides.showFooter, d.slides.showFooter),
      footerText:
        typeof slides.footerText === 'string' ? slides.footerText.trim().slice(0, 80) : d.slides.footerText,
    },
    reader: {
      mode: pickMode(reader.mode, d.reader.mode),
      font: pick(reader.font, READER_FONTS, d.reader.font),
      fontSize: Math.round(pickNumber(reader.fontSize, d.reader.fontSize, 14, 26)),
      lineHeight: Number(pickNumber(reader.lineHeight, d.reader.lineHeight, 1.3, 2.4, 0.05).toFixed(2)),
    },
    converter: {
      mode: pickMode(converter.mode, d.converter.mode),
      format: pick(converter.format, OUTPUT_FORMATS, d.converter.format),
      pageSize: pick(converter.pageSize, PAGE_SIZES, d.converter.pageSize),
      pageNumbers: pickBool(converter.pageNumbers, d.converter.pageNumbers),
    },
  };
}

export function cloneDefaultConfig(): AppConfig {
  return sanitizeConfig(DEFAULT_CONFIG);
}

