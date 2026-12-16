/* Container load calculator: how many identical boxes fit into a 20', 40' and 40' high cube
   dry container. Works on any page with [data-ccalc]; the language comes from <html lang>.

   Inside sizes and payload: DSV, "Dry container" and "High cube dry container" pages
   (representative values; real containers vary by manufacturer and age).
   Method: boxes stand in straight rows in one orientation, the best of the allowed ones;
   no pallets, no gaps, no mixed layers. The space result is then capped by the payload.
*/
const CONTAINERS = [
  { id: 'c20', len: 590, wid: 235, hei: 239, m3: 33.2, payload: 25_000 },
  { id: 'c40', len: 1203, wid: 235, hei: 239, m3: 67.7, payload: 27_600 },
  { id: 'c40hc', len: 1203, wid: 235, hei: 270, m3: 76.4, payload: 28_560 },
];
const CM3_PER_M3 = 1_000_000;
const PERCENT = 100;
const FIELDS = ['len', 'wid', 'hei', 'kg', 'qty'];
const OPTIONAL = new Set(['qty']);
const LIMITS = { len: 1200, wid: 1200, hei: 1200, kg: 30_000, qty: 1_000_000 };
const SUMMARY_MARK = '—';

const TEXT = {
  ru: {
    bad: 'Введите число больше нуля',
    big: max => `Не больше ${max}`,
    none: 'Коробка не помещается в этот контейнер',
    byWeight: 'Ограничение по весу: больше не поднять',
    bySpace: 'Ограничение по месту',
    fill: p => `Заполнено ${p}% объёма`,
    need: n => `Для вашей партии нужно контейнеров: ${n}`,
    pcs: 'шт',
    names: { c20: "20-футовый (20' DC)", c40: "40-футовый (40' DC)", c40hc: "40-футовый High Cube (40' HC)" },
    summaryHead: 'Расчёт загрузки контейнера с калькулятора FBL',
    sumBox: b => `Коробка ${b.len}×${b.wid}×${b.hei} см, ${b.kg} кг${b.qty ? `, партия ${b.qty} шт` : ''}${b.tip ? ', можно класть на бок' : ''}`,
    sumLine: (name, fit, need) => `${name}: ${fit} шт${need ? `, контейнеров: ${need}` : ''}`,
  },
  en: {
    bad: 'Enter a number above zero',
    big: max => `${max} at most`,
    none: 'The box does not fit this container',
    byWeight: 'Limited by weight: no more can be loaded',
    bySpace: 'Limited by space',
    fill: p => `${p}% of the volume used`,
    need: n => `Containers needed for your lot: ${n}`,
    pcs: 'pcs',
    names: { c20: "20' dry (20' DC)", c40: "40' dry (40' DC)", c40hc: "40' high cube (40' HC)" },
    summaryHead: 'Container load estimate from the FBL calculator',
    sumBox: b => `Box ${b.len}×${b.wid}×${b.hei} cm, ${b.kg} kg${b.qty ? `, lot of ${b.qty} pcs` : ''}${b.tip ? ', may lie on its side' : ''}`,
    sumLine: (name, fit, need) => `${name}: ${fit} pcs${need ? `, containers: ${need}` : ''}`,
  },
};

/** @param {string} raw @returns {number} NaN when the text is not a plain positive decimal */
function parseNum(raw) {
  const s = raw.trim().replace(/\s/g, '').replace(',', '.');
  return /^\d*\.?\d+$/.test(s) ? Number(s) : NaN;
}

/** Box orientations as [along length, across width, up]: upright only, or all six. */
function orientations(b, tip) {
  const upright = [[b.len, b.wid, b.hei], [b.wid, b.len, b.hei]];
  if (!tip) return upright;
  return [...upright, [b.len, b.hei, b.wid], [b.hei, b.len, b.wid], [b.wid, b.hei, b.len], [b.hei, b.wid, b.len]];
}

/**
 * Boxes per container. Pure: plain objects in, new objects out.
 * @param {{len:number,wid:number,hei:number,kg:number,qty:number|null}} box
 * @param {boolean} tip may the box lie on its side
 * @returns {{id:string,fit:number,limit:'weight'|'space',fill:number,need:number}[]}
 */
