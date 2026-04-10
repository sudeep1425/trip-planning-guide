const KEY = "packing_list_app_sep_v1";
const CATS = ["Clothing","Toiletries","Documents","Electronics","Medicines","Food & Snacks","Gear"];
const MOOD = {"Beach":"🏖️","Mountain Hiking":"🏔️","City Exploration":"🏙️","Camping":"🏕️","Business":"💼","Winter Trek":"❄️","Road Trip":"🚗","Festival":"🎉"};
const TYPE_SUGGEST = {
  "Beach":["sunscreen","swimsuit","flip flops","snorkel","beach towel","rashguard","waterproof bag"],
  "Mountain Hiking":["trekking poles","thermal layers","trail mix","altitude sickness pills","headlamp","rain poncho","broken-in boots"],
  "Camping":["tent","sleeping bag","fire starter","insect repellent","camp stove","water filter"],
  "Business":["blazer","laptop","business cards","portable charger","ironing kit"],
  "Winter Trek":["hand warmers","snow boots","heavy jacket","balaclava","anti-fog goggles"],
  "City Exploration":["travel adapter","metro card","day backpack","light jacket","city map"],
  "Festival":["earplugs","glitter/costumes","portable fan","wet wipes","cash"],
  "Road Trip":["car charger","snack box","road atlas","emergency kit","travel pillow"]
};
const DEST_SUGGEST = {
  desert:["hydration salts","sun hat","lip balm SPF"],
  jungle:["mosquito net","anti-itch cream","quick-dry clothes"],
  coastal:["waterproof phone pouch","sun umbrella","after-sun gel"],
  snow:["thermal socks","insulated gloves","moisturizer"],
  island:["dry bag","reef-safe sunscreen","sandals"]
};
const DEFAULT_TEMPLATE = [
  ["Documents","passport"],["Electronics","phone charger"],["Toiletries","toothbrush"],["Clothing","underwear"],
  ["Toiletries","deodorant"],["Documents","wallet"],["Medicines","daily medicines"],["Clothing","socks"]
];
const $ = (s)=>document.querySelector(s);
const uid = ()=>`${Date.now()}-${Math.random().toString(36).slice(2,7)}`;
const item = (category,name)=>({id:uid(),category,name,packed:false});

let state = JSON.parse(localStorage.getItem(KEY) || "null") || {
  templateItems: DEFAULT_TEMPLATE.map(([c,n])=>item(c,n)),
  trips:[]
};
let activeTripId = null;
let selectedSuggestions = new Set();

