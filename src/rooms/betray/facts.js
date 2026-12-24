/*
 * What any page can read without asking. gather() reads it, tell() turns it into lines for the file. Nothing is stored or sent.
 * Every line says whether it is a fact (the browser said so) or a guess (the page concluded it).
 */
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1), list = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1));

/** For the film, and for tests: an invented visitor, so that no real machine is ever shown. */
export const EXAMPLE = {
  hour: 23, minute: 41, day: 3, zone: 'Europe/Lisbon', languages: ['en-GB', 'pt-PT'], browser: 'Chrome', version: '141', system: 'Windows 11', phone: false,
  screen: [1920, 1080], window: [1440, 900], zoom: 1, ratio: 1, gpu: 'NVIDIA GeForce GTX 1660', cores: 12, memory: 8, battery: { level: 0.62, charging: false }, dark: true, fine: true, touch: 0, from: 'home', pages: 14, seen: 7,
};

/** "ANGLE (NVIDIA, NVIDIA GeForce RTX 4060 Laptop GPU (0x000028E0) Direct3D11 vs_5_0 ps_5_0, D3D11)" -> "NVIDIA GeForce RTX 4060 Laptop GPU" */
export function gpuName(raw) {
  let s = String(raw || ''); const a = /^ANGLE \((.*)\)$/.exec(s); if (a) { const p = a[1].split(/,\s*(?![^(]*\))/); s = p[1] || p[0]; }
  s = s.replace(/\(0x[0-9a-f]+\)/gi, '').replace(/\b(Direct3D\S*|OpenGL\b.*|Metal Renderer:|vs_\S+|ps_\S+|D3D\S*)/gi, '').replace(/\((R|TM)\)/gi, '').replace(/\/PCIe.*$/i, '').replace(/,?\s*or similar$/i, '').replace(/^ANGLE\s*/, '').replace(/\s+/g, ' ').trim().replace(/[,;]$/, '');
  return s.length > 44 ? s.slice(0, 44).replace(/\s+\S*$/, '') : s;
}
/** Browser and system from the text every request carries, for browsers that have no better answer. */
export function fromAgent(ua, touch = 0) {
  const v = (re) => re.exec(ua)?.[1], phone = /iPhone|Android.+Mobile/.test(ua);
  const system = /iPhone/.test(ua) ? 'an iPhone' : /iPad/.test(ua) || (/Macintosh/.test(ua) && touch > 1) ? 'an iPad' : /Android/.test(ua) ? 'Android' : /Windows NT/.test(ua) ? 'Windows' : /Macintosh/.test(ua) ? 'a Mac' : /CrOS/.test(ua) ? 'a Chromebook' : /Linux/.test(ua) ? 'Linux' : '';
  const [browser, version] = v(/Edg\w*\/(\d+)/) ? ['Edge', v(/Edg\w*\/(\d+)/)] : v(/OPR\/(\d+)/) ? ['Opera', v(/OPR\/(\d+)/)] : v(/(?:Firefox|FxiOS)\/(\d+)/) ? ['Firefox', v(/(?:Firefox|FxiOS)\/(\d+)/)] : v(/(?:Chrome|CriOS)\/(\d+)/) ? ['Chrome', v(/(?:Chrome|CriOS)\/(\d+)/)] : /Safari/.test(ua) ? ['Safari', v(/Version\/(\d+)/)] : ['', ''];
  return { browser, version: version || '', system, phone };
}

export async function gather({ gpu = '', seen = 0, homeName = 'index.html', names = {} } = {}) {
  const n = navigator, d = new Date(), H = n.userAgentData, coarse = matchMedia('(pointer: coarse)').matches; let id = fromAgent(n.userAgent, n.maxTouchPoints || 0);
  if (H?.brands?.length) {
    const b = H.brands.find((q) => /Edge|Opera|Brave|Vivaldi/i.test(q.brand)) || H.brands.find((q) => /Google Chrome/.test(q.brand)) || H.brands.find((q) => /Chromium/.test(q.brand)); let more = {}; try { more = await H.getHighEntropyValues(['platformVersion', 'model']); } catch { /* it may refuse */ }
    const os = H.platform === 'Windows' ? 'Windows ' + (parseInt(more.platformVersion, 10) >= 13 ? '11' : '10') : H.platform === 'macOS' ? 'a Mac' : H.platform === 'Chrome OS' ? 'a Chromebook' : H.platform || id.system;
    id = { browser: b ? b.brand.replace(/^(Google|Microsoft) /, '') : id.browser, version: b?.version || id.version, system: more.model ? `a ${more.model}` : os, phone: !!H.mobile };
  }
  let battery; try { if (n.getBattery) { const b = await Promise.race([n.getBattery(), new Promise((r) => setTimeout(r, 600))]); if (b) battery = { level: b.level, charging: b.charging, none: b.charging && b.level === 1 && b.chargingTime === 0 && b.dischargingTime === Infinity }; } } catch { /* it may refuse */ }
  const nav = performance.getEntriesByType('navigation')[0]?.type, ref = document.referrer; let from = 'nowhere';
  if (nav === 'reload') from = 'reload'; else if (nav === 'back_forward') from = 'back'; else if (ref) { try { const u = new URL(ref); if (u.host !== location.host) from = 'site:' + u.hostname.replace(/^www\./, ''); else { const room = /rooms\/([\w-]+)\.html/.exec(u.pathname)?.[1]; from = room ? 'room:' + (names[room] || room) : 'home'; } } catch { /* unreadable */ } }
  const zoom = !coarse && window.outerWidth ? Math.round(window.outerWidth / window.innerWidth * 20) / 20 : 1;
  return { hour: d.getHours(), minute: d.getMinutes(), day: d.getDay(), zone: Intl.DateTimeFormat().resolvedOptions().timeZone || '', languages: [...(n.languages || [n.language])], ...id, screen: [screen.width, screen.height], window: [innerWidth, innerHeight], zoom, ratio: devicePixelRatio || 1, gpu: gpuName(gpu), cores: n.hardwareConcurrency || 0, memory: n.deviceMemory || 0, battery, dark: matchMedia('(prefers-color-scheme: dark)').matches, fine: matchMedia('(any-pointer: fine)').matches, touch: n.maxTouchPoints || 0, from, pages: history.length, seen };
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], two = (n) => String(n).padStart(2, '0');
export const clockText = (e) => `${two(e.hour)}:${two(e.minute)}`;
export function hourRemark(h, day) {
  const free = day === 0 || day === 6; if (h < 5) return 'Most people near you are asleep.'; if (h < 8) return 'Early, or very late.'; if (h < 12) return free ? 'A free morning, spent here.' : 'Working hours, and you are here.';
  if (h < 14) return 'Lunch is a good time for this.'; if (h < 18) return free ? 'A free afternoon, spent here.' : 'Working hours, and you are here.'; if (h < 22) return 'The day is nearly done.'; return 'One last page before bed.';
}
export function place(zone) { const p = zone.split('/'); if (p.length < 2 || p[0] === 'Etc') return ''; return p.at(-1).replace(/_/g, ' ').replace(/^St /, 'St. '); }
function speech(tags) { let D; try { D = new Intl.DisplayNames(['en'], { type: 'language' }); } catch { return ''; } const out = []; for (const t of tags) { let n; try { n = D.of(t.split('-')[0]); } catch { n = ''; } if (n && n !== t.split('-')[0] && !out.includes(n)) out.push(n); } return out; }

