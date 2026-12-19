// ==UserScript==
// @name         Proton Docs Page Layout
// @namespace    https://github.com/yes-comment/proton-docs-pagelayout
// @version      3.0.1
// @description  Isolated visual page layout and print preview for Proton Docs
// @match        https://drive.proton.me/*
// @match        https://docs-editor.proton.me/*
// @grant        none
// @inject-into  auto
// @run-at       document-idle
// ==/UserScript==

(() => {
  'use strict';

  const GLOBAL_KEY = '__protonDocsPageLayoutLoaded__';
  if (window[GLOBAL_KEY]) return;
  window[GLOBAL_KEY] = true;

  const SELECTORS = Object.freeze({
    appRoot: '.app-root',
    editor: '[data-testid="main-editor"]',
    canvas: '.docs-layout-center-panel',
    leftPanel: '.docs-layout-left-panel',
    rightPanel: '.docs-layout-right-panel',
    scroll: '.docs-layout-grid',
    pageBreak: '.Lexical__pageBreak',
    cursors: '.Lexical__cursorsContainer',
    toolbar: '[data-testid="undo-redo-options"], [data-testid="editor-toolbar"], .editor-toolbar, [role="toolbar"]',
    toolbarAnchor: '[data-testid="content-properties-button"]',
    toolbarGroup: '[data-testid="undo-redo-options"]',
    linkPopover: '[data-testid="link-popover"], [data-testid="link-editor"], [data-testid="edit-link-popover"], .LinkPlugin__linkEditor, [class*="Link"][class*="Popover"], [aria-label="Edit link"], [aria-label="Insert link"]',
    tableToolbar: '[data-testid="table-button-group"]',
    tableResizer: '.TableCellResizer__resizer, [data-testid="table-cell-resizer"]',
    imageResizer: '.image-resizer, [data-testid="image-resizer"], .ImageResizer__resizer, [class*="ImageResizer"]',
    collaborationCursor: '.Lexical__cursorsContainer > *',
    caretSelection: '.Lexical__caret, .Lexical__selection, [data-testid="editor-caret"], [data-testid="selection-highlight"]',
  });
  const FLOATING_SELECTOR = Object.freeze([SELECTORS.tableToolbar, SELECTORS.tableResizer, SELECTORS.imageResizer, SELECTORS.linkPopover, SELECTORS.collaborationCursor, SELECTORS.caretSelection].join(', '));
  const PREVIEW_HIDE_SELECTOR = Object.freeze([SELECTORS.toolbar, SELECTORS.linkPopover, SELECTORS.tableToolbar, SELECTORS.tableResizer, SELECTORS.imageResizer, SELECTORS.cursors, SELECTORS.caretSelection].join(', '));
  const STORAGE_KEY = 'pdp.page-layout.size';
  const SETTINGS_KEY = 'pdp.page-layout.visual';
  const MM_TO_PX = 96 / 25.4;
  const PAGE_SIZES = Object.freeze([
    { id: 'a4', name: 'A4', widthMm: 210, heightMm: 297, dimensions: '210 × 297 mm · 8.27 × 11.69 in' },
    { id: 'a5', name: 'A5', widthMm: 148, heightMm: 210, dimensions: '148 × 210 mm · 5.83 × 8.27 in' },
    { id: 'a3', name: 'A3', widthMm: 297, heightMm: 420, dimensions: '297 × 420 mm · 11.69 × 16.54 in' },
    { id: 'letter', name: 'Letter', widthMm: 216, heightMm: 279, dimensions: '216 × 279 mm · 8.5 × 11 in' },
    { id: 'legal', name: 'Legal', widthMm: 216, heightMm: 356, dimensions: '216 × 279 mm · 8.5 × 14 in' },
    { id: 'tabloid', name: 'Tabloid', widthMm: 279, heightMm: 432, dimensions: '279 × 432 mm · 11 × 17 in' },
    { id: 'b5', name: 'B5 (ISO)', widthMm: 176, heightMm: 250, dimensions: '176 × 250 mm · 6.93 × 9.84 in' },
    { id: 'executive', name: 'Executive', widthMm: 184, heightMm: 267, dimensions: '184 × 267 mm · 7.25 × 10.5 in' },
    { id: 'folio', name: 'Folio', widthMm: 210, heightMm: 330, dimensions: '210 × 330 mm · 8.27 × 13 in' },
    { id: 'statement', name: 'Statement', widthMm: 140, heightMm: 216, dimensions: '140 × 216 mm · 5.5 × 8.5 in' },
  ]);
  const MARGIN_PRESETS = Object.freeze({
    print: { block: 46.67, inlinePercent: 10 }, narrow: { block: 24, inlinePercent: 5 },
    normal: { block: 64, inlinePercent: 12.5 }, wide: { block: 96, inlinePercent: 15 },
    custom: { block: 46.67, inlinePercent: 10 },
  });
  const DEFAULT_SETTINGS = Object.freeze({
    zoom: 1, orientation: 'portrait', marginPreset: 'print', guides: false,
    pageNumbers: false, labels: false, lightPaper: false,
    customBlockMargin: 46.67, customInlineMargin: 10,
  });
  const PALETTES = Object.freeze({
    light: Object.freeze({
      workspace: '#f5f4f2', 'page-background': '#ffffff', 'page-border': '#d1cfcd',
      'gap-background': '#eae7e4', 'paper-text': '#0c0c14', guide: '#8f8d8a',
      'ruler-background': '#f8f8f6', 'ruler-text': '#5c5958', 'ui-background': '#ffffff',
      'ui-text': '#0c0c14', 'ui-muted': '#5c5958', 'ui-border': '#d1cfcd',
      'ui-hover': '#f5f3f2', 'ui-active': '#e2dbff', 'ui-active-text': '#4c34b3',
      'focus-ring': '#6d4aff33',
      'popover-shadow': '0 12px 32px rgb(12 12 20 / 0.16), 0 2px 8px rgb(12 12 20 / 0.1)',
      warning: '#f90', 'warning-text': '#0c0c14', 'selection-background': '#6d4aff',
      'selection-text': '#ffffff', caret: '#0c0c14', 'light-paper-background': '#ffffff',
      'light-paper-text': '#000000', 'light-paper-border': '#a8a8a8', 'light-paper-guide': '#666666',
      'contrast-border': '#000000', 'contrast-guide': '#000000', transparent: 'rgb(0 0 0 / 0)',
    }),
    dark: Object.freeze({
      workspace: '#17171d', 'page-background': '#24242d', 'page-border': '#555563',
      'gap-background': '#101014', 'paper-text': '#f5f4f2', guide: '#b5b5c0',
      'ruler-background': '#262a33', 'ruler-text': '#d1cfcd', 'ui-background': '#262a33',
      'ui-text': '#f5f4f2', 'ui-muted': '#c2bfbc', 'ui-border': '#555563',
      'ui-hover': '#3d3c4a', 'ui-active': '#573bcc', 'ui-active-text': '#ffffff',
      'focus-ring': '#9b8cff66',
      'popover-shadow': '0 12px 32px rgb(0 0 0 / 0.5), 0 2px 8px rgb(0 0 0 / 0.35)',
      warning: '#ffb340', 'warning-text': '#0c0c14', 'selection-background': '#9b8cff',
      'selection-text': '#0c0c14', caret: '#ffffff', 'light-paper-background': '#ffffff',
      'light-paper-text': '#000000', 'light-paper-border': '#a8a8a8', 'light-paper-guide': '#666666',
      'contrast-border': '#ffffff', 'contrast-guide': '#ffffff', transparent: 'rgb(0 0 0 / 0)',
    }),
  });
  const COMPUTED_PROPERTIES = Object.freeze([
    'display', 'box-sizing', 'width', 'height', 'min-width', 'max-width', 'min-height', 'max-height',
    'margin-top', 'margin-right', 'margin-bottom', 'margin-left', 'padding-top', 'padding-right',
    'padding-bottom', 'padding-left', 'border-top-width', 'border-right-width', 'border-bottom-width',
    'border-left-width', 'border-top-style', 'border-right-style', 'border-bottom-style', 'border-left-style',
    'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color',
    'border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius',
    'color', 'background-color', 'font-family', 'font-size', 'font-weight', 'font-style', 'line-height',
    'letter-spacing', 'text-align', 'text-decoration-line', 'text-transform', 'white-space', 'word-break',
    'overflow-wrap', 'vertical-align', 'list-style-type', 'list-style-position', 'table-layout',
    'border-collapse', 'border-spacing',
  ]);
  const SAFE_ATTRIBUTES = Object.freeze({
    td: ['colspan', 'rowspan'], th: ['colspan', 'rowspan', 'scope'],
    ol: ['start', 'reversed', 'type'], li: ['value'],
  });
  const SVG_ATTRIBUTES = Object.freeze([
    'd', 'viewBox', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin',
    'points', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'x1', 'x2', 'y1', 'y2',
    'width', 'height', 'transform', 'opacity', 'fill-opacity', 'stroke-opacity',
    'offset', 'stop-color', 'stop-opacity', 'gradientUnits', 'gradientTransform',
  ]);
  const SVG_TAGS = Object.freeze({
    svg: 'svg', g: 'g', path: 'path', rect: 'rect', circle: 'circle', ellipse: 'ellipse',
    line: 'line', polyline: 'polyline', polygon: 'polygon', defs: 'defs',
    lineargradient: 'linearGradient', radialgradient: 'radialGradient', stop: 'stop', text: 'text', tspan: 'tspan',
  });

  const clamp = (minimum, maximum, value) => Math.min(maximum, Math.max(minimum, value));
  const round = (value) => Math.round(value * 100) / 100;
  const px = (value) => `${round(value)}px`;
  const parsePx = (value) => parseFloat(value) || 0;
  const plainRect = (rect) => ({ left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width, height: rect.height });

  function hashString(value) {
    let hash = 2166136261;
    for (let index = 0; index < value.length; index += 1) {
      hash ^= value.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(36);
  }

  function directBlock(node, editor) {
    let element = node && (node.nodeType === 1 ? node : node.parentElement);
    if (!element || !editor) return null;
    while (element && element.parentElement !== editor) element = element.parentElement;
    return element && element.parentElement === editor ? element : null;
  }

  function cssPath(element) {
    const document = element.ownerDocument;
    const parts = [];
    let current = element;
    while (current && current !== document.body && current.nodeType === 1) {
      const parent = current.parentElement;
      if (!parent) break;
      const index = Array.prototype.indexOf.call(parent.children, current) + 1;
      parts.unshift(`${current.tagName.toLowerCase()}:nth-child(${index})`);
      current = parent;
    }
    return `body > ${parts.join(' > ')}`;
  }

  function matches(element, selector) {
    return Boolean(element && element.nodeType === 1 && typeof element.matches === 'function' && element.matches(selector));
  }

  function combineTranslate(value, offsetX, offsetY) {
    const parts = !value || value === 'none' ? [] : value.split(' ');
    const x = parts[0] || '0px';
    const y = parts[1] || '0px';
    const z = parts[2];
    const nextX = offsetX ? `calc(${x} + ${px(offsetX)})` : x;
    const nextY = offsetY ? `calc(${y} + ${px(offsetY)})` : y;
    return [nextX, nextY, z].filter(Boolean).join(' ');
  }

  function colorVariables(selector, palette) {
    const declarations = Object.entries(palette).map(([name, value]) => `--pdp-${name}:${value};`).join('');
    return `${selector}{${declarations}}`;
  }

  class ColorCSS {
    static document() {
      return [
        colorVariables(':root', PALETTES.light),
        colorVariables(':root[data-theme-mode="dark"], [data-theme-mode="dark"]', PALETTES.dark),
        `@media (prefers-color-scheme:dark){${colorVariables(':root:not([data-theme-mode="light"])', PALETTES.dark)}}`,
        `@media (prefers-contrast:more){${colorVariables(':root', { 'page-border': 'var(--pdp-contrast-border)', guide: 'var(--pdp-contrast-guide)' })}}`,
        colorVariables(':root[data-light-paper="true"]', {
          'page-background': 'var(--pdp-light-paper-background)', 'page-border': 'var(--pdp-light-paper-border)',
          'paper-text': 'var(--pdp-light-paper-text)', guide: 'var(--pdp-light-paper-guide)',
        }),
      ].join('\n');
    }
    static shadow() {
      return [
        colorVariables(':host', PALETTES.light),
        colorVariables(':host([data-theme="dark"])', PALETTES.dark),
        `@media (prefers-contrast:more){${colorVariables(':host', { 'page-border': 'var(--pdp-contrast-border)', guide: 'var(--pdp-contrast-guide)' })}}`,
      ].join('\n');
    }
  }

  class Lifecycle {
    constructor() {
      this.listeners = new Set(); this.observers = new Set(); this.timers = new Set();
      this.frames = new Set(); this.pauseDepth = 0; this.disposed = false;
    }
    get paused() { return this.disposed || this.pauseDepth > 0; }
    listen(target, type, handler, options) {
      if (!target) return;
      target.addEventListener(type, handler, options);
      this.listeners.add({ target, type, handler, options });
    }
    observe(observer) { this.observers.add(observer); return observer; }
    setTimeout(handler, delay) {
      const id = window.setTimeout(() => {
        this.timers.delete(id);
        if (!this.paused) handler();
      }, delay);
      this.timers.add(id);
      return id;
    }
    clearTimeout(id) { window.clearTimeout(id); this.timers.delete(id); }
    raf(handler) {
      const id = window.requestAnimationFrame(() => {
        this.frames.delete(id);
        if (!this.paused) handler();
      });
      this.frames.add(id);
      return id;
    }
    cancelRaf(id) { window.cancelAnimationFrame(id); this.frames.delete(id); }
    pause() { this.pauseDepth += 1; }
    resume() {
      this.pauseDepth = Math.max(0, this.pauseDepth - 1);
      if (!this.paused) this.observers.forEach((observer) => {
        if (typeof observer.takeRecords === 'function') observer.takeRecords();
      });
    }
    dispose() {
      if (this.disposed) return;
      this.disposed = true;
      this.listeners.forEach(({ target, type, handler, options }) => target.removeEventListener(type, handler, options));
      this.listeners.clear();
      this.observers.forEach((observer) => observer.disconnect());
      this.observers.clear();
      this.timers.forEach((id) => window.clearTimeout(id)); this.timers.clear();
      this.frames.forEach((id) => window.cancelAnimationFrame(id)); this.frames.clear();
    }
  }

  class Scheduler {
    constructor(lifecycle) { this.lifecycle = lifecycle; this.timers = new Map(); this.frames = new Map(); }
    debounce(key, handler, delay) {
      this.cancel(key);
      const id = this.lifecycle.setTimeout(() => { this.timers.delete(key); handler(); }, delay);
      this.timers.set(key, id);
    }
    raf(key, handler) {
      if (this.frames.has(key)) return;
      const id = this.lifecycle.raf(() => { this.frames.delete(key); handler(); });
      this.frames.set(key, id);
    }
    cancel(key) {
      if (this.timers.has(key)) { this.lifecycle.clearTimeout(this.timers.get(key)); this.timers.delete(key); }
      if (this.frames.has(key)) { this.lifecycle.cancelRaf(this.frames.get(key)); this.frames.delete(key); }
    }
    cancelAll() {
      Array.from(this.timers.keys()).forEach((key) => this.cancel(key));
      Array.from(this.frames.keys()).forEach((key) => this.cancel(key));
    }
  }

  class StyleManager {
    constructor(app) { this.app = app; this.style = null; }
    ensureConnected() {
      if (!this.style) {
        this.style = document.createElement('style');
        this.style.dataset.pdpOwner = 'global-style';
      }
      if (!this.style.isConnected) (document.head || document.documentElement).appendChild(this.style);
    }
    ensure() {
      this.ensureConnected();
      this.write('');
    }
    write(dynamicCSS) {
      if (!this.style) return;
      this.ensureConnected();
      const css = `${ColorCSS.document()}\n@media screen{${dynamicCSS}}\n@media print{[data-pdp-owner="overlay"]{display:none!important;}}`;
      this.app.lifecycle.pause();
      this.style.textContent = css;
      this.app.lifecycle.resume();
    }
    dispose() { if (this.style) this.style.remove(); this.style = null; }
  }

  class Geometry {
    constructor() { this.cacheKey = ''; this.cacheValue = null; }
    get(sizeId, settings, viewport) {
      const key = JSON.stringify([sizeId, settings, viewport.width, viewport.height]);
      if (key === this.cacheKey) return this.cacheValue;
      const size = PAGE_SIZES.find((item) => item.id === sizeId) || PAGE_SIZES[0];
      const landscape = settings.orientation === 'landscape';
      const pageWidth = round((landscape ? size.heightMm : size.widthMm) * MM_TO_PX);
      const pageHeight = round((landscape ? size.widthMm : size.heightMm) * MM_TO_PX);
      const furniture = settings.guides || settings.pageNumbers || settings.labels;
      const gap = furniture ? 48 : 24;
      const topOffset = furniture ? 76 : 24;
      const available = Math.max(1, viewport.width - (furniture ? 96 : 48));
      const zoom = settings.zoom === 'fit' ? clamp(0.25, 2, available / pageWidth) : clamp(0.25, 2, Number(settings.zoom) || 1);
      const preset = settings.marginPreset === 'custom' ? {
        block: clamp(0, 200, Number(settings.customBlockMargin) || 0),
        inlinePercent: clamp(0, 40, Number(settings.customInlineMargin) || 0),
      } : MARGIN_PRESETS[settings.marginPreset] || MARGIN_PRESETS.print;
      const margin = round(preset.block);
      const inlineMargin = round(pageWidth * preset.inlinePercent / 100);
      this.cacheKey = key;
      this.cacheValue = {
        key, size, pageWidth, pageHeight, gap, topOffset, margin, inlineMargin,
        contentWidth: Math.max(1, pageWidth - 2 * inlineMargin), contentHeight: Math.max(1, pageHeight - 2 * margin),
        zoom, scaledWidth: round(pageWidth * zoom), scaledHeight: round(pageHeight * zoom),
        stride: round(pageHeight + gap), scaledStride: round((pageHeight + gap) * zoom),
        orientation: settings.orientation, marginPreset: settings.marginPreset, furniture,
      };
      return this.cacheValue;
    }
  }

  class Measurement {
    static viewport(app) {
      const { editor, canvas, scrollElement, panel, leftPanel, rightPanel } = app.state;
      if (!editor || !canvas || !scrollElement || !panel) return null;
      const editorRect = plainRect(editor.getBoundingClientRect());
      const canvasRect = plainRect(canvas.getBoundingClientRect());
      const scrollRect = plainRect(scrollElement.getBoundingClientRect());
      const fallbackRect = plainRect(panel.getBoundingClientRect());
      const leftRect = leftPanel && leftPanel.isConnected ? plainRect(leftPanel.getBoundingClientRect()) : null;
      const rightRect = rightPanel && rightPanel.isConnected ? plainRect(rightPanel.getBoundingClientRect()) : null;
      const panelLeft = leftRect && leftRect.width > 0 ? leftRect.right : fallbackRect.left;
      const panelRight = rightRect && rightRect.width > 0 ? rightRect.left : fallbackRect.right;
      const panelRect = {
        left: panelLeft, right: Math.max(panelLeft, panelRight), top: scrollRect.top, bottom: scrollRect.bottom,
        width: Math.max(0, panelRight - panelLeft), height: scrollRect.height,
      };
      const left = Math.max(0, panelRect.left, scrollRect.left);
      const right = Math.min(window.innerWidth, panelRect.right, scrollRect.right);
      const top = Math.max(0, panelRect.top, scrollRect.top);
      const bottom = Math.min(window.innerHeight, panelRect.bottom, scrollRect.bottom);
      const visible = {
        left, right: Math.max(left, right), top, bottom: Math.max(top, bottom),
        width: Math.max(1, right - left), height: Math.max(1, bottom - top),
      };
      return { editorRect, canvasRect, scrollRect, panelRect, visible, width: visible.width, height: visible.height };
    }

    static read(app) {
      const viewport = Measurement.viewport(app);
      if (!viewport) return null;
      const { editor } = app.state;
      const geometry = app.state.geometry;
      const zoom = geometry ? geometry.zoom : 1;
      const blocks = [];
      Array.from(editor.children).forEach((block, index) => {
        const style = window.getComputedStyle(block);
        const rect = plainRect(block.getBoundingClientRect());
        if (style.display === 'none' || !block.getClientRects().length) return;
        const manualBreak = matches(block, SELECTORS.pageBreak);
        if (!manualBreak && style.visibility === 'hidden' && !app.state.previewMode) return;
        const appliedOffset = app.state.blockOffsets.get(block) || 0;
        if (block.style.translate) app.state.nativeBlockTranslates.set(block, block.style.translate);
        else if (!app.state.nativeBlockTranslates.has(block)) app.state.nativeBlockTranslates.set(block, style.translate);
        const nativeTranslate = app.state.nativeBlockTranslates.get(block) || 'none';
        const nativeScreenRect = { ...rect, top: rect.top - appliedOffset * zoom, bottom: rect.bottom - appliedOffset * zoom };
        const top = round((nativeScreenRect.top - viewport.editorRect.top) / zoom + editor.scrollTop);
        const left = round((rect.left - viewport.editorRect.left) / zoom);
        const textSignature = hashString(block.textContent || '');
        blocks.push({
          block, index, top, left, width: round(rect.width / zoom), height: round(rect.height / zoom),
          nativeScreenRect, rect, translate: nativeTranslate, marginTop: parsePx(style.marginTop),
          marginRight: parsePx(style.marginRight), marginBottom: parsePx(style.marginBottom), marginLeft: parsePx(style.marginLeft),
          manualBreak,
          signature: `${textSignature}:${block.children.length}:${round(rect.width)}:${round(rect.height)}:${style.fontSize}:${style.lineHeight}:${style.marginTop}:${style.marginRight}:${style.marginBottom}:${style.marginLeft}:${manualBreak}`,
        });
      });
      const floating = [];
      Array.from(document.querySelectorAll(FLOATING_SELECTOR)).forEach((element) => {
        if (editor.contains(element) || app.host.contains(element)) return;
        const style = window.getComputedStyle(element);
        const rect = plainRect(element.getBoundingClientRect());
        if (style.display === 'none' || style.visibility === 'hidden' || !rect.width || !rect.height) return;
        const applied = app.state.floatingOffsets.get(element) || { x: 0, y: 0 };
        if (element.style.translate) app.state.nativeFloatingTranslates.set(element, element.style.translate);
        else if (!app.state.nativeFloatingTranslates.has(element)) app.state.nativeFloatingTranslates.set(element, style.translate);
        const nativeTranslate = app.state.nativeFloatingTranslates.get(element) || 'none';
        const nativeScreenRect = {
          ...rect, left: rect.left - applied.x, right: rect.right - applied.x,
          top: rect.top - applied.y, bottom: rect.bottom - applied.y,
        };
        floating.push({ element, rect, nativeScreenRect, translate: nativeTranslate, path: cssPath(element) });
      });
      let selection = null;
      const nativeSelection = window.getSelection();
      if (nativeSelection && nativeSelection.rangeCount && editor.contains(nativeSelection.anchorNode)) {
        const range = nativeSelection.getRangeAt(0).cloneRange();
        const block = directBlock(range.startContainer, editor);
        const appliedOffset = app.state.blockOffsets.get(block) || 0;
        const caretRect = plainRect(range.getBoundingClientRect());
        const selectionRects = Array.from(range.getClientRects()).map(plainRect);
        selection = {
          block, collapsed: range.collapsed, caretRect, selectionRects,
          nativeCaretRect: { ...caretRect, top: caretRect.top - appliedOffset * zoom, bottom: caretRect.bottom - appliedOffset * zoom },
          nativeSelectionRects: selectionRects.map((rect) => ({ ...rect, top: rect.top - appliedOffset * zoom, bottom: rect.bottom - appliedOffset * zoom })),
        };
      }
      return { viewport, blocks, floating, selection, zoom };
    }
  }

  class Pagination {
    static compute(measurement, geometry) {
      let offset = 0;
      let currentPageIndex = 0;
      let visualBottom = 0;
      const entries = [];
      const continuations = [];
      const signature = [];
      measurement.blocks.forEach((item) => {
        let visualTop = item.top + offset;
        if (item.manualBreak) {
          currentPageIndex += 1;
          const targetTop = currentPageIndex * geometry.stride + geometry.margin;
          offset += targetTop - visualTop;
          visualTop = targetTop;
          visualBottom = Math.max(visualBottom, targetTop);
          entries.push({ ...item, offset, visualTop, pageIndex: currentPageIndex, fragments: [] });
          signature.push(`${item.signature}:${round(offset)}:break`);
          return;
        }
        let pageIndex = Math.max(currentPageIndex, Math.floor(Math.max(0, visualTop) / geometry.stride));
        let contentTop = pageIndex * geometry.stride + geometry.margin;
        let contentBottom = pageIndex * geometry.stride + geometry.pageHeight - geometry.margin;
        if (visualTop < contentTop) {
          offset += contentTop - visualTop;
          visualTop = contentTop;
        }
        const endTop = visualTop + item.height;
        const moved = endTop > contentBottom + 0.02 && item.height <= geometry.contentHeight;
        const oversized = item.height > geometry.contentHeight;
        const shouldMove = (moved || oversized) && visualTop > contentTop + 0.02;
        if (shouldMove) {
          pageIndex += 1;
          contentTop = pageIndex * geometry.stride + geometry.margin;
          contentBottom = pageIndex * geometry.stride + geometry.pageHeight - geometry.margin;
          offset += contentTop - visualTop;
          visualTop = contentTop;
        }
        const finalEnd = visualTop + item.height;
        const fragments = [];
        let fragmentPage = pageIndex;
        while (fragmentPage <= pageIndex + Math.ceil(item.height / geometry.stride) + 1) {
          const pageTop = fragmentPage * geometry.stride;
          const fragmentContentTop = pageTop + geometry.margin;
          const fragmentContentBottom = pageTop + geometry.pageHeight - geometry.margin;
          const start = Math.max(visualTop, fragmentContentTop);
          const end = Math.min(finalEnd, fragmentContentBottom);
          if (end > start + 0.01) fragments.push({ pageIndex: fragmentPage, start, end });
          if (finalEnd <= fragmentContentBottom + 0.01) break;
          fragmentPage += 1;
        }
        const wasMoved = moved || shouldMove;
        const entry = { ...item, offset, visualTop, pageIndex, fragments, moved: wasMoved, oversized };
        entries.push(entry);
        if (entry.moved) continuations.push({ block: item.block, pageIndex, visualTop, reason: 'moved', message: `Block moved to page ${pageIndex + 1}` });
        if (fragments.length > 1 || oversized || finalEnd > contentBottom + 0.02) {
          fragments.forEach((fragment, index) => {
            if (index === 0) return;
            continuations.push({
              block: item.block, pageIndex: fragment.pageIndex, visualTop: fragment.start,
              reason: 'continued', message: `Continued from page ${fragment.pageIndex} · print splitting may differ`,
            });
          });
          const lastPage = fragments.length ? fragments[fragments.length - 1].pageIndex : pageIndex;
          const lastContentBottom = lastPage * geometry.stride + geometry.pageHeight - geometry.margin;
          if (!fragments.length || finalEnd > lastContentBottom + 0.02) {
            continuations.push({ block: item.block, pageIndex, visualTop, reason: 'oversized', message: 'Oversized block · print may split it differently' });
          }
        }
        currentPageIndex = Math.max(pageIndex, fragments.length ? fragments[fragments.length - 1].pageIndex : pageIndex);
        visualBottom = Math.max(visualBottom, finalEnd);
        signature.push(`${item.signature}:${round(offset)}:${fragments.map((fragment) => fragment.pageIndex).join('.')}`);
      });
      const contentHeight = Math.max(geometry.pageHeight, round(visualBottom + geometry.margin));
      const pageCount = Math.max(1, currentPageIndex + 1, Math.ceil((contentHeight + geometry.gap) / geometry.stride));
      const editorMinHeight = round(Math.max(contentHeight, pageCount * geometry.pageHeight + (pageCount - 1) * geometry.gap));
      return { entries, continuations, contentHeight, editorMinHeight, pageCount, signature: signature.join('|') };
    }
  }

  class Floating {
    static kind(element) {
      if (matches(element, SELECTORS.collaborationCursor) || matches(element, SELECTORS.caretSelection)) return 'cursor';
      if (matches(element, SELECTORS.tableToolbar)) return 'table-toolbar';
      if (matches(element, SELECTORS.linkPopover)) return 'link';
      return 'resizer';
    }
    static anchorPoint(item) {
      const rect = item.nativeScreenRect;
      const kind = Floating.kind(item.element);
      if (kind === 'cursor') return { x: rect.left + 2, y: rect.top + 2 };
      if (kind === 'table-toolbar') return { x: rect.left + rect.width / 2, y: rect.bottom + 4 };
      if (kind === 'link') return { x: rect.left + rect.width / 2, y: rect.top - 4 };
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    }
    static referencedBlock(item, editor) {
      const document = item.element.ownerDocument;
      const attributes = ['aria-controls', 'aria-labelledby', 'aria-owns', 'data-anchor', 'data-anchor-id'];
      for (const attribute of attributes) {
        const value = item.element.getAttribute(attribute);
        if (!value) continue;
        const reference = document.getElementById(value.split(/\s+/)[0]);
        const block = directBlock(reference, editor) || (reference && reference.parentElement === editor ? reference : null);
        if (block) return block;
      }
      return directBlock(item.element, editor);
    }
    static hitTestBlock(item, point, editor) {
      const document = item.element.ownerDocument;
      let node = null;
      if (typeof document.caretRangeFromPoint === 'function') {
        const range = document.caretRangeFromPoint(point.x, point.y);
        node = range && range.startContainer;
      } else if (typeof document.caretPositionFromPoint === 'function') {
        const position = document.caretPositionFromPoint(point.x, point.y);
        node = position && position.offsetNode;
      }
      return directBlock(node, editor);
    }
    static geometricBlock(item, point, blocks) {
      const kind = Floating.kind(item.element);
      const containing = blocks.find((entry) => !entry.manualBreak && point.x >= entry.nativeScreenRect.left && point.x <= entry.nativeScreenRect.right && point.y >= entry.nativeScreenRect.top && point.y <= entry.nativeScreenRect.bottom);
      if (containing) return containing.block;
      const candidates = blocks.filter((entry) => !entry.manualBreak && point.x >= entry.nativeScreenRect.left && point.x <= entry.nativeScreenRect.right);
      if ((kind === 'table-toolbar' || kind === 'link') && candidates.length) {
        candidates.sort((left, right) => {
          const leftDistance = kind === 'table-toolbar' ? Math.abs(point.y - left.nativeScreenRect.top) : Math.abs(point.y - left.nativeScreenRect.bottom);
          const rightDistance = kind === 'table-toolbar' ? Math.abs(point.y - right.nativeScreenRect.top) : Math.abs(point.y - right.nativeScreenRect.bottom);
          return leftDistance - rightDistance;
        });
        return candidates[0].block;
      }
      let nearest = null;
      let nearestDistance = Infinity;
      blocks.forEach((entry) => {
        if (entry.manualBreak) return;
        const rect = entry.nativeScreenRect;
        const deltaX = Math.max(rect.left - point.x, 0, point.x - rect.right);
        const deltaY = Math.max(rect.top - point.y, 0, point.y - rect.bottom);
        const distance = deltaX * deltaX + deltaY * deltaY;
        if (distance < nearestDistance) { nearest = entry; nearestDistance = distance; }
      });
      return nearest ? nearest.block : null;
    }
    static resolve(measurement, model, app) {
      const entries = [];
      measurement.floating.forEach((item) => {
        const point = Floating.anchorPoint(item);
        let block = Floating.referencedBlock(item, app.state.editor);
        if (!block) block = Floating.hitTestBlock(item, point, app.state.editor);
        if (!block) block = Floating.geometricBlock(item, point, measurement.blocks);
        const blockEntry = model.entries.find((entry) => entry.block === block);
        const blockMeasurement = measurement.blocks.find((entry) => entry.block === block);
        if (!blockEntry || !blockMeasurement) return;
        const correction = app.state.floatingCorrections.get(item.element) || { x: 0, y: 0 };
        entries.push({
          ...item, kind: Floating.kind(item.element), block, point,
          relative: {
            x: item.nativeScreenRect.left - blockMeasurement.nativeScreenRect.left,
            y: item.nativeScreenRect.top - blockMeasurement.nativeScreenRect.top,
          },
          offsetX: correction.x, offsetY: blockEntry.offset * measurement.zoom + correction.y,
        });
      });
      return entries;
    }
    static verify(entries, app) {
      let changed = false;
      entries.forEach((entry) => {
        if (!entry.element.isConnected || !entry.block.isConnected) return;
        const floatingRect = entry.element.getBoundingClientRect();
        const blockRect = entry.block.getBoundingClientRect();
        const errorX = blockRect.left + entry.relative.x - floatingRect.left;
        const errorY = blockRect.top + entry.relative.y - floatingRect.top;
        if (Math.abs(errorX) <= 1 && Math.abs(errorY) <= 1) return;
        const previous = app.state.floatingCorrections.get(entry.element) || { x: 0, y: 0 };
        app.state.floatingCorrections.set(entry.element, { x: previous.x + errorX, y: previous.y + errorY });
        changed = true;
      });
      return changed;
    }
  }

  class Sanitizer {
    static capture(element, insideSVG = false) {
      const view = element.ownerDocument.defaultView;
      const style = view.getComputedStyle(element);
      const tag = element.tagName.toLowerCase();
      const svg = insideSVG || tag === 'svg';
      const descriptor = { type: 'element', tag, svg, styles: {}, attributes: {}, children: [], image: tag === 'img' ? element : null, text: '' };
      COMPUTED_PROPERTIES.forEach((property) => { descriptor.styles[property] = style.getPropertyValue(property); });
      (SAFE_ATTRIBUTES[tag] || []).forEach((attribute) => {
        const value = element.getAttribute(attribute);
        if (value !== null) descriptor.attributes[attribute] = value;
      });
      if (svg) SVG_ATTRIBUTES.forEach((attribute) => {
        const value = element.getAttribute(attribute);
        if (value !== null && !value.includes('url(')) descriptor.attributes[attribute] = value;
      });
      if (tag === 'img') descriptor.text = element.getAttribute('alt') || '';
      if (tag === 'svg') descriptor.text = element.textContent || '';
      if (tag === 'input' || tag === 'textarea') descriptor.text = element.value || '';
      Array.from(element.childNodes).forEach((child) => {
        if (child.nodeType === 3) descriptor.children.push({ type: 'text', text: child.nodeValue || '' });
        else if (child.nodeType === 1) descriptor.children.push(Sanitizer.capture(child, svg));
      });
      return descriptor;
    }
    static captureModel(model, geometry, previousCache) {
      const cache = new Map();
      const descriptors = new Map();
      const unique = new Map();
      model.entries.forEach((entry) => { if (!entry.manualBreak && !unique.has(entry.block)) unique.set(entry.block, entry); });
      unique.forEach((entry, block) => {
        const key = `${entry.signature}:${geometry.pageWidth}:${geometry.zoom}`;
        if (previousCache.has(block) && previousCache.get(block).key === key) {
          descriptors.set(block, previousCache.get(block).descriptor);
          cache.set(block, previousCache.get(block));
        } else {
          const descriptor = Sanitizer.capture(block);
          descriptors.set(block, descriptor);
          cache.set(block, { key, descriptor });
        }
      });
      return { descriptors, cache };
    }
    static applyStyles(element, styles) {
      COMPUTED_PROPERTIES.forEach((property) => {
        const value = styles[property];
        if (value) element.style.setProperty(property, value);
      });
    }
    static build(descriptor, targetDocument) {
      if (!descriptor) return null;
      if (descriptor.type === 'text') return targetDocument.createTextNode(descriptor.text);
      if (['script', 'style', 'iframe', 'object', 'embed', 'link', 'meta'].includes(descriptor.tag)) return null;
      let element;
      if (descriptor.tag === 'img') {
        const source = descriptor.image;
        if (source && source.complete && source.naturalWidth) {
          element = targetDocument.createElement('canvas');
          const scale = Math.min(1, 2048 / source.naturalWidth, 2048 / source.naturalHeight);
          element.width = Math.max(1, Math.round(source.naturalWidth * scale));
          element.height = Math.max(1, Math.round(source.naturalHeight * scale));
          try { element.getContext('2d').drawImage(source, 0, 0, element.width, element.height); }
          catch { element = targetDocument.createElement('span'); element.textContent = descriptor.text; }
        } else {
          element = targetDocument.createElement('span');
          element.textContent = descriptor.text;
        }
      } else if (descriptor.svg) {
        if (!SVG_TAGS[descriptor.tag]) return null;
        element = targetDocument.createElementNS('http://www.w3.org/2000/svg', SVG_TAGS[descriptor.tag]);
      } else if (['a', 'button', 'input', 'textarea', 'select'].includes(descriptor.tag)) {
        element = targetDocument.createElement('span');
      } else {
        const allowed = ['div', 'p', 'span', 'br', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'blockquote', 'pre', 'code', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th', 'figure', 'figcaption', 'strong', 'b', 'em', 'i', 'u', 's', 'sup', 'sub', 'hr'];
        element = targetDocument.createElement(allowed.includes(descriptor.tag) ? descriptor.tag : 'span');
      }
      Object.entries(descriptor.attributes).forEach(([name, value]) => element.setAttribute(name, value));
      Sanitizer.applyStyles(element, descriptor.styles);
      if (['a', 'button', 'input', 'textarea', 'select'].includes(descriptor.tag) && descriptor.text) element.textContent = descriptor.text;
      descriptor.children.forEach((child) => {
        const built = Sanitizer.build(child, targetDocument);
        if (built) element.appendChild(built);
      });
      return element;
    }
  }

  class Furniture {
    static element(document, className, text) {
      const element = document.createElement('div');
      element.className = className;
      if (text !== undefined) element.textContent = text;
      return element;
    }
    static ruler(document, geometry, horizontal) {
      const ruler = Furniture.element(document, `pdp-ruler ${horizontal ? 'pdp-ruler-horizontal' : 'pdp-ruler-vertical'}`);
      const length = horizontal ? geometry.pageWidth : geometry.pageHeight;
      ruler.style[horizontal ? 'width' : 'height'] = px(length);
      for (let millimetres = 0; millimetres * MM_TO_PX <= length; millimetres += 10) {
        const position = millimetres * MM_TO_PX;
        const major = millimetres % 50 === 0;
        const tick = Furniture.element(document, `pdp-ruler-tick${major ? ' pdp-ruler-tick-major' : ''}`);
        tick.style[horizontal ? 'left' : 'top'] = px(position);
        ruler.appendChild(tick);
        if (major) {
          const label = Furniture.element(document, 'pdp-ruler-label', String(millimetres));
          label.style[horizontal ? 'left' : 'top'] = px(position + 2);
          ruler.appendChild(label);
        }
      }
      const positions = horizontal ? [geometry.inlineMargin, geometry.pageWidth - geometry.inlineMargin] : [geometry.margin, geometry.pageHeight - geometry.margin];
      positions.forEach((position) => {
        const tick = Furniture.element(document, 'pdp-margin-tick');
        tick.style[horizontal ? 'left' : 'top'] = px(position);
        ruler.appendChild(tick);
      });
      return ruler;
    }
    static buildPage(document, geometry, settings, pageIndex, pageTop, continuations) {
      const fragment = document.createDocumentFragment();
      if (settings.labels) {
        const label = Furniture.element(document, 'pdp-page-label', `Page ${pageIndex + 1} · ${geometry.size.name} · ${geometry.orientation} · ${geometry.marginPreset} margins · Visual preview only`);
        label.style.left = px(geometry.inlineMargin); label.style.top = px(pageTop - 30); fragment.appendChild(label);
      }
      if (settings.pageNumbers) {
        const number = Furniture.element(document, 'pdp-page-number', String(pageIndex + 1));
        number.style.left = px(geometry.pageWidth / 2); number.style.top = px(pageTop + geometry.pageHeight + 8); fragment.appendChild(number);
      }
      if (settings.guides) {
        const horizontal = Furniture.ruler(document, geometry, true);
        horizontal.style.left = '0px'; horizontal.style.top = px(pageTop - 22);
        const vertical = Furniture.ruler(document, geometry, false);
        vertical.style.left = px(-22); vertical.style.top = px(pageTop);
        fragment.append(horizontal, vertical);
      }
      continuations.filter((item) => item.pageIndex === pageIndex).forEach((item, index) => {
        const badge = Furniture.element(document, 'pdp-continuation-badge', item.message);
        badge.style.left = px(geometry.pageWidth + 8); badge.style.top = px(pageTop + geometry.margin + index * 26);
        fragment.appendChild(badge);
      });
      return fragment;
    }
  }

  const HOST_CSS = `
    :host{position:fixed;inset:0;z-index:2147483646;pointer-events:none;font-family:inherit;color:var(--pdp-ui-text)}
    .pdp-panel{position:fixed;top:72px;right:12px;pointer-events:auto;font-size:13px;line-height:1.4}
    .pdp-launch,.pdp-nav-button,.pdp-option{font:inherit;color:var(--pdp-ui-text);border:1px solid var(--pdp-ui-border);background:var(--pdp-ui-background);cursor:pointer}
    .pdp-launch{min-width:36px;width:auto;height:36px;padding:0 10px;border-radius:8px;box-shadow:var(--pdp-popover-shadow);font-weight:600}
    .pdp-launch[aria-expanded="true"],.pdp-nav-button:hover:not(:disabled){background:var(--pdp-ui-active);color:var(--pdp-ui-active-text)}
    .pdp-popover{position:absolute;top:44px;right:0;width:360px;max-width:calc(100vw - 24px);max-height:min(720px,calc(100vh - 72px));overflow-y:auto;padding:6px;border:1px solid var(--pdp-ui-border);border-radius:12px;background:var(--pdp-ui-background);color:var(--pdp-ui-text);box-shadow:var(--pdp-popover-shadow)}
    .pdp-popover[hidden],.pdp-panel[hidden]{display:none!important}
    .pdp-navigation{display:grid;grid-template-columns:32px 32px 32px minmax(0,1fr);gap:4px;padding:4px}
    .pdp-nav-button{min-height:32px;border-radius:6px}.pdp-nav-button:disabled{opacity:.45;cursor:default}
    .pdp-page-status{overflow:hidden;color:var(--pdp-ui-muted);font-size:12px;text-align:right;text-overflow:ellipsis;white-space:nowrap;align-self:center}
    .pdp-section-label{padding:8px 10px 4px;border-top:1px solid var(--pdp-ui-border);color:var(--pdp-ui-muted);font-size:11px;font-weight:600;letter-spacing:.04em;text-transform:uppercase}
    .pdp-option{display:grid;grid-template-columns:20px 1fr;gap:8px;align-items:center;width:100%;padding:8px 10px;border:0;border-radius:8px;text-align:left}
    .pdp-option:hover,.pdp-option:focus-visible,.pdp-nav-button:focus-visible,.pdp-launch:focus-visible{background:var(--pdp-ui-hover);outline:2px solid var(--pdp-focus-ring);outline-offset:1px}
    .pdp-option[aria-checked="true"]{background:var(--pdp-ui-active);color:var(--pdp-ui-active-text)}
    .pdp-check{visibility:hidden;color:var(--pdp-ui-active-text);font-weight:600}.pdp-option[aria-checked="true"] .pdp-check{visibility:visible}
    .pdp-option-label{display:block;font-size:14px;line-height:20px}.pdp-option-dimensions{display:block;color:var(--pdp-ui-muted);font-size:12px;line-height:16px}
    .pdp-custom-margins,.pdp-zoom-manual{display:grid;gap:8px;padding:6px 10px;color:var(--pdp-ui-muted);font-size:12px}
    .pdp-custom-margins label,.pdp-zoom-manual label{display:grid;gap:4px}
    .pdp-custom-margins input,.pdp-zoom-manual input{box-sizing:border-box;width:100%;min-height:32px;padding:4px 6px;border:1px solid var(--pdp-ui-border);border-radius:6px;background:var(--pdp-ui-background);color:var(--pdp-ui-text);font:inherit}
    .pdp-furniture-overlay{position:absolute;inset:0;overflow:hidden;pointer-events:none;display:none}
    .pdp-furniture-content{position:absolute;left:0;top:0;transform-origin:0 0;pointer-events:none}
    .pdp-page-label,.pdp-page-number,.pdp-continuation-badge{position:absolute;box-sizing:border-box;padding:3px 7px;border:1px solid var(--pdp-page-border);border-radius:4px;background:var(--pdp-ui-background);color:var(--pdp-ui-text);font-size:11px;line-height:16px;white-space:nowrap}
    .pdp-page-number{transform:translateX(-50%)}
    .pdp-continuation-badge{max-width:220px;border-color:var(--pdp-warning);color:var(--pdp-warning-text);background:var(--pdp-warning);white-space:normal}
    .pdp-ruler{position:absolute;box-sizing:border-box;background:var(--pdp-ruler-background);color:var(--pdp-ruler-text);font-size:8px;line-height:8px}
    .pdp-ruler-horizontal{width:100%;height:22px;border-bottom:1px solid var(--pdp-guide)}.pdp-ruler-vertical{width:22px;height:100%;border-right:1px solid var(--pdp-guide)}
    .pdp-ruler-tick{position:absolute;background:var(--pdp-guide)}.pdp-ruler-horizontal .pdp-ruler-tick{bottom:0;width:1px;height:5px}
    .pdp-ruler-horizontal .pdp-ruler-tick-major{height:10px}.pdp-ruler-vertical .pdp-ruler-tick{right:0;width:5px;height:1px}
    .pdp-ruler-vertical .pdp-ruler-tick-major{width:10px}.pdp-ruler-label{position:absolute;color:var(--pdp-ruler-text);white-space:nowrap}
    .pdp-ruler-horizontal .pdp-ruler-label{top:1px}.pdp-ruler-vertical .pdp-ruler-label{left:1px;transform:rotate(-90deg);transform-origin:left top}
    .pdp-margin-tick{position:absolute;background:var(--pdp-warning)}.pdp-ruler-horizontal .pdp-margin-tick{bottom:0;width:2px;height:14px}
    .pdp-ruler-vertical .pdp-margin-tick{right:0;width:14px;height:2px}
    .pdp-preview-frame{position:fixed;display:none;border:0;background:var(--pdp-workspace);pointer-events:auto}
    @media (prefers-reduced-motion:reduce){.pdp-popover *,.pdp-launch,.pdp-nav-button,.pdp-option{transition:none!important;scroll-behavior:auto!important}}
  `;

  const PREVIEW_CSS = `
    html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:var(--pdp-workspace);color:var(--pdp-paper-text)}
    .pdp-preview-scroll{box-sizing:border-box;width:100%;height:100%;overflow:auto;background:var(--pdp-workspace);scroll-behavior:smooth;user-select:none;caret-color:var(--pdp-transparent)}
    .pdp-preview-scroll ::selection{background-color:var(--pdp-transparent);color:var(--pdp-transparent)}
    .pdp-preview-stack{position:relative;box-sizing:border-box;min-height:100%}.pdp-preview-page{position:relative;flex:none}
    .pdp-preview-page-inner{position:absolute;left:0;top:0;transform-origin:0 0;box-sizing:border-box;border:1px solid var(--pdp-page-border);background:var(--pdp-page-background);box-shadow:none;color:var(--pdp-paper-text)}
    .pdp-preview-clip{position:absolute;overflow:hidden}.pdp-preview-slot{position:absolute}
    .pdp-preview-slot>.pdp-cloned-block{position:static!important;translate:none!important;transform:none!important}
    .pdp-page-label,.pdp-page-number,.pdp-continuation-badge{position:absolute;box-sizing:border-box;padding:3px 7px;border:1px solid var(--pdp-page-border);border-radius:4px;background:var(--pdp-ui-background);color:var(--pdp-ui-text);font-size:11px;line-height:16px;white-space:nowrap}
    .pdp-page-number{transform:translateX(-50%)}
    .pdp-continuation-badge{max-width:220px;border-color:var(--pdp-warning);color:var(--pdp-warning-text);background:var(--pdp-warning);white-space:normal}
    .pdp-ruler{position:absolute;box-sizing:border-box;background:var(--pdp-ruler-background);color:var(--pdp-ruler-text);font-size:8px;line-height:8px}
    .pdp-ruler-horizontal{height:22px;border-bottom:1px solid var(--pdp-guide)}.pdp-ruler-vertical{width:22px;border-right:1px solid var(--pdp-guide)}
    .pdp-ruler-tick{position:absolute;background:var(--pdp-guide)}.pdp-ruler-horizontal .pdp-ruler-tick{bottom:0;width:1px;height:5px}
    .pdp-ruler-horizontal .pdp-ruler-tick-major{height:10px}.pdp-ruler-vertical .pdp-ruler-tick{right:0;width:5px;height:1px}
    .pdp-ruler-vertical .pdp-ruler-tick-major{width:10px}.pdp-ruler-label{position:absolute;color:var(--pdp-ruler-text);white-space:nowrap}
    .pdp-ruler-horizontal .pdp-ruler-label{top:1px}.pdp-ruler-vertical .pdp-ruler-label{left:1px;transform:rotate(-90deg);transform-origin:left top}
    .pdp-margin-tick{position:absolute;background:var(--pdp-warning)}.pdp-ruler-horizontal .pdp-margin-tick{bottom:0;width:2px;height:14px}
    .pdp-ruler-vertical .pdp-margin-tick{right:0;width:14px;height:2px}
    :root[data-light-paper="true"] .pdp-preview-page-inner,:root[data-light-paper="true"] .pdp-preview-page-inner *{color:var(--pdp-light-paper-text)!important}
    @media (prefers-reduced-motion:reduce){.pdp-preview-scroll{scroll-behavior:auto!important}}
  `;

  class GlobalCSS {
    static geometry(app, geometry, editorMinHeight) {
      const { settings, activeSizeId, previewMode } = app.state;
      if (activeSizeId === 'none' || !geometry) return '';
      const editor = SELECTORS.editor, canvas = SELECTORS.canvas, scroll = SELECTORS.scroll;
      const minHeight = editorMinHeight || geometry.pageHeight;
      const fits = geometry.scaledWidth <= app.state.lastViewportWidth;
      const alignment = fits ? 'margin-inline:auto!important;justify-self:center!important;' : 'margin-inline:0!important;justify-self:start!important;';
      const lightPaper = settings.lightPaper ? '--pdp-page-background:var(--pdp-light-paper-background);--pdp-page-border:var(--pdp-light-paper-border);--pdp-guide:var(--pdp-light-paper-guide);' : '';
      return `
        ${scroll}{overflow:auto!important;overscroll-behavior:contain;scroll-padding:24px;padding:0!important;}
        @media (min-width:816px){${scroll}{grid-template-columns:var(--docs-layout-left-column-width) max(var(--docs-layout-editor-column-width),${px(geometry.scaledWidth)}) var(--docs-layout-right-column-width)!important;}}
        @media (max-width:815px){${scroll}{grid-template-columns:minmax(0,1fr)!important;}}
        ${canvas}{box-sizing:border-box;width:${px(geometry.scaledWidth)}!important;min-width:${px(geometry.scaledWidth)}!important;max-width:none!important;min-block-size:${px((minHeight + 2 * geometry.topOffset) * geometry.zoom)}!important;${alignment}padding:0!important;overflow:visible!important;border:0;outline:none;box-shadow:none;background:var(--pdp-workspace)!important;}
        ${editor}{box-sizing:border-box!important;width:${px(geometry.pageWidth)}!important;max-width:none!important;min-width:0!important;min-block-size:${px(minHeight)}!important;margin-block:${px(geometry.topOffset)}!important;margin-inline:auto!important;padding-block:${px(geometry.margin)}!important;padding-inline:${px(geometry.inlineMargin)}!important;border:0!important;outline:none!important;box-shadow:none!important;--pdp-page-width:${px(geometry.pageWidth)};--pdp-page-height:${px(geometry.pageHeight)};--pdp-page-gap:${px(geometry.gap)};zoom:${geometry.zoom}!important;${lightPaper}caret-color:var(--pdp-caret);background-color:var(--pdp-gap-background)!important;background-image:linear-gradient(to bottom,var(--pdp-page-border) 0,var(--pdp-page-border) var(--pdp-page-height),var(--pdp-gap-background) var(--pdp-page-height),var(--pdp-gap-background) calc(var(--pdp-page-height) + var(--pdp-page-gap))),linear-gradient(to bottom,var(--pdp-page-border) 0,var(--pdp-page-border) var(--pdp-page-height),var(--pdp-gap-background) var(--pdp-page-height),var(--pdp-gap-background) calc(var(--pdp-page-height) + var(--pdp-page-gap))),repeating-linear-gradient(to bottom,var(--pdp-page-border) 0,var(--pdp-page-border) 1px,var(--pdp-page-background) 1px,var(--pdp-page-background) calc(var(--pdp-page-height) - 1px),var(--pdp-page-border) calc(var(--pdp-page-height) - 1px),var(--pdp-page-border) var(--pdp-page-height),var(--pdp-gap-background) var(--pdp-page-height),var(--pdp-gap-background) calc(var(--pdp-page-height) + var(--pdp-page-gap)));background-size:1px calc(var(--pdp-page-height) + var(--pdp-page-gap)),1px calc(var(--pdp-page-height) + var(--pdp-page-gap)),100% calc(var(--pdp-page-height) + var(--pdp-page-gap));background-position:left top,right top,left top;background-repeat:repeat-y;}
        ${editor}::selection,${editor} ::selection{background-color:var(--pdp-selection-background);color:var(--pdp-selection-text);}
        ${editor}>${SELECTORS.pageBreak}{visibility:hidden!important;min-block-size:0!important;block-size:0!important;margin-block:0!important;padding:0!important;border:0!important;}
        ${GlobalCSS.preview(previewMode)}
      `;
    }
    static preview(active) {
      if (!active) return '';
      return `${PREVIEW_HIDE_SELECTOR}{visibility:hidden!important;}${SELECTORS.editor}>*{visibility:hidden!important;}${SELECTORS.editor}{caret-color:var(--pdp-transparent)!important;}${SELECTORS.editor}::selection,${SELECTORS.editor} ::selection{background-color:var(--pdp-transparent)!important;color:var(--pdp-transparent)!important;}`;
    }
    static build(app, model, floatingEntries) {
      const rules = [GlobalCSS.geometry(app, app.state.geometry, model.editorMinHeight)];
      model.entries.forEach((entry) => {
        if (entry.offset) rules.push(`${SELECTORS.editor}>:nth-child(${entry.index + 1}){translate:${combineTranslate(entry.translate, 0, entry.offset)}!important;}`);
      });
      floatingEntries.forEach((entry) => {
        if (entry.offsetX || entry.offsetY) rules.push(`${entry.path}{translate:${combineTranslate(entry.translate, entry.offsetX, entry.offsetY)}!important;}`);
      });
      return rules.join('\n');
    }
  }

  class HostManager {
    constructor(app) {
      this.app = app;
      this.host = document.createElement('div');
      this.host.dataset.pdpOwner = 'overlay';
      this.host.dataset.theme = app.state.theme;
      this.shadow = this.host.attachShadow({ mode: 'closed' });
      const style = document.createElement('style');
      style.textContent = `${ColorCSS.shadow()}\n${HOST_CSS}`;
      this.shadow.appendChild(style);
      document.body.appendChild(this.host);
    }
    ensure() { if (!this.host.isConnected) document.body.appendChild(this.host); }
    contains(node) { return this.host === node || this.host.contains(node); }
    setTheme(theme) { this.host.dataset.theme = theme; }
    dispose() { this.host.remove(); }
  }

  class FurnitureManager {
    constructor(app) {
      this.app = app;
      this.layer = document.createElement('div');
      this.layer.className = 'pdp-furniture-overlay';
      this.layer.setAttribute('aria-hidden', 'true');
      this.content = document.createElement('div');
      this.content.className = 'pdp-furniture-content';
      this.layer.appendChild(this.content);
      app.host.shadow.appendChild(this.layer);
    }
    render(model, geometry, settings) {
      this.content.textContent = '';
      if (!model || this.app.state.previewMode || this.app.state.activeSizeId === 'none') { this.layer.style.display = 'none'; return; }
      for (let index = 0; index < model.pageCount; index += 1) this.content.appendChild(Furniture.buildPage(document, geometry, settings, index, index * geometry.stride, model.continuations));
      this.content.style.width = px(geometry.pageWidth); this.content.style.height = px(model.editorMinHeight);
      this.layer.style.display = 'block';
    }
    update(editorRect, geometry) {
      if (!editorRect || !geometry || this.layer.style.display === 'none') return;
      this.content.style.transform = `translate(${px(editorRect.left)},${px(editorRect.top)}) scale(${geometry.zoom})`;
    }
    clear() { this.content.textContent = ''; this.layer.style.display = 'none'; }
  }

  class PreviewManager {
    constructor(app) {
      this.app = app;
      this.frame = document.createElement('iframe');
      this.frame.className = 'pdp-preview-frame';
      this.frame.dataset.pdpOwner = 'preview-frame';
      this.frame.title = 'Isolated page layout preview';
      this.frame.src = 'about:blank';
      this.ready = false; this.pending = false; this.document = null; this.scroll = null; this.stack = null; this.pages = [];
      app.lifecycle.listen(this.frame, 'load', () => this.initialize());
      app.host.shadow.appendChild(this.frame);
    }
    initialize() {
      this.ready = false;
      const document = this.frame.contentDocument;
      if (!document) return;
      document.open(); document.write('<!doctype html><html><head></head><body></body></html>'); document.close();
      this.document = document;
      const style = document.createElement('style');
      style.textContent = `${ColorCSS.document()}\n${PREVIEW_CSS}`;
      document.head.appendChild(style);
      this.scroll = document.createElement('div'); this.scroll.className = 'pdp-preview-scroll';
      this.stack = document.createElement('div'); this.stack.className = 'pdp-preview-stack';
      this.scroll.appendChild(this.stack); document.body.appendChild(this.scroll);
      this.ready = true; this.setTheme(this.app.state.theme);
      this.app.lifecycle.listen(this.scroll, 'scroll', () => this.app.navigation.onPreviewScroll(), { passive: true });
      if (this.pending) this.render();
    }
    setTheme(theme) {
      if (!this.document) return;
      this.document.documentElement.dataset.themeMode = theme;
      this.document.documentElement.dataset.lightPaper = String(this.app.state.settings.lightPaper);
    }
    setBounds(rect, visible) {
      if (!rect || !visible) return;
      this.frame.style.left = px(visible.left); this.frame.style.top = px(visible.top);
      this.frame.style.width = px(visible.width); this.frame.style.height = px(visible.height);
      this.frame.style.display = this.app.state.previewMode ? 'block' : 'none';
    }
    render() {
      if (!this.ready) { this.pending = true; return; }
      const { model, geometry, settings, previewDescriptors, measurement } = this.app.state;
      if (!model || !geometry || !measurement || !this.app.state.previewMode) return;
      this.pending = false;
      const pageIndex = clamp(0, model.pageCount - 1, this.app.state.currentPage - 1);
      const previousPageTop = this.pages[pageIndex] ? this.pages[pageIndex].offsetTop : pageIndex * geometry.scaledStride;
      const previousOffset = this.scroll.scrollTop - previousPageTop;
      const outer = (geometry.furniture ? 48 : 24) + (model.continuations.length ? 240 : 0);
      this.app.lifecycle.pause();
      this.stack.textContent = ''; this.pages = [];
      this.stack.style.width = px(geometry.scaledWidth + outer * 2 * geometry.zoom);
      this.stack.style.padding = `${px(geometry.topOffset * geometry.zoom)} ${px(outer * geometry.zoom)} ${px(geometry.gap * geometry.zoom)}`;
      for (let index = 0; index < model.pageCount; index += 1) {
        const page = this.document.createElement('section');
        page.className = 'pdp-preview-page';
        page.style.width = px(geometry.scaledWidth); page.style.height = px(geometry.scaledHeight);
        page.style.margin = `0 auto ${px(geometry.gap * geometry.zoom)}`;
        const inner = this.document.createElement('div');
        inner.className = 'pdp-preview-page-inner';
        inner.style.width = px(geometry.pageWidth); inner.style.height = px(geometry.pageHeight);
        inner.style.transform = `scale(${geometry.zoom})`;
        inner.appendChild(Furniture.buildPage(this.document, geometry, settings, index, 0, model.continuations));
        const clip = this.document.createElement('div');
        clip.className = 'pdp-preview-clip';
        clip.style.left = px(geometry.inlineMargin); clip.style.top = px(geometry.margin);
        clip.style.width = px(geometry.contentWidth); clip.style.height = px(geometry.contentHeight);
        model.entries.forEach((entry) => {
          if (entry.manualBreak) return;
          entry.fragments.filter((fragment) => fragment.pageIndex === index).forEach(() => {
            const clone = Sanitizer.build(previewDescriptors.get(entry.block), this.document);
            if (!clone) return;
            clone.classList.add('pdp-cloned-block');
            const slot = this.document.createElement('div');
            slot.className = 'pdp-preview-slot';
            slot.style.left = px(entry.left - geometry.inlineMargin - entry.marginLeft);
            slot.style.top = px(entry.visualTop - index * geometry.stride - geometry.margin - entry.marginTop);
            slot.style.width = px(entry.width + entry.marginLeft + entry.marginRight);
            slot.style.height = px(entry.height + entry.marginTop + entry.marginBottom);
            slot.appendChild(clone); clip.appendChild(slot);
          });
        });
        inner.appendChild(clip); page.appendChild(inner); this.stack.appendChild(page); this.pages.push(page);
      }
      this.app.lifecycle.resume();
      this.setTheme(this.app.state.theme);
      const nextPageTop = this.pages[pageIndex] ? this.pages[pageIndex].offsetTop : pageIndex * geometry.scaledStride;
      this.scroll.scrollTop = Math.max(0, nextPageTop + previousOffset);
      this.center(); this.app.navigation.update();
    }
    center() {
      if (!this.ready || !this.app.state.previewMode) return;
      this.scroll.scrollLeft = Math.max(0, (this.scroll.scrollWidth - this.scroll.clientWidth) / 2);
    }
    scrollToPage(index) {
      if (!this.ready || !this.pages[index]) return;
      const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
      this.scroll.scrollTo({ left: (this.scroll.scrollWidth - this.scroll.clientWidth) / 2, top: this.pages[index].offsetTop, behavior });
    }
    clear() { if (this.stack) this.stack.textContent = ''; this.pages = []; this.frame.style.display = 'none'; }
    dispose() {
      this.pending = false; this.ready = false; this.document = null; this.scroll = null; this.stack = null; this.frame.remove();
    }
  }

  class UI {
    constructor(app) {
      this.app = app;
      this.panel = document.createElement('div'); this.panel.className = 'pdp-panel';
      this.launch = this.button('Pages', 'Enable page layout and preview', () => this.toggle());
      this.launch.className = 'pdp-launch';
      this.launch.setAttribute('aria-haspopup', 'dialog'); this.launch.setAttribute('aria-expanded', 'false');
      this.menu = document.createElement('div'); this.menu.className = 'pdp-popover'; this.menu.hidden = true;
      this.menu.setAttribute('role', 'dialog'); this.menu.setAttribute('aria-label', 'Page layout and preview settings');
      this.panel.append(this.launch, this.menu); app.host.shadow.appendChild(this.panel);
      this.buildNavigation(); this.buildSettings();
      app.lifecycle.listen(this.menu, 'keydown', (event) => this.onKeydown(event));
      this.update();
    }
    button(text, label, handler) {
      const button = document.createElement('button');
      button.type = 'button'; button.textContent = text; button.setAttribute('aria-label', label); button.title = label;
      this.app.lifecycle.listen(button, 'click', handler);
      return button;
    }
    buildNavigation() {
      const navigation = document.createElement('div');
      navigation.className = 'pdp-navigation'; navigation.setAttribute('role', 'group'); navigation.setAttribute('aria-label', 'Page navigation');
      this.previous = this.button('←', 'Previous page (Alt+Page Up)', () => this.app.navigation.goToPage(this.app.state.currentPage - 2));
      this.next = this.button('→', 'Next page (Alt+Page Down)', () => this.app.navigation.goToPage(this.app.state.currentPage));
      this.center = this.button('⌖', 'Center current page', () => this.app.navigation.goToPage(this.app.state.currentPage - 1));
      this.previous.className = 'pdp-nav-button'; this.next.className = 'pdp-nav-button'; this.center.className = 'pdp-nav-button';
      this.status = document.createElement('span'); this.status.className = 'pdp-page-status';
      this.status.setAttribute('role', 'status'); this.status.setAttribute('aria-live', 'polite');
      navigation.append(this.previous, this.next, this.center, this.status); this.menu.appendChild(navigation);
    }
    section(label) {
      const element = document.createElement('div'); element.className = 'pdp-section-label'; element.textContent = label; this.menu.appendChild(element);
    }
    option(label, dimensions, checked, handler, role = 'radio') {
      const button = this.button('', label, handler);
      button.className = 'pdp-option'; button.setAttribute('role', role); button.setAttribute('aria-checked', String(checked));
      const check = document.createElement('span'); check.className = 'pdp-check'; check.textContent = '✓';
      const text = document.createElement('span'); const title = document.createElement('span');
      title.className = 'pdp-option-label'; title.textContent = label; text.appendChild(title);
      if (dimensions) {
        const detail = document.createElement('span'); detail.className = 'pdp-option-dimensions'; detail.textContent = dimensions; text.appendChild(detail);
      }
      button.append(check, text); this.menu.appendChild(button); return button;
    }
    buildSettings() {
      this.sizeOptions = new Map(); this.settingOptions = [];
      this.section('Page layout');
      this.enabledOption = this.option('Enable page layout', 'Show page boundaries and preview controls', false, () => this.app.toggleEnabled(), 'checkbox');
      this.section('Page size');
      this.sizeOptions.set('none', this.option('None (pageless)', 'Infinite canvas', false, () => this.app.selectSize('none')));
      PAGE_SIZES.forEach((size) => this.sizeOptions.set(size.id, this.option(size.name, size.dimensions, false, () => this.app.selectSize(size.id))));
      this.section('Display zoom');
      [['Fit width', 'fit'], ['Actual size (100%)', 1], ['50%', 0.5], ['75%', 0.75], ['125%', 1.25], ['150%', 1.5], ['200%', 2]].forEach(([label, value]) => {
        this.settingOptions.push({ key: 'zoom', value, element: this.option(label, 'Presentation only', false, () => this.app.selectSetting('zoom', value)) });
      });
      const zoomLabel = document.createElement('label'); zoomLabel.className = 'pdp-zoom-manual'; zoomLabel.textContent = 'Manual zoom (%)';
      this.zoomInput = document.createElement('input'); this.zoomInput.type = 'number'; this.zoomInput.min = '25'; this.zoomInput.max = '200'; this.zoomInput.step = '5';
      this.app.lifecycle.listen(this.zoomInput, 'change', () => this.app.selectSetting('zoom', clamp(0.25, 2, (parseFloat(this.zoomInput.value) || 100) / 100)));
      zoomLabel.appendChild(this.zoomInput); this.menu.appendChild(zoomLabel);
      this.section('Orientation · Visual preview only');
      ['portrait', 'landscape'].forEach((value) => this.settingOptions.push({ key: 'orientation', value, element: this.option(value[0].toUpperCase() + value.slice(1), 'Visual preview only', false, () => this.app.selectSetting('orientation', value)) }));
      this.section('Preview margins · Visual preview only');
      Object.keys(MARGIN_PRESETS).forEach((value) => {
        const label = value === 'print' ? 'Proton print default' : value[0].toUpperCase() + value.slice(1);
        this.settingOptions.push({ key: 'marginPreset', value, element: this.option(label, 'Visual preview only', false, () => this.app.selectSetting('marginPreset', value)) });
      });
      this.customBlock = this.customInput('Block margin (px)', 'customBlockMargin', 0, 200, 1);
      this.customInline = this.customInput('Inline margin (%)', 'customInlineMargin', 0, 40, 0.5);
      this.section('Visual aids · Outside printable area');
      this.settingOptions.push({ key: 'guides', value: true, element: this.option('Rulers and margin ticks', 'Generated ruler geometry', false, () => this.app.toggleSetting('guides'), 'checkbox') });
      this.settingOptions.push({ key: 'pageNumbers', value: true, element: this.option('Page numbers', 'Outside the page', false, () => this.app.toggleSetting('pageNumbers'), 'checkbox') });
      this.settingOptions.push({ key: 'labels', value: true, element: this.option('Page size and orientation labels', 'Outside the page', false, () => this.app.toggleSetting('labels'), 'checkbox') });
      this.settingOptions.push({ key: 'lightPaper', value: true, element: this.option('White paper and black text in preview', 'Explicit light and dark palettes', false, () => this.app.toggleSetting('lightPaper'), 'checkbox') });
      this.previewOption = this.option('Print preview mode', 'Isolated document · non-editing', false, () => this.app.togglePreview(), 'checkbox');
    }
    customInput(labelText, key, minimum, maximum, step) {
      const label = document.createElement('label'); label.textContent = labelText;
      const input = document.createElement('input'); input.type = 'number'; input.min = String(minimum); input.max = String(maximum); input.step = String(step);
      input.setAttribute('aria-label', labelText);
      this.app.lifecycle.listen(input, 'change', () => {
        this.app.state.settings[key] = clamp(minimum, maximum, parseFloat(input.value) || 0);
        this.app.state.settings.marginPreset = 'custom'; this.app.settingsChanged();
      });
      label.appendChild(input); label.className = 'pdp-custom-margins'; this.menu.appendChild(label); return input;
    }
    toggle() {
      this.app.scheduleSync();
      if (this.app.state.activeSizeId === 'none') this.app.toggleEnabled();
      this.menu.hidden = !this.menu.hidden; this.launch.setAttribute('aria-expanded', String(!this.menu.hidden));
      if (!this.menu.hidden) { this.update(); (this.menu.querySelector('[aria-checked="true"]') || this.launch).focus(); }
    }
    position() {
      const anchor = document.querySelector(SELECTORS.toolbarAnchor) || document.querySelector(SELECTORS.toolbarGroup);
      if (anchor && anchor.isConnected) {
        const rect = anchor.getBoundingClientRect();
        if (rect.width || rect.height) {
          const left = rect.left >= 96 ? rect.left - 76 : rect.right + 8;
          this.panel.style.left = px(Math.max(8, left));
          this.panel.style.top = px(Math.max(8, rect.top - 2));
          this.panel.style.right = 'auto';
          return;
        }
      }
      this.panel.style.left = 'auto';
      this.panel.style.top = '72px';
      this.panel.style.right = '12px';
    }
    close() { this.menu.hidden = true; this.launch.setAttribute('aria-expanded', 'false'); }
    onKeydown(event) {
      if (event.key === 'Escape') { event.preventDefault(); this.close(); this.launch.focus(); return; }
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
      const options = Array.from(this.menu.querySelectorAll('.pdp-option, .pdp-nav-button'));
      const current = options.indexOf(this.app.host.shadow.activeElement);
      let next = 0;
      if (event.key === 'End') next = options.length - 1;
      else if (event.key === 'ArrowDown') next = (current + 1 + options.length) % options.length;
      else if (event.key === 'ArrowUp') next = (current - 1 + options.length) % options.length;
      event.preventDefault(); if (options[next]) options[next].focus();
    }
    update() {
      const { activeSizeId, settings, model, currentPage, geometry, editor, canvas, previewMode } = this.app.state;
      this.panel.hidden = false;
      this.position();
      this.launch.textContent = activeSizeId === 'none' ? 'Enable pages' : 'Pages';
      const launchLabel = activeSizeId === 'none' ? 'Enable page layout' : 'Page layout and preview';
      this.launch.setAttribute('aria-label', launchLabel);
      this.launch.title = launchLabel;
      this.enabledOption.setAttribute('aria-checked', String(activeSizeId !== 'none'));
      this.sizeOptions.forEach((element, key) => element.setAttribute('aria-checked', String(key === activeSizeId)));
      this.settingOptions.forEach(({ key, value, element }) => element.setAttribute('aria-checked', String(settings[key] === value)));
      this.previewOption.setAttribute('aria-checked', String(previewMode));
      if (this.app.host.shadow.activeElement !== this.zoomInput) this.zoomInput.value = String(Math.round((settings.zoom === 'fit' ? geometry ? geometry.zoom : 1 : settings.zoom) * 100));
      if (this.app.host.shadow.activeElement !== this.customBlock) this.customBlock.value = String(settings.customBlockMargin);
      if (this.app.host.shadow.activeElement !== this.customInline) this.customInline.value = String(settings.customInlineMargin);
      const count = model ? model.pageCount : 1;
      if (!editor) this.status.textContent = 'Editor not detected · click to rescan';
      else if (!canvas) this.status.textContent = 'Editor layout not detected';
      else this.status.textContent = `${currentPage} / ${count} · ${Math.round((geometry ? geometry.zoom : 1) * 100)}%`;
      this.previous.disabled = !model || currentPage <= 1;
      this.next.disabled = !model || currentPage >= count;
    }
  }

  class Observers {
    constructor(app) {
      this.app = app; this.resize = null; this.editorObserver = null; this.canvasObserver = null;
      this.parentObserver = null; this.bodyObserver = null; this.themeObserver = null; this.floating = new Map(); this.widths = new Map();
    }
    attach() {
      this.detach();
      const { editor, canvas, scrollElement, panel, leftPanel, rightPanel } = this.app.state;
      if (!editor || !canvas) return;
      const lifecycle = this.app.lifecycle;
      if (typeof ResizeObserver !== 'undefined') {
        this.resize = lifecycle.observe(new ResizeObserver((entries) => {
          let widthChanged = false;
          entries.forEach((entry) => {
            const width = entry.contentRect.width;
            const previous = this.widths.get(entry.target);
            if (previous !== undefined && previous !== width && entry.target !== editor) widthChanged = true;
            this.widths.set(entry.target, width);
          });
          if (widthChanged) this.app.state.centeringDirty = true;
          this.app.scheduleLayout();
        }));
        [editor, canvas, scrollElement, panel, leftPanel, rightPanel].filter(Boolean).forEach((element) => this.resize.observe(element));
      }
      if (typeof MutationObserver !== 'undefined') {
        this.editorObserver = lifecycle.observe(new MutationObserver((records) => {
          if (lifecycle.paused) return;
          if (!editor.isConnected || document.querySelector(SELECTORS.editor) !== editor) { this.app.scheduleSync(); return; }
          if (records.some((record) => record.type === 'childList')) {
            this.app.scheduler.cancel('content');
            this.app.scheduler.cancel('floating');
            this.app.scheduleLayout();
          } else if (records.some((record) => record.type === 'characterData')) this.app.scheduleContent(180);
          else this.app.scheduleContent(80);
        }));
        this.editorObserver.observe(editor, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['style', 'class'] });
        this.canvasObserver = lifecycle.observe(new MutationObserver(() => {
          if (lifecycle.paused) return;
          if (!editor.isConnected || !canvas.isConnected || document.querySelector(SELECTORS.editor) !== editor) this.app.scheduleSync();
          else this.app.scheduleFloating();
        }));
        this.canvasObserver.observe(canvas, { childList: true, subtree: false });
        if (canvas.parentElement) {
          this.parentObserver = lifecycle.observe(new MutationObserver((records) => {
            if (lifecycle.paused) return;
            const relevant = records.some((record) => [...Array.from(record.addedNodes), ...Array.from(record.removedNodes)].some((node) => {
              if (node === editor || node === canvas) return true;
              if (matches(node, SELECTORS.editor) || matches(node, SELECTORS.canvas)) return true;
              return typeof node.contains === 'function' && (node.contains(editor) || node.contains(canvas));
            }));
            if (relevant || !editor.isConnected || !canvas.isConnected) this.app.scheduleSync();
          }));
          this.parentObserver.observe(canvas.parentElement, { childList: true, subtree: true });
        }
        if (document.body) {
          this.bodyObserver = lifecycle.observe(new MutationObserver((records) => {
            if (lifecycle.paused) return;
            const relevant = records.some((record) => [...Array.from(record.addedNodes), ...Array.from(record.removedNodes)].some((node) => matches(node, SELECTORS.appRoot) || typeof node.contains === 'function' && (node.contains(editor) || node.contains(canvas))));
            if (relevant) this.app.scheduleSync();
          }));
          this.bodyObserver.observe(document.body, { childList: true, subtree: false });
        }
        this.themeObserver = lifecycle.observe(new MutationObserver(() => this.app.themeChanged()));
        this.themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme-mode'] });
        if (document.body) this.themeObserver.observe(document.body, { attributes: true, attributeFilter: ['class', 'style', 'data-theme-mode'] });
      }
      this.updateFloating([]);
    }
    updateFloating(elements) {
      const next = new Set(elements);
      this.floating.forEach((observer, element) => {
        if (next.has(element) && element.isConnected) return;
        observer.disconnect(); this.app.lifecycle.observers.delete(observer); this.floating.delete(element);
      });
      next.forEach((element) => {
        if (this.floating.has(element) || !element.isConnected || typeof MutationObserver === 'undefined') return;
        const observer = this.app.lifecycle.observe(new MutationObserver(() => this.app.scheduleFloating()));
        observer.observe(element, { attributes: true, attributeFilter: ['style', 'class'], childList: true, subtree: true });
        this.floating.set(element, observer);
      });
    }
    detach() {
      [this.resize, this.editorObserver, this.canvasObserver, this.parentObserver, this.bodyObserver, this.themeObserver].forEach((observer) => {
        if (!observer) return;
        observer.disconnect();
        this.app.lifecycle.observers.delete(observer);
      });
      this.floating.forEach((observer) => {
        observer.disconnect();
        this.app.lifecycle.observers.delete(observer);
      });
      this.floating.clear();
      this.widths.clear();
      this.resize = null; this.editorObserver = null; this.canvasObserver = null; this.parentObserver = null;
      this.bodyObserver = null; this.themeObserver = null;
    }
    dispose() { this.detach(); }
  }

  class Navigation {
    constructor(app) { this.app = app; }
    captureAnchor(measurement) {
      if (!measurement) return null;
      const { visible } = measurement.viewport;
      const selection = measurement.selection;
      if (selection && selection.block) {
        const block = measurement.blocks.find((item) => item.block === selection.block);
        if (block) return { block: selection.block, offsetY: selection.nativeCaretRect.top - block.nativeScreenRect.top, viewportOffset: selection.caretRect.top - visible.top };
      }
      const block = measurement.blocks.find((item) => !item.manualBreak && item.nativeScreenRect.bottom >= visible.top + 8);
      if (!block) return null;
      return { block: block.block, offsetY: visible.top + 8 - block.nativeScreenRect.top, viewportOffset: 8 };
    }
    restoreComputed(anchor, model, measurement) {
      const app = this.app;
      if (!anchor || !measurement) return;
      const entry = model.entries.find((item) => item.block === anchor.block);
      if (!entry) return;
      const viewport = measurement.viewport;
      const zoom = measurement.zoom;
      const predictedBlockTop = viewport.editorRect.top + (entry.visualTop - app.state.editor.scrollTop) * zoom;
      const anchorDelta = predictedBlockTop + anchor.offsetY - viewport.visible.top - anchor.viewportOffset;
      let scrollTop = app.state.scrollElement.scrollTop + anchorDelta;
      const selection = measurement.selection;
      if (selection && selection.block === anchor.block) {
        const previousOffset = app.state.blockOffsets.get(anchor.block) || 0;
        const caretDelta = (entry.offset - previousOffset) * zoom;
        const predictedTop = selection.caretRect.top + caretDelta - anchorDelta;
        const predictedBottom = selection.caretRect.bottom + caretDelta - anchorDelta;
        if (predictedTop < viewport.visible.top) scrollTop -= viewport.visible.top - predictedTop;
        else if (predictedBottom > viewport.visible.bottom) scrollTop += predictedBottom - viewport.visible.bottom;
      }
      app.state.scrollElement.scrollTop = Math.max(0, scrollTop);
      if (app.state.centeringDirty) {
        this.centerHorizontally(viewport);
        app.state.centeringDirty = false;
      }
      app.scheduler.raf('overlayPosition', () => this.syncOverlay());
    }
    centerHorizontally(existingViewport) {
      const app = this.app;
      const viewport = existingViewport || Measurement.viewport(app);
      if (!viewport) return;
      const { scrollElement } = app.state;
      const canvasCenter = viewport.canvasRect.left - viewport.scrollRect.left + viewport.canvasRect.width / 2;
      const visibleCenter = viewport.visible.left - viewport.scrollRect.left + viewport.visible.width / 2;
      const target = Math.max(0, scrollElement.scrollLeft + canvasCenter - visibleCenter);
      if (Math.abs(target - scrollElement.scrollLeft) > 1) scrollElement.scrollLeft = target;
    }
    ensureCaretVisible() {
      const app = this.app;
      if (app.state.previewMode || !app.state.editor || !app.state.scrollElement) return;
      const selection = window.getSelection();
      if (!selection || !selection.rangeCount || !app.state.editor.contains(selection.anchorNode)) return;
      const viewport = Measurement.viewport(app);
      if (!viewport) return;
      const range = selection.getRangeAt(0).cloneRange();
      const caret = range.getBoundingClientRect();
      let top = app.state.scrollElement.scrollTop, left = app.state.scrollElement.scrollLeft;
      if (caret.top < viewport.visible.top) top -= viewport.visible.top - caret.top;
      else if (caret.bottom > viewport.visible.bottom) top += caret.bottom - viewport.visible.bottom;
      if (caret.left < viewport.visible.left) left -= viewport.visible.left - caret.left;
      else if (caret.right > viewport.visible.right) left += caret.right - viewport.visible.right;
      if (top !== app.state.scrollElement.scrollTop) app.state.scrollElement.scrollTop = Math.max(0, top);
      if (left !== app.state.scrollElement.scrollLeft) app.state.scrollElement.scrollLeft = Math.max(0, left);
    }
    syncOverlay() {
      const app = this.app;
      const viewport = Measurement.viewport(app);
      if (!viewport || !app.state.geometry) return;
      app.furniture.update(viewport.editorRect, app.state.geometry);
      app.preview.setBounds(viewport.panelRect, viewport.visible);
      if (app.state.previewMode) app.preview.center();
      this.updateCurrentPage(viewport);
    }
    updateCurrentPage(existingViewport) {
      const app = this.app;
      const viewport = existingViewport || Measurement.viewport(app);
      const { model, geometry } = app.state;
      if (!viewport || !model || !geometry) return;
      const center = viewport.visible.top + viewport.visible.height / 2;
      const offset = (center - viewport.editorRect.top) / geometry.zoom;
      app.state.currentPage = clamp(1, model.pageCount, Math.floor(Math.max(0, offset) / geometry.stride) + 1);
      this.update();
    }
    onScroll() { this.app.scheduler.raf('scrollUpdate', () => this.syncOverlay()); }
    onPreviewScroll() {
      const app = this.app;
      if (!app.state.previewMode || !app.preview.ready || !app.state.geometry) return;
      app.scheduler.raf('previewPageUpdate', () => {
        const geometry = app.state.geometry;
        const offset = Math.max(0, app.preview.scroll.scrollTop - geometry.topOffset * geometry.zoom);
        app.state.currentPage = clamp(1, app.state.model.pageCount, Math.floor(offset / geometry.scaledStride) + 1);
        this.update();
      });
    }
    onSelectionChange() {
      const app = this.app;
      const selection = window.getSelection();
      if (!selection || !selection.anchorNode || !app.state.editor || !app.state.editor.contains(selection.anchorNode)) return;
      app.scheduler.raf('caretVisibility', () => this.ensureCaretVisible());
    }
    goToPage(index) {
      const app = this.app;
      const { model, geometry } = app.state;
      if (!model || !geometry) return;
      const pageIndex = clamp(0, model.pageCount - 1, index);
      app.state.currentPage = pageIndex + 1;
      if (app.state.previewMode) app.preview.scrollToPage(pageIndex);
      else {
        const viewport = Measurement.viewport(app);
        if (viewport) {
          const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
          const editorContentTop = app.state.scrollElement.scrollTop + viewport.editorRect.top - viewport.scrollRect.top;
          const top = editorContentTop + pageIndex * geometry.scaledStride - geometry.topOffset * geometry.zoom;
          app.state.scrollElement.scrollTo({ top, behavior }); this.centerHorizontally(viewport);
        }
      }
      this.app.state.centeringDirty = false;
      this.update();
    }
    update() { this.app.ui.update(); }
  }

  class App {
    constructor() {
      this.lifecycle = new Lifecycle();
      this.scheduler = new Scheduler(this.lifecycle);
      this.geometry = new Geometry();
      this.state = {
        activeSizeId: this.readSize(), settings: this.readSettings(), previewMode: false, theme: 'light', body: null,
        editor: null, canvas: null, scrollElement: null, panel: null, leftPanel: null, rightPanel: null,
        geometry: null, measurement: null, model: null,
        blockOffsets: new Map(), floatingOffsets: new Map(), floatingCorrections: new Map(),
        nativeBlockTranslates: new Map(), nativeFloatingTranslates: new Map(),
        previewDescriptors: new Map(), previewCache: new Map(), lastLayoutKey: '', lastViewportWidth: 1,
        currentPage: 1, geometryDirty: true, centeringDirty: true, printing: false, floatingVerifyPass: 0,
      };
      this.lastEnabledSize = this.state.activeSizeId === 'none' ? 'a4' : this.state.activeSizeId;
    }
    readSize() {
      try {
        const value = window.localStorage.getItem(STORAGE_KEY);
        if (value === 'none' || PAGE_SIZES.some((size) => size.id === value)) return value;
      } catch {}
      return 'a4';
    }
    readSettings() {
      const result = { ...DEFAULT_SETTINGS };
      try {
        const stored = JSON.parse(window.localStorage.getItem(SETTINGS_KEY) || '{}');
        if (stored.zoom === 'fit' || typeof stored.zoom === 'number' && stored.zoom >= 0.25 && stored.zoom <= 2) result.zoom = stored.zoom;
        if (['portrait', 'landscape'].includes(stored.orientation)) result.orientation = stored.orientation;
        if (Object.prototype.hasOwnProperty.call(MARGIN_PRESETS, stored.marginPreset)) result.marginPreset = stored.marginPreset;
        ['guides', 'pageNumbers', 'labels', 'lightPaper'].forEach((key) => { if (typeof stored[key] === 'boolean') result[key] = stored[key]; });
        if (Number.isFinite(stored.customBlockMargin)) result.customBlockMargin = clamp(0, 200, stored.customBlockMargin);
        if (Number.isFinite(stored.customInlineMargin)) result.customInlineMargin = clamp(0, 40, stored.customInlineMargin);
      } catch {}
      return result;
    }
    storeSettings() {
      try {
        window.localStorage.setItem(STORAGE_KEY, this.state.activeSizeId);
        window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.state.settings));
      } catch {}
    }
    start() {
      this.style = new StyleManager(this); this.style.ensure();
      this.host = new HostManager(this);
      this.furniture = new FurnitureManager(this);
      this.preview = new PreviewManager(this);
      this.ui = new UI(this);
      this.observers = new Observers(this);
      this.navigation = new Navigation(this);
      this.detectTheme(); this.bindGlobalListeners(); this.scheduleSync();
    }
    bindGlobalListeners() {
      this.lifecycle.listen(window, 'resize', () => this.requestCentering());
      this.lifecycle.listen(window, 'scroll', (event) => {
        if (event.target === this.state.scrollElement || event.target === document) this.navigation.onScroll();
      }, { passive: true, capture: true });
      this.lifecycle.listen(window, 'popstate', () => this.scheduleSync());
      this.lifecycle.listen(window, 'hashchange', () => this.scheduleSync());
      if (window.navigation) this.lifecycle.listen(window.navigation, 'navigate', () => this.scheduleSync());
      this.lifecycle.listen(document, 'selectionchange', () => this.navigation.onSelectionChange());
      this.lifecycle.listen(document, 'pointerdown', (event) => { if (!event.composedPath().includes(this.host.host)) this.ui.close(); }, { capture: true });
      this.lifecycle.listen(document, 'keydown', (event) => {
        const typing = event.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.nodeName);
        if (!typing && event.altKey && ['PageUp', 'PageDown'].includes(event.key) && this.state.model) {
          event.preventDefault();
          this.navigation.goToPage(this.state.currentPage - 1 + (event.key === 'PageDown' ? 1 : -1));
        }
      });
      this.lifecycle.listen(window, 'storage', (event) => {
        if (event.key === STORAGE_KEY) { this.state.activeSizeId = this.readSize(); this.settingsChanged(); }
        else if (event.key === SETTINGS_KEY) { this.state.settings = this.readSettings(); this.settingsChanged(); }
      });
      this.lifecycle.listen(window, 'beforeprint', () => {
        this.state.printing = true; this.scheduler.cancelAll(); this.lifecycle.pause();
      });
      this.lifecycle.listen(window, 'afterprint', () => {
        this.state.printing = false; this.lifecycle.resume(); this.scheduleSync();
      });
      this.lifecycle.listen(window, 'pagehide', (event) => {
        if (!event.persisted) this.dispose();
        else { this.scheduler.cancelAll(); this.lifecycle.pause(); }
      });
      this.lifecycle.listen(window, 'pageshow', (event) => {
        if (event.persisted) { this.lifecycle.resume(); this.scheduleSync(); }
      });
    }
    detectTheme() {
      const themed = this.state.editor && this.state.editor.closest('[data-theme-mode]');
      const value = themed && themed.dataset ? themed.dataset.themeMode : document.documentElement.dataset.themeMode || document.body && document.body.dataset.themeMode;
      const scheme = this.state.editor ? window.getComputedStyle(this.state.editor).colorScheme : '';
      const theme = value === 'dark' || !value && scheme.includes('dark') || !value && !scheme && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
      if (theme === this.state.theme && this.host.host.dataset.theme === theme) return;
      this.state.theme = theme; this.host.setTheme(theme); this.preview.setTheme(theme); this.state.lastLayoutKey = '';
    }
    themeChanged() { this.detectTheme(); this.state.lastLayoutKey = ''; this.scheduleLayout(); }
    sync() {
      if (this.state.printing || this.lifecycle.disposed) return;
      this.style.ensureConnected();
      this.host.ensure();
      const body = document.body;
      const editor = document.querySelector(SELECTORS.editor);
      const canvas = editor ? editor.closest(SELECTORS.canvas) : null;
      const scrollElement = canvas ? canvas.closest(SELECTORS.scroll) : null;
      const panel = canvas || editor && editor.parentElement;
      const leftPanel = canvas && canvas.parentElement ? canvas.parentElement.querySelector(SELECTORS.leftPanel) : null;
      const rightPanel = canvas && canvas.parentElement ? canvas.parentElement.querySelector(SELECTORS.rightPanel) : null;
      if (editor && canvas) this.scheduler.cancel('retry');
      else this.scheduler.debounce('retry', () => this.scheduleSync(), 500);
      const changed = body !== this.state.body || editor !== this.state.editor || canvas !== this.state.canvas || scrollElement !== this.state.scrollElement || leftPanel !== this.state.leftPanel || rightPanel !== this.state.rightPanel;
      if (changed) {
        this.observers.detach();
        this.state.body = body;
        this.state.editor = editor; this.state.canvas = canvas; this.state.scrollElement = scrollElement; this.state.panel = panel;
        this.state.leftPanel = leftPanel; this.state.rightPanel = rightPanel;
        this.state.geometry = null; this.state.model = null; this.state.measurement = null;
        this.state.blockOffsets = new Map(); this.state.floatingOffsets = new Map(); this.state.floatingCorrections = new Map();
        this.state.nativeBlockTranslates = new Map(); this.state.nativeFloatingTranslates = new Map();
        this.state.previewDescriptors = new Map(); this.state.previewCache = new Map();
        this.state.lastLayoutKey = ''; this.state.geometryDirty = true; this.state.centeringDirty = true; this.state.currentPage = 1;
        this.furniture.clear(); this.preview.clear(); this.detectTheme();
        if (!editor || !canvas) this.style.write('');
        if (editor && canvas && this.state.activeSizeId !== 'none') this.observers.attach();
      }
      this.ui.update(); this.scheduleLayout();
    }
    scheduleSync() { this.scheduler.raf('sync', () => this.sync()); }
    scheduleContent(delay = 120) {
      if (this.state.activeSizeId !== 'none') this.scheduler.debounce('content', () => this.scheduleLayout(), delay);
    }
    scheduleFloating() {
      if (this.state.activeSizeId !== 'none') this.scheduler.debounce('floating', () => this.scheduleLayout(), 60);
    }
    requestCentering() {
      this.state.centeringDirty = true;
      this.scheduleLayout();
    }
    scheduleLayout() {
      if (this.state.printing || this.lifecycle.disposed || this.state.activeSizeId === 'none' || !this.state.editor) return;
      this.scheduler.raf('layout', () => this.layout());
    }
    prepareGeometry(viewport) {
      const geometry = this.geometry.get(this.state.activeSizeId, this.state.settings, viewport);
      this.state.geometry = geometry; this.state.lastViewportWidth = viewport.width; this.state.geometryDirty = false;
      this.state.centeringDirty = true;
      this.state.blockOffsets = new Map(); this.state.floatingOffsets = new Map(); this.state.floatingCorrections = new Map();
      this.state.nativeBlockTranslates = new Map(); this.state.nativeFloatingTranslates = new Map();
      this.state.lastLayoutKey = ''; this.state.floatingVerifyPass = 0;
      this.style.write(GlobalCSS.geometry(this, geometry, this.state.model ? this.state.model.editorMinHeight : geometry.pageHeight));
      this.scheduler.raf('layout', () => this.layout());
    }
    layout() {
      if (this.state.printing || this.lifecycle.disposed || this.state.activeSizeId === 'none' || !this.state.editor) return;
      if (this.state.geometryDirty || !this.state.geometry) {
        const viewport = Measurement.viewport(this);
        if (viewport) this.prepareGeometry(viewport);
        return;
      }
      const measurement = Measurement.read(this);
      if (!measurement) return;
      const geometry = this.geometry.get(this.state.activeSizeId, this.state.settings, measurement.viewport);
      if (geometry.key !== this.state.geometry.key || measurement.viewport.width !== this.state.lastViewportWidth) {
        this.prepareGeometry(measurement.viewport); return;
      }
      this.detectTheme();
      const model = Pagination.compute(measurement, geometry);
      const floatingEntries = Floating.resolve(measurement, model, this);
      const floatingSignature = floatingEntries.map((entry) => `${entry.path}:${cssPath(entry.block)}:${round(entry.offsetX)}:${round(entry.offsetY)}`).join('|');
      const key = JSON.stringify([geometry.key, model.signature, floatingSignature, this.state.previewMode, this.state.theme, this.state.settings.lightPaper]);
      this.state.measurement = measurement; this.state.model = model; this.state.geometry = geometry;
      this.observers.updateFloating(measurement.floating.map((item) => item.element));
      if (key === this.state.lastLayoutKey) {
        this.furniture.update(measurement.viewport.editorRect, geometry);
        this.preview.setBounds(measurement.viewport.panelRect, measurement.viewport.visible);
        if (this.state.centeringDirty) {
          this.navigation.centerHorizontally(measurement.viewport);
          if (this.state.previewMode) this.preview.center();
          this.state.centeringDirty = false;
        }
        this.navigation.ensureCaretVisible(); this.navigation.updateCurrentPage(measurement.viewport);
        return;
      }
      const anchor = this.navigation.captureAnchor(measurement);
      if (this.state.previewMode) {
        const captured = Sanitizer.captureModel(model, geometry, this.state.previewCache);
        this.state.previewDescriptors = captured.descriptors; this.state.previewCache = captured.cache;
      }
      const blockOffsets = new Map();
      model.entries.forEach((entry) => blockOffsets.set(entry.block, entry.offset));
      const floatingOffsets = new Map();
      floatingEntries.forEach((entry) => floatingOffsets.set(entry.element, { x: entry.offsetX, y: entry.offsetY }));
      this.style.write(GlobalCSS.build(this, model, floatingEntries));
      this.navigation.restoreComputed(anchor, model, measurement);
      this.state.blockOffsets = blockOffsets; this.state.floatingOffsets = floatingOffsets;
      this.state.lastLayoutKey = key;
      this.furniture.render(model, geometry, this.state.settings); this.furniture.update(measurement.viewport.editorRect, geometry);
      this.preview.setBounds(measurement.viewport.panelRect, measurement.viewport.visible);
      if (this.state.previewMode) this.preview.render(); else this.preview.clear();
      this.navigation.update();
      this.scheduler.raf('postLayout', () => this.postLayout(floatingEntries));
    }
    postLayout(floatingEntries) {
      if (this.state.printing || this.lifecycle.disposed) return;
      this.navigation.ensureCaretVisible();
      const floatingChanged = Floating.verify(floatingEntries, this);
      if (floatingChanged && this.state.floatingVerifyPass < 2) {
        this.state.floatingVerifyPass += 1; this.state.lastLayoutKey = ''; this.scheduleLayout();
      } else if (!floatingChanged) this.state.floatingVerifyPass = 0;
      this.scheduler.raf('overlayPosition', () => this.navigation.syncOverlay());
    }
    toggleEnabled() {
      this.selectSize(this.state.activeSizeId === 'none' ? this.lastEnabledSize || 'a4' : 'none');
    }
    selectSize(sizeId) {
      if (sizeId !== 'none') this.lastEnabledSize = sizeId;
      this.state.activeSizeId = sizeId; this.state.geometryDirty = true; this.state.lastLayoutKey = '';
      this.storeSettings(); this.ui.close();
      if (sizeId === 'none') {
        this.observers.detach(); this.style.write(''); this.furniture.clear(); this.preview.clear();
        this.state.model = null; this.state.geometry = null; this.state.measurement = null;
        this.state.blockOffsets.clear(); this.state.floatingOffsets.clear(); this.state.floatingCorrections.clear();
        this.state.nativeBlockTranslates.clear(); this.state.nativeFloatingTranslates.clear();
        this.state.previewCache.clear(); this.state.previewDescriptors.clear();
      } else {
        if (!this.observers.editorObserver) this.observers.attach();
        this.scheduleLayout();
      }
      this.ui.update();
    }
    selectSetting(key, value) { this.state.settings[key] = value; this.settingsChanged(); this.ui.close(); }
    toggleSetting(key) { this.state.settings[key] = !this.state.settings[key]; this.settingsChanged(); this.ui.close(); }
    settingsChanged() {
      this.state.geometryDirty = true; this.state.lastLayoutKey = ''; this.storeSettings();
      this.preview.setTheme(this.state.theme); this.scheduleLayout(); this.ui.update();
    }
    togglePreview() {
      this.state.previewMode = !this.state.previewMode; this.state.geometryDirty = true; this.state.lastLayoutKey = '';
      this.ui.close(); this.ui.launch.focus();
      if (!this.state.previewMode) {
        this.preview.clear();
        this.state.previewCache.clear();
        this.state.previewDescriptors.clear();
      }
      this.scheduleLayout(); this.ui.update();
    }
    dispose() {
      if (this.lifecycle.disposed) return;
      this.scheduler.cancelAll();
      if (this.observers) this.observers.dispose();
      if (this.preview) this.preview.dispose();
      if (this.furniture) this.furniture.clear();
      if (this.host) this.host.dispose();
      if (this.style) this.style.dispose();
      this.state.previewCache.clear(); this.state.previewDescriptors.clear(); this.state.blockOffsets.clear();
      this.state.floatingOffsets.clear(); this.state.floatingCorrections.clear();
      this.state.nativeBlockTranslates.clear(); this.state.nativeFloatingTranslates.clear();
      this.lifecycle.dispose(); delete window[GLOBAL_KEY];
    }
  }

  const app = new App();
  app.start();
})();
