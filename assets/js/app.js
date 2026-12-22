// 通用学习站应用：哈希路由、章节笔记、题库、模拟卷、公式、资源与本地学习档案。
import * as DATA from './data.js?v=20261222-3';
const { SITE, NAV, CHAPTERS, NOTES, QUESTIONS, EXAMS, FORMULAS, RESOURCES, STUDY_TIPS, BOOK_NOTES = [], BOOK_SECTIONS = [] } = DATA;
import { Store, streakDays } from './store.js';
import { icon, esc, toast, copyText, downloadText, ring, emptyState, fmtDate } from './ui.js';
import { PALETTES, PALETTE_MAP, DEFAULT_PALETTE } from './themes.js';

const CONCEPT_NOTES = NOTES.filter((n) => n.kind !== 'exercise');
const noteMap = new Map(NOTES.map((n) => [n.id, n]));
const questionMap = new Map(QUESTIONS.map((q) => [q.id, q]));
const examMap = new Map(EXAMS.map((e) => [e.id, e]));
const chapterMap = new Map(CHAPTERS.map((c) => [c.id, c]));

const NAV_ALL = (() => {
  const nav = NAV.map((g) => ({ ...g, items: g.items.map((it) => ({ ...it })) }));
  const learn = nav.find((g) => g.label === '学习') || nav[1];
  if (learn) {
    if (BOOK_SECTIONS.length && !learn.items.some((it) => it.id === 'book')) {
      learn.items.splice(1, 0, { id: 'book', path: 'book', label: '习题册', icon: 'target', desc: '按章节顺序的原书习题' });
    }
    if (!learn.items.some((it) => it.id === 'graph')) {
      learn.items.push({ id: 'graph', path: 'graph', label: '知识图谱', icon: 'link', desc: '笔记之间的链接网络' });
    }
  }
  return nav;
})();

const ui = {
  quizChapter: '全部', quizType: '全部', quizStatus: '全部', quizQuery: '',
  resType: '全部', resQuery: '',
  formulaQuery: '',
  exam: null,
};

const appEl = document.getElementById('app');
const sidebar = document.getElementById('sidebar');
const backdrop = document.getElementById('sidebarBackdrop');
const menuBtn = document.getElementById('menuBtn');
const searchModal = document.getElementById('searchModal');
const searchInput = document.getElementById('searchInput');
const searchResults = document.getElementById('searchResults');
const themePanel = document.getElementById('themePanel');
const paletteBtnTop = document.getElementById('paletteBtnTop');
const paletteBtnSide = document.getElementById('paletteBtnSide');
const paletteBtnLabel = document.getElementById('paletteBtnLabel');

let currentRoute = null;
let lastThemeKey = '';
let searchHits = [];
let searchIndex = 0;

