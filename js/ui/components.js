import { h } from '../core/dom.js';
import { t } from '../core/i18n.js';
import { ValidationError } from '../books/model.js';

let refresher = async () => {};
export const onDataChange = fn => { refresher = fn; };
export const refresh = () => refresher();

export function toast(message, action) {
  const box = document.getElementById('toasts');
  const el = h('div', { class: 'toast' }, h('span', {}, message), action && h('button', { class: 'btn small', onclick: action.run }, action.label));
  box.append(el);
  if (!action) setTimeout(() => el.remove(), 4000);
}

export const errorText = e => e instanceof ValidationError ? t('e_' + e.code, e.vars) :
  e?.code === 'conflict' ? t('e_conflict') : e?.name === 'QuotaExceededError' ? t('e_quota') : t('e_save', { m: e?.message ?? e });

function dialog(...content) {
  const opener = document.activeElement;
  const el = h('dialog', {}, content);
  el.addEventListener('close', () => { el.remove(); opener?.isConnected && opener.focus(); });
  document.body.append(el);
  el.showModal();
  return el;
}

export function confirmDialog(message, danger = false) {
  return new Promise(resolve => {
    let ok = false;
    const el = dialog(h('p', {}, message), h('div', { class: 'actions' },
      h('button', { class: 'btn ghost', onclick: () => el.close() }, t('cancel')),
      h('button', { class: 'btn' + (danger ? ' danger' : ''), 'data-confirm': true, onclick: () => { ok = true; el.close(); } }, danger ? t('del') : t('confirm'))));
    el.addEventListener('close', () => resolve(ok));
  });
}

function control(f) {
  const base = { id: 'f_' + f.name, name: f.name };
  if (f.type === 'textarea') return h('textarea', { ...base, rows: f.rows ?? 4, dir: 'auto', value: f.value }, f.value ?? '');
  if (f.type === 'select') return h('select', base, f.options.map(([v, label]) => h('option', { value: v, selected: String(v) === String(f.value ?? '') }, label)));
  if (f.type === 'checkbox') return h('input', { ...base, type: 'checkbox', checked: !!f.value });
  if (f.type === 'file') return h('input', { ...base, type: 'file', accept: f.accept });
  const numeric = f.type === 'number';
  // Text inputs with a numeric keypad also accept Arabic-Indic digits.
  return h('input', { ...base, type: numeric ? 'text' : f.type ?? 'text', inputmode: numeric ? 'numeric' : null, value: f.value ?? '', dir: f.type === 'date' ? null : 'auto', max: f.max, autocomplete: 'off' });
}

/** Builds a modal form. `onSubmit` may throw ValidationError; the message appears beside that field. */
export function formDialog({ title, fields, onSubmit, extra }) {
  const error = h('p', { class: 'form-error', role: 'alert' });
  const rows = fields.map(f => f.type === 'checks'
    ? h('fieldset', {}, h('legend', {}, f.label), f.options.map(([v, label]) => h('label', { class: 'check' }, h('input', { type: 'checkbox', name: f.name, value: v, checked: f.value.includes(v) }), label)))
    : h('label', { class: 'field' + (f.type === 'checkbox' ? ' check' : '') + (f.wide ? ' wide' : '') }, h('span', {}, f.label), control(f)));
  const form = h('form', {
    novalidate: true,
    onsubmit: async e => {
      e.preventDefault();
      const button = form.querySelector('[type=submit]');
      if (button.disabled) return;
      button.disabled = true;
      error.textContent = '';
      form.querySelectorAll('[aria-invalid]').forEach(x => x.removeAttribute('aria-invalid'));
      const values = {};
      for (const f of fields) {
        const el = form.elements.namedItem(f.name);
        values[f.name] = f.type === 'checks' ? [...form.querySelectorAll(`[name="${f.name}"]:checked`)].map(x => x.value)
          : f.type === 'checkbox' ? el.checked : f.type === 'file' ? el.files[0] : el.value;
      }
      try {
        if (await onSubmit(values) !== false) { el.close(); toast(t('saved')); await refresh(); }
      } catch (err) {
        console.warn(err.message);
        error.textContent = errorText(err);
        const bad = err.field && form.elements.namedItem(err.field);
        if (bad?.focus) { bad.setAttribute('aria-invalid', 'true'); bad.focus(); }
      } finally { button.disabled = false; }
    },
  }, h('h2', {}, title), extra, h('div', { class: 'fields' }, rows), error,
    h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn ghost', onclick: () => el.close() }, t('cancel')), h('button', { type: 'submit', class: 'btn' }, t('save'))));
  const el = dialog(form);
  return el;
}

export const bar = (percent, label) => h('div', { class: 'bar', role: 'progressbar', 'aria-valuenow': percent, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-label': label }, h('i', { style: { width: percent + '%' } }));
export const empty = (message, action) => h('div', { class: 'empty' }, h('p', {}, message), action);
export const button = (label, onclick, cls = '') => h('button', { type: 'button', class: ('btn ' + cls).trim(), onclick }, label);
export const select = (label, value, options, onchange) => h('select', { 'aria-label': label, onchange: e => onchange(e.target.value) }, options.map(([v, l]) => h('option', { value: v, selected: v === value }, l)));

export function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = h('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
