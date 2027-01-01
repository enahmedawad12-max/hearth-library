const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" focusable="false">${d}</svg>`;
export const ICONS = {
  home: svg('<path d="M3 11 12 4l9 7M5.5 9.5V20h13V9.5M10 20v-5h4v5"/>'),
  library: svg('<path d="M4 4h4v16H4zM8 6h4v14H8zM13.5 5.5l3.8-1 3.7 14.8-3.8 1zM3 20h19"/>'),
  reading: svg('<path d="M12 6C9 4 5 4 3 5v14c2-1 6-1 9 1 3-2 7-2 9-1V5c-2-1-6-1-9 1zm0 0v14"/>'),
  journal: svg('<path d="M20 4C11 4 7 10 6 18l-2 3M6 18c7 0 12-5 14-14M9 14h6"/>'),
  shelves: svg('<path d="M3 11h18M3 20h18M6 11V5h3v6M11 11V3h3v8M8 20v-6h3v6M14 20l2-6 3 1-2 5"/>'),
  goals: svg('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>'),
  stats: svg('<path d="M4 20V11M10 20V5M16 20v-7M21 20H3"/>'),
  settings: svg('<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>'),
  more: svg('<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>'),
};