/* ── 路由 ─────────────────────────────────────────────────────────────── */
function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [pathPart, queryPart = ''] = raw.split('?');
  const segments = pathPart.split('/').filter(Boolean).map((s) => { try { return decodeURIComponent(s); } catch (e) { return s; } });
  return { pageId: segments[0] || 'home', segments: segments.slice(1), query: Object.fromEntries(new URLSearchParams(queryPart)) };
}
function navigate(path) {
  const clean = String(path || '').replace(/^#?\/?/, '');
  const target = '#/' + clean;
  if (location.hash === target) renderRoute(); else location.hash = target;
}
function chapterNotes(chapterId) { return CONCEPT_NOTES.filter((n) => n.chapter === chapterId); }
function chapterBookNotes(chapterId) { return BOOK_NOTES.filter((n) => n.chapter === chapterId); }
function chapterProgress(chapterId) {
  const list = chapterNotes(chapterId);
  const st = Store.get();
  const done = list.filter((n) => st.completed[n.id]).length;
  return { total: list.length, done, pct: list.length ? Math.round((done / list.length) * 100) : 0 };
}
function overallProgress() {
  const st = Store.get();
  const done = CONCEPT_NOTES.filter((n) => st.completed[n.id]).length;
  return { done, total: CONCEPT_NOTES.length, pct: CONCEPT_NOTES.length ? Math.round((done / CONCEPT_NOTES.length) * 100) : 0 };
}

/* ── 通用片段 ─────────────────────────────────────────────────────────── */
function renderMath(root = document) {
  if (window.renderMathInElement) {
    try {
      window.renderMathInElement(root, {
        delimiters: [
          { left: '$$', right: '$$', display: true },
          { left: '$', right: '$', display: false },
          { left: '\\(', right: '\\)', display: false },
          { left: '\\[', right: '\\]', display: true },
        ],
        throwOnError: false,
        ignoredTags: ['script', 'noscript', 'style', 'textarea', 'pre', 'code', 'option'],
      });
    } catch (e) { /* 公式渲染失败时保留原始 LaTeX */ }
  }
}
function chapterLabel(id) { return chapterMap.get(id)?.title || '综合'; }
function typeLabel(t) { return ({ choice: '选择', fill: '填空', calc: '计算', proof: '证明', judge: '判断', short: '简答' })[t] || '题目'; }
function questionStatus(q) {
  const st = Store.get();
  const s = st.quizStats[q.id];
  if (!s) return '未做';
  return s.wrong > 0 ? '有错' : '已掌握';
}
function noteStatus(n) { return Store.get().completed[n.id] ? '已学' : '未学'; }

function pageHead(eyebrow, title, desc, aside = '') {
  return `<header class="page-head">
    <div class="page-head__eyebrow">${esc(eyebrow)}</div>
    <h1>${title}</h1>
    <p>${desc}</p>
    ${aside ? `<div class="page-head__aside">${aside}</div>` : ''}
  </header>`;
}
function chapterCard(c) {
  const p = chapterProgress(c.id);
  return `<a class="path-card" href="#/learn/ch/${esc(c.id)}">
    <span class="path-card__no">CHAPTER ${String(c.no).padStart(2, '0')}</span>
    <h3>${esc(c.title)}</h3>
    <p>${esc(c.summary || c.subtitle || '')}</p>
    <div class="path-card__meta"><span class="chip">${chapterNotes(c.id).length} 篇笔记</span><span class="chip">${p.done}/${p.total} 已学</span></div>
    <div class="progress" style="margin-top:4px;"><span style="width:${p.pct}%"></span></div>
    <div class="path-card__foot"><span>进入章节</span>${icon('arrowRight', 16)}</div>
  </a>`;
}
function noteRow(n) {
  const st = Store.get();
  const done = st.completed[n.id];
  const bm = st.bookmarks.includes(n.id);
  return `<article class="res-card">
    <div class="res-card__top"><div class="res-card__badges">
      <span class="badge badge--soft">${esc(n.section || '')}</span>
      ${done ? '<span class="badge badge--soft" style="color:var(--green);">已学</span>' : '<span class="badge badge--soft">未学</span>'}
      ${bm ? `<span class="badge badge--soft" style="color:var(--accent);">${icon('bookmark', 11)} 收藏</span>` : ''}
    </div></div>
    <h3><a href="#/learn/note/${esc(n.id)}">${esc(n.title)}</a></h3>
    <p class="res-card__why">${esc(n.excerpt || '')}</p>
    <div class="res-card__foot"><a class="res-card__link" href="#/learn/note/${esc(n.id)}">打开笔记 ${icon('arrowRight', 14)}</a><span class="small muted">${n.minutes || 5} 分钟</span></div>
  </article>`;
}
function bookSectionCard(s) {
  return `<article class="res-card book-card">
    <div class="res-card__top"><div class="res-card__badges"><span class="badge badge--soft">${esc(s.pages || '')}</span><span class="badge badge--soft">${s.count} 题</span></div></div>
    <h3><a href="#/book/${esc(s.id)}">${esc(s.title)}</a></h3>
    <div class="res-card__foot"><a class="res-card__link" href="#/book/${esc(s.id)}">按顺序做题 ${icon('arrowRight', 14)}</a>${s.noteId ? `<a class="small muted" href="#/learn/note/${esc(s.noteId)}">看本节精讲</a>` : ''}</div>
  </article>`;
}

/* ── 首页 ─────────────────────────────────────────────────────────────── */
function renderHome() {
  const st = Store.get();
  const p = overallProgress();
  const streak = streakDays();
  const wrongCount = Object.keys(st.wrong).length;
  const next = CONCEPT_NOTES.find((n) => !st.completed[n.id]) || CONCEPT_NOTES[0];
  const featuredResources = RESOURCES.slice(0, 4);
  const featured = CHAPTERS.slice(0, 6);
  return `
  <section class="hero">
    <div>
      <div class="hero__eyebrow"><span class="dot"></span>${esc(SITE.eyebrow || 'TONGJI REVIEW')} · 免费开放 · 本地保存进度</div>
      <h1 class="hero__title">${SITE.heroTitle || '把复习，'}<br><em>${SITE.heroAccent || '变成可执行的方法'}</em>。</h1>
      <p class="hero__lead">${SITE.description || ''}</p>
      <div class="hero__actions">
        <a class="btn btn--accent btn--lg" href="#/learn">${icon('book', 17)} 开始学知识点</a>
        <a class="btn btn--ghost btn--lg" href="#/quiz">${icon('target', 17)} 去刷题</a>
        <a class="btn btn--soft btn--lg" href="#/exams">${icon('file', 17)} 总复习 / 模拟卷</a>
      </div>
      <div class="hero__meta">
        <span>${icon('checkCircle', 14)} ${CHAPTERS.length} 章 · ${CONCEPT_NOTES.length} 篇知识笔记${BOOK_SECTIONS.length ? ` · ${BOOK_SECTIONS.length} 节习题` : ''} · ${QUESTIONS.length} 道题</span>
        <span>${icon('checkCircle', 14)} 进度只存本机，无需注册</span>
        <span>${icon('checkCircle', 14)} 支持导出 / 导入学习档案</span>
      </div>
    </div>
    <div class="dossier" aria-label="复习进度">
      <div class="dossier__sheet">
        <div class="dossier__top"><span>${esc(SITE.name)}</span><strong>STUDY DOSSIER</strong></div>
        <div class="dossier__count">
          <div class="dossier__count-label"><span class="pulse"></span>当前复习进度</div>
          <div class="dossier__digits"><span class="num">${p.pct}</span><span class="unit">%</span><span class="sub"><span>已学 ${p.done} / ${p.total} 篇</span><small>连续学习 ${streak} 天</small></span></div>
        </div>
        <div class="dossier__timeline">
          <div class="dossier__tl-item"><span>错题本</span><strong>${wrongCount} 题</strong></div>
          <div class="dossier__tl-arrow">${icon('arrowRight', 16)}</div>
          <div class="dossier__tl-item dossier__tl-item--right"><span>收藏</span><strong>${st.bookmarks.length} 项</strong></div>
        </div>
        <div class="dossier__pages" aria-hidden="true">
          ${CHAPTERS.slice(0, 4).map((c) => { const cp = chapterProgress(c.id); return `<div class="dossier__page-row"><span>${String(c.no).padStart(2, '0')}</span><span class="bar"><i style="width:${cp.pct}%"></i></span><span class="pg">${cp.pct}%</span></div>`; }).join('')}
        </div>
        <div class="dossier__ai"><span><strong>NEXT</strong> · ${esc(next ? next.title : '自由复习')}</span><span>${icon('arrowRight', 13)}</span></div>
      </div>
      <div class="dossier__stamp" aria-hidden="true">REVIEW<small>FIELD NOTES</small></div>
      <div class="dossier__note"><span>${icon('shield', 13)} 学习数据仅保存在本机浏览器</span><span>更新于 ${esc(SITE.updatedAt || '')}</span></div>
    </div>
  </section>

  <section class="fact-strip" aria-label="站内数据">
    <div class="fact"><div class="fact__label">${icon('book', 14)} 章节</div><div class="fact__value">${CHAPTERS.length}</div><div class="fact__sub">按同济课程顺序整理</div></div>
    <div class="fact"><div class="fact__label">${icon('file', 14)} 知识笔记</div><div class="fact__value">${CONCEPT_NOTES.length}</div><div class="fact__sub">概念、定理、例题与易错点</div></div>
    ${BOOK_NOTES.length ? `<div class="fact"><div class="fact__label">${icon('target', 14)} 习题精讲</div><div class="fact__value">${BOOK_NOTES.length}</div><div class="fact__sub">按原书小节顺序排列</div></div>` : ''}
    <div class="fact"><div class="fact__label">${icon('target', 14)} 练习题</div><div class="fact__value">${QUESTIONS.length}</div><div class="fact__sub">含答案、解析与错题本</div></div>
    <div class="fact"><div class="fact__label">${icon('layers', 14)} 模拟卷</div><div class="fact__value">${EXAMS.length}</div><div class="fact__sub">限时训练与自评</div></div>
  </section>

  <section class="section">
    <div class="section-head"><div class="section-head__left"><div class="section-head__kicker">CHAPTER MAP</div><h2>全书章节地图</h2><p>先看地图，再进入章节。每一章都包含知识点、例题、公式与练习题。</p></div><a class="section-head__link" href="#/learn">全部章节 ${icon('arrowRight', 14)}</a></div>
    <div class="home-paths">${featured.map(chapterCard).join('')}</div>
  </section>

  <section class="section">
    <div class="section-head"><div class="section-head__left"><div class="section-head__kicker">TODAY</div><h2>今天先做一件事</h2><p>${next ? `下一站：<strong>${esc(next.title)}</strong>。先读概念，再做题，最后用自己的话复述一遍。` : '所有笔记都已完成，去刷题或做一套模拟卷。'}</p></div><a class="section-head__link" href="#/workspace">打开我的复习档案 ${icon('arrowRight', 14)}</a></div>
    <div class="home-progress">
      <div class="today-card">
        <div class="today-card__kicker">NEXT ACTION</div>
        <h3>${next ? esc(next.title) : '开始一套模拟卷'}</h3>
        <p>${next ? esc(next.excerpt || '') : ''}</p>
        <div class="today-task"><span class="num">01</span><span>读完本节概念与定理，标出不会的地方。</span></div>
        <div class="today-task"><span class="num">02</span><span>做 5–10 道对应题，错题加入错题本。</span></div>
        <div class="today-task"><span class="num">03</span><span>合上笔记，用三句话复述本节核心。</span></div>
        <a class="btn btn--accent" href="${next ? `#/learn/note/${esc(next.id)}` : '#/exams'}">${next ? '继续学习' : '去做模拟卷'} ${icon('arrowRight', 15)}</a>
      </div>
      <div class="side-progress">
        <div class="side-progress__top"><div class="ring-wrap">${ring(p.pct, 72, 6)}<span class="ring-wrap__text">${p.pct}%</span></div><div><h3>${esc(SITE.shortName || SITE.name)}</h3><p>${p.done} / ${p.total} 篇笔记已完成 · 连续 ${streak} 天</p></div></div>
        <div class="stat-row">
          <div class="stat-mini"><strong>${wrongCount}</strong><span>错题</span></div>
          <div class="stat-mini"><strong>${st.bookmarks.length}</strong><span>收藏</span></div>
          <div class="stat-mini"><strong>${st.notes.length}</strong><span>我的笔记</span></div>
        </div>
        <div class="progress"><span style="width:${p.pct}%"></span></div>
        <p class="small muted">进度、错题、收藏与笔记都保存在本机浏览器，可导出 JSON 备份。</p>
      </div>
    </div>
  </section>

  <section class="section">
    <div class="section-head"><div class="section-head__left"><div class="section-head__kicker">FREE LIBRARY</div><h2>免费资源站</h2><p>精选能打开、能学完、能用于期末复习的免费资源。每个资源都写了推荐理由和使用方法。</p></div><a class="section-head__link" href="#/resources">全部 ${RESOURCES.length} 个资源 ${icon('arrowRight', 14)}</a></div>
    <div class="grid grid--2">${featuredResources.map(resourceCard).join('')}</div>
  </section>

  <section class="section">
    <div class="card" style="display:flex;align-items:center;justify-content:space-between;gap:20px;flex-wrap:wrap;background:linear-gradient(135deg,var(--surface),var(--surface-2));">
      <div style="max-width:760px;"><div class="card__label">STUDY TIPS</div><h2 style="font-family:var(--font-serif);font-size:clamp(22px,2.6vw,30px);line-height:1.3;margin:6px 0 8px;">${esc(STUDY_TIPS[0]?.title || '复习不是把书看一遍')}</h2><p class="muted" style="font-size:14px;">${esc(STUDY_TIPS[0]?.text || '')}</p></div>
      <a class="btn btn--soft btn--lg" href="#/workspace">${icon('chart', 16)} 查看学习档案</a>
    </div>
  </section>`;
}

/* ── 知识章节 ─────────────────────────────────────────────────────────── */
function renderLearn(ctx) {
  const { segments } = ctx;
  if (segments[0] === 'note' && segments[1]) return renderNote(ctx, segments[1]);
  if (segments[0] === 'ch' && segments[1]) return renderChapter(ctx, segments[1]);
  const p = overallProgress();
  return `
  ${pageHead('KNOWLEDGE BASE', '全书知识点', `按同济大学课程顺序整理的 ${CHAPTERS.length} 章内容。先读章节，再进入笔记；每篇笔记都可标记已学、收藏，并关联练习题。`, `<a class="btn btn--soft btn--sm" href="#/formula">${icon('zap', 14)} 公式速查</a>`)}
  <div class="callout" style="margin-bottom:18px;">${icon('info', 17)}<div><strong>怎么用：</strong>第一次按章节顺序读；第二次只看“易错点”和“自测”；考前用模拟卷查漏。当前已完成 <strong>${p.done}/${p.total}</strong> 篇。</div></div>
  <div class="home-paths">${CHAPTERS.map(chapterCard).join('')}</div>`;
}
function renderChapter(ctx, chapterId) {
  const c = chapterMap.get(chapterId);
  if (!c) return emptyState('章节不存在', '请返回章节列表重新选择。', 'alert');
  const list = chapterNotes(c.id);
  const bookList = BOOK_SECTIONS.filter((s) => s.chapter === c.id);
  const p = chapterProgress(c.id);
  return `
  <div class="row row--between row--wrap" style="margin-bottom:14px;"><a class="btn btn--ghost btn--sm" href="#/learn">${icon('arrowRight', 14)} 返回章节列表</a><a class="btn btn--soft btn--sm" href="#/quiz?chapter=${esc(c.id)}">${icon('target', 14)} 做本章题</a></div>
  ${pageHead(`CHAPTER ${String(c.no).padStart(2, '0')}`, esc(c.title), esc(c.summary || c.subtitle || ''), `<span class="chip">${p.done}/${p.total} 已学</span>`)}
  <div class="progress" style="margin-bottom:22px;"><span style="width:${p.pct}%"></span></div>
  <div class="study-steps"><span>① 读知识笔记</span><i>→</i><span>② 看习题精讲</span><i>→</i><span>③ 按顺序做题</span><i>→</i><span>④ 章节测验</span></div>
  ${c.sections?.length ? `<div class="card" style="margin-bottom:18px;"><div class="card__label">SECTION MAP</div><div class="chip-row" style="margin-top:10px;">${c.sections.map((s) => `<span class="chip">${esc(s)}</span>`).join('')}</div></div>` : ''}
  <div class="section-head"><div class="section-head__left"><div class="section-head__kicker">CONCEPT NOTES</div><h2>本章知识笔记</h2></div></div>
  <div class="grid grid--2">${list.map(noteRow).join('')}</div>
  ${bookList.length ? `<section class="section"><div class="section-head"><div class="section-head__left"><div class="section-head__kicker">EXERCISE BOOK</div><h2>本章习题册</h2><p>按原书小节顺序排列；先读精讲，再做本节题目。</p></div><a class="section-head__link" href="#/book?chapter=${esc(c.id)}">查看本章习题册 ${icon('arrowRight', 14)}</a></div><div class="book-grid">${bookList.map(bookSectionCard).join('')}</div></section>` : ''}`;
}
function noteMiniLink(id, label) {
  const x = noteMap.get(id);
  if (!x) return '';
  return `<a class="side-link-item" href="#/learn/note/${esc(x.id)}">${icon(x.kind === 'exercise' ? 'target' : 'book', 14)}<span>${esc(label || x.shortTitle || x.title)}</span></a>`;
}
function questionExcerpt(q) {
  let ex = String(q.excerpt || '').replace(/\[?公式\]?/g, '').trim();
  if (/\\|\$|\{|\}/.test(ex)) return q.source || '点击查看完整题目与解析';
  return ex.length >= 4 ? ex : (q.source || '点击查看完整题目与解析');
}
function renderNote(ctx, noteId) {
  const n = noteMap.get(noteId);
  if (!n) return emptyState('笔记不存在', '请返回章节列表重新选择。', 'alert');
  const st = Store.get();
  const done = st.completed[n.id];
  const bm = st.bookmarks.includes(n.id);
  const isBook = n.kind === 'exercise';
  const siblings = isBook ? chapterBookNotes(n.chapter) : chapterNotes(n.chapter);
  const idx = siblings.findIndex((x) => x.id === n.id);
  const prev = idx > 0 ? siblings[idx - 1] : null;
  const next = idx >= 0 && idx < siblings.length - 1 ? siblings[idx + 1] : null;
  const related = isBook
    ? QUESTIONS.filter((q) => q.bookSection === n.bookSection)
    : QUESTIONS.filter((q) => q.chapter === n.chapter && q.kind !== 'review').slice(0, 4);
  const links = (n.links || []).slice(0, 8).map((id) => noteMiniLink(id)).filter(Boolean).join('');
  const fallbackLinks = !links ? siblings.filter((x) => x.id !== n.id).slice(0, 6).map((x) => noteMiniLink(x.id)).join('') : '';
  const backIds = n.backlinks || [];
  const backs = backIds.slice(0, 8).map((id) => noteMiniLink(id)).filter(Boolean).join('');
  const moreBacks = backIds.length > 8 ? `<div class="small muted" style="margin-top:6px;">还有 ${backIds.length - 8} 篇引用…</div>` : '';
  const bookCount = isBook ? related.length : QUESTIONS.filter((q) => q.chapter === n.chapter).length;
  return `
  <div class="row row--between row--wrap" style="margin-bottom:14px;">
    <a class="btn btn--ghost btn--sm" href="${isBook ? '#/book' : `#/learn/ch/${esc(n.chapter)}`}">${icon('arrowRight', 14)} ${isBook ? '返回习题册' : `返回 ${esc(chapterLabel(n.chapter))}`}</a>
    <div class="btn-row">
      <button class="btn ${done ? 'btn--soft' : 'btn--accent'} btn--sm" type="button" data-toggle-complete="${esc(n.id)}">${icon(done ? 'checkCircle' : 'check', 14)} ${done ? '已学完' : '标记已学'}</button>
      <button class="btn btn--ghost btn--sm" type="button" data-toggle-bookmark="${esc(n.id)}">${icon('bookmark', 14)} ${bm ? '已收藏' : '收藏'}</button>
    </div>
  </div>
  <div class="note-layout">
    <article class="card note-main" style="padding:clamp(18px,3vw,34px);">
      <div class="page-head__eyebrow">${esc(n.section || '')}${n.pages ? ` · 原书 ${esc(n.pages)}` : ''} · ${n.minutes || 5} MIN</div>
      <h1 style="font-family:var(--font-serif);font-size:clamp(28px,3.4vw,42px);line-height:1.25;margin:6px 0 12px;">${esc(n.title)}</h1>
      <div class="chip-row" style="margin-bottom:18px;">${(n.tags || []).map((t) => `<span class="chip chip--muted">${esc(t)}</span>`).join('')}${isBook ? `<span class="chip">${bookCount} 道题</span>` : ''}</div>
      <div class="md-body">${n.html || ''}</div>
    </article>
    <aside class="note-side">
      <div class="card note-side__card"><div class="card__label">ON THIS PAGE</div><div class="note-side__meta"><span>${isBook ? '习题精讲' : '知识笔记'}</span><span>${esc(chapterLabel(n.chapter))}</span></div><a class="btn btn--soft btn--sm" href="#/graph?note=${esc(n.id)}">${icon('link', 14)} 在知识图谱中查看</a></div>
      ${links ? `<div class="card note-side__card"><div class="card__label">LINKS · 本页链接</div><div class="side-link-list">${links}</div></div>` : (fallbackLinks ? `<div class="card note-side__card"><div class="card__label">RELATED · 同章笔记</div><div class="side-link-list">${fallbackLinks}</div></div>` : '')}
      ${backs ? `<div class="card note-side__card"><div class="card__label">BACKLINKS · 被引用</div><div class="side-link-list">${backs}</div>${moreBacks}</div>` : ''}
      ${related.length ? `<div class="card note-side__card"><div class="card__label">PRACTICE · ${isBook ? '本节题目' : '相关练习'}</div><div class="side-link-list">${related.slice(0, 6).map((q) => `<a class="side-link-item" href="#/quiz/q/${esc(q.id)}">${icon('target', 14)}<span>${esc(q.title || q.id)}</span></a>`).join('')}</div>${isBook ? `<a class="section-head__link" href="#/book/${esc(n.bookSection)}">查看本节全部 ${related.length} 题 ${icon('arrowRight', 14)}</a>` : `<a class="section-head__link" href="#/quiz?chapter=${esc(n.chapter)}">去做本章题 ${icon('arrowRight', 14)}</a>`}</div>` : ''}
    </aside>
  </div>
  <div class="row row--between row--wrap" style="margin-top:18px;">
    <div>${prev ? `<a class="btn btn--ghost btn--sm" href="#/learn/note/${esc(prev.id)}">${icon('arrowRight', 14)} ${esc(prev.shortTitle || prev.title)}</a>` : ''}</div>
    <div>${next ? `<a class="btn btn--accent btn--sm" href="#/learn/note/${esc(next.id)}">${esc(next.shortTitle || next.title)} ${icon('arrowRight', 14)}</a>` : ''}</div>
  </div>
  ${related.length ? `<section class="section"><div class="section-head"><div class="section-head__left"><div class="section-head__kicker">PRACTICE</div><h2>${isBook ? '本节题目（按原书顺序）' : '相关练习'}</h2></div><a class="section-head__link" href="${isBook ? `#/book/${esc(n.bookSection)}` : `#/quiz?chapter=${esc(n.chapter)}`}">${isBook ? '进入本节练习' : `全部 ${QUESTIONS.filter((q) => q.chapter === n.chapter).length} 题`} ${icon('arrowRight', 14)}</a></div><div class="grid grid--2">${related.map(questionRow).join('')}</div></section>` : ''}`;
}

/* ── 题库 ─────────────────────────────────────────────────────────────── */
function questionRow(q) {
  const st = Store.get();
  const wrong = Boolean(st.wrong[q.id]);
  return `<article class="res-card">
    <div class="res-card__top"><div class="res-card__badges"><span class="badge badge--soft">${esc(chapterLabel(q.chapter))}</span><span class="badge badge--soft">${esc(typeLabel(q.type))}</span><span class="badge badge--soft">难度 ${'★'.repeat(q.difficulty || 2)}</span>${wrong ? '<span class="badge badge--soft" style="color:var(--red);">错题</span>' : ''}</div></div>
    <h3><a href="#/quiz/q/${esc(q.id)}">${esc(q.title || `第 ${q.no || ''} 题`)}</a></h3>
    <p class="res-card__why">${esc(questionExcerpt(q))}</p>
    <div class="res-card__foot"><a class="res-card__link" href="#/quiz/q/${esc(q.id)}">去做题 ${icon('arrowRight', 14)}</a><span class="small muted">${esc(questionStatus(q))}</span></div>
  </article>`;
}
function quizGroupsHtml(list) {
  const groups = [];
  const map = new Map();
  list.forEach((q) => {
    const key = q.kind === 'review' ? 'review' : (q.kind === 'self' ? `self-${q.chapter}` : (q.bookSection ? `${q.chapter}|${q.bookSection}` : `${q.chapter}|all`));
    if (!map.has(key)) { map.set(key, []); groups.push({ key, qs: map.get(key) }); }
    map.get(key).push(q);
  });
  return groups.map((g) => {
    const q = g.qs[0];
    const isReview = g.key === 'review';
    const isSelf = g.key.startsWith('self-');
    const isChapterOnly = g.key.endsWith('|all');
    const title = isReview ? '综合复习 · 总复习题' : (isSelf ? `${chapterLabel(q.chapter)} · 自编习题` : (isChapterOnly ? `${chapterLabel(q.chapter)} · 章节习题` : `${chapterLabel(q.chapter)} · ${q.sectionTitle || q.bookSection || '本节习题'}`));
    const link = isReview ? '#/exams' : ((isSelf || isChapterOnly) ? `#/quiz?chapter=${q.chapter}` : `#/book/${q.bookSection}`);
    return `<section class="section quiz-group"><div class="section-head"><div class="section-head__left"><div class="section-head__kicker">${isReview ? 'REVIEW' : esc(q.bookSection || '')}</div><h2>${esc(title)}</h2></div><a class="section-head__link" href="${link}">${isReview ? '进入总复习' : '按顺序做本节'} ${icon('arrowRight', 14)}</a></div><div class="grid grid--2">${g.qs.map(questionRow).join('')}</div></section>`;
  }).join('');
}
function filteredQuestions() {  const st = Store.get();
  return QUESTIONS.filter((q) => {
    if (ui.quizChapter !== '全部' && q.chapter !== ui.quizChapter) return false;
    if (ui.quizType !== '全部' && q.type !== ui.quizType) return false;
    if (ui.quizStatus === '未做' && st.quizStats[q.id]) return false;
    if (ui.quizStatus === '错题' && !st.wrong[q.id]) return false;
    if (ui.quizStatus === '收藏' && !st.bookmarks.includes(q.id)) return false;
    if (ui.quizStatus === '已掌握' && !(st.quizStats[q.id] && st.quizStats[q.id].wrong === 0 && st.quizStats[q.id].right > 0)) return false;
    const kw = ui.quizQuery.trim().toLowerCase();
    if (kw) {
      const hay = `${q.title || ''} ${q.question || ''} ${q.excerpt || ''} ${q.tags?.join(' ') || ''} ${q.source || ''}`.toLowerCase();
      if (!kw.split(/\s+/).every((w) => hay.includes(w))) return false;
    }
    return true;
  });
}
function renderQuiz(ctx) {
  if (ctx.segments[0] === 'q' && ctx.segments[1]) return renderQuestion(ctx, ctx.segments[1]);
  if (ctx.query.chapter) ui.quizChapter = ctx.query.chapter;
  const chapters = ['全部', ...CHAPTERS.map((c) => c.id)];
  const types = ['全部', 'choice', 'fill', 'calc', 'proof', 'short'];
  const statuses = ['全部', '未做', '错题', '收藏', '已掌握'];
  const list = filteredQuestions();
  const st = Store.get();
  return `
  ${pageHead('QUESTION BANK', '题库', `共 ${QUESTIONS.length} 道题，覆盖 ${CHAPTERS.length} 章。默认按原书章节与小节顺序分组；支持章节、题型、状态筛选，做错自动进入错题本。`, `<button class="btn btn--soft btn--sm" type="button" data-random-question>${icon('refresh', 14)} 随机抽题</button>`)}
  <div class="res-toolbar">
    <div class="res-search">${icon('search', 17)}<input class="input" id="quizSearch" type="search" placeholder="搜索题目、知识点、来源…" value="${esc(ui.quizQuery)}" autocomplete="off"></div>
    <div class="res-filter-row"><span class="res-filter-label">章节</span><div class="res-chips">${chapters.map((c) => `<button type="button" class="filter-chip ${ui.quizChapter === c ? 'is-active' : ''}" data-quiz-chapter="${esc(c)}">${esc(c === '全部' ? '全部' : chapterLabel(c))}</button>`).join('')}</div></div>
    <div class="res-filter-row"><span class="res-filter-label">题型</span><div class="res-chips">${types.map((t) => `<button type="button" class="filter-chip ${ui.quizType === t ? 'is-active' : ''}" data-quiz-type="${esc(t)}">${esc(t === '全部' ? '全部' : typeLabel(t))}</button>`).join('')}</div></div>
    <div class="res-filter-row"><span class="res-filter-label">状态</span><div class="res-chips">${statuses.map((s) => `<button type="button" class="filter-chip ${ui.quizStatus === s ? 'is-active' : ''}" data-quiz-status="${esc(s)}">${esc(s)}</button>`).join('')}</div></div>
    <div class="res-meta-row"><span class="res-count"><strong>${list.length}</strong> / ${QUESTIONS.length} 道题 · 错题 <strong>${Object.keys(st.wrong).length}</strong></span><div class="btn-row"><button class="btn btn--ghost btn--sm" type="button" data-quiz-reset>${icon('refresh', 13)} 重置筛选</button></div></div>
  </div>
  ${list.length ? quizGroupsHtml(list) : emptyState('没有匹配的题目', '试试减少筛选条件或清空搜索词。', 'search')}`;
}
function renderQuestion(ctx, qid) {
  const q = questionMap.get(qid);
  if (!q) return emptyState('题目不存在', '请返回题库重新选择。', 'alert');
  const st = Store.get();
  const wrong = Boolean(st.wrong[q.id]);
  const bm = st.bookmarks.includes(q.id);
  const list = filteredQuestions().length ? filteredQuestions() : QUESTIONS;
  const idx = list.findIndex((x) => x.id === q.id);
  const prev = idx > 0 ? list[idx - 1] : null;
  const next = idx >= 0 && idx < list.length - 1 ? list[idx + 1] : null;
  const relatedNotes = CONCEPT_NOTES.filter((n) => n.chapter === q.chapter).slice(0, 4);
  return `
  <div class="row row--between row--wrap" style="margin-bottom:14px;"><a class="btn btn--ghost btn--sm" href="#/quiz">${icon('arrowRight', 14)} 返回题库</a><div class="chip-row"><span class="chip">${esc(chapterLabel(q.chapter))}</span><span class="chip">${esc(typeLabel(q.type))}</span><span class="chip">难度 ${'★'.repeat(q.difficulty || 2)}</span></div></div>
  <article class="card" style="padding:clamp(18px,3vw,32px);">
    <div class="card__label">QUESTION · ${esc(q.id)}</div>
    <h1 style="font-family:var(--font-serif);font-size:clamp(24px,3vw,34px);line-height:1.3;margin:8px 0 14px;">${esc(q.title || '题目')}</h1>
    <div class="md-body q-body">${q.question || ''}</div>
    ${q.options?.length ? `<div class="q-options">${q.options.map((o, i) => `<div class="q-option"><span>${String.fromCharCode(65 + i)}.</span><span>${o}</span></div>`).join('')}</div>` : ''}
    <div class="btn-row" style="margin-top:18px;"><button class="btn btn--accent" type="button" data-show-answer>${icon('eye', 16)} 显示答案与解析</button><button class="btn btn--ghost" type="button" data-quiz-right="${esc(q.id)}">${icon('checkCircle', 16)} 我会了</button><button class="btn btn--ghost" type="button" data-quiz-wrong="${esc(q.id)}">${icon('alert', 16)} 还要练</button><button class="btn btn--ghost" type="button" data-toggle-bookmark="${esc(q.id)}">${icon('bookmark', 16)} ${bm ? '已收藏' : '收藏'}</button></div>
    <div class="answer-panel" id="answerPanel" hidden>
      <div class="callout callout--green" style="margin-top:18px;">${icon('checkCircle', 17)}<div><strong>答案</strong><div class="md-body">${q.answer || ''}</div></div></div>
      ${q.explanation ? `<div class="callout" style="margin-top:12px;">${icon('lightbulb', 17)}<div><strong>解析</strong><div class="md-body">${q.explanation}</div></div></div>` : ''}
    </div>
    ${q.source ? `<p class="small muted" style="margin-top:16px;">来源：${esc(q.source)}</p>` : ''}
    ${relatedNotes.length ? `<div class="card" style="margin-top:16px;"><div class="card__label">RELATED NOTES · 相关知识点</div><div class="side-link-list">${relatedNotes.map((n) => noteMiniLink(n.id)).join('')}</div></div>` : ''}
  </article>
  <div class="row row--between row--wrap" style="margin-top:18px;"><div>${prev ? `<a class="btn btn--ghost btn--sm" href="#/quiz/q/${esc(prev.id)}">${icon('arrowRight', 14)} 上一题</a>` : ''}</div><div>${next ? `<a class="btn btn--accent btn--sm" href="#/quiz/q/${esc(next.id)}">下一题 ${icon('arrowRight', 14)}</a>` : ''}</div></div>
  ${wrong ? `<div class="callout callout--warn" style="margin-top:16px;">${icon('alert', 16)}<div>这道题在你的错题本里。做完后点“我会了”会自动移出。</div></div>` : ''}`;
}

/* ── 模拟卷 ───────────────────────────────────────────────────────────── */
function renderExams() {
  const st = Store.get();
  return `
  ${pageHead('EXAM MODE', '总复习与模拟卷', `共 ${EXAMS.length} 套。支持限时模拟、交卷后逐题看答案解析与自评；每套卷的作答记录保存在本机。`, `<a class="btn btn--soft btn--sm" href="#/quiz">${icon('target', 14)} 去题库刷题</a>`)}
  <div class="callout" style="margin-bottom:18px;">${icon('info', 17)}<div><strong>使用建议：</strong>先按考试时间限时完成，中途不要看答案；交卷后再逐题核对。主观题按步骤自评，错题回到对应章节补概念。</div></div>
  <div class="grid grid--2">${EXAMS.map((e) => {
    const attempts = st.examAttempts.filter((a) => a.examId === e.id);
    return `<article class="res-card">
      <div class="res-card__top"><div class="res-card__badges"><span class="badge badge--soft">${esc(e.kind || '模拟卷')}</span><span class="badge badge--soft">${e.questions.length} 题</span><span class="badge badge--soft">${e.duration || 60} 分钟</span></div></div>
      <h3><a href="#/exams/${esc(e.id)}">${esc(e.title)}</a></h3>
      <p class="res-card__why">${esc(e.subtitle || '')}</p>
      <div class="res-card__how"><strong>覆盖</strong>${esc(e.coverage || '综合复习')}</div>
      <div class="res-card__foot"><a class="res-card__link" href="#/exams/${esc(e.id)}">进入试卷 ${icon('arrowRight', 14)}</a><span class="small muted">已做 ${attempts.length} 次</span></div>
    </article>`;
  }).join('')}</div>`;
}
function startExamTimer() {
  stopExamTimer();
  if (!ui.exam || ui.exam.submitted || !ui.exam.started) return;
  ui.exam.timer = setInterval(() => {
    if (!ui.exam || ui.exam.submitted) { stopExamTimer(); return; }
    ui.exam.remaining -= 1;
    const el = document.getElementById('examTimer');
    if (el) el.textContent = fmtTime(ui.exam.remaining);
    if (ui.exam.remaining <= 0) { ui.exam.remaining = 0; submitExam(); }
  }, 1000);
}
function stopExamTimer() { if (ui.exam?.timer) { clearInterval(ui.exam.timer); ui.exam.timer = null; } }
function fmtTime(sec) { const s = Math.max(0, Math.floor(sec)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; }
function renderExam(ctx, examId) {
  const e = examMap.get(examId);
  if (!e) return emptyState('试卷不存在', '请返回模拟卷列表。', 'alert');
  if (!ui.exam || ui.exam.id !== e.id) {
    ui.exam = { id: e.id, started: false, submitted: false, remaining: (e.duration || 60) * 60, timer: null, graded: {} };
  }
  const ex = ui.exam;
  return `
  <div class="row row--between row--wrap" style="margin-bottom:14px;"><a class="btn btn--ghost btn--sm" href="#/exams">${icon('arrowRight', 14)} 返回模拟卷</a><div class="chip-row"><span class="chip">${e.questions.length} 题</span><span class="chip">${e.duration || 60} 分钟</span>${ex.started ? `<span class="chip chip--accent" id="examTimer">${fmtTime(ex.remaining)}</span>` : ''}</div></div>
  ${pageHead(`EXAM · ${esc(e.kind || '模拟卷')}`, esc(e.title), esc(e.subtitle || ''))}
  ${!ex.started ? `<div class="card"><div class="card__label">BEFORE YOU START</div><h2 class="card__title">准备好了再开始</h2><p class="muted">${esc(e.instructions || '建议按考试时间限时完成，中途不看答案；交卷后逐题核对解析并自评。')}</p><div class="btn-row" style="margin-top:16px;"><button class="btn btn--accent btn--lg" type="button" data-exam-start>${icon('play', 17)} 开始限时模拟</button><a class="btn btn--ghost btn--lg" href="#/learn">先去复习知识点</a></div></div>` : ''}
  ${ex.started ? `<div class="exam-paper">
    ${e.questions.map((q, i) => `<article class="card exam-q" style="margin-bottom:16px;">
      <div class="row row--between"><div class="card__label">第 ${i + 1} 题 · ${esc(typeLabel(q.type))}</div><div class="small muted">${esc(q.source || '')}</div></div>
      <div class="md-body" style="margin-top:8px;">${q.question || ''}</div>
      ${q.options?.length ? `<div class="q-options">${q.options.map((o, j) => `<div class="q-option"><span>${String.fromCharCode(65 + j)}.</span><span>${o}</span></div>`).join('')}</div>` : ''}
      ${ex.submitted ? `<div class="answer-panel"><div class="callout callout--green" style="margin-top:14px;">${icon('checkCircle', 17)}<div><strong>答案</strong><div class="md-body">${q.answer || ''}</div></div></div>${q.explanation ? `<div class="callout" style="margin-top:10px;">${icon('lightbulb', 17)}<div><strong>解析</strong><div class="md-body">${q.explanation}</div></div></div>` : ''}<div class="btn-row" style="margin-top:10px;"><button class="btn btn--ghost btn--sm" type="button" data-exam-grade="${esc(q.id)}" data-ok="1">${icon('check', 14)} 这题会了</button><button class="btn btn--ghost btn--sm" type="button" data-exam-grade="${esc(q.id)}" data-ok="0">${icon('alert', 14)} 加入错题本</button></div></div>` : ''}
    </article>`).join('')}
    <div class="btn-row" style="margin-top:18px;">${!ex.submitted ? `<button class="btn btn--accent btn--lg" type="button" data-exam-submit>${icon('flag', 17)} 交卷并查看答案</button>` : `<a class="btn btn--soft btn--lg" href="#/exams">返回模拟卷列表</a><a class="btn btn--ghost btn--lg" href="#/workspace">查看学习档案</a>`}</div>
  </div>` : ''}`;
}
function submitExam() {
  if (!ui.exam || ui.exam.submitted) return;
  ui.exam.submitted = true;
  stopExamTimer();
  const e = examMap.get(ui.exam.id);
  Store.addExamAttempt({ examId: e.id, title: e.title, duration: e.duration, used: (e.duration || 60) * 60 - ui.exam.remaining });
  toast('已交卷，下面可以逐题核对答案与解析', 'success');
  renderRoute();
}

/* ── 公式速查 ─────────────────────────────────────────────────────────── */
function renderFormula() {
  const kw = ui.formulaQuery.trim().toLowerCase();
  const groups = FORMULAS.map((g) => ({ ...g, items: g.items.filter((it) => !kw || `${g.group} ${it.name} ${it.formula} ${it.note}`.toLowerCase().includes(kw)) })).filter((g) => g.items.length);
  return `
  ${pageHead('FORMULA SHEET', '公式与定理速查', `把全书公式压缩成可搜索的卡片。做题时开着这一页，别翻书；看三次比背十遍管用。`)}
  <div class="res-toolbar"><div class="res-search">${icon('search', 17)}<input class="input" id="formulaSearch" type="search" placeholder="搜索公式、定理名、关键词…" value="${esc(ui.formulaQuery)}" autocomplete="off"></div><div class="res-meta-row"><span class="res-count"><strong>${groups.reduce((a, g) => a + g.items.length, 0)}</strong> 条公式</span></div></div>
  ${groups.length ? groups.map((g) => `<section class="section"><div class="section-head"><div class="section-head__left"><div class="section-head__kicker">${esc(g.group)}</div><h2>${esc(g.group)}</h2></div></div><div class="grid grid--2">${g.items.map((it) => `<article class="card formula-card"><div class="card__label">${esc(it.name)}</div><div class="formula-display">$$${it.formula}$$</div><p class="small muted">${esc(it.note || '')}</p><button class="btn btn--ghost btn--sm" type="button" data-copy-formula="${esc(it.formula)}">${icon('copy', 13)} 复制 LaTeX</button></article>`).join('')}</div></section>`).join('') : emptyState('没有匹配的公式', '换个关键词试试。', 'search')}`;
}

/* ── 免费资源 ─────────────────────────────────────────────────────────── */
function resourceCard(r) {
  const st = Store.get();
  const bm = st.bookmarks.includes(r.id);
  return `<article class="res-card">
    <div class="res-card__top"><div class="res-card__badges"><span class="badge badge--soft">${esc(r.type || '资源')}</span><span class="badge badge--soft">${esc(r.source || '')}</span>${r.free ? '<span class="badge badge--soft" style="color:var(--green);">免费</span>' : ''}</div><button class="res-card__bookmark ${bm ? 'is-on' : ''}" type="button" data-toggle-bookmark="${esc(r.id)}" aria-label="${bm ? '取消收藏' : '收藏'}">${icon('bookmark', 16)}</button></div>
    <h3><a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.title)}</a></h3>
    <p class="res-card__why">${esc(r.why || '')}</p>
    <div class="res-card__how"><strong>怎么用 · HOW TO USE</strong>${esc(r.how || '')}</div>
    <div class="res-card__foot"><a class="res-card__link" href="${esc(r.url)}" target="_blank" rel="noopener">打开资源 ${icon('arrowUpRight', 14)}</a><span class="small muted">${esc(r.source || '')}</span></div>
  </article>`;
}
function renderResources() {
  const types = ['全部', ...new Set(RESOURCES.map((r) => r.type || '资源'))];
  const kw = ui.resQuery.trim().toLowerCase();
  const list = RESOURCES.filter((r) => {
    if (ui.resType !== '全部' && (r.type || '资源') !== ui.resType) return false;
    if (kw) { const hay = `${r.title} ${r.source} ${r.type} ${r.why} ${r.how} ${(r.tags || []).join(' ')}`.toLowerCase(); if (!kw.split(/\s+/).every((w) => hay.includes(w))) return false; }
    return true;
  });
  return `
  ${pageHead('FREE LIBRARY', '免费资源站', `精选 ${RESOURCES.length} 个免费资源：教材、公开课、习题解析、公式表与工具。每条都写了“为什么推荐”和“怎么用”，不做无脑堆砌。`)}
  <div class="res-toolbar">
    <div class="res-search">${icon('search', 17)}<input class="input" id="resSearch" type="search" placeholder="搜索标题、来源、用途…" value="${esc(ui.resQuery)}" autocomplete="off"></div>
    <div class="res-filter-row"><span class="res-filter-label">类型</span><div class="res-chips">${types.map((t) => `<button type="button" class="filter-chip ${ui.resType === t ? 'is-active' : ''}" data-res-type="${esc(t)}">${esc(t)}</button>`).join('')}</div></div>
    <div class="res-meta-row"><span class="res-count"><strong>${list.length}</strong> / ${RESOURCES.length} 个资源 · 已收藏 <strong>${Store.get().bookmarks.length}</strong></span></div>
  </div>
  <div class="grid grid--2" id="resGrid">${list.length ? list.map(resourceCard).join('') : emptyState('没有匹配的资源', '试试减少筛选条件或清空搜索词。', 'search')}</div>`;
}

/* ── 学习档案 ─────────────────────────────────────────────────────────── */
function renderWorkspace() {
  const st = Store.get();
  const p = overallProgress();
  const streak = streakDays();
  const wrongIds = Object.keys(st.wrong);
  const bookmarkItems = [...NOTES, ...QUESTIONS, ...RESOURCES].filter((x) => st.bookmarks.includes(x.id));
  const attempts = st.examAttempts.slice(0, 8);
  return `
  ${pageHead('MY STUDIO', '我的复习档案', '进度、错题、收藏、笔记与模拟记录都保存在本机浏览器。可随时导出 JSON 备份，或导入到另一台设备。', `<button class="btn btn--ghost btn--sm" type="button" data-export>${icon('download', 14)} 导出档案</button><label class="btn btn--ghost btn--sm" style="cursor:pointer;">${icon('upload', 14)} 导入档案<input type="file" id="importFile" accept="application/json,.json" hidden></label>`)}
  <div class="grid grid--4">
    <div class="card"><div class="card__label">NOTES</div><div class="fact__value">${p.done}/${p.total}</div><div class="small muted">已学笔记</div><div class="progress" style="margin-top:10px;"><span style="width:${p.pct}%"></span></div></div>
    <div class="card"><div class="card__label">WRONG BOOK</div><div class="fact__value">${wrongIds.length}</div><div class="small muted">错题</div></div>
    <div class="card"><div class="card__label">STREAK</div><div class="fact__value">${streak} 天</div><div class="small muted">连续学习</div></div>
    <div class="card"><div class="card__label">EXAMS</div><div class="fact__value">${st.examAttempts.length}</div><div class="small muted">模拟记录</div></div>
  </div>

  <section class="section"><div class="section-head"><div class="section-head__left"><div class="section-head__kicker">PROGRESS</div><h2>章节进度</h2></div></div>
    <div class="card">${CHAPTERS.map((c) => { const cp = chapterProgress(c.id); return `<div style="margin-bottom:14px;"><div class="row row--between"><strong>${esc(c.title)}</strong><span class="small muted">${cp.done}/${cp.total}</span></div><div class="progress" style="margin-top:6px;"><span style="width:${cp.pct}%"></span></div></div>`; }).join('')}</div>
  </section>

  <section class="section"><div class="section-head"><div class="section-head__left"><div class="section-head__kicker">WRONG BOOK</div><h2>错题本</h2></div><span class="small muted">${wrongIds.length} 题</span></div>
    ${wrongIds.length ? `<div class="grid grid--2">${wrongIds.map((id) => { const q = questionMap.get(id); if (!q) return ''; return `<article class="res-card"><div class="res-card__top"><div class="res-card__badges"><span class="badge badge--soft">${esc(chapterLabel(q.chapter))}</span><span class="badge badge--soft">${esc(typeLabel(q.type))}</span></div><button class="btn btn--ghost btn--sm" type="button" data-remove-wrong="${esc(id)}">移出</button></div><h3><a href="#/quiz/q/${esc(id)}">${esc(q.title || '题目')}</a></h3><p class="res-card__why">${esc(q.excerpt || '')}</p><div class="res-card__foot"><a class="res-card__link" href="#/quiz/q/${esc(id)}">重新做 ${icon('arrowRight', 14)}</a></div></article>`; }).join('')}</div>` : emptyState('错题本还是空的', '做题时点“还要练”就会自动收进来。', 'checkCircle')}
  </section>

  <section class="section"><div class="section-head"><div class="section-head__left"><div class="section-head__kicker">BOOKMARKS</div><h2>我的收藏</h2></div><span class="small muted">${bookmarkItems.length} 项</span></div>
    ${bookmarkItems.length ? `<div class="grid grid--2">${bookmarkItems.map((x) => { const isNote = noteMap.has(x.id); const isQ = questionMap.has(x.id); const href = isNote ? `#/learn/note/${x.id}` : isQ ? `#/quiz/q/${x.id}` : x.url; return `<article class="res-card"><div class="res-card__top"><div class="res-card__badges"><span class="badge badge--soft">${isNote ? '笔记' : isQ ? '题目' : '资源'}</span></div></div><h3><a href="${esc(href)}" ${isNote || isQ ? '' : 'target="_blank" rel="noopener"'}>${esc(x.title)}</a></h3><p class="res-card__why">${esc(x.excerpt || x.why || '')}</p></article>`; }).join('')}</div>` : emptyState('还没有收藏', '在笔记、题目或资源卡片上点书签图标即可收藏。', 'bookmark')}
  </section>

  <section class="section"><div class="section-head"><div class="section-head__left"><div class="section-head__kicker">MY NOTES</div><h2>我的笔记</h2></div></div>
    <div class="grid grid--2">
      <div class="card"><div class="card__label">NEW NOTE</div><div class="stack" style="margin-top:12px;"><input class="input" id="noteTitle" placeholder="标题，例如：范德蒙德总是记错符号"><textarea class="textarea" id="noteBody" placeholder="写下你的理解、错因、口诀或待问的问题…"></textarea><input class="input" id="noteTags" placeholder="标签（逗号分隔，可选）"><button class="btn btn--accent" type="button" data-add-note>${icon('plus', 15)} 保存笔记</button></div></div>
      <div class="card"><div class="card__label">SAVED · ${st.notes.length}</div><div class="stack" style="margin-top:12px;">${st.notes.length ? st.notes.map((n) => `<div class="card card--tint" style="padding:14px;"><div class="row row--between"><strong>${esc(n.title)}</strong><button class="btn btn--ghost btn--sm" type="button" data-delete-note="${esc(n.id)}">${icon('trash', 13)}</button></div><p class="small muted" style="white-space:pre-wrap;margin-top:6px;">${esc(n.body)}</p><div class="small muted">${esc(fmtDate(n.createdAt, true))}${n.tags ? ` · ${esc(n.tags)}` : ''}</div></div>`).join('') : '<p class="small muted">还没有笔记。把错因写下来，比再做十道题更值钱。</p>'}</div></div>
    </div>
  </section>

  <section class="section"><div class="section-head"><div class="section-head__left"><div class="section-head__kicker">EXAM LOG</div><h2>模拟记录</h2></div></div>
    ${attempts.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>时间</th><th>试卷</th><th>用时</th></tr></thead><tbody>${attempts.map((a) => `<tr><td>${esc(fmtDate(a.at, true))}</td><td>${esc(a.title || a.examId)}</td><td>${Math.floor((a.used || 0) / 60)} 分 ${(a.used || 0) % 60} 秒</td></tr>`).join('')}</tbody></table></div>` : emptyState('还没有模拟记录', '去“总复习与模拟卷”做一套限时训练。', 'file')}
  </section>

  <section class="section"><div class="callout callout--warn">${icon('alert', 17)}<div><strong>数据说明：</strong>本站不注册账号、不上传学习数据。清除浏览器数据会丢失本机进度，建议定期导出 JSON 备份。<button class="btn btn--danger btn--sm" type="button" data-reset-progress style="margin-left:10px;">${icon('trash', 13)} 清空学习进度</button></div></div></section>`;
}

/* ── 习题册（按原书章节顺序） ─────────────────────────────────────────── */
function bookQuestionRow(q, i) {
  const st = Store.get();
  const wrong = Boolean(st.wrong[q.id]);
  return `<article class="res-card book-q-card">
    <div class="res-card__top"><div class="res-card__badges"><span class="badge badge--soft">第 ${i + 1} 题</span><span class="badge badge--soft">${esc(typeLabel(q.type))}</span>${wrong ? '<span class="badge badge--soft" style="color:var(--red);">错题</span>' : ''}</div></div>
    <h3><a href="#/quiz/q/${esc(q.id)}">${esc(q.title || q.id)}</a></h3>
    <p class="res-card__why">${esc(questionExcerpt(q))}</p>
    <div class="res-card__foot"><a class="res-card__link" href="#/quiz/q/${esc(q.id)}">查看题目与解析 ${icon('arrowRight', 14)}</a><span class="small muted">${esc(questionStatus(q))}</span></div>
  </article>`;
}
function renderBook(ctx) {
  if (ctx.segments[0]) return renderBookSection(ctx, ctx.segments[0]);
  const filter = ctx.query.chapter || '全部';
  const sections = filter === '全部' ? BOOK_SECTIONS : BOOK_SECTIONS.filter((s) => s.chapter === filter);
  const chapters = CHAPTERS.filter((c) => BOOK_SECTIONS.some((s) => s.chapter === c.id));
  return `
  ${pageHead('EXERCISE BOOK', '习题册 · 按章节顺序', '按原书小节顺序整理：每一节先读精讲，再按题号依次练习。题目保留原书顺序，答案与解析在每题内。', `<a class="btn btn--soft btn--sm" href="#/quiz">${icon('target', 14)} 进入题库</a>`)}
  <div class="res-toolbar"><div class="res-filter-row"><span class="res-filter-label">章节</span><div class="res-chips"><button type="button" class="filter-chip ${filter === '全部' ? 'is-active' : ''}" data-book-chapter="全部">全部</button>${chapters.map((c) => `<button type="button" class="filter-chip ${filter === c.id ? 'is-active' : ''}" data-book-chapter="${esc(c.id)}">${esc(c.title)}</button>`).join('')}</div></div></div>
  ${chapters.filter((c) => sections.some((s) => s.chapter === c.id)).map((c) => `<section class="section"><div class="section-head"><div class="section-head__left"><div class="section-head__kicker">CHAPTER ${String(c.no).padStart(2, '0')}</div><h2>${esc(c.title)}</h2></div><a class="section-head__link" href="#/learn/ch/${esc(c.id)}">回到本章知识笔记 ${icon('arrowRight', 14)}</a></div><div class="book-grid">${sections.filter((s) => s.chapter === c.id).map(bookSectionCard).join('')}</div></section>`).join('')}`;
}
function renderBookSection(ctx, id) {
  const s = BOOK_SECTIONS.find((x) => x.id === id);
  if (!s) return emptyState('这一节不存在', '请返回习题册重新选择。', 'alert');
  const qs = (s.questionIds || []).map((qid) => questionMap.get(qid)).filter(Boolean);
  const note = noteMap.get(s.noteId);
  return `
  <div class="row row--between row--wrap" style="margin-bottom:14px;"><a class="btn btn--ghost btn--sm" href="#/book">${icon('arrowRight', 14)} 返回习题册</a><div class="btn-row">${note ? `<a class="btn btn--soft btn--sm" href="#/learn/note/${esc(note.id)}">${icon('book', 14)} 先读本节精讲</a>` : ''}<a class="btn btn--accent btn--sm" href="#/quiz/q/${esc(qs[0]?.id || '')}">${icon('play', 14)} 从第 1 题开始</a></div></div>
  ${pageHead(`EXERCISE ${esc(s.id)}`, esc(s.title), `原书 ${esc(s.pages || '')} · 共 ${qs.length} 题 · 按原书题号顺序排列。建议先自己做，再点开答案与解析。`)}
  <div class="callout" style="margin-bottom:18px;">${icon('info', 17)}<div><strong>本节顺序：</strong>概念精讲 → 知识点巩固练习 → 练习题 → 思考题。做完一题点“查看题目与解析”，错题会自动进入错题本。</div></div>
  <div class="grid grid--2">${qs.map(bookQuestionRow).join('')}</div>`;
}

/* ── 知识图谱 ─────────────────────────────────────────────────────────── */
function renderGraph(ctx) {
  const notes = CONCEPT_NOTES.filter((n) => CHAPTERS.some((c) => c.id === n.chapter));
  const chapters = CHAPTERS.filter((c) => notes.some((n) => n.chapter === c.id));
  const total = notes.length || 1;
  const outerR = 300, innerR = 132, cx = 500, cy = 350;
  const pos = new Map();
  let cursor = -Math.PI / 2;
  chapters.forEach((c) => {
    const list = notes.filter((n) => n.chapter === c.id);
    const span = (list.length / total) * Math.PI * 2;
    list.forEach((n, j) => {
      const a = cursor + ((j + 0.5) / list.length) * span;
      pos.set(n.id, { x: cx + outerR * Math.cos(a), y: cy + outerR * Math.sin(a) });
    });
    const mid = cursor + span / 2;
    pos.set('hub-' + c.id, { x: cx + innerR * Math.cos(mid), y: cy + innerR * Math.sin(mid) });
    cursor += span;
  });
  const colors = ['#b84a32', '#3d6b8c', '#8a6a2f', '#3f7a5a', '#6b5b95', '#9b4f6b', '#2f7f7f', '#7a5a3a', '#555f6d'];
  const colorOf = (id) => colors[Math.max(0, chapters.findIndex((c) => c.id === id)) % colors.length];
  const edges = [];
  const seen = new Set();
  notes.forEach((n) => {
    const hub = 'hub-' + n.chapter;
    if (pos.has(hub)) edges.push({ a: n.id, b: hub, kind: 'hub' });
    (n.links || []).forEach((id) => {
      if (!pos.has(id) || id === n.id) return;
      const key = [n.id, id].sort().join('|');
      if (seen.has(key)) return;
      seen.add(key);
      edges.push({ a: n.id, b: id, kind: 'link' });
    });
  });
  const edgeSvg = edges.map((e) => {
    const a = pos.get(e.a), b = pos.get(e.b);
    if (!a || !b) return '';
    return `<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" class="graph-edge ${e.kind === 'link' ? 'graph-edge--link' : 'graph-edge--hub'}"/>`;
  }).join('');
  const nodeSvg = notes.map((n) => {
    const p = pos.get(n.id); if (!p) return '';
    return `<a href="#/learn/note/${esc(n.id)}" class="graph-node"><circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="6.5" fill="${colorOf(n.chapter)}"/><title>${esc(n.title)}</title></a>`;
  }).join('');
  const hubSvg = chapters.map((c) => {
    const p = pos.get('hub-' + c.id); if (!p) return '';
    return `<g class="graph-hub"><circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="20" fill="${colorOf(c.id)}"/><text x="${p.x.toFixed(1)}" y="${(p.y + 4).toFixed(1)}" text-anchor="middle">${esc(String(c.no))}</text><title>${esc(c.title)}</title></g>`;
  }).join('');
  return `
  ${pageHead('KNOWLEDGE GRAPH', '知识图谱', '每一篇笔记是一个节点，章节中心是章节点；连线表示笔记之间的引用与前置关系。点击节点可直接进入笔记。', `<a class="btn btn--soft btn--sm" href="#/learn">${icon('book', 14)} 回到知识笔记</a>`)}
  <div class="card graph-card"><div class="graph-legend">${chapters.map((c, i) => `<span><i style="background:${colors[i % colors.length]}"></i>${esc(c.title)}</span>`).join('')}</div><svg class="graph-svg" viewBox="0 0 1000 700" role="img" aria-label="知识图谱">${edgeSvg}${hubSvg}${nodeSvg}</svg><p class="small muted" style="text-align:center;">共 ${notes.length} 个知识节点 · ${edges.filter((e) => e.kind === 'link').length} 条笔记引用 · 鼠标悬停节点可看标题</p></div>`;
}