export function computeLoad(box, tip) {
  const boxM3 = (box.len * box.wid * box.hei) / CM3_PER_M3;
  return CONTAINERS.map(c => {
    const bySpace = Math.max(...orientations(box, tip).map(([a, b, h]) =>
      Math.floor(c.len / a) * Math.floor(c.wid / b) * Math.floor(c.hei / h)));
    const byWeight = Math.floor(c.payload / box.kg);
    const fit = Math.min(bySpace, byWeight);
    return {
      id: c.id, fit, limit: byWeight < bySpace ? 'weight' : 'space',
      fill: (fit * boxM3) / c.m3,
      need: box.qty && fit > 0 ? Math.ceil(box.qty / fit) : 0,
    };
  });
}

export function initContainerCalc() {
  const root = document.querySelector('[data-ccalc]');
  if (!root) return;
  const lang = document.documentElement.lang === 'en' ? 'en' : 'ru';
  const t = TEXT[lang];
  const inputs = FIELDS.map(k => root.querySelector(`[data-k="${k}"]`));
  const tipBox = root.querySelector('[data-ccalc-tip]');
  const out = root.querySelector('[data-ccalc-out]');
  const emptyNote = root.querySelector('[data-ccalc-empty]');
  const toRequest = root.querySelector('[data-ccalc-request]');
  if (inputs.some(i => !i) || !tipBox || !out || !emptyNote || !toRequest) {
    console.error('[fbl] container calculator: markup is incomplete');
    return;
  }
  const fmt = (n, digits) => new Intl.NumberFormat(lang === 'en' ? 'en-US' : 'ru-RU',
    { maximumFractionDigits: digits }).format(n);
  let lastSummary = '';

  const check = input => {
    const k = input.dataset.k;
    if (!input.value.trim()) return { value: null, error: '', blank: true };
    const n = parseNum(input.value);
    if (!(n > 0) || (k === 'qty' && !Number.isInteger(n))) return { value: null, error: t.bad };
    if (n > LIMITS[k]) return { value: null, error: t.big(fmt(LIMITS[k], 0)) };
    return { value: n, error: '' };
  };

  const readBox = () => {
    const verdicts = inputs.map(check);
    inputs.forEach((input, i) => {
      const err = input.parentElement.querySelector('.calc__err');
      err.textContent = verdicts[i].error;
      err.hidden = !verdicts[i].error;
      input.toggleAttribute('aria-invalid', Boolean(verdicts[i].error));
    });
    const missing = verdicts.some((v, i) => v.value === null && !(OPTIONAL.has(FIELDS[i]) && v.blank));
    return missing ? null : Object.fromEntries(FIELDS.map((k, i) => [k, verdicts[i].value]));
  };

  const renderOne = r => {
    const item = out.querySelector(`[data-c="${r.id}"]`);
    item.querySelector('[data-v="fit"]').textContent = `${fmt(r.fit, 0)} ${t.pcs}`;
    const notes = r.fit === 0 ? [t.none]
      : [r.limit === 'weight' ? t.byWeight : t.bySpace, t.fill(fmt(r.fill * PERCENT, 0)),
        ...(r.need ? [t.need(fmt(r.need, 0))] : [])];
    item.querySelector('[data-v="notes"]').textContent = notes.join('. ') + '.';
  };

  const update = () => {
    const box = readBox();
    const ready = box !== null;
    out.hidden = !ready;
    emptyNote.hidden = ready;
    toRequest.hidden = !ready;
    if (!ready) { lastSummary = ''; return; }
    const tip = tipBox.checked;
    const res = computeLoad(box, tip);
    res.forEach(renderOne);
    lastSummary = [`${SUMMARY_MARK} ${t.summaryHead}`, t.sumBox({ ...box, tip }),
      ...res.map(r => t.sumLine(t.names[r.id], fmt(r.fit, 0), r.need ? fmt(r.need, 0) : ''))].join('\n');
  };

  root.addEventListener('input', update);
  root.addEventListener('change', update);

  // Hands the estimate to the request form; the visitor's own text is kept.
  toRequest.addEventListener('click', () => {
    const details = document.querySelector('#request textarea[name="details"]');
    if (!details || !lastSummary) return;
    const own = details.value.startsWith(SUMMARY_MARK) ? '' : details.value.split(`\n\n${SUMMARY_MARK} `)[0].trimEnd();
    details.value = (own ? `${own}\n\n` : '') + lastSummary;
    details.dispatchEvent(new Event('input', { bubbles: true }));
  });

  update();
}
