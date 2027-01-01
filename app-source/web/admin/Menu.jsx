import { useEffect, useState } from 'preact/hooks';
import { Icon, Diet, Sheet, Field } from '../src/ui.jsx';
import { money } from '../src/lib.js';
const blank = { name: '', section: 'curry', price: '', diet: 'veg', desc: '', serves: '', tag: '', img: '', available: true, variants: [], choices: [], leaveOut: [], addons: [], leadMins: 0 };
// Shrinks the photo on the phone before upload.
async function photo(file) {
  const b = await createImageBitmap(file), c = document.createElement('canvas'); c.width = 780; c.height = 560;
  const s = Math.max(780 / b.width, 560 / b.height); c.getContext('2d').drawImage(b, (780 - b.width * s) / 2, (560 - b.height * s) / 2, b.width * s, b.height * s);
  const u = c.toDataURL('image/webp', .78); return u.startsWith('data:image/webp') ? u : c.toDataURL('image/jpeg', .8);
}
export function Menu({ api, say, owner, platform }) {
  const [d, setD] = useState(null), [ed, setEd] = useState(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [ask, setAsk] = useState(false);
  useEffect(() => { api('GET', '/admin/menu').then(setD).catch((e) => setErr(e.message)); }, []);
  if (!d) return <p class="wait">{err || 'Loading the menu'}</p>;
  const flip = async (m) => { setD((x) => ({ ...x, menu: x.menu.map((i) => i.id === m.id ? { ...i, available: !i.available } : i) })); try { const r = await api('POST', `/admin/menu/${m.id}`, { available: !m.available }); setD((x) => ({ ...x, menu: r.menu })); say(`${m.name} is ${m.available ? 'sold out' : 'back on the menu'}`); } catch (e) { say(e.message, 'bad'); api('GET', '/admin/menu').then(setD); } };
  const save = async () => { setBusy(true); setErr(''); try { const r = await api('POST', ed.id ? `/admin/menu/${ed.id}` : '/admin/menu', ed); setD((x) => ({ ...x, menu: r.menu })); setEd(null); say('Menu saved. Customers see it straight away.'); } catch (e) { setErr(e.message); } setBusy(false); };
  const del = async () => { setBusy(true); try { const r = await api('POST', `/admin/menu/${ed.id}/delete`); setD((x) => ({ ...x, menu: r.menu })); setEd(null); say('Dish removed'); } catch (e) { setErr(e.message); } setBusy(false); };
  const up = (x) => setEd((e) => ({ ...e, ...x }));
  const open = (m) => { setErr(''); setAsk(false); setEd(structuredClone(m)); };
  const extras = d.menu.filter((m) => !m.variants.length && !m.choices.length && m.id !== ed?.id && ['addons', 'rice-roti'].includes(m.section));
  return <div class="pane"><header class="top"><h1>Menu</h1>{owner && <button class="btn" onClick={() => open(blank)}><Icon n="plus" s={18} /> Add a dish</button>}</header><p class="sub">Turn a dish off when it runs out. Customers see it as sold out within a minute.</p>
    {d.sections.map((s) => { const l = d.menu.filter((m) => m.section === s.id); return l.length > 0 && <section class="mlist" key={s.id}><h2>{s.name}</h2>{l.map((m) => <div class={'mrow' + (m.available ? '' : ' off')} key={m.id}>{m.img ? <img src={platform.img(m.img)} alt="" width="64" height="46" loading="lazy" /> : <span class="ph" />}<button class="mname" disabled={!owner} onClick={() => open(m)}><b><Diet d={m.diet} /> {m.name}</b><small>{m.variants.length ? m.variants.map((v) => `${v.name} ${money(v.price)}`).join(', ') : money(m.price)}{m.leadMins > 0 && ` · needs ${m.leadMins / 60} hours`}</small></button><button class={'switch' + (m.available ? ' on' : '')} role="switch" aria-checked={m.available} aria-label={`${m.name} available`} onClick={() => flip(m)}><i /></button></div>)}</section>; })}
    {ed && <Sheet title={ed.id ? ed.name : 'Add a dish'} onClose={() => setEd(null)} foot={<button class="btn wide" disabled={busy} onClick={save}>{busy ? 'Saving' : 'Save'}</button>}>
      {err && <p class="err" role="alert">{err}</p>}
      <label class="upl">{ed.img ? <img src={platform.img(ed.img)} alt="" /> : <span>No photo yet</span>}<b>{ed.img ? 'Change photo' : 'Add a photo'}</b><input type="file" accept="image/*" onChange={async (e) => { const f = e.target.files[0]; if (f) try { up({ img: await photo(f), imgNew: true }); } catch { setErr('We could not open that photo. Please try a JPG or PNG.'); } }} /></label>
      <Field label="Name"><input type="text" maxLength={60} value={ed.name} onInput={(e) => up({ name: e.target.value })} /></Field>
      <div class="two"><Field label="Section"><select value={ed.section} onChange={(e) => up({ section: e.target.value })}>{d.sections.map((s) => <option value={s.id} key={s.id}>{s.name}</option>)}</select></Field><Field label="Type"><select value={ed.diet} onChange={(e) => up({ diet: e.target.value })}><option value="veg">Veg</option><option value="egg">Egg</option><option value="nonveg">Non-veg</option></select></Field></div>
      {ed.variants.length ? <fieldset><legend>Sizes and prices</legend>{ed.variants.map((v, i) => { const set = (x) => up({ variants: ed.variants.map((y, j) => j === i ? { ...y, ...x } : y) }); return <div class="vrow" key={i}><input aria-label="Size name" placeholder="Name" value={v.name} onInput={(e) => set({ name: e.target.value })} /><input aria-label="What is in it" placeholder="2 pieces" value={v.detail} onInput={(e) => set({ detail: e.target.value })} /><input aria-label="Price" type="number" inputMode="numeric" value={v.price} onInput={(e) => set({ price: e.target.value })} /><button class="round" aria-label={`Remove ${v.name}`} onClick={() => up({ variants: ed.variants.filter((_, j) => j !== i), price: v.price })}><Icon n="trash" s={18} /></button></div>; })}</fieldset> : <Field label="Price (rupees)"><input type="number" inputMode="numeric" value={ed.price} onInput={(e) => up({ price: e.target.value })} /></Field>}
      <button class="link" onClick={() => up({ variants: [...ed.variants, { name: '', detail: '', serves: '', price: ed.variants.length ? '' : ed.price }] })}>Add a size</button>
      <Field label="Description"><textarea rows="3" maxLength={240} value={ed.desc} onInput={(e) => up({ desc: e.target.value })} /></Field>
      <div class="two"><Field label="Serves"><input type="text" value={ed.serves} onInput={(e) => up({ serves: e.target.value })} /></Field><Field label="Badge"><input type="text" maxLength={20} placeholder="Must try" value={ed.tag} onInput={(e) => up({ tag: e.target.value })} /></Field></div>
      <Field label="Notice needed (minutes)" hint="Use 0 for dishes you can send the same evening."><input type="number" inputMode="numeric" value={ed.leadMins} onInput={(e) => up({ leadMins: e.target.value })} /></Field>
      <fieldset><legend>Extras customers can add</legend><div class="pills">{extras.map((a) => <label key={a.id}><input type="checkbox" checked={ed.addons.includes(a.id)} onChange={() => up({ addons: ed.addons.includes(a.id) ? ed.addons.filter((x) => x !== a.id) : [...ed.addons, a.id] })} /><span>{a.name}</span></label>)}</div></fieldset>
      {ed.id && (ask ? <div class="confirm"><p>Remove {ed.name} from the menu for good? Past orders keep it.</p><div class="stack two"><button class="btn ghost" onClick={() => setAsk(false)}>Keep it</button><button class="btn danger" disabled={busy} onClick={del}>Remove</button></div></div> : <button class="link danger" onClick={() => setAsk(true)}>Remove this dish</button>)}
    </Sheet>}
  </div>;
}
