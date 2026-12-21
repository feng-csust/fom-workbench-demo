(() => {
  'use strict';
  const storageKey = 'research.interface.language';
  const messages = window.PlatformEnglish;
  const sources = new WeakMap();
  const attributes = ['title', 'placeholder', 'aria-label', 'alt'];
  const excluded = '[data-i18n-keep], code:not([data-i18n-label]), pre, textarea, script, style';
  let locale = 'zh-CN';
  try { if (localStorage.getItem(storageKey) === 'en') locale = 'en'; } catch {}
  try {
    const qLang = new URLSearchParams(location.search).get('lang');
    if (qLang === 'en') locale = 'en';
    else if (qLang === 'zh' || qLang === 'zh-CN') locale = 'zh-CN';
  } catch {}

  // Match whole strings first. Templates and dot-separated captions handle
  // runtime values without translating user data or solver output.
  function english(text) {
    const clean = text.trim();
    if (!/[\u3400-\u9fff]/.test(clean) || /(?:[A-Za-z]:[\\/]|\\\\)/.test(clean)) return text;
    let result = messages.labels.get(clean);
    if (result === undefined) {
      for (const [pattern, format] of messages.templates) {
        const parts = clean.match(pattern);
        if (parts) {
          result = format(...parts.slice(1));
          break;
        }
      }
    }
    if (result === undefined && clean.includes('·')) {
      const parts = clean.split(/(\s*·\s*)/);
      if (parts.length > 1) result = parts.map((part,index) => index % 2 ? part : english(part)).join('');
    }
    return result === undefined || result === clean ? text : text.replace(clean, () => result);
  }

  function translate(text) {
    return locale === 'en' ? english(String(text)) : text;
  }

  function update(node, key, current, write, keep = false) {
    let values = sources.get(node);
    let entry = values?.get(key);
    if (entry?.shown !== current) entry = undefined;
    const original = entry ? entry.original : current;
    const shown = keep ? original : translate(original);
    if (shown !== current) {
      if (!values) sources.set(node, values = new Map());
      values.set(key, {original, shown});
      write(shown);
    }
  }

  function visit(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      const parent = node.parentElement;
      if (!parent) return;
      const keep = !!parent.closest(excluded);
      // Some legacy options use their text as the submitted value.
      if (!keep && locale === 'en' && parent.tagName === 'OPTION' &&
          !parent.hasAttribute('value') && english(node.data) !== node.data) parent.setAttribute('value', parent.value);
      update(node, 'text', node.data, value => { node.data = value; }, keep);
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      const keep = !!node.closest(excluded);
      for (const name of attributes) {
        if (node.hasAttribute(name)) update(node, name, node.getAttribute(name), value => node.setAttribute(name, value), keep);
      }
    }
  }

  function visitTree(root) {
    visit(root);
    if (!root.firstChild) return;
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) visit(walk.currentNode);
  }

  const observer = new MutationObserver(records => {
    const roots = new Set();
    for (const change of records) {
      if (change.type === 'childList') change.addedNodes.forEach(node => roots.add(node));
      else if (change.attributeName === 'data-i18n-keep') roots.add(change.target);
      else if (change.target.isConnected) visit(change.target);
    }
    for (const node of roots) if (node.isConnected) visitTree(node);
    observer.takeRecords();
  });

  function setLanguage(value) {
    locale = value === 'en' ? 'en' : 'zh-CN';
    document.documentElement.lang = locale;
    const picker = document.getElementById('platform-language');
    if (picker) {
      picker.value = locale;
      picker.setAttribute('aria-label', translate('界面语言'));
    }
    visitTree(document.documentElement);
    observer.takeRecords();
    document.dispatchEvent(new Event('platform-language-change'));
    const archive = document.getElementById('archive-frame');
    if (archive?.contentWindow) sendArchiveLanguage(archive);
  }

  function sendArchiveLanguage(archive) {
    archive.contentWindow?.postMessage({type:'platform-language', locale}, location.origin === 'null' ? '*' : location.origin);
  }

  function start() {
    const picker = document.getElementById('platform-language');
    picker?.addEventListener('change', () => {
      try { localStorage.setItem(storageKey, picker.value); } catch {}
      setLanguage(picker.value);
    });
    const archive = document.getElementById('archive-frame');
    archive?.addEventListener('load', () => sendArchiveLanguage(archive));
    setLanguage(locale);
    observer.observe(document.documentElement, {
      subtree:true, childList:true, characterData:true, attributes:true,
      attributeFilter:[...attributes, 'data-i18n-keep']
    });
  }

  window.PlatformLanguage = {text:translate, english};
  window.addEventListener('storage', event => {
    if (event.key === storageKey) setLanguage(event.newValue);
  });
  window.addEventListener('message', event => {
    if (window.parent === window || event.source !== window.parent ||
        event.origin !== location.origin || event.data?.type !== 'platform-language') return;
    setLanguage(event.data.locale);
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, {once:true});
  else start();
})();
