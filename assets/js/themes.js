// 配色主题定义：与 assets/css/style.css 中的 [data-palette="..."] 令牌一一对应。
export const PALETTES = [
  { id: 'paper', name: '暖纸', en: 'WARM PAPER', desc: '纸张底色 · 朱砂强调 · 墨蓝正文', swatch: ['#F2EEE4', '#B84A32', '#14213D'], meta: { light: '#101A2E', dark: '#080F1A' } },
  { id: 'forest', name: '森林', en: 'FOREST', desc: '松针墨绿 · 琥珀强调 · 苔纸底色', swatch: ['#EDF1E6', '#2A6649', '#16281F'], meta: { light: '#0E1E17', dark: '#060F0C' } },
  { id: 'navy', name: '海军蓝', en: 'NAVY', desc: '冷调海蓝 · 钴蓝强调 · 浅雾底色', swatch: ['#EDF1F7', '#2257A8', '#0F1F3D'], meta: { light: '#0A1830', dark: '#050C18' } },
  { id: 'midnight', name: '极夜', en: 'MIDNIGHT', desc: '极光紫 · 暮色粉强调 · 靛青底色', swatch: ['#EFEEF7', '#5343BC', '#17162E'], meta: { light: '#0C0B1C', dark: '#040409' } },
];
export const PALETTE_MAP = Object.fromEntries(PALETTES.map((p) => [p.id, p]));
export const DEFAULT_PALETTE = 'paper';
