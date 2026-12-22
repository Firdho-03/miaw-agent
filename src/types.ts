export type CitationStyle = 'APA' | 'MLA' | 'Harvard' | 'Chicago';
export type PageSize = 'Letter' | 'A4';
export type DocFont = 'serif' | 'sans' | 'mono';
export type DocAlign = 'left' | 'justify';
export type DocKind = 'essay' | 'lab' | 'research' | 'notes' | 'cover' | 'blank';

export interface DocFormat {
  mode: 'auto' | 'custom';
  pageSize: PageSize;
  font: DocFont;
  fontSize: number;
  lineSpacing: number;
  margin: number;
  align: DocAlign;
  citationStyle: CitationStyle;
  coverPage: boolean;
}

export type ResolvedDocFormat = Omit<DocFormat, 'mode'>;

export interface Source {
  id: string;
  authors: string;
  year: string;
  title: string;
  source: string;
  url: string;
}

export interface Doc {
  id: string;
  title: string;
  kind: DocKind;
  course: string;
  author: string;
  instructor: string;
  date: string;
  content: string;
  format: DocFormat;
  wordTarget: number | null;
  taskIds?: string[];
  /** Provider and model that made this document, if AI wrote it. */
  ai?: string;
  sources?: Source[];
  createdAt: string;
  updatedAt: string;
}

export type SlideLayout = 'cover' | 'section' | 'bullets' | 'twoCol' | 'quote' | 'stat' | 'closing';
export type ThemeId = 'editorial' | 'midnight' | 'botanic' | 'sunbeam' | 'swiss';
export type Density = 'concise' | 'balanced' | 'detailed';

export interface Slide {
  id: string;
  layout: SlideLayout;
  eyebrow: string;
  title: string;
  subtitle: string;
  body: string;
  rightBody: string;
  stat: string;
  notes: string;
}

export interface Deck {
  id: string;
  title: string;
  course: string;
  themeId: ThemeId;
  slides: Slide[];
  taskIds?: string[];
  /** Provider and model that made this deck, if AI wrote it. */
  ai?: string;
  createdAt: string;
  updatedAt: string;
}

export type ReadingKind = 'pdf' | 'docx' | 'txt' | 'md' | 'csv';

export interface Reading {
  id: string;
  title: string;
  fileName: string;
  kind: ReadingKind;
  size: number;
  pages?: number;
  text: string;
  course: string;
  taskIds: string[];
  createdAt: string;
  updatedAt: string;
}

export type Priority = 'low' | 'medium' | 'high';

export interface TaskStep {
  id: string;
  text: string;
  done: boolean;
}

export interface Task {
  id: string;
  title: string;
  course: string;
  due: string;
  priority: Priority;
  done: boolean;
  notes: string;
  steps?: TaskStep[];
  focusSeconds?: number;
  createdAt: string;
}

export type OutputFormat = 'docx' | 'pdf' | 'txt' | 'md' | 'html';
export type ReaderFont = 'sans' | 'serif';

export interface DocConfig extends Omit<DocFormat, 'mode'> {
  mode: 'auto' | 'custom';
}

export interface SlideConfig {
  mode: 'auto' | 'custom';
  themeId: ThemeId | 'auto';
  density: Density;
  maxSlides: number;
  showSlideNumbers: boolean;
  showFooter: boolean;
  footerText: string;
}

export interface ReaderConfig {
  mode: 'auto' | 'custom';
  font: ReaderFont;
  fontSize: number;
  lineHeight: number;
}

export interface ConverterConfig {
  mode: 'auto' | 'custom';
  format: OutputFormat;
  pageSize: PageSize;
  pageNumbers: boolean;
}

export type ColorTheme = 'midnight' | 'daylight' | 'sage' | 'ocean' | 'lilac' | 'ember';

export interface AppConfig {
  workspace: {
    ownerName: string;
    theme: ColorTheme;
  };
  documents: DocConfig;
  slides: SlideConfig;
  reader: ReaderConfig;
  converter: ConverterConfig;
}

export interface ResolvedSlideSettings {
  themeId: ThemeId | 'auto';
  density: Density;
  maxSlides: number;
  showSlideNumbers: boolean;
  showFooter: boolean;
  footerText: string;
}

export interface ResolvedReaderSettings {
  font: ReaderFont;
  fontSize: number;
  lineHeight: number;
}

export interface ResolvedConverterSettings {
  format: OutputFormat;
  pageSize: PageSize;
  pageNumbers: boolean;
}

export type ToastTone = 'success' | 'info' | 'error';
