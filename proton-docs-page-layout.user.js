// ==UserScript==
// @name         Proton Docs Page Layout
// @namespace    https://github.com/yes-comment/proton-docs-pagelayout
// @version      1.5.1
// @description  Visual page-size guides for the Proton Docs editor in Violentmonkey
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
  };

  const STORAGE_KEY = 'pdp.page-layout.size';
  const DEFAULT_SIZE = 'a4';
  const MM_TO_PX = 96 / 25.4;
  const PRINT_ROOT_FONT_SIZE_PX = 10 * 96 / 72;
  const PRINT_LINE_HEIGHT_RATIO = 1.5;
  const PRINT_MIN_LINE_HEIGHT_PX = PRINT_LINE_HEIGHT_RATIO * PRINT_ROOT_FONT_SIZE_PX;
  const PRINT_PARAGRAPH_SPACING_PX = 0.75 * PRINT_ROOT_FONT_SIZE_PX;
  const PRINT_BODY_PADDING_PX = 0.5 * PRINT_ROOT_FONT_SIZE_PX;
  const PRINT_EDITOR_PADDING_PX = 3.5 * PRINT_ROOT_FONT_SIZE_PX;
  const PAGE_MARGIN_PX = PRINT_BODY_PADDING_PX + PRINT_EDITOR_PADDING_PX;
  const PAGE_GAP_PX = 24;
  const PAGE_TOP_OFFSET_PX = 24;
  const VIEWPORT_GUTTER_PX = 16;
  const CANVAS_PROPERTIES = [
    '--pdp-page-width',
    '--pdp-page-height',
    '--pdp-page-gap',
    '--pdp-page-margin',
    '--pdp-editor-min-height',
    '--pdp-page-offset-top',
  ];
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
  let appliedSizeId = null;
  let editor = null;
  let canvas = null;
  let toolbarItem = null;
  let toolbarButton = null;
  let menu = null;
  let resizeObserver = null;
  let typographyObserver = null;
  let syncPending = false;
  let layoutPending = false;
  let printing = false;
  let lastLayoutKey = '';
  let translatedBlocks = [];

  function readStoredSize() {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored === 'none' || PAGE_SIZES.some((size) => size.id === stored)) return stored;
    } catch {}
    return DEFAULT_SIZE;
  }

  function storeSize(sizeId) {
    try {
      window.localStorage.setItem(STORAGE_KEY, sizeId);
    } catch {}
  }

  function round(value) {
    return Math.round(value * 100) / 100;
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
      .pdp-toolbar-button {
        color: var(--text-norm);
      }
      .pdp-toolbar-button[aria-expanded="true"] {
        background: var(--interaction-default-active);
      }
      .pdp-popover {
        position: absolute;
        top: calc(100% + 8px);
        right: 0;
        z-index: 1000;
        width: 320px;
        max-width: calc(100vw - 24px);
        max-height: min(480px, calc(100vh - 80px));
        overflow-y: auto;
        padding: 6px;
        border: 1px solid var(--border-norm);
        border-radius: 12px;
        background: var(--background-norm);
        color: var(--text-norm);
        box-shadow: 0 12px 32px rgba(12, 12, 20, 0.16), 0 2px 8px rgba(12, 12, 20, 0.1);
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
      .pdp-option:focus-visible {
        background: var(--interaction-default-hover);
        outline: none;
      }
      .pdp-option:focus-visible {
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
      .pdp-canvas {
        box-sizing: border-box;
        width: var(--pdp-page-width) !important;
        min-width: var(--pdp-page-width) !important;
        max-width: none !important;
        padding: 0 !important;
        overflow: visible !important;
        border: 0;
        outline: none;
        box-shadow: none;
        background: var(--background-strong, #e5e4e1) !important;
      }
      .pdp-editor {
        box-sizing: border-box !important;
        width: var(--pdp-page-width) !important;
        max-width: none !important;
        min-width: 0 !important;
        min-height: var(--pdp-editor-min-height, var(--pdp-page-height)) !important;
        margin-top: var(--pdp-page-offset-top) !important;
        margin-right: auto !important;
        margin-bottom: var(--pdp-page-offset-top) !important;
        margin-left: auto !important;
        padding: var(--pdp-page-margin) !important;
        border-inline: 1px solid var(--border-norm, #d1cfcd);
        background-color: transparent;
        background-image: repeating-linear-gradient(
          to bottom,
          var(--border-norm, #d1cfcd) 0,
          var(--border-norm, #d1cfcd) 1px,
          var(--background-norm, #fff) 1px,
          var(--background-norm, #fff) calc(var(--pdp-page-height) - 1px),
          var(--border-norm, #d1cfcd) calc(var(--pdp-page-height) - 1px),
          var(--border-norm, #d1cfcd) var(--pdp-page-height),
          transparent var(--pdp-page-height),
          transparent calc(var(--pdp-page-height) + var(--pdp-page-gap))
        );
        outline: none !important;
        box-shadow: none !important;
      }
      @media print {
        .pdp-toolbar-item {
          display: none !important;
        }
      }
    `;
    (document.head || document.documentElement).appendChild(style);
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
    toolbarButton.setAttribute('aria-label', 'Page layout');
    toolbarButton.setAttribute('title', 'Page layout');
    toolbarButton.setAttribute('aria-haspopup', 'menu');
    toolbarButton.setAttribute('aria-expanded', 'false');
    toolbarButton.setAttribute('aria-controls', 'pdp-page-layout-menu');
    const templateButton = document.querySelector('[data-testid="undo-button"]') || document.querySelector('.editor-toolbar-button');
    toolbarButton.className = templateButton
      ? templateButton.className
      : 'editor-toolbar-button relative m-0 flex rounded-lg px-2.5 py-2.5';
    toolbarButton.classList.add('pdp-toolbar-button');
    toolbarButton.innerHTML = '<svg viewBox="0 0 16 16" fill="currentColor" class="h-4 w-4 fill-current" role="img" focusable="false" aria-hidden="true"><path fill-rule="evenodd" d="M4 0a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V5.414A2 2 0 0 0 13.414 4L10 .586A2 2 0 0 0 8.586 0H4Zm4 1.414L12.586 6H9a1 1 0 0 1-1-1V1.414Z" clip-rule="evenodd"></path><path d="M5 8a.5.5 0 0 1 .5-.5h5a.5.5 0 0 1 0 1h-5A.5.5 0 0 1 5 8Zm0 3a.5.5 0 0 1 .5-.5h5a.5.5 0 0 1 0 1h-5A.5.5 0 0 1 5 11Z"></path></svg>';

    menu = document.createElement('div');
    menu.id = 'pdp-page-layout-menu';
    menu.className = 'pdp-popover';
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', 'Page size');
    menu.hidden = true;

    const options = [
      { id: 'none', name: 'None (pageless)', dimensions: 'Infinite canvas' },
      ...PAGE_SIZES,
    ];
    options.forEach((size, index) => {
      if (index === 1) {
        const separator = document.createElement('div');
        separator.className = 'pdp-separator';
        separator.setAttribute('role', 'separator');
        menu.appendChild(separator);
      }
      const option = document.createElement('button');
      option.type = 'button';
      option.className = 'pdp-option';
      option.dataset.size = size.id;
      option.setAttribute('role', 'menuitemradio');
      option.setAttribute('aria-checked', 'false');
      const check = document.createElement('span');
      check.className = 'pdp-check';
      check.setAttribute('aria-hidden', 'true');
      check.textContent = '✓';
      const text = document.createElement('span');
      const label = document.createElement('span');
      label.className = 'pdp-option-label';
      label.textContent = size.name;
      const dimensions = document.createElement('span');
      dimensions.className = 'pdp-option-dimensions';
      dimensions.textContent = size.dimensions;
      text.append(label, dimensions);
      option.append(check, text);
      option.addEventListener('click', () => selectSize(size.id));
      menu.appendChild(option);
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
    const nextSibling = anchor ? anchor : null;
    if (toolbarItem.parentElement !== parent || toolbarItem.nextSibling !== nextSibling) {
      parent.insertBefore(toolbarItem, nextSibling);
    }
    toolbarItem.hidden = false;
  }

  function openMenu() {
    updateMenuChecks();
    menu.hidden = false;
    toolbarButton.setAttribute('aria-expanded', 'true');
    const activeOption = menu.querySelector('[aria-checked="true"]') || menu.querySelector('.pdp-option');
    if (activeOption) activeOption.focus();
  }

  function closeMenu() {
    if (!menu || !toolbarButton) return;
    menu.hidden = true;
    toolbarButton.setAttribute('aria-expanded', 'false');
  }

  function handleMenuKeydown(event) {
    const options = Array.from(menu.querySelectorAll('.pdp-option'));
    const currentIndex = options.indexOf(document.activeElement);
    let nextIndex = null;
    if (event.key === 'ArrowDown') nextIndex = (currentIndex + 1 + options.length) % options.length;
    if (event.key === 'ArrowUp') nextIndex = (currentIndex - 1 + options.length) % options.length;
    if (event.key === 'Home') nextIndex = 0;
    if (event.key === 'End') nextIndex = options.length - 1;
    if (event.key === 'Escape') {
      event.preventDefault();
      closeMenu();
      toolbarButton.focus();
      return;
    }
    if (nextIndex !== null) {
      event.preventDefault();
      options[nextIndex].focus();
    }
  }

  function updateMenuChecks() {
    if (!menu) return;
    menu.querySelectorAll('.pdp-option').forEach((option) => {
      option.setAttribute('aria-checked', String(option.dataset.size === activeSizeId));
    });
  }

  function selectSize(sizeId) {
    activeSizeId = sizeId;
    storeSize(sizeId);
    closeMenu();
    toolbarButton.focus();
    applyPageSize();
  }

  function applyPageSize() {
    if (printing) return;
    updateMenuChecks();
    if (!editor || !canvas) return;
    if (activeSizeId === 'none') {
      clearPageVisuals();
      appliedSizeId = 'none';
      return;
    }

    injectStyles();
    const sizeChanged = appliedSizeId !== activeSizeId;
    const needsSetup = !canvas.classList.contains('pdp-canvas') || !editor.classList.contains('pdp-editor');
    canvas.classList.add('pdp-canvas');
    editor.classList.add('pdp-editor');

    if (typeof ResizeObserver !== 'undefined' && !resizeObserver) {
      resizeObserver = new ResizeObserver(scheduleLayout);
    }
    if (sizeChanged || needsSetup) {
      if (resizeObserver) {
        resizeObserver.disconnect();
        resizeObserver.observe(canvas);
        resizeObserver.observe(editor);
      }
      if (typographyObserver) typographyObserver.disconnect();
      typographyObserver = new MutationObserver(scheduleLayout);
      typographyObserver.observe(editor, { attributes: true, attributeFilter: ['style', 'class'] });
      lastLayoutKey = '';
    }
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

  function combineTranslate(value, offset) {
    if (!value || value === 'none') return `0px ${round(offset)}px`;
    const parts = value.split(' ');
    const x = parts[0] || '0px';
    const y = parts[1] || '0px';
    const z = parts[2];
    return [x, `calc(${y} + ${round(offset)}px)`, z].filter(Boolean).join(' ');
  }

  function layoutBlockTranslations(pageHeight, gap, margin) {
    clearBlockTranslations();
    const editorRect = editor.getBoundingClientRect();
    const measurements = [];
    Array.from(editor.children).forEach((block) => {
      const style = window.getComputedStyle(block);
      if (style.display === 'none' || style.position === 'absolute' || style.position === 'fixed' || !block.getClientRects().length) return;
      const rect = block.getBoundingClientRect();
      measurements.push({
        block,
        top: round(rect.top - editorRect.top + editor.scrollTop),
        height: round(rect.height),
        translate: style.translate,
      });
    });

    const stride = pageHeight + gap;
    const signature = [];
    const translations = [];
    let offset = 0;
    let visualBottom = 0;
    measurements.forEach(({ block, top, height, translate }) => {
      let visualTop = top + offset;
      const pageIndex = Math.max(0, Math.floor(visualTop / stride));
      const pageTop = pageIndex * stride;
      const contentTop = pageTop + margin;
      const contentBottom = pageTop + pageHeight - margin;
      if (visualTop < contentTop) {
        offset += contentTop - visualTop;
        visualTop = contentTop;
      }
      if (visualTop > contentTop && visualTop + height > contentBottom + 0.02) {
        const nextContentTop = pageTop + stride + margin;
        offset += nextContentTop - visualTop;
        visualTop = nextContentTop;
      }
      if (round(offset) !== 0) translations.push({ block, offset, translate });
      visualBottom = Math.max(visualBottom, visualTop + height);
      signature.push(`${round(top)}:${round(height)}:${round(offset)}`);
    });

    translations.forEach(({ block, offset: blockOffset, translate }) => {
      const appliedTranslate = combineTranslate(translate, blockOffset);
      translatedBlocks.push({
        block,
        originalTranslate: block.style.getPropertyValue('translate'),
        appliedTranslate,
      });
      block.style.setProperty('translate', appliedTranslate);
    });
    return { height: round(visualBottom + margin), signature: signature.join('|') };
  }

  function clearPageVisuals() {
    if (typographyObserver) typographyObserver.disconnect();
    typographyObserver = null;
    clearBlockTranslations();
    if (resizeObserver) resizeObserver.disconnect();
    if (canvas) {
      canvas.classList.remove('pdp-canvas');
      CANVAS_PROPERTIES.forEach((property) => canvas.style.removeProperty(property));
    }
    if (editor) editor.classList.remove('pdp-editor');
    appliedSizeId = null;
    lastLayoutKey = '';
  }

  function scheduleLayout() {
    if (printing || layoutPending || !editor || !canvas || activeSizeId === 'none') return;
    layoutPending = true;
    window.requestAnimationFrame(() => {
      layoutPending = false;
      layoutPages();
    });
  }

  function measureTypography() {
    const editorStyle = window.getComputedStyle(editor);
    const textElement = editor.querySelector('[data-lexical-text="true"]');
    const firstParagraph = editor.querySelector(':scope > .Lexical__paragraph');
    const paragraphStyle = firstParagraph ? window.getComputedStyle(firstParagraph) : editorStyle;
    const textStyle = textElement ? window.getComputedStyle(textElement) : paragraphStyle;
    const rootFontSize = parseFloat(editorStyle.fontSize) || 16;
    const fontSize = parseFloat(textStyle.fontSize) || rootFontSize;
    const lineHeight = parseFloat(paragraphStyle.lineHeight) || rootFontSize * PRINT_LINE_HEIGHT_RATIO;
    const paragraphs = editor.querySelectorAll(':scope > .Lexical__paragraph');
    let paragraphSpacing = rootFontSize * 0.75;
    if (paragraphs.length > 1) {
      const measuredSpacing = parseFloat(window.getComputedStyle(paragraphs[1]).marginBlockStart);
      if (Number.isFinite(measuredSpacing)) paragraphSpacing = measuredSpacing;
    }
    return { fontSize, lineHeight, paragraphSpacing };
  }

  function measurePrintLayout(fontSize, usableHeight) {
    const lineHeight = Math.max(PRINT_MIN_LINE_HEIGHT_PX, fontSize * PRINT_LINE_HEIGHT_RATIO);
    const stride = lineHeight + PRINT_PARAGRAPH_SPACING_PX;
    const lineCount = usableHeight < lineHeight ? 1 : 1 + Math.floor((usableHeight - lineHeight) / stride);
    return { lineCount, lineHeight };
  }

  function layoutPages() {
    if (printing || !editor || !canvas || activeSizeId === 'none') return;
    const size = PAGE_SIZES.find((item) => item.id === activeSizeId);
    if (!size) return;

    const viewportElement = canvas.parentElement || canvas;
    const viewportWidth = viewportElement.clientWidth || canvas.clientWidth;
    if (!viewportWidth) return;
    const viewportStyle = window.getComputedStyle(viewportElement);
    const horizontalPadding = (parseFloat(viewportStyle.paddingLeft) || 0) + (parseFloat(viewportStyle.paddingRight) || 0);
    const availableWidth = Math.max(1, viewportWidth - horizontalPadding - VIEWPORT_GUTTER_PX * 2);
    const naturalWidth = size.widthMm * MM_TO_PX;
    const naturalHeight = size.heightMm * MM_TO_PX;
    const viewportScale = Math.min(1, availableWidth / naturalWidth);
    const typography = measureTypography();
    const naturalUsableHeight = naturalHeight - 2 * PAGE_MARGIN_PX;
    const printUsableHeight = naturalHeight - 2 * PRINT_EDITOR_PADDING_PX;
    const printLayout = measurePrintLayout(typography.fontSize, printUsableHeight);
    const targetContentHeight = typography.lineHeight + (printLayout.lineCount - 1) * (typography.lineHeight + typography.paragraphSpacing);
    const requiredScale = activeSizeId === 'a4' && naturalUsableHeight > 0 ? targetContentHeight / naturalUsableHeight : viewportScale;
    const scale = Math.max(viewportScale, requiredScale);
    const pageWidth = round(naturalWidth * scale);
    const pageHeight = round(naturalHeight * scale);
    const gap = round(Math.max(12, PAGE_GAP_PX * scale));
    const margin = round(PAGE_MARGIN_PX * scale);

    canvas.style.setProperty('--pdp-page-width', `${pageWidth}px`);
    canvas.style.setProperty('--pdp-page-height', `${pageHeight}px`);
    canvas.style.setProperty('--pdp-page-gap', `${gap}px`);
    canvas.style.setProperty('--pdp-page-margin', `${margin}px`);
    canvas.style.setProperty('--pdp-page-offset-top', `${PAGE_TOP_OFFSET_PX}px`);

    const visualLayout = layoutBlockTranslations(pageHeight, gap, margin);
    const contentHeight = Math.max(visualLayout.height, pageHeight);
    const pageCount = Math.max(1, Math.ceil((contentHeight + gap) / (pageHeight + gap)));
    const editorMinHeight = round(Math.max(contentHeight, pageCount * pageHeight + (pageCount - 1) * gap));
    canvas.style.setProperty('--pdp-editor-min-height', `${editorMinHeight}px`);
    const layoutKey = JSON.stringify([activeSizeId, pageWidth, pageHeight, gap, margin, typography.fontSize, typography.lineHeight, typography.paragraphSpacing, printLayout.lineCount, printLayout.lineHeight, targetContentHeight, contentHeight, pageCount, editorMinHeight, visualLayout.signature]);
    if (layoutKey === lastLayoutKey) return;
    lastLayoutKey = layoutKey;
  }

  function sync() {
    if (printing) return;
    const nextEditor = document.querySelector(SELECTORS.editorContent);
    const nextCanvas = nextEditor ? nextEditor.closest(SELECTORS.editorCanvas) || nextEditor.parentElement : null;
    if (nextEditor !== editor || nextCanvas !== canvas) {
      clearPageVisuals();
      editor = nextEditor;
      canvas = nextCanvas;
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

  window.addEventListener('resize', scheduleLayout);
  window.addEventListener('storage', (event) => {
    if (event.key !== STORAGE_KEY) return;
    activeSizeId = readStoredSize();
    applyPageSize();
  });
  window.addEventListener('beforeprint', () => {
    printing = true;
    clearPageVisuals();
  });
  window.addEventListener('afterprint', () => {
    printing = false;
    sync();
  });

  const mutationObserver = new MutationObserver(scheduleSync);
  mutationObserver.observe(document.documentElement, { childList: true, subtree: true });
  scheduleSync();
})();