/* ── 页面注册 ─────────────────────────────────────────────────────────── */
const PAGES = {
  home: { title: '总览', render: renderHome },
  learn: { title: '知识章节', render: renderLearn },
  book: { title: '习题册', render: renderBook },
  graph: { title: '知识图谱', render: renderGraph },
  quiz: { title: '题库', render: renderQuiz },
  exams: { title: '总复习与模拟卷', render: renderExams },
  formula: { title: '公式速查', render: renderFormula },
  resources: { title: '免费资源', render: renderResources },
  workspace: { title: '我的复习档案', render: renderWorkspace },
};

function renderRoute() {
  stopExamTimer();
  const route = parseHash();
  currentRoute = route;
  const pageId = PAGES[route.pageId] ? route.pageId : 'home';
  const page = PAGES[pageId];
  let html = '';
  try {
    if (pageId === 'exams' && route.segments[0]) html = renderExam(route, route.segments[0]);
    else html = page.render(route);
  } catch (err) {
    console.error(err);
    html = `<div class="page-head"><div class="page-head__eyebrow">ERROR</div><h1>页面加载出错了</h1><p>${esc(err.message || '未知错误')}</p></div><button class="btn btn--accent" onclick="location.hash='#/'">返回总览</button>`;
  }
  appEl.innerHTML = `<div class="page-enter">${html}</div>`;
  renderMath(appEl);
  setActiveNav(pageId);
  document.getElementById('crumbCurrent').textContent = page.title;
  document.title = `${page.title} · ${SITE.name}`;
  closeSidebar();
  window.scrollTo({ top: 0, behavior: 'auto' });
  if (pageId === 'exams' && route.segments[0] && ui.exam?.started && !ui.exam.submitted) startExamTimer();
  if (pageId === 'home') document.querySelectorAll('[data-cd-days]').forEach(() => {});
}

