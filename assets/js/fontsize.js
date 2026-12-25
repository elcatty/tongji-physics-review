/* 全站正文字号调节：A− / A+，保存到本机 localStorage。
   所有 GitHub Pages 站点同源，字号设置可在各站之间共享。 */
(function () {
  var KEY = 'tongji-study-font-size';
  var LEVELS = [0.9, 1, 1.1, 1.2, 1.3];
  var LABELS = ['小', '标准', '大', '特大', '超大'];
  var index = 1;
  try {
    var raw = localStorage.getItem(KEY);
    if (raw !== null) {
      var saved = Number(raw);
      if (Number.isInteger(saved) && saved >= 0 && saved < LEVELS.length) index = saved;
    }
  } catch (e) { /* localStorage 不可用时使用默认值 */ }

  function injectStyle() {
    if (document.getElementById('fontsize-style')) return;
    var style = document.createElement('style');
    style.id = 'fontsize-style';
    style.textContent = [
      '.page, #view, .view { zoom: var(--content-zoom, 1); }',
      'html[data-fontsize="2"] .page, html[data-fontsize="2"] #view, html[data-fontsize="2"] .view { width: calc(100% / 1.1); }',
      'html[data-fontsize="3"] .page, html[data-fontsize="3"] #view, html[data-fontsize="3"] .view { width: calc(100% / 1.2); }',
      'html[data-fontsize="4"] .page, html[data-fontsize="4"] #view, html[data-fontsize="4"] .view { width: calc(100% / 1.3); }',
      '.fontsize-ctl { display: inline-flex; align-items: center; gap: 2px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); padding: 2px; flex: none; }',
      '.fontsize-btn { border: 0; background: transparent; color: var(--ink-2); font: 600 12px/1 var(--font-sans); padding: 6px 7px; border-radius: 7px; cursor: pointer; }',
      '.fontsize-btn:hover { background: var(--surface-2); color: var(--accent); }',
      '.fontsize-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }',
      '.fontsize-ctl__label { min-width: 32px; text-align: center; font-size: 11px; color: var(--muted); user-select: none; }',
      '@media (max-width: 900px) { .fontsize-ctl__label { display: none; } .fontsize-ctl { padding: 1px; } .fontsize-btn { padding: 5px 6px; } }'
    ].join('\n');
    document.head.appendChild(style);
  }

  function apply() {
    document.documentElement.style.setProperty('--content-zoom', String(LEVELS[index]));
    document.documentElement.dataset.fontsize = String(index);
    document.querySelectorAll('[data-fontsize-label]').forEach(function (el) { el.textContent = LABELS[index]; });
    try { localStorage.setItem(KEY, String(index)); } catch (e) { /* noop */ }
  }

  function mount() {
    if (document.getElementById('fontsizeCtl')) return;
    var ctl = document.createElement('div');
    ctl.id = 'fontsizeCtl';
    ctl.className = 'fontsize-ctl';
    ctl.setAttribute('role', 'group');
    ctl.setAttribute('aria-label', '正文字号');
    ctl.innerHTML = '<button type="button" class="fontsize-btn" data-fontsize="-1" title="减小字号" aria-label="减小字号">A−</button>' +
      '<span class="fontsize-ctl__label" data-fontsize-label aria-live="polite">标准</span>' +
      '<button type="button" class="fontsize-btn" data-fontsize="+1" title="增大字号" aria-label="增大字号">A+</button>';
    var topbar = document.querySelector('.topbar');
    if (topbar) {
      var spacer = topbar.querySelector('.topbar__spacer');
      if (spacer) {
        spacer.insertAdjacentElement('afterend', ctl);
      } else {
        var inner = topbar.querySelector('.topbar-inner');
        if (inner) {
          var gear = inner.querySelector('.topbar-gear');
          if (gear) inner.insertBefore(ctl, gear); else inner.appendChild(ctl);
        } else {
          topbar.appendChild(ctl);
        }
      }
    } else {
      var top = document.querySelector('.top');
      if (!top) return;
      var topInner = top.querySelector('.top-inner');
      if (topInner) topInner.appendChild(ctl); else top.appendChild(ctl);
    }
    ctl.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-fontsize]');
      if (!btn) return;
      index = Math.max(0, Math.min(LEVELS.length - 1, index + Number(btn.dataset.fontsize)));
      apply();
    });
  }

  function init() { injectStyle(); mount(); apply(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
