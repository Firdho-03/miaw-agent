import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Deck, ResolvedSlideSettings, Slide } from '../types';
import {
  BODY_FONT_CSS,
  bulletBodyPx,
  bulletItems,
  closingTitlePx,
  contentTitlePx,
  coverTitlePx,
  maxItemLength,
  quoteTextPx,
  sectionTitlePx,
  slideFooterParts,
  statNumberPx,
  statTitlePx,
  themeTitleFontCss,
  twoColBodyPx,
  type SlideTheme,
} from '../lib/slides';
import { cx } from '../lib/utils';

function themeVars(theme: SlideTheme): CSSProperties {
  return {
    '--s-bg': theme.bg,
    '--s-surface': theme.surface,
    '--s-text': theme.text,
    '--s-muted': theme.muted,
    '--s-accent': theme.accent,
    '--s-accent2': theme.accent2,
    background: theme.bg,
    color: theme.text,
    fontFamily: BODY_FONT_CSS,
  } as CSSProperties;
}

function BulletList({
  items,
  sizePx,
  className,
}: {
  items: string[];
  sizePx: number;
  className?: string;
}) {
  if (!items.length) return null;
  return (
    <div className={cx('s-bullets', className)} style={{ fontSize: `${sizePx}px` }}>
      {items.map((item, index) => (
        <div className="bullet-row" key={`${index}-${item.slice(0, 12)}`}>
          <span className="bullet-dot" aria-hidden="true" />
          <span className="bullet-text">{item}</span>
        </div>
      ))}
    </div>
  );
}