/* ── 导航/主题/搜索 ───────────────────────────────────────────────────── */
function buildNav() {
  const nav = document.getElementById('sidebarNav');
  nav.innerHTML = NAV_ALL.map((group) => `<div class="nav__group"><div class="nav__label">${esc(group.label)}</div>${group.items.map((item) => `<a class="nav__item" href="#/${esc(item.path)}" data-nav="${esc(item.id)}">${icon(item.icon, 18)}<span class="nav__item-text"><span class="nav__item-title">${esc(item.label)}</span><span class="nav__item-desc">${esc(item.desc || '')}</span></span></a>`).join('')}</div>`).join('');
}
function setActiveNav(pageId) {
  document.querySelectorAll('[data-nav]').forEach((el) => {
    const on = el.dataset.nav === pageId;
    el.classList.toggle('is-active', on);
    if (on) el.setAttribute('aria-current', 'page'); else el.removeAttribute('aria-current');
  });
}
function closeSidebar() { sidebar.classList.remove('is-open'); backdrop.classList.remove('is-open'); menuBtn.setAttribute('aria-expanded', 'false'); document.body.style.overflow = ''; }
function openSidebar() { sidebar.classList.add('is-open'); backdrop.classList.add('is-open'); menuBtn.setAttribute('aria-expanded', 'true'); document.body.style.overflow = 'hidden'; }

