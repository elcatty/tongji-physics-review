// 本地持久化：学习数据只保存在当前浏览器 localStorage。
import { SITE } from './data.js';

const KEY = `${SITE.id}_state_v1`;
const DEFAULT_STATE = {
  version: 1,
  theme: 'light',
  palette: 'paper',
  completed: {},
  bookmarks: [],
  wrong: {},
  notes: [],
  activity: {},
  quizStats: {},
  examAttempts: [],
  lastVisit: null,
  createdAt: null,
};

let state = load();
const listeners = new Set();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT_STATE, createdAt: new Date().toISOString() };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_STATE,
      ...parsed,
      completed: parsed.completed || {},
      bookmarks: Array.isArray(parsed.bookmarks) ? parsed.bookmarks : [],
      wrong: parsed.wrong || {},
      notes: Array.isArray(parsed.notes) ? parsed.notes : [],
      activity: parsed.activity || {},
      quizStats: parsed.quizStats || {},
      examAttempts: Array.isArray(parsed.examAttempts) ? parsed.examAttempts : [],
    };
  } catch (e) {
    return { ...DEFAULT_STATE, createdAt: new Date().toISOString() };
  }
}

function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* 存储不可用时仍允许本次会话使用 */ }
}
function emit() { persist(); listeners.forEach((fn) => { try { fn(state); } catch (e) { /* noop */ } }); }
export function dateKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
function touch(n = 1) {
  const k = dateKey();
  state.activity[k] = (state.activity[k] || 0) + n;
  state.lastVisit = new Date().toISOString();
}

export const Store = {
  get() { return state; },
  subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  update(mutator, { silent = false } = {}) { mutator(state); if (silent) persist(); else emit(); return state; },
  toggleComplete(id) {
    if (state.completed[id]) delete state.completed[id];
    else { state.completed[id] = new Date().toISOString(); touch(2); }
    emit();
  },
  isComplete(id) { return Boolean(state.completed[id]); },
  toggleBookmark(id) {
    const i = state.bookmarks.indexOf(id);
    if (i >= 0) state.bookmarks.splice(i, 1);
    else { state.bookmarks.push(id); touch(1); }
    emit();
  },
  isBookmarked(id) { return state.bookmarks.includes(id); },
  addWrong(id) { state.wrong[id] = { at: new Date().toISOString() }; touch(1); emit(); },
  removeWrong(id) { delete state.wrong[id]; emit(); },
  recordQuiz(id, ok) {
    const s = state.quizStats[id] || { right: 0, wrong: 0, last: null };
    if (ok) s.right += 1; else s.wrong += 1;
    s.last = new Date().toISOString();
    state.quizStats[id] = s;
    if (!ok) state.wrong[id] = { at: new Date().toISOString() };
    touch(1);
    emit();
  },
  addNote({ title, body, tags = '' }) {
    const now = new Date().toISOString();
    const note = { id: 'n_' + Math.random().toString(36).slice(2, 9), title: title.trim() || '未命名笔记', body: body.trim(), tags: tags.trim(), createdAt: now, updatedAt: now };
    state.notes.unshift(note); touch(1); emit(); return note;
  },
  deleteNote(id) { state.notes = state.notes.filter((x) => x.id !== id); emit(); },
  addExamAttempt(entry) {
    state.examAttempts.unshift({ id: 'e_' + Math.random().toString(36).slice(2, 9), at: new Date().toISOString(), ...entry });
    touch(2); emit();
  },
  setTheme(theme) { state.theme = theme === 'dark' ? 'dark' : 'light'; emit(); },
  setPalette(palette) { state.palette = String(palette || 'paper'); emit(); },
  resetProgress() {
    state = { ...DEFAULT_STATE, createdAt: new Date().toISOString(), theme: state.theme, palette: state.palette };
    emit();
  },
  exportJSON() { return JSON.stringify({ ...state, exportedAt: new Date().toISOString(), app: SITE.name }, null, 2); },
  importJSON(text) {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object') throw new Error('文件内容不是有效的 JSON 对象');
    state = {
      ...DEFAULT_STATE,
      ...parsed,
      completed: parsed.completed || {},
      bookmarks: Array.isArray(parsed.bookmarks) ? parsed.bookmarks : [],
      wrong: parsed.wrong || {},
      notes: Array.isArray(parsed.notes) ? parsed.notes : [],
      activity: parsed.activity || {},
      quizStats: parsed.quizStats || {},
      examAttempts: Array.isArray(parsed.examAttempts) ? parsed.examAttempts : [],
    };
    emit();
  },
};

export function streakDays() {
  let streak = 0;
  const d = new Date();
  if (!state.activity[dateKey(d)]) d.setDate(d.getDate() - 1);
  while (state.activity[dateKey(d)]) { streak += 1; d.setDate(d.getDate() - 1); }
  return streak;
}