export function SlideCanvas({
  slide,
  theme,
  deck,
  index,
  total,
  settings,
}: {
  slide: Slide;
  theme: SlideTheme;
  deck: Pick<Deck, 'title'>;
  index: number;
  total: number;
  settings: Pick<ResolvedSlideSettings, 'showSlideNumbers' | 'showFooter' | 'footerText'>;
}) {
  const footer = slideFooterParts(deck, slide, index, total, settings);
  const titleFont = themeTitleFontCss(theme);
  const titleStyle = (size: number, extra?: CSSProperties): CSSProperties => ({
    fontFamily: titleFont,
    fontWeight: theme.titleWeight,
    fontSize: `${size}px`,
    ...extra,
  });

  const eyebrow = slide.eyebrow.trim() ? <div className="s-eyebrow">{slide.eyebrow}</div> : null;

  let content: ReactNode = null;

  if (slide.layout === 'cover') {
    content = (
      <>
        {eyebrow}
        <div className="cover-bar" aria-hidden="true" />
        <h2 className="s-title cover-title" style={titleStyle(coverTitlePx(slide.title.length))}>
          {slide.title}
        </h2>
        {slide.subtitle.trim() && <p className="cover-subtitle">{slide.subtitle}</p>}
      </>
    );
  } else if (slide.layout === 'section') {
    content = (
      <>
        {eyebrow}
        <h2 className="s-title section-title" style={titleStyle(sectionTitlePx(slide.title.length))}>
          {slide.title}
        </h2>
        {slide.subtitle.trim() && <p className="section-subtitle">{slide.subtitle}</p>}
      </>
    );
  } else if (slide.layout === 'bullets') {
    const items = bulletItems(slide.body);
    const titlePx = contentTitlePx(slide.title.length);
    const twoCols = items.length > 6;
    const sizePx = twoCols
      ? twoColBodyPx(maxItemLength(items), Math.ceil(items.length / 2))
      : bulletBodyPx(maxItemLength(items), items.length, titlePx);
    content = (
      <>
        {eyebrow}
        <h2 className="s-title" style={titleStyle(titlePx)}>
          {slide.title}
        </h2>
        <BulletList items={items} sizePx={sizePx} className={cx('bullets-body', twoCols && 'is-two-col')} />
      </>
    );
  } else if (slide.layout === 'twoCol') {
    const left = bulletItems(slide.body);
    const right = bulletItems(slide.rightBody);
    const titlePx = contentTitlePx(slide.title.length);
    const maxLen = Math.max(maxItemLength(left), maxItemLength(right));
    const maxCount = Math.max(left.length, right.length);
    const sizePx = twoColBodyPx(maxLen, maxCount);
    content = (
      <>
        {eyebrow}
        <h2 className="s-title" style={titleStyle(titlePx)}>
          {slide.title}
        </h2>
        <div className="s-two-col">
          <div className="col-card">
            <BulletList items={left} sizePx={sizePx} />
          </div>
          <div className="col-card">
            <BulletList items={right} sizePx={sizePx} />
          </div>
        </div>
      </>
    );
  } else if (slide.layout === 'quote') {
    content = (
      <>
        {eyebrow}
        <div className="quote-mark" aria-hidden="true" style={{ fontFamily: "'Fraunces Variable', Georgia, serif" }}>
          “
        </div>
        <blockquote
          className="quote-text"
          style={titleStyle(quoteTextPx(slide.body.length), {
            fontWeight: theme.titleFont === 'serif' ? 500 : 600,
          })}
        >
          {slide.body}
        </blockquote>
        {slide.subtitle.trim() && (
          <div className="quote-attr">
            <span className="attr-line" aria-hidden="true" />
            <span>{slide.subtitle}</span>
          </div>
        )}
      </>
    );
  } else if (slide.layout === 'stat') {
    const stat = slide.stat.trim() || '—';
    content = (
      <>
        {eyebrow}
        <div className="s-stat-grid">
          <div className="stat-card">
            <div className="stat-kicker">The number</div>
            <div className="stat-number" style={titleStyle(statNumberPx(stat.length), { lineHeight: 0.9 })}>
              {stat}
            </div>
          </div>
          <div className="stat-copy">
            <h2 className="s-title stat-title" style={titleStyle(statTitlePx(slide.title.length))}>
              {slide.title}
            </h2>
            {slide.body.trim() && <p className="stat-body">{slide.body}</p>}
          </div>
        </div>
      </>
    );
  } else if (slide.layout === 'closing') {
    content = (
      <div className="closing-stack">
        {eyebrow}
        <div className="closing-bar" aria-hidden="true" />
        <h2 className="s-title closing-title" style={titleStyle(closingTitlePx(slide.title.length))}>
          {slide.title}
        </h2>
        {slide.subtitle.trim() && <p className="closing-subtitle">{slide.subtitle}</p>}
      </div>
    );
  }

  return (
    <div className={cx('slide-canvas', `theme-${theme.id}`, `layout-${slide.layout}`)} style={themeVars(theme)}>
      <div className="slide-decor" aria-hidden="true">
        <span className="d1" />
        <span className="d2" />
        <span className="d3" />
      </div>
      <div className="slide-content">{content}</div>
      {(footer.left || footer.number) && (
        <div className="slide-footer">
          <span className="slide-footer-left">{footer.left}</span>
          <span className="slide-footer-number">{footer.number}</span>
        </div>
      )}
    </div>
  );
}

interface SlidePreviewProps {
  slide: Slide;
  theme: SlideTheme;
  deck: Pick<Deck, 'title'>;
  index: number;
  total: number;
  settings: Pick<ResolvedSlideSettings, 'showSlideNumbers' | 'showFooter' | 'footerText'>;
  className?: string;
}

/** A responsive 16:9 wrapper around the fixed 1280x720 slide canvas. */
export function SlidePreview({ slide, theme, deck, index, total, settings, className }: SlidePreviewProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const update = () => {
      const width = el.clientWidth;
      if (width > 0) setScale(width / 1280);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={wrapRef} className={cx('slide-viewport', className)}>
      <div className="slide-scaler" style={{ width: 1280, height: 720, transform: `scale(${scale})` }}>
        <SlideCanvas slide={slide} theme={theme} deck={deck} index={index} total={total} settings={settings} />
      </div>
    </div>
  );
}