function currentTheme() {
  const st = Store.get();
  return { mode: st.theme === 'dark' ? 'dark' : 'light', palette: PALETTE_MAP[st.palette] ? st.palette : DEFAULT_PALETTE };
}
function buildThemePanel() {
  if (!themePanel) return;
  themePanel.innerHTML = `<div class="theme-panel__head"><div><strong>主题与配色</strong><span>明暗模式 + 四套配色，选择会保存在本机</span></div><button class="theme-panel__close" type="button" data-theme-close aria-label="关闭主题面板">${icon('x', 14)}</button></div>
    <div class="theme-panel__modes" role="group" aria-label="明暗模式"><button class="theme-mode" type="button" data-theme-mode="light" aria-pressed="false">${icon('sun', 15)} 日间</button><button class="theme-mode" type="button" data-theme-mode="dark" aria-pressed="false">${icon('moon', 15)} 夜间</button></div>
    <div class="theme-panel__label">配色方案 · PALETTE</div>
    <div class="theme-panel__grid" id="themePaletteGrid">${PALETTES.map((p) => `<button class="palette-opt" type="button" data-palette-option="${p.id}" aria-pressed="false" title="${esc(p.desc)}"><span class="palette-opt__swatch" aria-hidden="true">${p.swatch.map((c) => `<i style="background:${c}"></i>`).join('')}</span><span><span class="palette-opt__name">${esc(p.name)}</span><span class="palette-opt__en">${esc(p.en)}</span></span><span class="palette-opt__check" aria-hidden="true">${icon('check', 12)}</span></button>`).join('')}</div>
    <p class="theme-panel__hint">${icon('checkCircle', 13)} 已自动保存到 localStorage，刷新后保持</p>`;
}
function syncThemePanel() {
  if (!themePanel) return;
  const { mode, palette } = currentTheme();
  themePanel.querySelectorAll('[data-theme-mode]').forEach((b) => { const on = b.dataset.themeMode === mode; b.classList.toggle('is-active', on); b.setAttribute('aria-pressed', String(on)); });
  themePanel.querySelectorAll('[data-palette-option]').forEach((b) => { const on = b.dataset.paletteOption === palette; b.classList.toggle('is-active', on); b.setAttribute('aria-pressed', String(on)); });
}
function openThemePanel() { if (!themePanel) return; syncThemePanel(); themePanel.classList.add('is-open'); themePanel.setAttribute('aria-hidden', 'false'); paletteBtnTop?.setAttribute('aria-expanded', 'true'); paletteBtnSide?.setAttribute('aria-expanded', 'true'); }
function closeThemePanel() { if (!themePanel) return; themePanel.classList.remove('is-open'); themePanel.setAttribute('aria-hidden', 'true'); paletteBtnTop?.setAttribute('aria-expanded', 'false'); paletteBtnSide?.setAttribute('aria-expanded', 'false'); }
function toggleThemePanel() { if (themePanel?.classList.contains('is-open')) closeThemePanel(); else openThemePanel(); }
function applyTheme() {
  const { mode, palette } = currentTheme();
  lastThemeKey = `${mode}|${palette}`;
  const root = document.documentElement;
  root.dataset.theme = mode; root.dataset.palette = palette;
  const ic = icon(mode === 'dark' ? 'sun' : 'moon', 16);
  const sideBtn = document.getElementById('themeBtnSide'); const topBtn = document.getElementById('themeBtnTop');
  if (sideBtn) { sideBtn.innerHTML = ic; sideBtn.title = mode === 'dark' ? '切换到日间模式' : '切换到夜间模式'; }
  if (topBtn) topBtn.innerHTML = ic;
  if (paletteBtnSide) paletteBtnSide.innerHTML = icon('palette', 16);
  const pal = PALETTE_MAP[palette];
  if (paletteBtnLabel) paletteBtnLabel.textContent = pal.name;
  paletteBtnTop?.setAttribute('aria-label', `配色主题：${pal.name}（${mode === 'dark' ? '夜间' : '日间'}），点击切换`);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', pal.meta[mode]);
  syncThemePanel();
}
function toggleTheme() { Store.setTheme(Store.get().theme === 'dark' ? 'light' : 'dark'); applyTheme(); }

