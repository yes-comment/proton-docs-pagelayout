// ==UserScript==
// @name         Proton Docs Page Layout
// @namespace    https://github.com/yes-comment/proton-docs-pagelayout
// @version      2.0.0
// @description  Visual page-size guides and print preview for the Proton Docs editor in Violentmonkey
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

  const SELECTORS = {
    toolbar: '[data-testid="undo-redo-options"]',
    toolbarAnchor: '[data-testid="content-properties-button"]',
    editorContent: '[data-testid="main-editor"]',
    editorCanvas: '.docs-layout-center-panel',
    scrollContainer: '.docs-layout-grid',
  };

  const FLOATING_SELECTOR = '[data-testid="table-button-group"], .Lexical__cursorsContainer > *, .TableCellResizer__resizer, .image-resizer, [data-testid="image-resizer"]';
  const STORAGE_KEY = 'pdp.page-layout.size';
  const SETTINGS_KEY = 'pdp.page-layout.visual';
  const DEFAULT_SIZE = 'a4';
  const MM_TO_PX = 96 / 25.4;
  const PRINT_ROOT_FONT_SIZE_PX = 10 * 96 / 72;
  const PRINT_LINE_HEIGHT_RATIO = 1.5;
  const PRINT_PARAGRAPH_SPACING_PX = 0.75 * PRINT_ROOT_FONT_SIZE_PX;
  const PRINT_EDITOR_PADDING_PX = 3.5 * PRINT_ROOT_FONT_SIZE_PX;
  const PRINT_BODY_PADDING_PX = 0.5 * PRINT_ROOT_FONT_SIZE_PX;
  const PRINT_INLINE_MARGIN_PERCENT = 10;
  const PRINT_INLINE_PADDING_EXTRA_PX = (1 - 2 * PRINT_INLINE_MARGIN_PERCENT / 100) * PRINT_BODY_PADDING_PX;
  const PAGE_GAP_PX = 24;
  const PAGE_TOP_OFFSET_PX = 24;
  const DEFAULT_SETTINGS = {
    zoom: 1,
    orientation: 'portrait',
    marginPreset: 'print',
    guides: false,
    pageNumbers: false,
    labels: false,
    lightPaper: false,
    customBlockMargin: PRINT_EDITOR_PADDING_PX,
    customInlineMargin: PRINT_INLINE_MARGIN_PERCENT,
  };
  const MARGIN_PRESETS = {
    print: { block: PRINT_EDITOR_PADDING_PX, inlinePercent: PRINT_INLINE_MARGIN_PERCENT, inlineExtra: PRINT_INLINE_PADDING_EXTRA_PX },
    narrow: { block: 24, inlinePercent: 5, inlineExtra: 0 },
    normal: { block: 64, inlinePercent: 12.5, inlineExtra: 0 },
    wide: { block: 96, inlinePercent: 15, inlineExtra: 0 },
    custom: { block: PRINT_EDITOR_PADDING_PX, inlinePercent: PRINT_INLINE_MARGIN_PERCENT, inlineExtra: 0 },
  };
  const CANVAS_PROPERTIES = [
    '--pdp-page-width',
    '--pdp-page-height',
    '--pdp-page-gap',
    '--pdp-page-margin',
    '--pdp-page-inline-margin',
    '--pdp-editor-min-height',
    '--pdp-editor-font-size',
    '--pdp-editor-line-height',
    '--pdp-paragraph-spacing',
    '--pdp-page-offset-top',
    '--pdp-zoom',
  ];
  const SCROLL_PROPERTIES = ['--pdp-scroll-gutter'];
  const PAGE_SIZES = [
    { id: 'a4', name: 'A4', widthMm: 210, heightMm: 297, dimensions: '210 × 297 mm · 8.27 × 11.69 in' },
    { id: 'a5', name: 'A5', widthMm: 148, heightMm: 210, dimensions: '148 × 210 mm · 5.83 × 8.27 in' },
    { id: 'a3', name: 'A3', widthMm: 297, heightMm: 420, dimensions: '297 × 420 mm · 11.69 × 16.54 in' },
    { id: 'letter', name: 'Letter', widthMm: 216, heightMm: 279, dimensions: '216 × 279 mm · 8.5 × 11 in' },
    { id: 'legal', name: 'Legal', widthMm: 216, heightMm: 356, dimensions: '216 × 356 mm · 8.5 × 14 in' },
    { id: 'tabloid', name: 'Tabloid', widthMm: 279, heightMm: 432, dimensions: '279 × 432 mm · 11 × 17 in' },
    { id: 'b5', name: 'B5 (ISO)', widthMm: 176, heightMm: 250, dimensions: '176 × 250 mm · 6.93 × 9.84 in' },
    { id: 'executive', name: 'Executive', widthMm: 184, heightMm: 267, dimensions: '184 × 267 mm · 7.25 × 10.5 in' },
    { id: 'folio', name: 'Folio', widthMm: 210, heightMm: 330, dimensions: '210 × 330 mm · 8.27 × 13 in' },
    { id: 'statement', name: 'Statement', widthMm: 140, heightMm: 216, dimensions: '140 × 216 mm · 5.5 × 8.5 in' },
  ];

  let activeSizeId = readStoredSize();
  let settings = readSettings();
  let appliedSizeId = null;
  let editor = null;
  let canvas = null;
  let scrollElement = null;
  let toolbarItem = null;
  let toolbarButton = null;
  let menu = null;
  let pageStatus = null;
  let previousButton = null;
  let nextButton = null;
  let customBlockInput = null;
  let customInlineInput = null;
  let resizeObserver = null;
  let typographyObserver = null;
  let floatingObserver = null;
  let syncPending = false;
  let layoutPending = false;
  let pageUpdatePending = false;
  let printing = false;
  let previewMode = false;
  let previewInteractionActive = false;
  let originalContentEditable = null;
  let originalAriaReadonly = null;
  let userHasScrolled = false;
  let lastLayoutKey = '';
  let translatedBlocks = [];
  let translatedFloating = [];
  let furnitureLayer = null;
  let continuationLayer = null;
  let previewRoot = null;
  let currentLayout = null;
  let currentPage = 1;

  function readStoredSize() {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored === 'none' || PAGE_SIZES.some((size) => size.id === stored)) return stored;
    } catch {}
    return DEFAULT_SIZE;
  }

  function readSettings() {
    const result = { ...DEFAULT_SETTINGS };
    try {
      const stored = JSON.parse(window.localStorage.getItem(SETTINGS_KEY) || '{}');
      if (stored.zoom === 'fit' || (typeof stored.zoom === 'number' && stored.zoom >= 0.25 && stored.zoom <= 2)) result.zoom = stored.zoom;
      if (['portrait', 'landscape'].includes(stored.orientation)) result.orientation = stored.orientation;
      if (Object.prototype.hasOwnProperty.call(MARGIN_PRESETS, stored.marginPreset)) result.marginPreset = stored.marginPreset;
      ['guides', 'pageNumbers', 'labels', 'lightPaper'].forEach((key) => {
        if (typeof stored[key] === 'boolean') result[key] = stored[key];
      });
      if (Number.isFinite(stored.customBlockMargin)) result.customBlockMargin = clamp(0, 200, stored.customBlockMargin);
      if (Number.isFinite(stored.customInlineMargin)) result.customInlineMargin = clamp(0, 40, stored.customInlineMargin);
    } catch {}
    return result;
  }

  function storeSize(sizeId) {
    try {
      window.localStorage.setItem(STORAGE_KEY, sizeId);
    } catch {}
  }

  function storeSettings() {
    try {
      window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {}
  }

  function round(value) {
    return Math.round(value * 100) / 100;
  }

  function clamp(minimum, maximum, value) {
    return Math.min(maximum, Math.max(minimum, value));
  }

  function prefersReducedMotion() {
    return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function injectStyles() {
    if (document.getElementById('pdp-page-layout-styles')) return;
    const style = document.createElement('style');
    style.id = 'pdp-page-layout-styles';
    style.textContent = `
      .pdp-toolbar-item {
        position: relative;
        display: flex;
        flex-shrink: 0;
      }
      .pdp-toolbar-item[hidden],
      .pdp-popover[hidden] {
        display: none !important;
      }
      .pdp-toolbar-button,
      .pdp-nav-button {
        color: var(--text-norm);
      }
      .pdp-toolbar-button[aria-expanded="true"],
      .pdp-nav-button:hover {
        background: var(--interaction-default-active);
      }
      .pdp-popover {
        position: absolute;
        top: calc(100% + 8px);
        right: 0;
        z-index: 1000;
        width: 340px;
        max-width: calc(100vw - 24px);
        max-height: min(680px, calc(100vh - 80px));
        overflow-y: auto;
        padding: 6px;
        border: 1px solid var(--border-norm);
        border-radius: 12px;
        background: var(--background-norm);
        color: var(--text-norm);
        box-shadow: 0 12px 32px rgba(12, 12, 20, 0.16), 0 2px 8px rgba(12, 12, 20, 0.1);
      }
      .pdp-navigation {
        display: grid;
        grid-template-columns: 32px 32px 32px minmax(0, 1fr);
        gap: 4px;
        align-items: center;
        padding: 4px;
      }
      .pdp-nav-button {
        min-height: 32px;
        border: 0;
        border-radius: 6px;
        background: transparent;
        cursor: pointer;
        font: inherit;
      }
      .pdp-nav-button:disabled {
        cursor: default;
        opacity: 0.45;
      }
      .pdp-page-status {
        overflow: hidden;
        color: var(--text-weak);
        font-size: 12px;
        text-align: right;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .pdp-section-label {
        padding: 8px 10px 4px;
        color: var(--text-weak);
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.04em;
        text-transform: uppercase;
      }
      .pdp-custom-margins {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px;
        padding: 4px 10px 8px;
        color: var(--text-weak);
        font-size: 12px;
      }
      .pdp-custom-margins label {
        display: grid;
        gap: 4px;
      }
      .pdp-custom-margins input {
        box-sizing: border-box;
        width: 100%;
        min-height: 32px;
        padding: 4px 6px;
        border: 1px solid var(--border-norm);
        border-radius: 6px;
        background: var(--background-norm);
        color: var(--text-norm);
        font: inherit;
      }
      .pdp-custom-margins input:focus-visible {
        outline: none;
        box-shadow: 0 0 0 3px var(--focus-ring);
      }
      .pdp-option {
        display: grid;
        grid-template-columns: 20px minmax(0, 1fr);
        gap: 8px;
        align-items: center;
        width: 100%;
        padding: 8px 10px;
        border: 0;
        border-radius: 8px;
        background: transparent;
        color: inherit;
        font: inherit;
        text-align: left;
        cursor: pointer;
      }
      .pdp-option:hover,
      .pdp-option:focus-visible,
      .pdp-nav-button:focus-visible {
        background: var(--interaction-default-hover);
        outline: none;
      }
      .pdp-option:focus-visible,
      .pdp-nav-button:focus-visible {
        box-shadow: 0 0 0 3px var(--focus-ring);
      }
      .pdp-option[aria-checked="true"] {
        background: var(--interaction-default-active);
      }
      .pdp-check {
        visibility: hidden;
        color: var(--interaction-norm);
        font-weight: 600;
        text-align: center;
      }
      .pdp-option[aria-checked="true"] .pdp-check {
        visibility: visible;
      }
      .pdp-option-label {
        display: block;
        font-size: 14px;
        line-height: 20px;
      }
      .pdp-option-dimensions {
        display: block;
        color: var(--text-weak);
        font-size: 12px;
        line-height: 16px;
      }
      .pdp-separator {
        height: 1px;
        margin: 6px 4px;
        background: var(--border-weak);
      }
      .pdp-scroll {
        overflow: auto !important;
        overscroll-behavior: contain;
        scroll-padding: 24px;
      }
      @media (min-width: 816px) {
        .pdp-scroll {
          grid-template-columns: calc(var(--docs-layout-left-column-width) + var(--pdp-scroll-gutter, 0px)) var(--docs-layout-editor-column-width) calc(var(--docs-layout-right-column-width) + var(--pdp-scroll-gutter, 0px)) !important;
        }
      }
      @media (max-width: 815px) {
        .pdp-scroll {
          padding-inline: var(--pdp-scroll-gutter, 0px) !important;
        }
        .pdp-canvas.pdp-oversized {
          justify-self: start !important;
          margin-inline: var(--pdp-scroll-gutter, 0px) !important;
        }
      }
      .pdp-canvas {
        --pdp-page-background: var(--background-norm, #fff);
        --pdp-page-border: var(--border-norm, #d1cfcd);
        --pdp-workspace: var(--background-weak, #f5f4f2);
        --pdp-paper-text: var(--text-norm, #0c0c14);
        --pdp-guide: var(--text-hint, #8f8d8a);
        box-sizing: border-box;
        zoom: var(--pdp-zoom, 1) !important;
        width: var(--pdp-page-width) !important;
        min-width: var(--pdp-page-width) !important;
        max-width: none !important;
        margin-inline: auto !important;
        justify-self: center !important;
        padding: 0 !important;
        overflow: visible !important;
        border: 0;
        outline: none;
        box-shadow: none;
        background: var(--pdp-workspace) !important;
      }
      .pdp-canvas.pdp-light-paper {
        --pdp-page-background: #fff;
        --pdp-page-border: #a8a8a8;
        --pdp-paper-text: #000;
        --pdp-guide: #666;
      }
      .pdp-canvas .pdp-editor {
        box-sizing: border-box !important;
        width: var(--pdp-page-width) !important;
        max-width: none !important;
        min-width: 0 !important;
        min-height: var(--pdp-editor-min-height, var(--pdp-page-height)) !important;
        margin-top: var(--pdp-page-offset-top) !important;
        margin-right: auto !important;
        margin-bottom: var(--pdp-page-offset-top) !important;
        margin-left: auto !important;
        padding-block: var(--pdp-page-margin) !important;
        padding-inline: var(--pdp-page-inline-margin) !important;
        border: 0 !important;
        color: var(--pdp-paper-text) !important;
        background-color: transparent !important;
        background-image:
          linear-gradient(to bottom, var(--pdp-page-border) 0, var(--pdp-page-border) var(--pdp-page-height), transparent var(--pdp-page-height), transparent calc(var(--pdp-page-height) + var(--pdp-page-gap))),
          linear-gradient(to bottom, var(--pdp-page-border) 0, var(--pdp-page-border) var(--pdp-page-height), transparent var(--pdp-page-height), transparent calc(var(--pdp-page-height) + var(--pdp-page-gap))),
          repeating-linear-gradient(to bottom, var(--pdp-page-border) 0, var(--pdp-page-border) 1px, var(--pdp-page-background) 1px, var(--pdp-page-background) calc(var(--pdp-page-height) - 1px), var(--pdp-page-border) calc(var(--pdp-page-height) - 1px), var(--pdp-page-border) var(--pdp-page-height), transparent var(--pdp-page-height), transparent calc(var(--pdp-page-height) + var(--pdp-page-gap)));
        background-size: 1px calc(var(--pdp-page-height) + var(--pdp-page-gap)), 1px calc(var(--pdp-page-height) + var(--pdp-page-gap)), 100% calc(var(--pdp-page-height) + var(--pdp-page-gap));
        background-position: left top, right top, left top;
        background-repeat: repeat-y;
        outline: none !important;
        box-shadow: none !important;
        font-size: var(--pdp-editor-font-size) !important;
        line-height: var(--pdp-editor-line-height) !important;
      }
      .pdp-editor > .Lexical__paragraph:not(:first-child) {
        margin-block-start: var(--pdp-paragraph-spacing) !important;
      }
      .pdp-editor > .Lexical__paragraph {
        margin-block-end: 0 !important;
      }
      .pdp-editor > :first-child,
      .pdp-editor > .Lexical__pageBreak + * {
        margin-block-start: 0 !important;
      }
      .pdp-editor > [class*="Lexical__h"] + * {
        margin-block-start: unset !important;
      }
      .pdp-editor > .Lexical__pageBreak {
        visibility: hidden !important;
        min-block-size: 0 !important;
        block-size: 0 !important;
        margin-block: 0 !important;
        padding: 0 !important;
        border: 0 !important;
      }
      .pdp-furniture-layer,
      .pdp-continuation-layer {
        position: absolute !important;
        inset: 0;
        z-index: 2;
        overflow: visible !important;
        pointer-events: none !important;
        user-select: none !important;
      }
      .pdp-continuation-layer {
        z-index: 3;
      }
      .pdp-page-label,
      .pdp-page-number,
      .pdp-continuation-badge {
        position: absolute;
        box-sizing: border-box;
        padding: 2px 6px;
        border: 1px solid var(--pdp-page-border);
        border-radius: 4px;
        background: var(--background-norm);
        color: var(--text-norm);
        font-size: 11px;
        line-height: 16px;
        white-space: nowrap;
      }
      .pdp-page-number {
        transform: translateX(-50%);
      }
      .pdp-margin-guide {
        position: absolute;
        box-sizing: border-box;
        border: 1px dashed var(--pdp-guide);
        opacity: 0.55;
        background-image:
          repeating-linear-gradient(to right, var(--pdp-guide) 0, var(--pdp-guide) 1px, transparent 1px, transparent 10px),
          repeating-linear-gradient(to bottom, var(--pdp-guide) 0, var(--pdp-guide) 1px, transparent 1px, transparent 10px);
        background-size: 100% 4px, 4px 100%;
        background-repeat: no-repeat;
        pointer-events: none;
      }
      .pdp-continuation-badge {
        max-width: 220px;
        border-color: var(--signal-warning, #f90);
        white-space: normal;
      }
      .pdp-preview-root {
        position: absolute !important;
        z-index: 1;
        overflow: visible !important;
        color: var(--pdp-paper-text) !important;
        font-size: var(--pdp-editor-font-size) !important;
        line-height: var(--pdp-editor-line-height) !important;
        pointer-events: none !important;
        user-select: none !important;
      }
      .pdp-preview-active .pdp-editor > * {
        display: none !important;
      }
      .pdp-preview-active .pdp-editor {
        caret-color: transparent !important;
        pointer-events: none !important;
        user-select: none !important;
      }
      .pdp-preview-active [data-testid="table-button-group"],
      .pdp-preview-active .Lexical__cursorsContainer,
      .pdp-preview-active .TableCellResizer__resizer {
        display: none !important;
      }
      @media (prefers-contrast: more) {
        .pdp-canvas {
          --pdp-page-border: CanvasText;
          --pdp-guide: CanvasText;
        }
        .pdp-margin-guide {
          opacity: 0.9;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .pdp-scroll {
          scroll-behavior: auto !important;
        }
        .pdp-toolbar-item *,
        .pdp-popover * {
          transition: none !important;
        }
      }
      @media print {
        .pdp-toolbar-item,
        .pdp-furniture-layer,
        .pdp-continuation-layer,
        .pdp-preview-root {
          display: none !important;
        }
      }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  function createNavigationButton(label, description, handler) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'pdp-nav-button';
    button.setAttribute('aria-label', description);
    button.setAttribute('title', description);
    button.textContent = label;
    button.addEventListener('click', handler);
    return button;
  }

  function addSectionLabel(text) {
    const separator = document.createElement('div');
    separator.className = 'pdp-separator';
    separator.setAttribute('role', 'separator');
    const label = document.createElement('div');
    label.className = 'pdp-section-label';
    label.setAttribute('role', 'presentation');
    label.textContent = text;
    menu.append(separator, label);
  }

  function addOption({ label, dimensions = '', role = 'radio', dataset = {}, handler }) {
    const option = document.createElement('button');
    option.type = 'button';
    option.className = 'pdp-option';
    Object.entries(dataset).forEach(([key, value]) => {
      option.dataset[key] = String(value);
    });
    option.setAttribute('role', role);
    option.setAttribute('aria-checked', 'false');
    const check = document.createElement('span');
    check.className = 'pdp-check';
    check.setAttribute('aria-hidden', 'true');
    check.textContent = '✓';
    const text = document.createElement('span');
    const labelElement = document.createElement('span');
    labelElement.className = 'pdp-option-label';
    labelElement.textContent = label;
    text.appendChild(labelElement);
    if (dimensions) {
      const dimensionsElement = document.createElement('span');
      dimensionsElement.className = 'pdp-option-dimensions';
      dimensionsElement.textContent = dimensions;
      text.appendChild(dimensionsElement);
    }
    option.append(check, text);
    option.addEventListener('click', handler);
    menu.appendChild(option);
    return option;
  }

  function addSettingOptions(key, options) {
    options.forEach(({ label, value, dimensions }) => {
      addOption({
        label,
        dimensions,
        dataset: { setting: key, value },
        handler: () => selectSetting(key, value),
      });
    });
  }

  function addToggle(key, label, dimensions = '') {
    addOption({
      label,
      dimensions,
      role: 'checkbox',
      dataset: { setting: key, value: 'toggle' },
      handler: () => toggleSetting(key),
    });
  }

  function createCustomMarginControls() {
    const container = document.createElement('div');
    container.className = 'pdp-custom-margins';
    const definitions = [
      { key: 'customBlockMargin', label: 'Block margin (px)', min: 0, max: 200, step: 1, assign: (input) => { customBlockInput = input; } },
      { key: 'customInlineMargin', label: 'Inline margin (%)', min: 0, max: 40, step: 0.5, assign: (input) => { customInlineInput = input; } },
    ];
    definitions.forEach((definition) => {
      const label = document.createElement('label');
      const text = document.createElement('span');
      text.textContent = definition.label;
      const input = document.createElement('input');
      input.type = 'number';
      input.min = String(definition.min);
      input.max = String(definition.max);
      input.step = String(definition.step);
      input.value = String(settings[definition.key]);
      input.setAttribute('aria-label', definition.label);
      input.addEventListener('change', () => {
        const value = clamp(definition.min, definition.max, parseFloat(input.value) || 0);
        settings[definition.key] = value;
        settings.marginPreset = 'custom';
        input.value = String(value);
        storeSettings();
        lastLayoutKey = '';
        applyPageSize();
      });
      definition.assign(input);
      label.append(text, input);
      container.appendChild(label);
    });
    menu.appendChild(container);
  }

  function createToolbar() {
    if (toolbarItem) return;
    injectStyles();
    toolbarItem = document.createElement('div');
    toolbarItem.className = 'pdp-toolbar-item';
    toolbarItem.hidden = true;

    toolbarButton = document.createElement('button');
    toolbarButton.type = 'button';
    toolbarButton.setAttribute('data-testid', 'pdp-page-layout-button');
    toolbarButton.setAttribute('aria-label', 'Page layout and preview');
    toolbarButton.setAttribute('title', 'Page layout and preview');
    toolbarButton.setAttribute('aria-haspopup', 'dialog');
    toolbarButton.setAttribute('aria-expanded', 'false');
    toolbarButton.setAttribute('aria-controls', 'pdp-page-layout-menu');
    const templateButton = document.querySelector('[data-testid="undo-button"]') || document.querySelector('.editor-toolbar-button');
    toolbarButton.className = templateButton ? templateButton.className : 'editor-toolbar-button relative m-0 flex rounded-lg px-2.5 py-2.5';
    toolbarButton.classList.add('pdp-toolbar-button');
    toolbarButton.innerHTML = '<svg viewBox="0 0 16 16" fill="currentColor" class="h-4 w-4 fill-current" role="img" focusable="false" aria-hidden="true"><path fill-rule="evenodd" d="M4 0a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V5.414L10 .586A2 2 0 0 0 8.586 0H4Zm4 1.414L12.586 6H9a1 1 0 0 1-1-1V1.414Z" clip-rule="evenodd"></path><path d="M5 8a.5.5 0 0 1 .5-.5h5a.5.5 0 0 1 0 1H5A.5.5 0 0 1 5 8Zm0 3a.5.5 0 0 1 .5-.5h5a.5.5 0 0 1 0 1H5a.5.5 0 0 1 0-1Z" clip-rule="evenodd"></path></svg>';

    menu = document.createElement('div');
    menu.id = 'pdp-page-layout-menu';
    menu.className = 'pdp-popover';
    menu.setAttribute('role', 'dialog');
    menu.setAttribute('aria-modal', 'false');
    menu.setAttribute('aria-label', 'Page layout and preview settings');
    menu.hidden = true;

    const navigation = document.createElement('div');
    navigation.className = 'pdp-navigation';
    navigation.setAttribute('role', 'group');
    navigation.setAttribute('aria-label', 'Page navigation');
    previousButton = createNavigationButton('←', 'Previous page (Alt+Page Up)', () => goToPage(currentPage - 2));
    nextButton = createNavigationButton('→', 'Next page (Alt+Page Down)', () => goToPage(currentPage));
    const centerButton = createNavigationButton('⌖', 'Center current page', () => goToPage(currentPage - 1));
    pageStatus = document.createElement('span');
    pageStatus.className = 'pdp-page-status';
    pageStatus.setAttribute('role', 'status');
    pageStatus.setAttribute('aria-live', 'polite');
    navigation.append(previousButton, nextButton, centerButton, pageStatus);
    menu.appendChild(navigation);

    addSectionLabel('Page size');
    addOption({
      label: 'None (pageless)',
      dimensions: 'Infinite canvas',
      dataset: { size: 'none' },
      handler: () => selectSize('none'),
    });
    PAGE_SIZES.forEach((size) => {
      addOption({
        label: size.name,
        dimensions: size.dimensions,
        dataset: { size: size.id },
        handler: () => selectSize(size.id),
      });
    });

    addSectionLabel('Display zoom');
    addSettingOptions('zoom', [
      { label: 'Fit width', value: 'fit' },
      { label: '50%', value: 0.5 },
      { label: '75%', value: 0.75 },
      { label: '100%', value: 1 },
      { label: '125%', value: 1.25 },
      { label: '150%', value: 1.5 },
      { label: '200%', value: 2 },
    ]);

    addSectionLabel('Orientation');
    addSettingOptions('orientation', [
      { label: 'Portrait', value: 'portrait' },
      { label: 'Landscape', value: 'landscape' },
    ]);

    addSectionLabel('Preview margins');
    addSettingOptions('marginPreset', [
      { label: 'Proton print default', value: 'print', dimensions: 'Matches the saved print stylesheet' },
      { label: 'Narrow', value: 'narrow', dimensions: 'Visual preview only' },
      { label: 'Normal', value: 'normal', dimensions: 'Visual preview only' },
      { label: 'Wide', value: 'wide', dimensions: 'Visual preview only' },
      { label: 'Custom', value: 'custom', dimensions: 'Set block and inline margins below' },
    ]);
    createCustomMarginControls();

    addSectionLabel('Visual aids');
    addToggle('guides', 'Margin guides and rulers');
    addToggle('pageNumbers', 'Page numbers');
    addToggle('labels', 'Page size and orientation labels');
    addToggle('lightPaper', 'White paper in dark mode');
    addOption({
      label: 'Print preview mode',
      dimensions: 'Fragmented, non-editing preview',
      role: 'checkbox',
      dataset: { action: 'preview' },
      handler: togglePreview,
    });

    toolbarItem.append(toolbarButton, menu);
    toolbarButton.addEventListener('click', () => {
      if (menu.hidden) openMenu();
      else closeMenu();
    });
    menu.addEventListener('keydown', handleMenuKeydown);
    document.addEventListener('pointerdown', (event) => {
      if (!menu.hidden && !toolbarItem.contains(event.target)) closeMenu();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !menu.hidden) {
        closeMenu();
        toolbarButton.focus();
      }
      const isTyping = event.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.nodeName);
      if (!isTyping && event.altKey && ['PageUp', 'PageDown'].includes(event.key) && currentLayout) {
        event.preventDefault();
        goToPage(currentPage - 1 + (event.key === 'PageDown' ? 1 : -1));
      }
    });
  }

  function mountToolbar() {
    createToolbar();
    const anchor = document.querySelector(SELECTORS.toolbarAnchor);
    const toolbarGroup = document.querySelector(SELECTORS.toolbar);
    const parent = anchor ? anchor.parentElement : toolbarGroup ? toolbarGroup.parentElement : null;
    if (!parent) {
      closeMenu();
      toolbarItem.hidden = true;
      return;
    }
    const nextSibling = anchor || null;
    if (toolbarItem.parentElement !== parent || toolbarItem.nextSibling !== nextSibling) parent.insertBefore(toolbarItem, nextSibling);
    toolbarItem.hidden = false;
  }

  function openMenu() {
    updateMenuChecks();
    updateNavigation();
    menu.hidden = false;
    toolbarButton.setAttribute('aria-expanded', 'true');
    const activeOption = menu.querySelector('[aria-checked="true"]') || menu.querySelector('.pdp-option, .pdp-nav-button');
    if (activeOption) activeOption.focus();
  }

  function closeMenu() {
    if (!menu || !toolbarButton) return;
    menu.hidden = true;
    toolbarButton.setAttribute('aria-expanded', 'false');
  }

  function handleMenuKeydown(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeMenu();
      toolbarButton.focus();
      return;
    }
    if (event.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.nodeName)) return;
    const options = Array.from(menu.querySelectorAll('.pdp-option, .pdp-nav-button'));
    const currentIndex = options.indexOf(document.activeElement);
    let nextIndex = null;
    if (event.key === 'ArrowDown') nextIndex = (currentIndex + 1 + options.length) % options.length;
    if (event.key === 'ArrowUp') nextIndex = (currentIndex - 1 + options.length) % options.length;
    if (event.key === 'Home') nextIndex = 0;
    if (event.key === 'End') nextIndex = options.length - 1;
    if (nextIndex !== null && options.length) {
      event.preventDefault();
      options[nextIndex].focus();
    }
  }

  function updateMenuChecks() {
    if (!menu) return;
    menu.querySelectorAll('.pdp-option').forEach((option) => {
      let checked = false;
      if (option.dataset.size) checked = option.dataset.size === activeSizeId;
      else if (option.dataset.action === 'preview') checked = previewMode;
      else if (option.dataset.setting) {
        const key = option.dataset.setting;
        checked = option.dataset.value === 'toggle' ? Boolean(settings[key]) : String(settings[key]) === option.dataset.value;
      }
      option.setAttribute('aria-checked', String(checked));
    });
    if (customBlockInput && document.activeElement !== customBlockInput) customBlockInput.value = String(settings.customBlockMargin);
    if (customInlineInput && document.activeElement !== customInlineInput) customInlineInput.value = String(settings.customInlineMargin);
  }

  function selectSize(sizeId) {
    activeSizeId = sizeId;
    userHasScrolled = false;
    storeSize(sizeId);
    closeMenu();
    toolbarButton.focus();
    lastLayoutKey = '';
    applyPageSize();
  }

  function selectSetting(key, value) {
    settings[key] = value;
    storeSettings();
    closeMenu();
    toolbarButton.focus();
    lastLayoutKey = '';
    applyPageSize();
  }

  function toggleSetting(key) {
    settings[key] = !settings[key];
    storeSettings();
    closeMenu();
    toolbarButton.focus();
    lastLayoutKey = '';
    applyPageSize();
  }

  function togglePreview() {
    previewMode = !previewMode;
    closeMenu();
    toolbarButton.focus();
    lastLayoutKey = '';
    applyPageSize();
  }

  function updateNavigation() {
    if (!pageStatus) return;
    const count = currentLayout ? currentLayout.pageCount : 1;
    currentPage = clamp(1, count, currentPage);
    const zoom = currentLayout ? `${Math.round(currentLayout.geometry.zoom * 100)}%` : '—';
    pageStatus.textContent = `${currentPage} / ${count} · ${zoom}`;
    if (previousButton) previousButton.disabled = currentPage <= 1;
    if (nextButton) nextButton.disabled = currentPage >= count;
  }

  function applyPageSize() {
    if (printing) return;
    updateMenuChecks();
    updateNavigation();
    if (!editor || !canvas) return;
    if (activeSizeId === 'none') {
      clearPageVisuals();
      appliedSizeId = 'none';
      return;
    }

    injectStyles();
    const nextScroll = canvas.closest(SELECTORS.scrollContainer) || canvas.parentElement;
    if (nextScroll !== scrollElement) {
      scrollElement = nextScroll;
      userHasScrolled = false;
    }
    const sizeChanged = appliedSizeId !== activeSizeId;
    const needsSetup = !canvas.classList.contains('pdp-canvas') || !editor.classList.contains('pdp-editor') || (scrollElement && !scrollElement.classList.contains('pdp-scroll'));
    canvas.classList.add('pdp-canvas');
    editor.classList.add('pdp-editor');
    if (scrollElement) scrollElement.classList.add('pdp-scroll');

    if (typeof ResizeObserver !== 'undefined' && !resizeObserver) resizeObserver = new ResizeObserver(scheduleLayout);
    if (sizeChanged || needsSetup) {
      if (resizeObserver) {
        resizeObserver.disconnect();
        resizeObserver.observe(canvas);
        resizeObserver.observe(editor);
        if (scrollElement) resizeObserver.observe(scrollElement);
      }
      lastLayoutKey = '';
    }
    if (typographyObserver) typographyObserver.disconnect();
    typographyObserver = new MutationObserver(scheduleLayout);
    typographyObserver.observe(editor, { attributes: true, attributeFilter: ['style', 'class'] });
    editor.querySelectorAll('[data-lexical-text="true"]').forEach((textElement) => {
      typographyObserver.observe(textElement, { attributes: true, attributeFilter: ['style', 'class'] });
    });
    appliedSizeId = activeSizeId;
    scheduleLayout();
  }

  function clearBlockTranslations() {
    translatedBlocks.forEach(({ block, originalTranslate, appliedTranslate }) => {
      if (block.style.getPropertyValue('translate') !== appliedTranslate) return;
      if (originalTranslate) block.style.setProperty('translate', originalTranslate);
      else block.style.removeProperty('translate');
    });
    translatedBlocks = [];
  }

  function clearFloatingTranslations() {
    translatedFloating.forEach(({ element, originalTranslate, appliedTranslate }) => {
      if (element.style.getPropertyValue('translate') !== appliedTranslate) return;
      if (originalTranslate) element.style.setProperty('translate', originalTranslate);
      else element.style.removeProperty('translate');
    });
    translatedFloating = [];
  }

  function combineTranslate(value, offset) {
    if (!value || value === 'none') return `0px ${round(offset)}px`;
    const parts = value.split(' ');
    const x = parts[0] || '0px';
    const y = parts[1] || '0px';
    const z = parts[2];
    return [x, `calc(${y} + ${round(offset)}px)`, z].filter(Boolean).join(' ');
  }

  function resolveZoom(pageWidth) {
    if (settings.zoom !== 'fit') return clamp(0.25, 2, Number(settings.zoom) || 1);
    const available = scrollElement ? Math.max(1, scrollElement.clientWidth - PAGE_GAP_PX * 2) : pageWidth;
    return clamp(0.25, 2, available / pageWidth);
  }

  function getPageGeometry() {
    const size = PAGE_SIZES.find((item) => item.id === activeSizeId) || PAGE_SIZES[0];
    const landscape = settings.orientation === 'landscape';
    const pageWidth = round((landscape ? size.heightMm : size.widthMm) * MM_TO_PX);
    const pageHeight = round((landscape ? size.widthMm : size.heightMm) * MM_TO_PX);
    const preset = settings.marginPreset === 'custom' ? {
      block: clamp(0, 200, Number(settings.customBlockMargin) || 0),
      inlinePercent: clamp(0, 40, Number(settings.customInlineMargin) || 0),
      inlineExtra: 0,
    } : MARGIN_PRESETS[settings.marginPreset] || MARGIN_PRESETS.print;
    const margin = round(preset.block);
    const inlineMargin = pageWidth * preset.inlinePercent / 100 + preset.inlineExtra;
    const zoom = resolveZoom(pageWidth);
    return {
      size,
      pageWidth,
      pageHeight,
      gap: PAGE_GAP_PX,
      stride: pageHeight + PAGE_GAP_PX,
      margin,
      inlineMargin,
      contentWidth: Math.max(1, pageWidth - 2 * inlineMargin),
      contentHeight: Math.max(1, pageHeight - 2 * margin),
      zoom,
      orientation: settings.orientation,
      marginPreset: settings.marginPreset,
    };
  }

  function setPreviewInteraction(active) {
    if (!editor) {
      previewInteractionActive = false;
      originalContentEditable = null;
      originalAriaReadonly = null;
      return;
    }
    if (active && !previewInteractionActive) {
      originalContentEditable = editor.getAttribute('contenteditable');
      originalAriaReadonly = editor.getAttribute('aria-readonly');
      previewInteractionActive = true;
      editor.setAttribute('contenteditable', 'false');
      editor.setAttribute('aria-readonly', 'true');
    } else if (!active && previewInteractionActive) {
      if (originalContentEditable === null) editor.removeAttribute('contenteditable');
      else editor.setAttribute('contenteditable', originalContentEditable);
      if (originalAriaReadonly === null) editor.removeAttribute('aria-readonly');
      else editor.setAttribute('aria-readonly', originalAriaReadonly);
      previewInteractionActive = false;
      originalContentEditable = null;
      originalAriaReadonly = null;
    }
  }

  function applyGeometry(geometry) {
    const properties = {
      '--pdp-page-width': `${geometry.pageWidth}px`,
      '--pdp-page-height': `${geometry.pageHeight}px`,
      '--pdp-page-gap': `${geometry.gap}px`,
      '--pdp-page-margin': `${geometry.margin}px`,
      '--pdp-page-inline-margin': `${geometry.inlineMargin}px`,
      '--pdp-page-offset-top': `${PAGE_TOP_OFFSET_PX}px`,
      '--pdp-editor-font-size': `${PRINT_ROOT_FONT_SIZE_PX}px`,
      '--pdp-editor-line-height': `${PRINT_LINE_HEIGHT_RATIO}`,
      '--pdp-paragraph-spacing': `${PRINT_PARAGRAPH_SPACING_PX}px`,
      '--pdp-zoom': `${geometry.zoom}`,
    };
    Object.entries(properties).forEach(([property, value]) => canvas.style.setProperty(property, value));
    canvas.classList.toggle('pdp-light-paper', settings.lightPaper);
    canvas.classList.toggle('pdp-preview-active', previewMode);
    if (scrollElement) {
      const scrollStyle = window.getComputedStyle(scrollElement);
      const columnWidth = parseFloat(scrollStyle.getPropertyValue('--docs-layout-editor-column-width')) || scrollElement.clientWidth || geometry.pageWidth;
      const overflow = Math.max(0, (geometry.pageWidth * geometry.zoom - columnWidth) / 2);
      scrollElement.style.setProperty('--pdp-scroll-gutter', `${round(overflow + PAGE_GAP_PX)}px`);
      canvas.classList.toggle('pdp-oversized', geometry.pageWidth * geometry.zoom > scrollElement.clientWidth);
    } else {
      canvas.classList.remove('pdp-oversized');
    }
  }

  function measureBlocks(geometry) {
    const editorRect = editor.getBoundingClientRect();
    const measurements = [];
    Array.from(editor.children).forEach((block) => {
      const style = window.getComputedStyle(block);
      const manualBreak = block.classList.contains('Lexical__pageBreak');
      if (style.display === 'none' || (!manualBreak && style.visibility === 'hidden') || style.position === 'absolute' || style.position === 'fixed' || !block.getClientRects().length) return;
      const rect = block.getBoundingClientRect();
      measurements.push({
        block,
        top: round((rect.top - editorRect.top) / geometry.zoom + editor.scrollTop),
        height: round(rect.height / geometry.zoom),
        translate: style.translate,
        manualBreak,
      });
    });
    return { measurements, editorRect };
  }

  function measureFloating(geometry, editorRect) {
    if (!canvas) return [];
    return Array.from(canvas.querySelectorAll(FLOATING_SELECTOR)).filter((element) => {
      if (editor.contains(element) || isInternalNode(element)) return false;
      const style = window.getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
    }).map((element) => {
      const rect = element.getBoundingClientRect();
      return {
        element,
        top: round((rect.top - editorRect.top) / geometry.zoom + editor.scrollTop),
        height: round(rect.height / geometry.zoom),
        translate: window.getComputedStyle(element).translate,
      };
    });
  }

  function computeBlockLayout(measurements, geometry) {
    let offset = 0;
    let currentPageIndex = 0;
    let visualBottom = 0;
    const entries = [];
    const continuations = [];
    const signature = [];

    measurements.forEach((measurement) => {
      const { block, top, height, translate, manualBreak } = measurement;
      let visualTop = top + offset;
      if (manualBreak) {
        currentPageIndex += 1;
        const targetTop = currentPageIndex * geometry.stride + geometry.margin;
        offset += targetTop - visualTop;
        visualTop = targetTop;
        visualBottom = Math.max(visualBottom, targetTop);
        entries.push({ ...measurement, offset, visualTop, pageIndex: currentPageIndex });
        signature.push(`${round(top)}:${round(height)}:${round(offset)}:break`);
        return;
      }

      let pageIndex = Math.max(currentPageIndex, Math.floor(Math.max(0, visualTop) / geometry.stride));
      let pageTop = pageIndex * geometry.stride;
      let contentTop = pageTop + geometry.margin;
      const contentBottom = pageTop + geometry.pageHeight - geometry.margin;
      if (visualTop < contentTop) {
        offset += contentTop - visualTop;
        visualTop = contentTop;
      }
      const moved = visualTop > contentTop && visualTop + height > contentBottom + 0.02;
      if (moved) {
        pageIndex += 1;
        pageTop = pageIndex * geometry.stride;
        const nextContentTop = pageTop + geometry.margin;
        offset += nextContentTop - visualTop;
        visualTop = nextContentTop;
      }
      if (moved || height > geometry.contentHeight) {
        continuations.push({
          block,
          visualTop,
          pageIndex,
          reason: height > geometry.contentHeight ? 'oversized' : 'moved',
        });
      }
      currentPageIndex = pageIndex;
      visualBottom = Math.max(visualBottom, visualTop + height);
      entries.push({ ...measurement, offset, visualTop, pageIndex });
      signature.push(`${round(top)}:${round(height)}:${round(offset)}`);
    });

    const contentHeight = Math.max(geometry.pageHeight, round(visualBottom + geometry.margin));
    const pageCount = Math.max(1, currentPageIndex + 1, Math.ceil((contentHeight + geometry.gap) / geometry.stride));
    return { entries, continuations, contentHeight, pageCount, signature: signature.join('|') };
  }

  function applyBlockTranslations(model) {
    model.entries.forEach((entry) => {
      if (round(entry.offset) === 0) return;
      const appliedTranslate = combineTranslate(entry.translate, entry.offset);
      translatedBlocks.push({
        block: entry.block,
        originalTranslate: entry.block.style.getPropertyValue('translate'),
        appliedTranslate,
      });
      entry.block.style.setProperty('translate', appliedTranslate);
    });
  }

  function applyFloatingTranslations(floating, model) {
    floating.forEach((item) => {
      const center = item.top + item.height / 2;
      let nearest = null;
      let distance = Infinity;
      model.entries.forEach((entry) => {
        if (entry.manualBreak) return;
        const entryCenter = entry.top + entry.height / 2;
        const nextDistance = Math.abs(center - entryCenter);
        if (nextDistance < distance) {
          nearest = entry;
          distance = nextDistance;
        }
      });
      if (!nearest || round(nearest.offset) === 0) return;
      const appliedTranslate = combineTranslate(item.translate, nearest.offset);
      translatedFloating.push({
        element: item.element,
        originalTranslate: item.element.style.getPropertyValue('translate'),
        appliedTranslate,
      });
      item.element.style.setProperty('translate', appliedTranslate);
    });
  }

  function updateFloatingObserver() {
    if (typeof MutationObserver === 'undefined' || !canvas || !editor) return;
    if (!floatingObserver) floatingObserver = new MutationObserver(scheduleLayout);
    floatingObserver.disconnect();
    Array.from(canvas.querySelectorAll(FLOATING_SELECTOR)).forEach((element) => {
      if (!editor.contains(element) && !isInternalNode(element)) floatingObserver.observe(element, { attributes: true, attributeFilter: ['style', 'class'] });
    });
  }

  function isInternalNode(node) {
    const element = node && (node.nodeType === 1 ? node : node.parentElement);
    return Boolean(element && typeof element.closest === 'function' && element.closest('.pdp-toolbar-item, .pdp-furniture-layer, .pdp-continuation-layer, .pdp-preview-root'));
  }

  function removeLayer(layer) {
    if (layer && layer.parentElement) layer.parentElement.removeChild(layer);
  }

  function updateContinuationLayer(items, geometry) {
    if (!items.length) {
      removeLayer(continuationLayer);
      continuationLayer = null;
      return;
    }
    if (!continuationLayer) {
      continuationLayer = document.createElement('div');
      continuationLayer.className = 'pdp-continuation-layer';
      continuationLayer.setAttribute('aria-hidden', 'true');
      canvas.appendChild(continuationLayer);
    }
    continuationLayer.textContent = '';
    items.forEach((item) => {
      const badge = document.createElement('div');
      badge.className = 'pdp-continuation-badge';
      badge.textContent = item.reason === 'oversized' ? 'Oversized block — print may split it differently' : `Block moved to page ${item.pageIndex + 1}`;
      badge.style.setProperty('inset-block-start', `${round(editor.offsetTop + item.visualTop + 8)}px`);
      badge.style.setProperty('inset-inline-start', `${round(editor.offsetLeft + Math.max(8, geometry.pageWidth - geometry.inlineMargin - 220))}px`);
      continuationLayer.appendChild(badge);
    });
  }

  function updateFurniture(count, geometry) {
    if (!settings.guides && !settings.pageNumbers && !settings.labels) {
      removeLayer(furnitureLayer);
      furnitureLayer = null;
      return;
    }
    if (!furnitureLayer) {
      furnitureLayer = document.createElement('div');
      furnitureLayer.className = 'pdp-furniture-layer';
      furnitureLayer.setAttribute('aria-hidden', 'true');
      canvas.appendChild(furnitureLayer);
    }
    furnitureLayer.textContent = '';
    for (let index = 0; index < count; index += 1) {
      const pageTop = editor.offsetTop + index * geometry.stride;
      if (settings.labels) {
        const label = document.createElement('div');
        label.className = 'pdp-page-label';
        const marginLabel = geometry.marginPreset === 'print' ? '' : ` · ${geometry.marginPreset} margins`;
        label.textContent = `Page ${index + 1} · ${geometry.size.name} · ${geometry.orientation}${marginLabel}`;
        label.style.setProperty('inset-block-start', `${round(pageTop + 4)}px`);
        label.style.setProperty('inset-inline-start', `${round(editor.offsetLeft + geometry.inlineMargin)}px`);
        furnitureLayer.appendChild(label);
      }
      if (settings.pageNumbers) {
        const number = document.createElement('div');
        number.className = 'pdp-page-number';
        number.textContent = String(index + 1);
        number.style.setProperty('inset-block-start', `${round(pageTop + geometry.pageHeight + 4)}px`);
        number.style.setProperty('inset-inline-start', `${round(editor.offsetLeft + geometry.pageWidth / 2)}px`);
        furnitureLayer.appendChild(number);
      }
      if (settings.guides) {
        const guide = document.createElement('div');
        guide.className = 'pdp-margin-guide';
        guide.style.setProperty('inset-block-start', `${round(pageTop + geometry.margin)}px`);
        guide.style.setProperty('inset-inline-start', `${round(editor.offsetLeft + geometry.inlineMargin)}px`);
        guide.style.setProperty('inline-size', `${round(geometry.contentWidth)}px`);
        guide.style.setProperty('block-size', `${round(geometry.contentHeight)}px`);
        furnitureLayer.appendChild(guide);
      }
    }
  }

  function removePreview() {
    removeLayer(previewRoot);
    previewRoot = null;
  }

  function getTextNodes(node) {
    const result = [];
    function visit(current) {
      if (current.nodeType === 3) {
        result.push(current);
        return;
      }
      if (current.nodeType !== 1 || ['SCRIPT', 'STYLE'].includes(current.nodeName)) return;
      Array.from(current.childNodes || []).forEach(visit);
    }
    visit(node);
    return result;
  }

  function measureTextLines(block, geometry) {
    if (typeof document.createRange !== 'function' || !block.classList.contains('Lexical__paragraph')) return [];
    const blockRect = block.getBoundingClientRect();
    const blockStyle = window.getComputedStyle(block);
    const fontSize = parseFloat(blockStyle.fontSize) || PRINT_ROOT_FONT_SIZE_PX;
    const lineHeight = parseFloat(blockStyle.lineHeight) || Math.max(20, fontSize * PRINT_LINE_HEIGHT_RATIO);
    const lines = [];

    function addLine(node, startOffset, endOffset, rect) {
      const height = rect.height / geometry.zoom;
      if (height <= 0) return;
      const top = round((rect.top - blockRect.top) / geometry.zoom);
      const previous = lines[lines.length - 1];
      if (previous && Math.abs(previous.top - top) <= 2) {
        previous.endNode = node;
        previous.endOffset = endOffset;
        previous.height = round(Math.max(previous.height, height));
      } else {
        lines.push({ startNode: node, startOffset, endNode: node, endOffset, top, height: round(height) });
      }
    }

    function measureRange(node, startOffset, endOffset) {
      const range = document.createRange();
      range.setStart(node, startOffset);
      range.setEnd(node, endOffset);
      const rect = range.getBoundingClientRect();
      if (endOffset - startOffset > 1 && rect.height / geometry.zoom > Math.max(20, lineHeight) * 1.75) {
        const middle = startOffset + Math.floor((endOffset - startOffset) / 2);
        measureRange(node, startOffset, middle);
        measureRange(node, middle, endOffset);
      } else {
        addLine(node, startOffset, endOffset, rect);
      }
    }

    getTextNodes(block).forEach((node) => {
      const text = node.nodeValue || '';
      const tokens = /\S+\s*/g;
      let match;
      while ((match = tokens.exec(text))) {
        measureRange(node, match.index, match.index + match[0].length);
      }
    });
    return lines;
  }

  function computePreviewModel(items, geometry) {
    let offset = 0;
    let currentPageIndex = 0;
    let visualBottom = 0;
    let activeFragment = null;
    const fragments = [];
    const continuations = [];

    items.forEach((item) => {
      if (item.manualBreak) {
        currentPageIndex += 1;
        const targetTop = currentPageIndex * geometry.stride + geometry.margin;
        const visualTop = item.entry.top + offset;
        offset += targetTop - visualTop;
        visualBottom = Math.max(visualBottom, targetTop);
        activeFragment = null;
        return;
      }

      let visualTop = item.absoluteTop + offset;
      let pageIndex = Math.max(currentPageIndex, Math.floor(Math.max(0, visualTop) / geometry.stride));
      let contentTop = pageIndex * geometry.stride + geometry.margin;
      const contentBottom = pageIndex * geometry.stride + geometry.pageHeight - geometry.margin;
      if (visualTop < contentTop) {
        offset += contentTop - visualTop;
        visualTop = contentTop;
      }
      const moved = visualTop > contentTop && visualTop + item.height > contentBottom + 0.02;
      if (moved) {
        pageIndex += 1;
        contentTop = pageIndex * geometry.stride + geometry.margin;
        offset += contentTop - visualTop;
        visualTop = contentTop;
      }
      if (item.fallback && (moved || item.height > geometry.contentHeight)) {
        continuations.push({
          block: item.entry.block,
          visualTop,
          pageIndex,
          reason: item.height > geometry.contentHeight ? 'oversized' : 'moved',
        });
      }

      if (activeFragment && activeFragment.entry === item.entry && activeFragment.pageIndex === pageIndex && !activeFragment.fallback && !item.fallback) {
        activeFragment.endItem = item;
      } else {
        activeFragment = {
          entry: item.entry,
          pageIndex,
          top: visualTop,
          startItem: item,
          endItem: item,
          fallback: item.fallback,
        };
        fragments.push(activeFragment);
      }
      currentPageIndex = pageIndex;
      visualBottom = Math.max(visualBottom, visualTop + item.height);
    });

    const contentHeight = Math.max(geometry.pageHeight, round(visualBottom + geometry.margin));
    const pageCount = Math.max(1, currentPageIndex + 1, Math.ceil((contentHeight + geometry.gap) / geometry.stride));
    const editorMinHeight = round(Math.max(contentHeight, pageCount * geometry.pageHeight + (pageCount - 1) * geometry.gap));
    return { fragments, continuations, contentHeight, pageCount, editorMinHeight };
  }

  function cleanPreviewClone(clone) {
    clone.removeAttribute('id');
    clone.removeAttribute('data-testid');
    clone.removeAttribute('contenteditable');
    clone.removeAttribute('data-lexical-editor');
    clone.removeAttribute('role');
    clone.setAttribute('aria-hidden', 'true');
    clone.setAttribute('tabindex', '-1');
    if (typeof clone.querySelectorAll === 'function') {
      clone.querySelectorAll('a, button, input, select, textarea, [tabindex]').forEach((element) => element.setAttribute('tabindex', '-1'));
      clone.querySelectorAll('[id], [data-testid], [contenteditable], [data-lexical-editor], [role]').forEach((element) => {
        element.removeAttribute('id');
        element.removeAttribute('data-testid');
        element.removeAttribute('contenteditable');
        element.removeAttribute('data-lexical-editor');
        element.removeAttribute('role');
      });
    }
  }

  function createPreviewRoot(geometry, height) {
    const root = document.createElement('div');
    root.className = 'pdp-preview-root';
    root.setAttribute('aria-hidden', 'true');
    root.setAttribute('inert', '');
    const style = window.getComputedStyle(editor);
    const inherited = {
      'font-family': style.fontFamily,
      'letter-spacing': style.letterSpacing,
      'word-break': style.wordBreak,
      'white-space': style.whiteSpace,
      'text-align': style.textAlign,
    };
    Object.entries(inherited).forEach(([property, value]) => root.style.setProperty(property, value, 'important'));
    root.style.setProperty('inset-block-start', `${editor.offsetTop}px`, 'important');
    root.style.setProperty('inset-inline-start', `${editor.offsetLeft}px`, 'important');
    root.style.setProperty('inline-size', `${geometry.pageWidth}px`, 'important');
    root.style.setProperty('block-size', `${height}px`, 'important');
    return root;
  }

  function positionPreviewBlock(clone, top, geometry) {
    cleanPreviewClone(clone);
    clone.style.setProperty('position', 'absolute', 'important');
    clone.style.setProperty('inset-block-start', `${round(top)}px`, 'important');
    clone.style.setProperty('inset-inline-start', `${round(geometry.inlineMargin)}px`, 'important');
    clone.style.setProperty('inline-size', `${round(geometry.contentWidth)}px`, 'important');
    clone.style.setProperty('margin', '0', 'important');
    clone.style.setProperty('translate', 'none', 'important');
    clone.style.setProperty('visibility', 'visible', 'important');
  }

  function buildWholeBlockPreview(model, geometry) {
    removePreview();
    const editorMinHeight = round(Math.max(model.contentHeight, model.pageCount * geometry.pageHeight + (model.pageCount - 1) * geometry.gap));
    const root = createPreviewRoot(geometry, editorMinHeight);
    model.entries.forEach((entry) => {
      if (entry.manualBreak) return;
      const clone = entry.block.cloneNode(true);
      positionPreviewBlock(clone, entry.visualTop, geometry);
      root.appendChild(clone);
    });
    canvas.appendChild(root);
    previewRoot = root;
    return { ...model, editorMinHeight, root };
  }

  function buildFragmentedPreview(model, geometry) {
    const items = [];
    model.entries.forEach((entry) => {
      if (entry.manualBreak) {
        items.push({ entry, manualBreak: true });
        return;
      }
      const lines = measureTextLines(entry.block, geometry);
      if (!lines.length) {
        items.push({ entry, line: null, absoluteTop: entry.top, height: entry.height, fallback: true });
        return;
      }
      lines.forEach((line) => {
        items.push({ entry, line, absoluteTop: entry.top + line.top, height: line.height, fallback: false });
      });
    });

    const preview = computePreviewModel(items, geometry);
    removePreview();
    const root = createPreviewRoot(geometry, preview.editorMinHeight);
    preview.fragments.forEach((fragment) => {
      const clone = fragment.entry.block.cloneNode(false);
      if (fragment.fallback) {
        clone.innerHTML = fragment.entry.block.innerHTML;
      } else {
        const range = document.createRange();
        range.setStart(fragment.startItem.line.startNode, fragment.startItem.line.startOffset);
        range.setEnd(fragment.endItem.line.endNode, fragment.endItem.line.endOffset);
        clone.appendChild(range.cloneContents());
      }
      positionPreviewBlock(clone, fragment.top, geometry);
      root.appendChild(clone);
    });
    canvas.appendChild(root);
    previewRoot = root;
    return { ...preview, root };
  }

  function restoreScrollPosition(position) {
    if (!scrollElement || !position) return;
    scrollElement.scrollTop = position.top;
    scrollElement.scrollLeft = position.left;
  }

  function scrollToCoordinates(left, top, behavior = 'auto') {
    if (!scrollElement) return;
    const options = { left, top, behavior: prefersReducedMotion() ? 'auto' : behavior };
    if (typeof scrollElement.scrollTo === 'function') scrollElement.scrollTo(options);
    else {
      if (Number.isFinite(left)) scrollElement.scrollLeft = left;
      if (Number.isFinite(top)) scrollElement.scrollTop = top;
    }
  }

  function centerHorizontally(behavior = 'auto') {
    if (!scrollElement || !canvas) return;
    const scrollRect = scrollElement.getBoundingClientRect();
    const canvasRect = canvas.getBoundingClientRect();
    const contentLeft = canvasRect.left - scrollRect.left + scrollElement.scrollLeft;
    const targetLeft = contentLeft + canvasRect.width / 2 - scrollElement.clientWidth / 2;
    scrollToCoordinates(targetLeft, scrollElement.scrollTop, behavior);
  }

  function goToPage(index) {
    if (!currentLayout || !scrollElement) return;
    const pageIndex = clamp(0, currentLayout.pageCount - 1, index);
    const geometry = currentLayout.geometry;
    currentPage = pageIndex + 1;
    userHasScrolled = true;
    const scrollRect = scrollElement.getBoundingClientRect();
    const editorRect = editor.getBoundingClientRect();
    const canvasRect = canvas.getBoundingClientRect();
    const editorTop = editorRect.top - scrollRect.top + scrollElement.scrollTop;
    const contentLeft = canvasRect.left - scrollRect.left + scrollElement.scrollLeft;
    const targetTop = editorTop + pageIndex * geometry.stride * geometry.zoom - PAGE_TOP_OFFSET_PX * geometry.zoom;
    const targetLeft = contentLeft + canvasRect.width / 2 - scrollElement.clientWidth / 2;
    scrollToCoordinates(targetLeft, targetTop, 'smooth');
    updateNavigation();
  }

  function updateCurrentPageFromScroll() {
    if (!currentLayout || !scrollElement) return;
    const geometry = currentLayout.geometry;
    const scrollRect = scrollElement.getBoundingClientRect();
    const editorRect = editor.getBoundingClientRect();
    const visibleCenter = (scrollRect.top + scrollElement.clientHeight / 2 - editorRect.top) / geometry.zoom;
    const pageIndex = clamp(0, currentLayout.pageCount - 1, Math.floor(Math.max(0, visibleCenter) / geometry.stride));
    currentPage = pageIndex + 1;
    updateNavigation();
  }

  function schedulePageUpdate(event) {
    if (event && event.target !== scrollElement || pageUpdatePending || !currentLayout) return;
    pageUpdatePending = true;
    window.requestAnimationFrame(() => {
      pageUpdatePending = false;
      updateCurrentPageFromScroll();
    });
  }

  function ensureCaretVisible() {
    if (previewMode || !scrollElement || typeof window.getSelection !== 'function') return;
    const selection = window.getSelection();
    if (!selection || !selection.rangeCount || !editor.contains(selection.anchorNode)) return;
    const range = selection.getRangeAt(0).cloneRange();
    range.collapse(true);
    const rect = range.getBoundingClientRect();
    const scrollRect = scrollElement.getBoundingClientRect();
    if (rect.top < scrollRect.top || rect.bottom > scrollRect.bottom || rect.left < scrollRect.left || rect.right > scrollRect.right) {
      const element = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
      if (element && typeof element.scrollIntoView === 'function') element.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'auto' });
    }
  }

  function layoutPages() {
    if (printing || !editor || !canvas || activeSizeId === 'none') return;
    const scrollPosition = scrollElement ? { top: scrollElement.scrollTop, left: scrollElement.scrollLeft } : null;
    const geometry = getPageGeometry();
    applyGeometry(geometry);
    canvas.classList.remove('pdp-preview-active');
    clearBlockTranslations();
    clearFloatingTranslations();
    const { measurements, editorRect } = measureBlocks(geometry);
    const floating = measureFloating(geometry, editorRect);
    const model = computeBlockLayout(measurements, geometry);
    const floatingSignature = floating.map((item) => `${item.top}:${item.height}:${item.translate}`).join('|');
    const scrollStyle = scrollElement ? window.getComputedStyle(scrollElement) : null;
    const viewportSignature = scrollElement ? [
      scrollElement.clientWidth,
      scrollElement.clientHeight,
      scrollStyle.getPropertyValue('--docs-layout-left-column-width'),
      scrollStyle.getPropertyValue('--docs-layout-editor-column-width'),
      scrollStyle.getPropertyValue('--docs-layout-right-column-width'),
    ] : [];
    const layoutKey = JSON.stringify([activeSizeId, settings, geometry, viewportSignature, model.signature, floatingSignature, previewMode]);
    applyBlockTranslations(model);

    if (layoutKey === lastLayoutKey && currentLayout) {
      canvas.classList.toggle('pdp-preview-active', previewMode);
      setPreviewInteraction(previewMode);
      applyFloatingTranslations(floating, model);
      updateFloatingObserver();
      restoreScrollPosition(scrollPosition);
      updateNavigation();
      if (floatingObserver) floatingObserver.takeRecords();
      return;
    }

    applyFloatingTranslations(floating, model);
    let display = model;
    if (previewMode) {
      try {
        display = buildFragmentedPreview(model, geometry);
      } catch {
        display = buildWholeBlockPreview(model, geometry);
      }
    } else {
      removePreview();
    }
    canvas.classList.toggle('pdp-preview-active', previewMode);
    setPreviewInteraction(previewMode);
    const editorMinHeight = display.editorMinHeight || round(Math.max(display.contentHeight, display.pageCount * geometry.pageHeight + (display.pageCount - 1) * geometry.gap));
    canvas.style.setProperty('--pdp-editor-min-height', `${editorMinHeight}px`);
    currentLayout = {
      geometry,
      model,
      pageCount: display.pageCount,
      editorMinHeight,
      continuations: display.continuations,
    };
    updateContinuationLayer(display.continuations, geometry);
    updateFurniture(display.pageCount, geometry);
    updateFloatingObserver();
    lastLayoutKey = layoutKey;
    restoreScrollPosition(scrollPosition);
    if (!userHasScrolled) centerHorizontally();
    updateCurrentPageFromScroll();
    updateNavigation();
    ensureCaretVisible();
    if (floatingObserver) floatingObserver.takeRecords();
  }

  function clearPageVisuals() {
    setPreviewInteraction(false);
    if (typographyObserver) typographyObserver.disconnect();
    if (floatingObserver) floatingObserver.disconnect();
    typographyObserver = null;
    floatingObserver = null;
    clearBlockTranslations();
    clearFloatingTranslations();
    if (resizeObserver) resizeObserver.disconnect();
    removePreview();
    removeLayer(furnitureLayer);
    removeLayer(continuationLayer);
    furnitureLayer = null;
    continuationLayer = null;
    if (canvas) {
      canvas.classList.remove('pdp-canvas', 'pdp-light-paper', 'pdp-preview-active', 'pdp-oversized');
      CANVAS_PROPERTIES.forEach((property) => canvas.style.removeProperty(property));
    }
    if (editor) editor.classList.remove('pdp-editor');
    if (scrollElement) {
      scrollElement.classList.remove('pdp-scroll');
      SCROLL_PROPERTIES.forEach((property) => scrollElement.style.removeProperty(property));
    }
    appliedSizeId = null;
    currentLayout = null;
    currentPage = 1;
    lastLayoutKey = '';
    updateNavigation();
  }

  function scheduleLayout() {
    if (printing || layoutPending || !editor || !canvas || activeSizeId === 'none') return;
    layoutPending = true;
    window.requestAnimationFrame(() => {
      layoutPending = false;
      layoutPages();
    });
  }

  function sync() {
    if (printing) return;
    const nextEditor = document.querySelector(SELECTORS.editorContent);
    const nextCanvas = nextEditor ? nextEditor.closest(SELECTORS.editorCanvas) || nextEditor.parentElement : null;
    const nextScroll = nextCanvas ? nextCanvas.closest(SELECTORS.scrollContainer) || nextCanvas.parentElement : null;
    if (nextEditor !== editor || nextCanvas !== canvas || nextScroll !== scrollElement) {
      clearPageVisuals();
      editor = nextEditor;
      canvas = nextCanvas;
      scrollElement = nextScroll;
      userHasScrolled = false;
    }
    if (!editor || !canvas) {
      if (toolbarItem) {
        closeMenu();
        toolbarItem.hidden = true;
      }
      return;
    }
    mountToolbar();
    applyPageSize();
  }

  function scheduleSync() {
    if (syncPending) return;
    syncPending = true;
    window.requestAnimationFrame(() => {
      syncPending = false;
      sync();
    });
  }

  function isInternalMutation(record) {
    const nodes = [...Array.from(record.addedNodes || []), ...Array.from(record.removedNodes || [])];
    if (nodes.length && nodes.every(isInternalNode)) return true;
    return isInternalNode(record.target);
  }

  window.addEventListener('resize', scheduleLayout);
  window.addEventListener('scroll', schedulePageUpdate, true);
  window.addEventListener('wheel', (event) => {
    if (scrollElement && scrollElement.contains(event.target)) userHasScrolled = true;
  }, { passive: true, capture: true });
  window.addEventListener('pointerdown', (event) => {
    if (scrollElement && scrollElement.contains(event.target)) userHasScrolled = true;
  }, { capture: true });
  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY) {
      activeSizeId = readStoredSize();
      lastLayoutKey = '';
      applyPageSize();
    } else if (event.key === SETTINGS_KEY) {
      settings = readSettings();
      lastLayoutKey = '';
      applyPageSize();
    }
  });
  window.addEventListener('beforeprint', () => {
    printing = true;
    clearPageVisuals();
  });
  window.addEventListener('afterprint', () => {
    printing = false;
    sync();
  });

  const mutationObserver = new MutationObserver((records) => {
    if (records.some((record) => !isInternalMutation(record))) scheduleSync();
  });
  mutationObserver.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  scheduleSync();
})();