function save(){ localStorage.setItem(KEY, JSON.stringify(state)); }
function view(id){
  document.querySelectorAll(".view").forEach(v=>v.classList.remove("active"));
  $(id).classList.add("active");
  document.body.setAttribute("data-view", id.replace("#",""));
}
function progress(items){ const total=items.length; const packed=items.filter(i=>i.packed).length; return {total,packed,pct:total?Math.round(packed*100/total):0}; }
function group(items){ const m = new Map(CATS.map(c=>[c,[]])); items.forEach(i=>{ if(!m.has(i.category)) m.set(i.category,[]); m.get(i.category).push(i);}); return m; }
function tripById(id){ return state.trips.find(t=>t.id===id); }
function esc(s){ return String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;"); }

function renderHome(){
  view("#homeView");
  const el = $("#tripList");
  el.innerHTML = "";
  $("#emptyState").classList.toggle("hidden", state.trips.length>0);
  state.trips.forEach(t=>{
    const p = progress(t.items);
    const card = document.createElement("article");
    card.className = "card trip-card";
    card.dataset.type = t.type;
    card.innerHTML = `
      <div class="row spread"><strong>${esc(t.name)}</strong><span>${MOOD[t.type]||"🧳"}</span></div>
      <p class="muted small">${esc(t.destination)} • ${esc(t.date||"Any date")}</p>
      <div class="progress"><div style="height:100%;width:${p.pct}%;background:linear-gradient(90deg,#33b8ac,#2f9e95)"></div></div>
      <p class="muted small">${p.packed} of ${p.total} packed (${p.pct}%)</p>
      <div class="tripActions">
        <button class="btn" data-open="${t.id}">Open</button>
        <button class="btn" data-dup="${t.id}">Duplicate</button>
        <button class="btn del" data-del="${t.id}">Delete</button>
      </div>`;
    el.appendChild(card);
  });
}

function catSection(cat, items, templateMode=false){
  return `<article class="category" data-cat="${cat}">
    <div class="catHead"><strong>${cat}</strong><span class="badge">${items.length}</span></div>
    <ul>${items.map(i=>`<li class="item ${i.packed?'packed':''}" draggable="true" data-id="${i.id}">
      <input type="checkbox" ${i.packed?'checked':''} ${templateMode?'disabled':''} data-toggle="${i.id}" />
      <span class="name" contenteditable="true" data-edit="${i.id}">${esc(i.name)}</span>
      <button class="btn del" data-remove="${i.id}">Delete</button>
    </li>`).join("")}</ul>
  </article>`;
}

function renderTrip(tripId){
  const t = tripById(tripId); if(!t) return renderHome();
  activeTripId = tripId;
  view("#packingView");
  $("#tripTitle").textContent = t.name;
  $("#tripMeta").textContent = `${t.destination} • ${t.type} • ${t.date||"Flexible"}`;
  const p = progress(t.items);
  $("#progressText").textContent = `${p.packed} of ${p.total} items packed`;
  $("#progressPct").textContent = `${p.pct}%`;
  $("#progressFill").style.width = `${p.pct}%`;
  $("#categoryList").innerHTML = [...group(t.items).entries()].map(([c,items])=>catSection(c,items,false)).join("");
  enableDnd(t.items, ()=>renderTrip(t.id));
  if(p.pct===100 && p.total>0){ const c=$("#celebration"); c.classList.remove("hidden"); setTimeout(()=>c.classList.add("hidden"),1800); }
}

function renderTemplate(){
  view("#templateView");
  $("#templateCategoryList").innerHTML = [...group(state.templateItems).entries()].map(([c,items])=>catSection(c,items,true)).join("");
  enableDnd(state.templateItems, renderTemplate);
}

function suggestions(type, dest){
  const out = new Set(TYPE_SUGGEST[type] || []);
  const d = (dest||"").toLowerCase();
  Object.keys(DEST_SUGGEST).forEach(k=>{ if(d.includes(k)) DEST_SUGGEST[k].forEach(v=>out.add(v)); });
  return [...out];
}
function renderSuggestions(){
  const list = suggestions($("#tripType").value, $("#destination").value);
  $("#suggestions").innerHTML = list.map(s=>`<button type="button" class="chip ${selectedSuggestions.has(s)?'on':''}" data-s="${esc(s)}">${esc(s)}</button>`).join("");
}

function enableDnd(pool, rerender){
  let dragId = null;
  document.querySelectorAll("li.item").forEach(li=>{
    li.addEventListener("dragstart", ()=>{dragId=li.dataset.id; li.classList.add("dragging");});
    li.addEventListener("dragend", ()=>li.classList.remove("dragging"));
  });
  document.querySelectorAll("ul").forEach(ul=>{
    ul.addEventListener("dragover", (e)=>{
      e.preventDefault();
      const after = [...ul.querySelectorAll("li.item:not(.dragging)")].find(el=>e.clientY <= el.getBoundingClientRect().top + el.offsetHeight/2);
      const drag = document.querySelector("li.item.dragging"); if(!drag) return;
      if(after) ul.insertBefore(drag, after); else ul.appendChild(drag);
    });
    ul.addEventListener("drop", ()=>{
      if(!dragId) return;
      const ids = [...document.querySelectorAll("li.item")].map(x=>x.dataset.id);
      const next = ids.map(id=>pool.find(i=>i.id===id)).filter(Boolean);
      pool.splice(0,pool.length,...next); save(); rerender();
    });
  });
}

function bind(){
  CATS.forEach(c=>{ $("#itemCategory").insertAdjacentHTML("beforeend", `<option>${c}</option>`); $("#templateItemCategory").insertAdjacentHTML("beforeend", `<option>${c}</option>`); });

  $("#newTripBtn").addEventListener("click", ()=>{ selectedSuggestions = new Set(); $("#newTripForm").reset(); renderSuggestions(); $("#setupModal").classList.remove("hidden"); });
  $("#cancelModalBtn").addEventListener("click", ()=>$("#setupModal").classList.add("hidden"));
  $("#modalBackdrop").addEventListener("click", ()=>$("#setupModal").classList.add("hidden"));
  $("#masterBtn").addEventListener("click", renderTemplate);
  $("#templateBackBtn").addEventListener("click", renderHome);
  $("#backBtn").addEventListener("click", renderHome);
  $("#tripType").addEventListener("change", renderSuggestions);
  $("#destination").addEventListener("input", renderSuggestions);

  $("#suggestions").addEventListener("click", (e)=>{
    const b = e.target.closest("[data-s]"); if(!b) return;
    const s = b.dataset.s; selectedSuggestions.has(s) ? selectedSuggestions.delete(s) : selectedSuggestions.add(s); renderSuggestions();
  });

  $("#newTripForm").addEventListener("submit", (e)=>{
    e.preventDefault();
    const items = state.templateItems.map(i=>({...i,id:uid(),packed:false}));
    const lower = new Set(items.map(i=>i.name.toLowerCase()));
    [...selectedSuggestions].forEach(s=>{ if(!lower.has(s.toLowerCase())){ items.push(item("Gear", s)); lower.add(s.toLowerCase()); } });
    state.trips.unshift({id:uid(),name:$("#tripName").value.trim(),destination:$("#destination").value.trim(),type:$("#tripType").value,date:$("#tripDate").value,items});
    save(); $("#setupModal").classList.add("hidden"); renderHome();
  });

  $("#tripList").addEventListener("click", (e)=>{
    const open=e.target.closest("[data-open]"), dup=e.target.closest("[data-dup]"), del=e.target.closest("[data-del]");
    if(open) return renderTrip(open.dataset.open);
    if(dup){
      const t = tripById(dup.dataset.dup); if(!t) return;
      state.trips.unshift({...t,id:uid(),name:`${t.name} (Copy)`,items:t.items.map(i=>({...i,id:uid(),packed:false}))}); save(); return renderHome();
    }
    if(del){ state.trips = state.trips.filter(t=>t.id!==del.dataset.del); save(); renderHome(); }
  });

  $("#categoryList").addEventListener("click", (e)=>{
    const t = tripById(activeTripId); if(!t) return;
    const tog=e.target.closest("[data-toggle]"), rem=e.target.closest("[data-remove]");
    if(tog){ const i=t.items.find(x=>x.id===tog.dataset.toggle); if(i){ i.packed=!i.packed; save(); renderTrip(activeTripId);} }
    if(rem){ t.items = t.items.filter(x=>x.id!==rem.dataset.remove); save(); renderTrip(activeTripId); }
  });
  $("#categoryList").addEventListener("blur", (e)=>{
    const n=e.target.closest("[data-edit]"); if(!n) return;
    const t=tripById(activeTripId); if(!t) return;
    const i=t.items.find(x=>x.id===n.dataset.edit); if(i){ i.name=(n.textContent||"").trim()||i.name; save(); }
  }, true);

  $("#templateCategoryList").addEventListener("click",(e)=>{
    const rem=e.target.closest("[data-remove]"); if(!rem) return;
    state.templateItems = state.templateItems.filter(x=>x.id!==rem.dataset.remove); save(); renderTemplate();
  });
  $("#templateCategoryList").addEventListener("blur",(e)=>{
    const n=e.target.closest("[data-edit]"); if(!n) return;
    const i=state.templateItems.find(x=>x.id===n.dataset.edit); if(i){ i.name=(n.textContent||"").trim()||i.name; save(); }
  }, true);

  $("#addItemForm").addEventListener("submit",(e)=>{
    e.preventDefault(); const t=tripById(activeTripId); if(!t) return;
    const name=$("#itemName").value.trim(); if(!name) return;
    t.items.push(item($("#itemCategory").value,name)); save(); e.target.reset(); renderTrip(activeTripId);
  });
  $("#addTemplateForm").addEventListener("submit",(e)=>{
    e.preventDefault(); const name=$("#templateItemName").value.trim(); if(!name) return;
    state.templateItems.push(item($("#templateItemCategory").value,name)); save(); e.target.reset(); renderTemplate();
  });
  $("#resetBtn").addEventListener("click", ()=>{
    const t=tripById(activeTripId); if(!t) return; t.items.forEach(i=>i.packed=false); save(); renderTrip(activeTripId);
  });
}

bind();
renderHome();
