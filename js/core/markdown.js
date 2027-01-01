import { h } from './dom.js';
// A deliberately small subset (headings, lists, quotes, bold, italic, code). No HTML and no links.
const inline = text => text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/).map(p =>
  /^\*\*.+\*\*$/.test(p) ? h('strong', {}, p.slice(2, -2)) : /^\*.+\*$/.test(p) ? h('em', {}, p.slice(1, -1)) : /^`.+`$/.test(p) ? h('code', {}, p.slice(1, -1)) : p);

export function markdown(source) {
  const root = h('div', { class: 'md', dir: 'auto' });
  let block = null;
  for (const line of source.split(/\r?\n/)) {
    let m;
    if ((m = line.match(/^(?:([-*])|\d+\.)\s+(.*)/))) {
      const tag = m[1] ? 'UL' : 'OL';
      if (block?.tagName !== tag) root.append(block = h(tag.toLowerCase()));
      block.append(h('li', {}, inline(m[2])));
    } else if ((m = line.match(/^>\s?(.*)/))) {
      if (block?.tagName !== 'BLOCKQUOTE') root.append(block = h('blockquote'));
      block.append(h('p', {}, inline(m[1])));
    } else if ((m = line.match(/^(#{1,3})\s+(.*)/))) { root.append(h('h4', {}, inline(m[2]))); block = null; }
    else if (!line.trim()) block = null;
    else {
      if (block?.tagName !== 'P') root.append(block = h('p', {}, inline(line)));
      else block.append(h('br'), ...inline(line));
    }
  }
  return root;
}