/** The lines of the first sheet: f the printed name of the field, t the typed text, k fact or guess. A row of # becomes a black bar. */
export function tell(e) {
  const L = [], add = (f, t, k = 'fact') => t && L.push({ f, t, k }); const near = place(e.zone), said = speech(e.languages);
  add('Name', '######### You were not asked.');
  add('Time', `${clockText(e)} on a ${DAYS[e.day]}. ${hourRemark(e.hour, e.day)}`);
  add('Place', near ? `Near ${near}, says your clock.` : 'Unknown. Your clock is set to world time.', 'guess');
  add('Language', said.length > 1 ? `${said[0]} first, then ${list(said.slice(1, 3))}.` : said.length ? `${said[0]}, and nothing else.` : '');
  const who = [e.browser && e.browser + (e.version ? ` ${e.version}` : ''), e.system].filter(Boolean).join(' on ');
  add('Browser', who ? cap(who) + '. ' + (e.browser === 'Chrome' && /^Windows/.test(e.system) ? 'The most common pair on a desk.' : e.browser === 'Firefox' || e.browser === 'Safari' ? 'It tells pages less than most.' : 'It says so to every page.') : 'It would not say.');
  const [sw, sh] = e.screen, [w, h] = e.window; add('Screen', e.phone ? `${sw} by ${sh}, held in one hand.` : w > sw * 0.94 && h > sh * 0.8 ? `${sw} by ${sh}, and this window fills it.` : `${sw} by ${sh}, with this window at ${w} by ${h}.`, e.phone ? 'guess' : 'fact');
  if (!e.phone && e.zoom >= 0.5 && e.zoom <= 3 && Math.abs(e.zoom - 1) > 0.07) add('Zoom', `About ${Math.round(e.zoom * 100)} percent. ${e.zoom > 1 ? 'You like it larger.' : 'You like to see it all.'}`, 'guess');
  add('Pointer', e.fine ? (e.touch > 0 ? 'A mouse, on a screen that can be touched.' : 'A mouse or a trackpad.') : 'A finger.');
  add('Graphics', e.gpu ? `${e.gpu}. It gives its name to any page that asks.` : 'The chip would not give its name.');
  add('Machine', e.cores && e.memory ? `${e.cores} threads, ${e.memory} GB or more.` : e.cores ? `${e.cores} threads. It keeps its memory to itself.` : '');
  const b = e.battery; if (!b) add('Battery', 'Your browser refused to say.'); else if (b.none) add('Battery', 'Full and plugged in, or there is none.', 'guess'); else add('Battery', `${Math.round(b.level * 100)} percent and ${b.charging ? 'charging' : 'falling'}.`);
  add('Taste', e.dark ? 'You asked for dark pages. This one is beige.' : 'Light pages, or you never touched the setting.', e.dark ? 'fact' : 'guess');
  const [how, what] = [e.from.split(':')[0], e.from.slice(e.from.indexOf(':') + 1)];
  add('Arrival', { home: 'You came through the homepage.', room: `You came from another room, ${what}.`, site: `You came from ${what}.`, reload: 'You loaded this page again, to see if it knew you.', back: 'You left this page and came back.' }[how] || 'No trace. A typed address, or a link that keeps quiet.', how === 'reload' || !{ home: 1, room: 1, site: 1, back: 1 }[how] ? 'guess' : 'fact');
  add('History', `${e.seen >= 32 ? 'You have opened all 32 rooms.' : e.seen > 1 ? `${e.seen} of 32 rooms opened.` : 'Your first of 32 rooms.'} ${e.pages > 1 ? `This tab remembers ${e.pages >= 50 ? '50 pages or more' : `${e.pages} pages`}.` : 'Nothing else in this tab.'}`);
  add('Address', 'The server saw your IP address. This page cannot.');
  return L;
}