function buildSearchIndex() {
  const items = [];
  NAV_ALL.flatMap((g) => g.items).forEach((it) => items.push({ group: '页面', title: it.label, sub: it.desc || '', type: '页面', href: `#/${it.path}`, icon: it.icon, keys: `${it.label} ${it.desc || ''}` }));
  CHAPTERS.forEach((c) => items.push({ group: '章节', title: c.title, sub: c.summary || c.subtitle || '', type: '章节', href: `#/learn/ch/${c.id}`, icon: 'layers', keys: `${c.title} ${c.summary || ''} ${c.subtitle || ''}` }));
  NOTES.forEach((n) => items.push({ group: n.kind === 'exercise' ? '习题精讲' : '笔记', title: n.title, sub: n.excerpt || '', type: n.kind === 'exercise' ? '习题' : '笔记', href: `#/learn/note/${n.id}`, icon: n.kind === 'exercise' ? 'target' : 'book', keys: `${n.title} ${n.excerpt || ''} ${(n.tags || []).join(' ')}` }));
  BOOK_SECTIONS.forEach((s) => items.push({ group: '习题册', title: s.title, sub: `${chapterLabel(s.chapter)} · ${s.count} 题`, type: '小节', href: `#/book/${s.id}`, icon: 'target', keys: `${s.title} ${s.pages || ''} ${s.id}` }));
  QUESTIONS.forEach((q) => items.push({ group: '题目', title: q.title || `题目 ${q.id}`, sub: `${chapterLabel(q.chapter)} · ${typeLabel(q.type)}`, type: '题目', href: `#/quiz/q/${q.id}`, icon: 'target', keys: `${q.title || ''} ${q.excerpt || ''} ${q.question || ''} ${q.source || ''}` }));
  EXAMS.forEach((e) => items.push({ group: '模拟卷', title: e.title, sub: e.subtitle || '', type: '试卷', href: `#/exams/${e.id}`, icon: 'file', keys: `${e.title} ${e.subtitle || ''} ${e.coverage || ''}` }));
  FORMULAS.forEach((g) => g.items.forEach((it) => items.push({ group: '公式', title: it.name, sub: g.group, type: '公式', href: `#/formula?q=${encodeURIComponent(it.name)}`, icon: 'zap', keys: `${it.name} ${it.formula} ${it.note || ''} ${g.group}` })));
  RESOURCES.forEach((r) => items.push({ group: '资源', title: r.title, sub: `${r.source || ''} · ${r.why || ''}`, type: '资源', href: r.url, icon: 'library', external: true, keys: `${r.title} ${r.source || ''} ${r.why || ''} ${r.how || ''}` }));
  return items;
}
function openSearch() { searchModal.classList.add('is-open'); searchInput.value = ''; renderSearch(''); setTimeout(() => searchInput.focus(), 30); }
function closeSearch() { searchModal.classList.remove('is-open'); }
function renderSearch(q) {
  const term = q.trim().toLowerCase();
  const idx = buildSearchIndex();
  let hits;
  if (!term) hits = idx.slice(0, 16);
  else {
    const words = term.split(/\s+/).filter(Boolean);
    hits = idx.map((i) => { const hay = `${i.title} ${i.sub} ${i.keys}`.toLowerCase(); let score = 0; words.forEach((w) => { if (hay.includes(w)) score += 1; if (i.title.toLowerCase().includes(w)) score += 3; }); return { i, score }; }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, 20).map((x) => x.i);
  }
  searchHits = hits; searchIndex = 0;
  if (!hits.length) { searchResults.innerHTML = `<div class="search-empty">没有找到“${esc(q)}”。试试章节名、公式名或题型关键词。</div>`; return; }
  let html = ''; let lastGroup = '';
  hits.forEach((h, i) => { if (h.group !== lastGroup) { html += `<div class="search-group__label">${esc(h.group)}</div>`; lastGroup = h.group; } html += `<a class="search-hit ${i === 0 ? 'is-selected' : ''}" href="${esc(h.href)}" ${h.external ? 'target="_blank" rel="noopener"' : 'data-search-internal'} data-idx="${i}"><span class="search-hit__icon">${icon(h.icon, 16)}</span><span class="search-hit__text"><strong>${esc(h.title)}</strong><span>${esc(h.sub)}</span></span><span class="search-hit__type">${esc(h.type)}${h.external ? ' ↗' : ''}</span></a>`; });
  searchResults.innerHTML = html;
}
function moveSearch(delta) { if (!searchHits.length) return; searchIndex = (searchIndex + delta + searchHits.length) % searchHits.length; searchResults.querySelectorAll('.search-hit').forEach((el, i) => el.classList.toggle('is-selected', i === searchIndex)); searchResults.querySelector('.search-hit.is-selected')?.scrollIntoView({ block: 'nearest' }); }

