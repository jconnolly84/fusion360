/* Fusion 360 Interactive Guide (GitHub Pages friendly)
   - Progress tracking (localStorage)
   - Checklists per module
   - Quizzes per module
   - Glossary search
*/

const STORE_KEY = "f360_guide_v1";

function loadState(){
  try{
    return JSON.parse(localStorage.getItem(STORE_KEY)) || { doneModules:{}, checks:{}, quiz:{}, lastPath:null };
  }catch(e){
    return { doneModules:{}, checks:{}, quiz:{}, lastPath:null };
  }
}
function saveState(state){
  localStorage.setItem(STORE_KEY, JSON.stringify(state));
}

function byId(id){ return document.getElementById(id); }

function setActiveNav(){
  const path = location.pathname.split("/").pop() || "index.html";
  document.querySelectorAll("[data-nav]").forEach(a=>{
    const target = a.getAttribute("href").split("/").pop();
    a.classList.toggle("active", target === path);
  });
}

function moduleIdFromPage(){
  const el = document.querySelector("[data-module-id]");
  return el ? el.getAttribute("data-module-id") : null;
}

function updateHomeProgress(){
  const state = loadState();
  const total = Number(document.body.getAttribute("data-total-modules") || "0");
  const done = Object.values(state.doneModules || {}).filter(Boolean).length;
  const pct = total ? Math.round((done/total)*100) : 0;

  const doneEl = byId("kpiDone");
  const totalEl = byId("kpiTotal");
  const pctEl = byId("kpiPct");
  const bar = byId("progressBarFill");
  const cont = byId("continueBtn");

  if(doneEl) doneEl.textContent = String(done);
  if(totalEl) totalEl.textContent = String(total);
  if(pctEl) pctEl.textContent = `${pct}%`;
  if(bar) bar.style.width = `${pct}%`;

  if(cont){
    const last = state.lastPath;
    if(last){
      cont.href = last;
      cont.style.display = "inline-flex";
    }else{
      cont.style.display = "none";
    }
  }
}

function bindChecklist(){
  const mod = moduleIdFromPage();
  if(!mod) return;

  const state = loadState();
  state.lastPath = location.pathname.endsWith("/") ? "index.html" : location.pathname.split("/").slice(-2).join("/");
  saveState(state);

  document.querySelectorAll("input[type='checkbox'][data-check]").forEach(cb=>{
    const key = `${mod}::${cb.getAttribute("data-check")}`;
    cb.checked = Boolean(state.checks[key]);

    cb.addEventListener("change", ()=>{
      const s = loadState();
      s.checks[key] = cb.checked;
      // Update done module if all checks ticked
      const all = [...document.querySelectorAll("input[type='checkbox'][data-check]")];
      const allDone = all.length ? all.every(x=>x.checked) : false;
      s.doneModules[mod] = allDone;
      s.lastPath = location.pathname.split("/").slice(-2).join("/");
      saveState(s);
      updateModuleProgressUI();
    });
  });

  const markBtn = document.querySelector("[data-mark-complete]");
  if(markBtn){
    markBtn.addEventListener("click", ()=>{
      const s = loadState();
      s.doneModules[mod] = true;
      // tick all checks for convenience
      document.querySelectorAll("input[type='checkbox'][data-check]").forEach(cb=>{
        cb.checked = true;
        const key = `${mod}::${cb.getAttribute("data-check")}`;
        s.checks[key] = true;
      });
      s.lastPath = location.pathname.split("/").slice(-2).join("/");
      saveState(s);
      updateModuleProgressUI(true);
    });
  }

  const resetBtn = document.querySelector("[data-reset-module]");
  if(resetBtn){
    resetBtn.addEventListener("click", ()=>{
      const s = loadState();
      // clear checks for this module
      Object.keys(s.checks).forEach(k=>{
        if(k.startsWith(mod+"::")) delete s.checks[k];
      });
      delete s.doneModules[mod];
      delete s.quiz[mod];
      saveState(s);
      // refresh
      location.reload();
    });
  }

  updateModuleProgressUI();
}

function updateModuleProgressUI(justCompleted=false){
  const mod = moduleIdFromPage();
  if(!mod) return;
  const state = loadState();
  const isDone = Boolean(state.doneModules[mod]);

  const pill = document.querySelector("[data-module-pill]");
  if(pill) pill.textContent = isDone ? "Completed" : "In progress";

  const note = byId("completeNotice");
  if(note){
    note.style.display = justCompleted ? "block" : "none";
  }
}

function bindQuiz(){
  const mod = moduleIdFromPage();
  const quizRoot = document.querySelector("[data-quiz]");
  if(!mod || !quizRoot) return;

  const questions = JSON.parse(quizRoot.getAttribute("data-quiz") || "[]");
  const state = loadState();
  const saved = (state.quiz && state.quiz[mod]) || {};

  // Render
  quizRoot.innerHTML = "";
  questions.forEach((q, idx)=>{
    const qBox = document.createElement("div");
    qBox.className = "q";
    qBox.innerHTML = `
      <p class="qtext"><strong>Q${idx+1}.</strong> ${q.text}</p>
      <div class="choices"></div>
      <div class="feedback" id="fb_${idx}" style="display:none"></div>
    `;
    const choicesWrap = qBox.querySelector(".choices");

    q.choices.forEach((c, cidx)=>{
      const row = document.createElement("label");
      row.className = "choice";
      const name = `q_${idx}`;
      row.innerHTML = `
        <input type="radio" name="${name}" value="${cidx}">
        <div>
          <div>${c}</div>
        </div>
      `;
      row.addEventListener("click", ()=>{
        handleAnswer(idx, cidx);
      });
      choicesWrap.appendChild(row);
    });

    quizRoot.appendChild(qBox);

    // restore
    if(typeof saved[idx] === "number"){
      const val = saved[idx];
      const input = qBox.querySelector(`input[type=radio][name="q_${idx}"][value="${val}"]`);
      if(input) input.checked = true;
      showFeedback(idx, val, q.answer, q.explain);
    }
  });

  function handleAnswer(qIdx, choiceIdx){
    const s = loadState();
    if(!s.quiz) s.quiz = {};
    if(!s.quiz[mod]) s.quiz[mod] = {};
    s.quiz[mod][qIdx] = choiceIdx;
    s.lastPath = location.pathname.split("/").slice(-2).join("/");
    saveState(s);

    const q = questions[qIdx];
    showFeedback(qIdx, choiceIdx, q.answer, q.explain);

    // If quiz fully correct, optionally mark module done (bonus)
    const allAnswered = questions.every((_, i)=> typeof (s.quiz[mod][i]) === "number");
    if(allAnswered){
      const allCorrect = questions.every((qq, i)=> s.quiz[mod][i] === qq.answer);
      if(allCorrect){
        const ss = loadState();
        ss.doneModules[mod] = true;
        saveState(ss);
        updateModuleProgressUI();
      }
    }
  }

  function showFeedback(qIdx, choiceIdx, answerIdx, explain){
    const fb = byId(`fb_${qIdx}`);
    if(!fb) return;
    const ok = choiceIdx === answerIdx;
    fb.style.display = "block";
    fb.className = "feedback " + (ok ? "good" : "bad");
    fb.innerHTML = ok
      ? `✅ Correct. ${explain || ""}`
      : `❌ Not quite. ${explain || ""}`;
  }
}

async function bindGlossarySearch(){
  const box = byId("searchInput");
  const res = byId("searchResults");
  if(!box || !res) return;

  let glossary = [];
  try{
    const r = await fetch("assets/data/glossary.json");
    glossary = await r.json();
  }catch(e){
    res.innerHTML = `<div class="result"><strong>Could not load glossary.</strong><div class="tag">Check your file paths</div></div>`;
    return;
  }

  function render(items){
    res.innerHTML = "";
    if(!items.length){
      res.innerHTML = `<div class="result"><div class="tag">No results</div><div>Try a different keyword (e.g. <kbd>constraint</kbd>, <kbd>fillet</kbd>, <kbd>timeline</kbd>).</div></div>`;
      return;
    }
    items.slice(0, 24).forEach(item=>{
      const div = document.createElement("div");
      div.className = "result";
      div.innerHTML = `
        <div class="tag">${item.category}</div>
        <div style="font-size:15px; font-weight:800; margin-bottom:6px;">${item.term}</div>
        <div style="color: var(--muted); line-height:1.55;">${item.definition}</div>
        ${item.link ? `<div style="margin-top:10px;"><a class="btn" href="${item.link}">Jump to module</a></div>` : ""}
      `;
      res.appendChild(div);
    });
  }

  function search(q){
    q = (q||"").trim().toLowerCase();
    if(!q) return render(glossary);
    const hits = glossary.filter(it=>{
      return (it.term||"").toLowerCase().includes(q) ||
             (it.definition||"").toLowerCase().includes(q) ||
             (it.category||"").toLowerCase().includes(q);
    });
    render(hits);
  }

  box.addEventListener("input", ()=> search(box.value));
  search(""); // initial
}

function bindHotspots(){
  const stage = document.querySelector("[data-hotspots]");
  if(!stage) return;

  const data = JSON.parse(stage.getAttribute("data-hotspots") || "[]");
  const panelTitle = byId("hotspotTitle");
  const panelText = byId("hotspotText");

  function set(idx){
    const h = data[idx];
    if(!h) return;
    panelTitle.textContent = h.title;
    panelText.textContent = h.text;
  }

  // buttons
  stage.querySelectorAll("[data-spot]").forEach(btn=>{
    btn.addEventListener("click", ()=>{
      const idx = Number(btn.getAttribute("data-spot"));
      set(idx);
    });
  });

  set(0);
}

document.addEventListener("DOMContentLoaded", ()=>{
  setActiveNav();
  updateHomeProgress();
  bindChecklist();
  bindQuiz();
  bindGlossarySearch();
  bindHotspots();
});