/* ── 事件绑定 ─────────────────────────────────────────────────────────── */
menuBtn.addEventListener('click', () => sidebar.classList.contains('is-open') ? closeSidebar() : openSidebar());
backdrop.addEventListener('click', closeSidebar);
document.getElementById('searchBtn').addEventListener('click', openSearch);
document.getElementById('themeBtnSide').addEventListener('click', toggleTheme);
document.getElementById('themeBtnTop').addEventListener('click', toggleTheme);
paletteBtnTop?.addEventListener('click', (e) => { e.stopPropagation(); toggleThemePanel(); });
paletteBtnSide?.addEventListener('click', (e) => { e.stopPropagation(); toggleThemePanel(); });
themePanel?.addEventListener('click', (e) => {
  if (e.target.closest('[data-theme-close]')) { closeThemePanel(); return; }
  const modeBtn = e.target.closest('[data-theme-mode]');
  if (modeBtn) { Store.setTheme(modeBtn.dataset.themeMode); applyTheme(); return; }
  const palBtn = e.target.closest('[data-palette-option]');
  if (palBtn) { const id = palBtn.dataset.paletteOption; if (!PALETTE_MAP[id]) return; Store.setPalette(id); applyTheme(); toast(`已切换配色：${PALETTE_MAP[id].name}`, 'success'); }
});
document.addEventListener('click', (e) => { if (!themePanel?.classList.contains('is-open')) return; if (themePanel.contains(e.target) || e.target.closest('#paletteBtnTop') || e.target.closest('#paletteBtnSide')) return; closeThemePanel(); });
searchModal.addEventListener('click', (e) => { if (e.target.closest('[data-search-close]')) closeSearch(); const internal = e.target.closest('[data-search-internal]'); if (internal) closeSearch(); });
searchInput.addEventListener('input', () => renderSearch(searchInput.value));
searchInput.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown') { e.preventDefault(); moveSearch(1); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); moveSearch(-1); }
  else if (e.key === 'Enter') { e.preventDefault(); const hit = searchHits[searchIndex]; if (!hit) return; if (hit.external) window.open(hit.href, '_blank', 'noopener'); else navigate(hit.href.replace(/^#\/?/, '')); closeSearch(); }
  else if (e.key === 'Escape') closeSearch();
});
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openSearch(); }
  else if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) { e.preventDefault(); openSearch(); }
  else if (e.key === 'Escape') { closeSearch(); closeSidebar(); closeThemePanel(); }
});

/* 页面内交互：事件委托 */
appEl.addEventListener('click', (e) => {
  const complete = e.target.closest('[data-toggle-complete]');
  if (complete) { Store.toggleComplete(complete.dataset.toggleComplete); renderRoute(); return; }
  const bm = e.target.closest('[data-toggle-bookmark]');
  if (bm) { Store.toggleBookmark(bm.dataset.toggleBookmark); toast(Store.get().bookmarks.includes(bm.dataset.toggleBookmark) ? '已收藏' : '已取消收藏', 'success'); renderRoute(); return; }
  const showAns = e.target.closest('[data-show-answer]');
  if (showAns) { const panel = document.getElementById('answerPanel'); if (panel) { panel.hidden = !panel.hidden; showAns.innerHTML = panel.hidden ? `${icon('eye', 16)} 显示答案与解析` : `${icon('eye', 16)} 收起答案`; renderMath(panel); } return; }
  const right = e.target.closest('[data-quiz-right]');
  if (right) { Store.recordQuiz(right.dataset.quizRight, true); Store.removeWrong(right.dataset.quizRight); toast('已记录：这题掌握了', 'success'); renderRoute(); return; }
  const wrong = e.target.closest('[data-quiz-wrong]');
  if (wrong) { Store.recordQuiz(wrong.dataset.quizWrong, false); toast('已加入错题本', 'default'); renderRoute(); return; }
  const random = e.target.closest('[data-random-question]');
  if (random) { const q = QUESTIONS[Math.floor(Math.random() * QUESTIONS.length)]; if (q) navigate(`quiz/q/${q.id}`); return; }
  const qc = e.target.closest('[data-quiz-chapter]');
  if (qc) { ui.quizChapter = qc.dataset.quizChapter; if (location.hash.includes('?')) history.replaceState(null, '', '#/quiz'); renderRoute(); return; }
  const bc = e.target.closest('[data-book-chapter]');
  if (bc) { navigate(bc.dataset.bookChapter === '全部' ? 'book' : `book?chapter=${bc.dataset.bookChapter}`); return; }
  const qt = e.target.closest('[data-quiz-type]');
  if (qt) { ui.quizType = qt.dataset.quizType; if (location.hash.includes('?')) history.replaceState(null, '', '#/quiz'); renderRoute(); return; }
  const qs = e.target.closest('[data-quiz-status]');
  if (qs) { ui.quizStatus = qs.dataset.quizStatus; if (location.hash.includes('?')) history.replaceState(null, '', '#/quiz'); renderRoute(); return; }
  if (e.target.closest('[data-quiz-reset]')) { ui.quizChapter = '全部'; ui.quizType = '全部'; ui.quizStatus = '全部'; ui.quizQuery = ''; if (location.hash.includes('?')) history.replaceState(null, '', '#/quiz'); renderRoute(); return; }
  const rt = e.target.closest('[data-res-type]');
  if (rt) { ui.resType = rt.dataset.resType; renderRoute(); return; }
  const cf = e.target.closest('[data-copy-formula]');
  if (cf) { copyText(cf.dataset.copyFormula, '已复制公式 LaTeX'); return; }
  if (e.target.closest('[data-exam-start]')) { if (ui.exam) { ui.exam.started = true; ui.exam.submitted = false; ui.exam.remaining = (examMap.get(ui.exam.id)?.duration || 60) * 60; startExamTimer(); renderRoute(); } return; }
  if (e.target.closest('[data-exam-submit]')) { submitExam(); return; }
  const eg = e.target.closest('[data-exam-grade]');
  if (eg) { if (eg.dataset.ok === '1') { Store.removeWrong(eg.dataset.examGrade); toast('已标记会了', 'success'); } else { Store.addWrong(eg.dataset.examGrade); toast('已加入错题本', 'default'); } return; }
  const rw = e.target.closest('[data-remove-wrong]');
  if (rw) { Store.removeWrong(rw.dataset.removeWrong); toast('已移出错题本', 'success'); renderRoute(); return; }
  if (e.target.closest('[data-add-note]')) { const title = document.getElementById('noteTitle')?.value || ''; const body = document.getElementById('noteBody')?.value || ''; const tags = document.getElementById('noteTags')?.value || ''; if (!body.trim()) { toast('先写点内容再保存', 'error'); return; } Store.addNote({ title, body, tags }); toast('笔记已保存', 'success'); renderRoute(); return; }
  const dn = e.target.closest('[data-delete-note]');
  if (dn) { Store.deleteNote(dn.dataset.deleteNote); toast('已删除', 'default'); renderRoute(); return; }
  if (e.target.closest('[data-export]')) { downloadText(`${SITE.id}-study-backup-${new Date().toISOString().slice(0, 10)}.json`, Store.exportJSON(), 'application/json'); return; }
  if (e.target.closest('[data-reset-progress]')) { if (confirm('确定清空本机学习进度吗？此操作不可撤销。')) { Store.resetProgress(); toast('已清空学习进度', 'success'); renderRoute(); } return; }
});
appEl.addEventListener('input', (e) => {
  const id = e.target.id;
  if (!['quizSearch', 'formulaSearch', 'resSearch'].includes(id)) return;
  const val = e.target.value;
  const y = window.scrollY;
  if (id === 'quizSearch') ui.quizQuery = val;
  if (id === 'formulaSearch') ui.formulaQuery = val;
  if (id === 'resSearch') ui.resQuery = val;
  renderRoute();
  window.scrollTo(0, y);
  const el = document.getElementById(id);
  if (el) { el.focus(); try { el.setSelectionRange(val.length, val.length); } catch (err) { /* noop */ } }
});
appEl.addEventListener('change', (e) => {
  if (e.target.id === 'importFile' && e.target.files?.[0]) {
    const file = e.target.files[0];
    const reader = new FileReader();
    reader.onload = () => { try { Store.importJSON(String(reader.result)); toast('已导入学习档案', 'success'); renderRoute(); } catch (err) { toast(`导入失败：${err.message}`, 'error'); } };
    reader.readAsText(file);
  }
});
window.addEventListener('hashchange', () => { closeSearch(); renderRoute(); });

/* 初始 */
buildNav();
const sideRepo = document.getElementById('sideRepo'); const footerRepo = document.getElementById('footerRepo');
if (sideRepo) sideRepo.href = SITE.repoUrl || '#'; if (footerRepo) footerRepo.href = SITE.repoUrl || '#';
const hubLink = document.getElementById('hubLink'); if (hubLink) hubLink.href = SITE.hubUrl || '#';
buildThemePanel(); applyTheme();
Store.subscribe(() => { const { mode, palette } = currentTheme(); if (`${mode}|${palette}` !== lastThemeKey) applyTheme(); });
renderRoute();
window.STUDY = { navigate };
