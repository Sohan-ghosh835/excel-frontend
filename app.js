// Configurable API base URL: defaults to local backend when running on localhost/127.0.0.1
const API = window.API_BASE_URL || (
  (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")
    ? "http://localhost:5000/api"
    : "https://excel-backend-zyaa.onrender.com/api"
);




// ============================================================
// UTILITIES
// ============================================================
function setStatus(text, type = "idle") {
  const dot = document.querySelector(".status-dot");
  const span = document.getElementById("statusText");
  dot.className = `status-dot ${type}`;
  span.textContent = text;
}

function toast(msg, type = "info") {
  const tc = document.getElementById("toastContainer");
  const div = document.createElement("div");
  div.className = `toast ${type}`;
  div.textContent = msg;
  tc.appendChild(div);
  setTimeout(() => div.remove(), 3500);
}

function setBadge(step, type) {
  const badge = document.getElementById(`badge${step}`);
  if (badge) badge.className = `step-badge ${type}`;
}

// ============================================================
// NAVIGATION — now 6 steps
// ============================================================
const BREADCRUMBS = {
  1: "Upload Files",
  2: "Match Colleges",
  3: "Rules & Config",
  4: "Selection",
  5: "Review & Edit",
  6: "Export"
};

function showStep(n) {
  document.querySelectorAll(".panel").forEach(p => { p.classList.add("hidden"); p.classList.remove("active"); });
  const panel = document.getElementById(`panel-${n}`);
  if (panel) { panel.classList.remove("hidden"); panel.classList.add("active"); }
  document.querySelectorAll(".nav-step").forEach(s => s.classList.toggle("active", s.dataset.step == n));
  document.getElementById("breadcrumb").textContent = BREADCRUMBS[n];
}

document.querySelectorAll(".nav-step").forEach(btn => {
  btn.addEventListener("click", () => showStep(parseInt(btn.dataset.step)));
});

// ============================================================
// FILE DROP ZONES
// ============================================================
function setupDropZone(dropZoneId, inputId, fileNameId, formatSelectId) {
  const zone = document.getElementById(dropZoneId);
  const input = document.getElementById(inputId);
  const label = document.getElementById(fileNameId);
  const fmtSelect = document.getElementById(formatSelectId);

  function autoDetectFormat(filename) {
    if (!fmtSelect) return;
    const lower = (filename || "").toLowerCase();
    if (lower.endsWith(".pdf")) fmtSelect.value = "pdf";
    else if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) fmtSelect.value = "xlsx";
    else if (lower.endsWith(".docx") || lower.endsWith(".doc")) fmtSelect.value = "docx";
  }

  zone.addEventListener("click", () => input.click());
  zone.addEventListener("dragover", e => { e.preventDefault(); zone.classList.add("drag-over"); });
  zone.addEventListener("dragleave", () => zone.classList.remove("drag-over"));
  zone.addEventListener("drop", e => {
    e.preventDefault();
    zone.classList.remove("drag-over");
    if (e.dataTransfer.files.length) {
      input.files = e.dataTransfer.files;
      const fn = e.dataTransfer.files[0].name;
      label.textContent = fn;
      label.classList.add("selected");
      autoDetectFormat(fn);
    }
  });
  input.addEventListener("change", () => {
    if (input.files.length) {
      const fn = input.files[0].name;
      label.textContent = fn;
      label.classList.add("selected");
      autoDetectFormat(fn);
    }
  });
}

setupDropZone("scDropZone", "scFile", "scFileName", "scFormat");
setupDropZone("ecDropZone", "ecFile", "ecFileName", "ecFormat");

// ============================================================
// STEP 1: UPLOAD
// ============================================================
async function doUpload(fileInputId, formatId, resultId, endpoint) {
  const fileInput = document.getElementById(fileInputId);
  const fmt = document.getElementById(formatId)?.value || "";
  const resultEl = document.getElementById(resultId);

  if (!fileInput.files.length) { toast("Choose a file first.", "error"); return null; }

  const fd = new FormData();
  fd.append("file", fileInput.files[0]);
  fd.append("format", fmt);

  setStatus("Uploading…", "loading");
  resultEl.className = "result-box visible";
  resultEl.textContent = "Parsing file…";

  try {
    const res = await fetch(`${API}/${endpoint}`, { method: "POST", body: fd });
    const data = await res.json();
    if (!res.ok) {
      resultEl.className = "result-box visible error";
      resultEl.textContent = `Error: ${data.error}`;
      setStatus("Error", "error");
      return null;
    }
    setStatus("Ready", "success");
    return data;
  } catch (e) {
    resultEl.className = "result-box visible error";
    resultEl.textContent = `Network error: ${e.message}`;
    setStatus("Error", "error");
    return null;
  }
}

document.getElementById("scUploadBtn").onclick = async () => {
  const data = await doUpload("scFile", "scFormat", "scResult", "upload/student-count");
  if (data) {
    const warns = data.warnings?.length ? `\n⚠ ${data.warnings.join("; ")}` : "";
    document.getElementById("scResult").className = "result-box visible ok";
    document.getElementById("scResult").textContent =
      `✓ Parsed ${data.num_colleges} colleges, ${data.num_subject_rows} subject rows.${warns}`;
    setBadge(1, "");
    toast("Student count file parsed successfully.", "ok");
  }
};

document.getElementById("ecUploadBtn").onclick = async () => {
  const data = await doUpload("ecFile", "ecFormat", "ecResult", "upload/exam-centre");
  if (data) {
    const warns = data.warnings?.length ? `\n⚠ ${data.warnings.join("; ")}` : "";
    const colMsg = data.num_colleges_to_appear ? `, ${data.num_colleges_to_appear} colleges to appear` : "";
    document.getElementById("ecResult").className = "result-box visible ok";
    document.getElementById("ecResult").textContent =
      `✓ Parsed ${data.num_centres} exam centres${colMsg}.${warns}`;
    setBadge(1, "done");
    toast("Exam centre file parsed successfully.", "ok");
  }
};

document.getElementById("toStep2").onclick = () => { showStep(2); loadMatches(); };

// ============================================================
// STEP 2: MATCH
// ============================================================
document.getElementById("loadMatchesBtn").onclick = loadMatches;

async function loadMatches() {
  setStatus("Loading matches…", "loading");
  try {
    const res = await fetch(`${API}/match/preview`);
    const data = await res.json();
    setStatus("Ready", "idle");

    if (!res.ok) { toast(data.error, "error"); return; }

    // Summary chips
    const sumDiv = document.getElementById("matchSummary");
    sumDiv.innerHTML = `
      <span class="summary-chip chip-ok">✓ ${Object.keys(data.matched).length} matched</span>
      ${data.unmatched.length ? `<span class="summary-chip chip-warn">⚠ ${data.unmatched.length} need manual link</span>` : ""}
    `;

    // Unmatched list
    const unmDiv = document.getElementById("unmatchedList");
    document.getElementById("unmatchedSection").style.display = data.unmatched.length ? "" : "none";
    unmDiv.innerHTML = "";
    data.unmatched.forEach(name => {
      const row = document.createElement("div");
      row.className = "unmatch-row";
      const options = data.all_colleges
        .map(c => `<option value="${c.code}">${c.name} (${c.code})</option>`)
        .join("");
      row.innerHTML = `
        <strong style="min-width:200px;max-width:300px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${name}</strong>
        <select data-name="${name}">
          <option value="">— choose the correct college —</option>
          ${options}
        </select>
        <button class="btn btn-primary resolve-btn" data-name="${name}">Link</button>
      `;
      unmDiv.appendChild(row);
    });
    unmDiv.querySelectorAll(".resolve-btn").forEach(btn => {
      btn.onclick = async () => {
        const name = btn.dataset.name;
        const sel = unmDiv.querySelector(`select[data-name="${CSS.escape(name)}"]`);
        if (!sel.value) { toast("Choose a college first.", "error"); return; }
        await fetch(`${API}/match/resolve`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, college_code: parseInt(sel.value) })
        });
        toast(`Linked: ${name}`, "ok");
        loadMatches();
      };
    });

    // Matched list
    const matchDiv = document.getElementById("matchedList");
    matchDiv.innerHTML = "";
    for (const [name, m] of Object.entries(data.matched)) {
      const row = document.createElement("div");
      row.className = "match-row";
      row.innerHTML = `
        <span class="match-code-tag">#${m.code}</span>
        <span>${name}</span>
        <span class="match-arrow">→</span>
        <span style="color:var(--text-secondary)">${m.name}</span>
        <span class="match-score">${Math.round(m.score * 100)}%</span>
      `;
      matchDiv.appendChild(row);
    }

    setBadge(2, data.unmatched.length ? "warn" : "done");
  } catch (e) {
    setStatus("Error", "error");
    toast(`Failed to load matches: ${e.message}`, "error");
  }
}

document.getElementById("backTo1").onclick = () => showStep(1);
document.getElementById("toStep3").onclick = () => { showStep(3); loadRules(); };

// ============================================================
// STEP 3: RULES
// ============================================================
document.getElementById("backTo2").onclick = () => showStep(2);

async function loadRules() {
  const res = await fetch(`${API}/rules`);
  const rules = await res.json();
  const editor = document.getElementById("rulesEditor");
  editor.innerHTML = "";
  const categories = rules.suffix_category || {};
  const subjectsBySuffix = rules.subjects_by_suffix || {};

  // Build suffix blocks — show subject codes under each suffix as primary content
  const allSuffixes = new Set([
    ...Object.keys(rules.paper_labels),
    ...Object.keys(subjectsBySuffix)
  ]);

  for (const suffix of allSuffixes) {
    const block = document.createElement("div");
    block.className = "suffix-block";

    // Subject codes under this suffix — this is the MAIN content
    const subjects = subjectsBySuffix[suffix] || [];
    let subjectsHtml = "";
    if (subjects.length) {
      const items = subjects.map(s => {
        const displayName = s.name ? `${s.code} — ${s.name}` : s.code;
        return `<div class="subject-item" title="${s.name || s.code}">${displayName}</div>`;
      }).join("");
      subjectsHtml = `
        <div class="suffix-subjects-list">
          <div class="suffix-subjects-label">${subjects.length} subject(s) under ${suffix}:</div>
          <div class="suffix-subjects-grid">${items}</div>
        </div>`;
    }

    // Paper code info — secondary/informational
    const byLen = rules.paper_labels[suffix] || {};
    let paperInfoHtml = "";
    const maxRun = Object.keys(byLen).length ? Math.max(...Object.keys(byLen).map(Number)) : 0;
    if (maxRun > 0) {
      const codes = byLen[String(maxRun)] || [];
      paperInfoHtml = `<div class="suffix-paper-info">Paper codes: <strong>${codes.join(", ")}</strong> (${maxRun} per subject)</div>`;
    }

    block.innerHTML = `
      <div class="suffix-header">
        <span class="suffix-label">${suffix}</span>
        <span class="suffix-category">${categories[suffix] || ""}</span>
        <span class="suffix-count">${subjects.length} subjects</span>
      </div>
      ${paperInfoHtml}
      ${subjectsHtml}
    `;
    editor.appendChild(block);
  }

  document.getElementById("packetMode").value = rules.packet_calc?.mode || "round_up";
  document.getElementById("packetDenoms").value = (rules.packet_calc?.denominations || [25]).join(", ");
  updatePacketPreview();
}

function updatePacketPreview() {
  const mode = document.getElementById("packetMode").value;
  const denomsRaw = document.getElementById("packetDenoms").value;
  const denoms = denomsRaw.split(",").map(s => parseInt(s.trim())).filter(n => !isNaN(n) && n > 0);
  const test = 37;

  let copies, packets;
  if (!denoms.length) { document.getElementById("previewResult").textContent = "—"; return; }

  if (mode === "round_up") {
    const d = denoms[0];
    packets = Math.ceil(test / d);
    copies = packets * d;
  } else {
    const sorted = [...denoms].sort((a, b) => b - a);
    let rem = test;
    copies = 0; packets = 0;
    for (const d of sorted) {
      const n = Math.floor(rem / d);
      if (n > 0) { copies += n * d; packets += n; rem -= n * d; }
    }
    if (rem > 0) {
      const sm = sorted[sorted.length - 1];
      const extra = Math.ceil(rem / sm);
      copies += extra * sm;
      packets += extra;
    }
  }
  document.getElementById("previewResult").textContent = `${copies} copies / ${packets} packets`;
}

document.getElementById("packetMode").addEventListener("change", updatePacketPreview);
document.getElementById("packetDenoms").addEventListener("input", updatePacketPreview);

document.getElementById("saveRulesBtn").onclick = async () => {
  const res = await fetch(`${API}/rules`);
  const rules = await res.json();

  // Paper labels are auto-detected from uploaded data — only save packet calc settings
  rules.packet_calc.mode = document.getElementById("packetMode").value;
  rules.packet_calc.denominations = document.getElementById("packetDenoms").value
    .split(",").map(s => parseInt(s.trim())).filter(n => !isNaN(n));

  await fetch(`${API}/rules`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(rules)
  });
  toast("Rules saved successfully.", "ok");
  setBadge(3, "done");
};

// Navigate to step 4 (Selection)
document.getElementById("toStep4").onclick = () => { showStep(4); loadSelection(); };

// ============================================================
// STEP 4: SELECTION
// ============================================================
document.getElementById("backTo3").onclick = () => showStep(3);
document.getElementById("loadSelectionBtn").onclick = loadSelection;

let SELECTION_DATA = null;

async function loadSelection() {
  setStatus("Loading selection data…", "loading");
  try {
    const res = await fetch(`${API}/selection/preview`);
    const data = await res.json();
    if (!res.ok) { toast(data.error, "error"); setStatus("Error", "error"); return; }
    SELECTION_DATA = data;
    setStatus("Ready", "idle");
    renderSelection(data);
    setBadge(4, "done");
  } catch (e) {
    toast(`Failed to load selection: ${e.message}`, "error");
    setStatus("Error", "error");
  }
}

function renderSelection(data) {
  const container = document.getElementById("selectionContainer");
  container.innerHTML = "";

  if (!data.centres || !data.centres.length) {
    container.innerHTML = '<div class="sel-empty">No exam centre data available. Upload both files and match colleges first.</div>';
    return;
  }

  // Stats
  const statsDiv = document.getElementById("selectionStats");
  const totalCentres = data.centres.length;
  const totalColleges = new Set();
  data.centres.forEach(c => c.colleges.forEach(col => totalColleges.add(col.name)));
  statsDiv.innerHTML = `
    <span class="summary-chip chip-ok">${totalCentres} exam centres</span>
    <span class="summary-chip chip-ok">${totalColleges.size} unique colleges</span>
  `;

  data.centres.forEach((centre, ci) => {
    const card = document.createElement("div");
    card.className = "sel-centre-card";
    card.dataset.ci = ci;

    // Build college checkboxes HTML
    let collegesHtml = "";
    centre.colleges.forEach((col, colIdx) => {
      const resolvedClass = col.resolved ? "" : " unresolved";
      collegesHtml += `
        <label class="sel-college-check checked${resolvedClass}">
          <input type="checkbox" checked data-ci="${ci}" data-col="${colIdx}">
          ${col.name}
        </label>
      `;
    });

    card.innerHTML = `
      <div class="sel-centre-header" data-ci="${ci}">
        <div class="sel-centre-title">
          <span class="sl-badge">${centre.sl_no}</span>
          <h4>${centre.centre_name}</h4>
        </div>
        <div class="sel-centre-meta">
          <span class="total-badge" id="selTotal-${ci}">0 students</span>
          <svg class="sel-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg>
        </div>
      </div>
      <div class="sel-centre-body">
        <div class="sel-colleges">${collegesHtml}</div>
        <div class="sel-subjects" id="selSubjects-${ci}"></div>
      </div>
    `;

    container.appendChild(card);

    // Toggle expand/collapse
    card.querySelector(".sel-centre-header").addEventListener("click", () => {
      card.classList.toggle("expanded");
      if (card.classList.contains("expanded")) {
        updateSelectionBreakdown(ci);
      }
    });

    // Checkbox change events
    card.querySelectorAll('input[type="checkbox"]').forEach(cb => {
      cb.addEventListener("change", () => {
        const label = cb.closest(".sel-college-check");
        label.classList.toggle("checked", cb.checked);
        updateSelectionBreakdown(ci);
      });
    });

    // Initial calculation (without expanding)
    updateSelectionTotal(ci);
  });
}

function updateSelectionTotal(ci) {
  if (!SELECTION_DATA) return;
  const centre = SELECTION_DATA.centres[ci];
  const card = document.querySelector(`.sel-centre-card[data-ci="${ci}"]`);
  if (!card) return;

  const checkboxes = card.querySelectorAll('input[type="checkbox"]');
  let totalStudents = 0;

  checkboxes.forEach((cb, colIdx) => {
    if (cb.checked && centre.colleges[colIdx]?.resolved) {
      centre.colleges[colIdx].subjects.forEach(s => {
        totalStudents += s.students;
      });
    }
  });

  const totalBadge = document.getElementById(`selTotal-${ci}`);
  if (totalBadge) totalBadge.textContent = `${totalStudents} students`;
}

function updateSelectionBreakdown(ci) {
  if (!SELECTION_DATA) return;
  const centre = SELECTION_DATA.centres[ci];
  const card = document.querySelector(`.sel-centre-card[data-ci="${ci}"]`);
  if (!card) return;

  const subjectsDiv = document.getElementById(`selSubjects-${ci}`);
  const checkboxes = card.querySelectorAll('input[type="checkbox"]');

  // Collect selected colleges
  const selectedColleges = [];
  checkboxes.forEach((cb, colIdx) => {
    if (cb.checked) {
      selectedColleges.push(centre.colleges[colIdx]);
    }
  });

  if (selectedColleges.length === 0) {
    subjectsDiv.innerHTML = '<div class="sel-empty">No colleges selected.</div>';
    const totalBadge = document.getElementById(`selTotal-${ci}`);
    if (totalBadge) totalBadge.textContent = "0 students";
    return;
  }

  // Aggregate subjects: group by subject_name, then by subject_code
  // subjectCode -> { name, colleges: [{collegeName, students}], totalStudents }
  const subjectMap = new Map();
  // Group by subject name for display
  const subjectNameGroups = new Map(); // subjectName -> [subjectCodes...]

  selectedColleges.forEach(col => {
    if (!col.resolved) return;
    col.subjects.forEach(subj => {
      if (!subjectMap.has(subj.subject_code)) {
        subjectMap.set(subj.subject_code, {
          code: subj.subject_code,
          name: subj.subject_name,
          colleges: [],
          totalStudents: 0
        });
      }
      const entry = subjectMap.get(subj.subject_code);
      entry.colleges.push({ name: col.name, students: subj.students });
      entry.totalStudents += subj.students;

      if (!subjectNameGroups.has(subj.subject_name)) {
        subjectNameGroups.set(subj.subject_name, new Set());
      }
      subjectNameGroups.get(subj.subject_name).add(subj.subject_code);
    });
  });

  // Render
  let html = "";
  let grandTotal = 0;

  for (const [subjectName, codes] of subjectNameGroups) {
    html += `<div class="sel-subject-group">`;
    html += `<div class="sel-subject-name">${subjectName}</div>`;

    for (const code of codes) {
      const entry = subjectMap.get(code);
      const collegeNames = entry.colleges.map(c => c.name).join(", ");
      grandTotal += entry.totalStudents;

      html += `
        <div class="sel-subject-row">
          <div class="sel-subject-left">
            <span class="sel-code-tag">${entry.code}</span>
            <span class="sel-college-names">— ${collegeNames}</span>
          </div>
          <span class="sel-student-count">${entry.totalStudents} students</span>
        </div>
      `;
    }
    html += `</div>`;
  }

  if (!html) {
    html = '<div class="sel-empty">No subject data available for selected colleges.</div>';
  }

  subjectsDiv.innerHTML = html;

  const totalBadge = document.getElementById(`selTotal-${ci}`);
  if (totalBadge) totalBadge.textContent = `${grandTotal} students`;
}

// ============================================================
// BUILD — now navigates to step 5 (Review)
// ============================================================
document.getElementById("buildBtn").onclick = async () => {
  setStatus("Building table…", "loading");
  document.getElementById("buildBtn").innerHTML = `<span class="spinner"></span> Building…`;
  try {
    const res = await fetch(`${API}/build`, { method: "POST" });
    const data = await res.json();
    if (!res.ok) { toast(`Error: ${data.error}`, "error"); setStatus("Error", "error"); return; }
    window.CURRENT_TABLE = data;
    setStatus("Table ready", "success");
    setBadge(4, "done");
    toast("Distribution table built successfully!", "ok");
    renderTable(data);
    showStep(5);
  } finally {
    document.getElementById("buildBtn").innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg> Build Distribution Table <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="9 18 15 12 9 6"/></svg>`;
  }
};

// ============================================================
// STEP 5: REVIEW/EDIT
// ============================================================
document.getElementById("backTo4").onclick = () => showStep(4);
document.getElementById("toStep6").onclick = () => showStep(6);

function renderTable(table) {
  // Unresolved warning
  const warnDiv = document.getElementById("unresolvedWarning");
  if (table.unresolved?.length) {
    warnDiv.classList.remove("hidden");
    warnDiv.innerHTML = `⚠ <strong>${table.unresolved.length} name(s)</strong> could not be matched and were skipped: ${table.unresolved.join(", ")}. Go back to Step 2 to link them.`;
  } else {
    warnDiv.classList.add("hidden");
  }

  // Centre filter dropdown
  const filter = document.getElementById("centreFilter");
  filter.innerHTML = '<option value="">— All Centres —</option>';
  table.centres.forEach((c, ci) => {
    const opt = document.createElement("option");
    opt.value = ci;
    opt.textContent = `${c.sl_no}. ${c.centre_name}`;
    filter.appendChild(opt);
  });
  filter.onchange = () => {
    const val = filter.value;
    document.querySelectorAll(".centre-block").forEach(b => {
      b.style.display = (val === "" || b.dataset.ci == val) ? "" : "none";
    });
  };

  const container = document.getElementById("tableContainer");
  container.innerHTML = "";

  // Use document fragment for batch DOM insertion (performance)
  const fragment = document.createDocumentFragment();

  table.centres.forEach((centre, ci) => {
    // One wrapper per center
    const block = document.createElement("div");
    block.className = "centre-block";
    block.dataset.ci = ci;
    block.style.marginBottom = "0";

    const tbl = document.createElement("table");
    tbl.className = "dist-table";

    // Build dynamic headers including feeder college columns
    const feederCols = centre.feeder_colleges.map(fc => `<th>${fc.name}</th>`).join("");
    tbl.innerHTML = `
      <thead>
        <tr>
          <th colspan="${7 + 2 + centre.feeder_colleges.length}">
            Centre ${centre.sl_no}: ${centre.centre_name}
          </th>
        </tr>
        <tr>
          <th>Sl.</th>
          <th style="min-width:220px">Subject</th>
          <th>Paper Code</th>
          <th title="Quantity 100">100</th>
          <th title="Quantity 50">50</th>
          <th title="Quantity 25" style="color:var(--accent)">25</th>
          <th title="Quantity 10">10</th>
          <th>Total Copies</th>
          <th>Total Pkts.</th>
          ${feederCols}
        </tr>
      </thead>
    `;

    const tbody = document.createElement("tbody");

    centre.rows.forEach((r, ri) => {
      const tr = document.createElement("tr");
      tr.dataset.ci = ci;
      tr.dataset.ri = ri;

      // Mark zero rows (no students, no copies) for the hide toggle
      const isZeroRow = (r.total_students === 0 && r.copies === 0);
      if (isZeroRow) tr.classList.add("zero-row");

      const denoms = [100, 50, 25, 10];
      const breakdownHtml = denoms.map((d, di) => {
        const val = (r.paper_idx === 0) ? (r.breakdown?.[String(d)] || 0) : "-";
        const editable = (r.paper_idx === 0) ? `contenteditable="true" class="num-edit" data-field="d${d}"` : `class="num"`;
        return `<td ${editable} data-d="${d}">${val}</td>`;
      }).join("");

      const feederTds = centre.feeder_colleges.map(fc => {
        const count = r.college_counts?.[String(fc.code)] ?? 0;
        return `<td contenteditable="true" class="num-edit" data-field="cc_${fc.code}">${count}</td>`;
      }).join("");

      // Use paper_number from original document if available, fallback to paper_label
      const paperCode = r.paper_number || r.paper_label;

      // Subject display: "SUBJECT NAME (SUBJECT_CODE)" format
      const subjectDisplay = r.subject_name
        ? `${r.subject_name} (${r.subject_code})`
        : r.subject_code || "";

      tr.innerHTML = `
        <td class="num">${r.sl_no}</td>
        <td>${subjectDisplay}</td>
        <td style="font-family:var(--font-mono);font-size:12px;">${paperCode}</td>
        ${breakdownHtml}
        <td class="num total-copies">${r.copies}</td>
        <td class="num total-pkts">${r.packets}</td>
        ${feederTds}
      `;
      tbody.appendChild(tr);
    });

    // Grand total row
    const gtRow = document.createElement("tr");
    gtRow.className = "total-row";
    const feederTotals = centre.feeder_colleges.map(fc => {
      const tot = centre.rows.reduce((s, r) => s + (r.college_counts?.[String(fc.code)] ?? 0), 0);
      return `<td class="num">${tot}</td>`;
    }).join("");
    gtRow.innerHTML = `
      <td colspan="7" style="text-align:right;font-size:12px;">GRAND TOTAL — ${centre.centre_name}</td>
      <td class="num">${centre.grand_total_copies}</td>
      <td class="num">${centre.grand_total_packets}</td>
      ${feederTotals}
    `;
    tbody.appendChild(gtRow);

    tbl.appendChild(tbody);
    block.appendChild(tbl);
    fragment.appendChild(block);
  });

  container.appendChild(fragment);

  // Sync horizontal scroll bar
  setupScrollSync();

  // Restore hide-zero-rows button state
  const container2 = document.getElementById("tableContainer");
  const hideBtn = document.getElementById("hideZeroRowsBtn");
  if (hideBtn && container2.classList.contains("hide-zeros")) {
    hideBtn.classList.add("active");
    hideBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><line x1="1" y1="1" x2="23" y2="23"/></svg> Show Empty Rows';
  }

  setBadge(5, "done");
}

// Hide empty rows button
document.getElementById("hideZeroRowsBtn").addEventListener("click", function() {
  const container = document.getElementById("tableContainer");
  const isHidden = container.classList.toggle("hide-zeros");
  if (isHidden) {
    this.classList.add("active");
    this.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><line x1="1" y1="1" x2="23" y2="23"/></svg> Show Empty Rows';
  } else {
    this.classList.remove("active");
    this.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg> Hide Empty Rows';
  }
});

// Synchronized scroll bar at top
function setupScrollSync() {
  const container = document.getElementById("tableContainer");
  const syncBar = document.getElementById("tableScrollSync");
  const syncInner = document.getElementById("tableScrollSyncInner");

  if (!container || !syncBar || !syncInner) return;

  // Match inner width to table scroll width
  const updateSyncWidth = () => {
    syncInner.style.width = container.scrollWidth + "px";
  };
  updateSyncWidth();

  // Observe for resize
  if (window.ResizeObserver) {
    const ro = new ResizeObserver(updateSyncWidth);
    ro.observe(container);
  }

  let syncing = false;

  syncBar.addEventListener("scroll", () => {
    if (syncing) return;
    syncing = true;
    container.scrollLeft = syncBar.scrollLeft;
    requestAnimationFrame(() => { syncing = false; });
  });

  container.addEventListener("scroll", () => {
    if (syncing) return;
    syncing = true;
    syncBar.scrollLeft = container.scrollLeft;
    requestAnimationFrame(() => { syncing = false; });
  });
}

function calculatePacketsJS(total) {
  const mode = document.getElementById("packetMode")?.value || "round_up";
  const denomsRaw = document.getElementById("packetDenoms")?.value || "25";
  const denoms = denomsRaw.split(",").map(s => parseInt(s.trim())).filter(n => !isNaN(n) && n > 0);
  
  if (!denoms.length || total <= 0) return { copies: 0, packets: 0, breakdown: {} };
  
  if (mode === "round_up") {
    const d = denoms[0];
    const packets = Math.ceil(total / d);
    const copies = packets * d;
    const breakdown = {};
    breakdown[d] = packets;
    return { copies, packets, breakdown };
  } else {
    const sorted = [...denoms].sort((a, b) => b - a);
    let rem = total;
    let copies = 0, packets = 0;
    const breakdown = {};
    for (const d of sorted) {
      const n = Math.floor(rem / d);
      if (n > 0) {
        breakdown[d] = n;
        copies += n * d;
        packets += n;
        rem -= n * d;
      }
    }
    if (rem > 0) {
      const sm = sorted[sorted.length - 1];
      const extra = Math.ceil(rem / sm);
      breakdown[sm] = (breakdown[sm] || 0) + extra;
      copies += extra * sm;
      packets += extra;
    }
    return { copies, packets, breakdown };
  }
}

// Live recalculate on edit — using event delegation with debounce for performance
let editDebounceTimer = null;
document.getElementById("tableContainer").addEventListener("input", e => {
  const td = e.target;
  if (!td.dataset.field) return;

  // Debounce for performance
  clearTimeout(editDebounceTimer);
  editDebounceTimer = setTimeout(() => handleCellEdit(td), 100);
});

function handleCellEdit(td) {
  const tr = td.closest("tr[data-ci][data-ri]");
  if (!tr) return;

  const ci = parseInt(tr.dataset.ci);
  const ri = parseInt(tr.dataset.ri);

  if (!window.CURRENT_TABLE) return;
  const centre = window.CURRENT_TABLE.centres[ci];
  const row = centre?.rows[ri];
  if (!row) return;

  // Update college counts
  if (td.dataset.field.startsWith("cc_")) {
    const code = td.dataset.field.replace("cc_", "");
    row.college_counts = row.college_counts || {};
    row.college_counts[code] = parseInt(td.textContent.trim()) || 0;
    
    // Recalculate total students for this row
    let sum = 0;
    tr.querySelectorAll("[data-field^='cc_']").forEach(cell => {
      sum += parseInt(cell.textContent.trim()) || 0;
    });
    row.total_students = sum;

    // If it's the first row of a subject run, recalculate packet breakdown
    if (row.paper_idx === 0) {
      const calc = calculatePacketsJS(sum);
      row.copies = calc.copies;
      row.packets = calc.packets;
      row.breakdown = calc.breakdown;
      
      // Update UI for packet breakdown
      const denoms = [100, 50, 25, 10];
      denoms.forEach(d => {
        const dTd = tr.querySelector(`td[data-d='${d}']`);
        if (dTd) {
          dTd.textContent = calc.breakdown[d] || 0;
        }
      });

      // Update subsequent rows in the run
      let nextTr = tr.nextElementSibling;
      while (nextTr) {
        const nextCi = parseInt(nextTr.dataset.ci);
        const nextRi = parseInt(nextTr.dataset.ri);
        if (isNaN(nextCi) || nextCi !== ci) break;
        const nextRow = centre.rows[nextRi];
        if (!nextRow || nextRow.subject_code !== row.subject_code) break;
        
        nextRow.copies = row.copies;
        nextRow.packets = row.packets;
        nextRow.breakdown = JSON.parse(JSON.stringify(row.breakdown));
        
        const nextCopiesEl = nextTr.querySelector(".total-copies");
        const nextPktsEl = nextTr.querySelector(".total-pkts");
        if (nextCopiesEl) nextCopiesEl.textContent = row.copies;
        if (nextPktsEl) nextPktsEl.textContent = row.packets;
        
        nextTr = nextTr.nextElementSibling;
      }
    }
  }

  // Update breakdown
  const d = td.dataset.d;
  if (d) {
    row.breakdown = row.breakdown || {};
    row.breakdown[d] = parseInt(td.textContent.trim()) || 0;
    // Recalculate copies = 100*d100 + 50*d50 + 25*d25 + 10*d10
    const b = row.breakdown;
    row.copies = (b["100"] || 0) * 100 + (b["50"] || 0) * 50 + (b["25"] || 0) * 25 + (b["10"] || 0) * 10;
    row.packets = Object.values(b).reduce((s, v) => s + v, 0);
  }

  // Update this row's UI copies and packets
  const copiesEl = tr.querySelector(".total-copies");
  const pktsEl = tr.querySelector(".total-pkts");
  if (copiesEl) copiesEl.textContent = row.copies;
  if (pktsEl) pktsEl.textContent = row.packets;

  // Recalculate Grand Totals and College Column Totals for this centre block in UI
  let grandTotalCopies = 0;
  let grandTotalPackets = 0;
  centre.rows.forEach(r => {
    grandTotalCopies += r.copies || 0;
    grandTotalPackets += r.packets || 0;
  });
  centre.grand_total_copies = grandTotalCopies;
  centre.grand_total_packets = grandTotalPackets;

  const tbody = tr.closest("tbody");
  const gtRow = tbody.querySelector(".total-row");
  if (gtRow) {
    if (gtRow.cells[1]) gtRow.cells[1].textContent = grandTotalCopies;
    if (gtRow.cells[2]) gtRow.cells[2].textContent = grandTotalPackets;
    
    centre.feeder_colleges.forEach((fc, idx) => {
      let colTotal = 0;
      centre.rows.forEach(r => {
        colTotal += r.college_counts?.[String(fc.code)] ?? 0;
      });
      const cellIdx = 3 + idx;
      if (gtRow.cells[cellIdx]) {
        gtRow.cells[cellIdx].textContent = colTotal;
      }
    });
  }
}

document.getElementById("saveEditsBtn").onclick = async () => {
  collectEdits();
  setStatus("Saving…", "loading");
  const res = await fetch(`${API}/table`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(window.CURRENT_TABLE)
  });
  const data = await res.json();
  if (!res.ok) { toast(`Error: ${data.error}`, "error"); setStatus("Error", "error"); return; }
  window.CURRENT_TABLE = data;
  setStatus("Saved", "success");
  toast("Edits saved and totals updated.", "ok");
  renderTable(data);
};

function collectEdits() {
  document.querySelectorAll("#tableContainer tbody tr[data-ci][data-ri]").forEach(tr => {
    const ci = parseInt(tr.dataset.ci);
    const ri = parseInt(tr.dataset.ri);
    const row = window.CURRENT_TABLE?.centres?.[ci]?.rows?.[ri];
    if (!row) return;

    tr.querySelectorAll("[data-field]").forEach(cell => {
      const field = cell.dataset.field;
      const val = cell.textContent.trim();
      if (field.startsWith("cc_")) {
        const code = field.replace("cc_", "");
        row.college_counts = row.college_counts || {};
        row.college_counts[code] = parseInt(val) || 0;
      } else if (field.startsWith("d")) {
        const d = cell.dataset.d;
        if (d) {
          row.breakdown = row.breakdown || {};
          row.breakdown[d] = parseInt(val) || 0;
        }
      }
    });
  });
}

// ============================================================
// STEP 6: EXPORT
// ============================================================
document.getElementById("backTo5").onclick = () => showStep(5);

document.getElementById("exportBtn").onclick = async () => {
  const meta = {
    university_name: document.getElementById("metaUniversity").value,
    exam_title: document.getElementById("metaExamTitle").value,
  };
  const statusEl = document.getElementById("exportStatus");
  statusEl.className = "export-status visible";
  statusEl.textContent = "Generating Excel file…";
  setStatus("Exporting…", "loading");

  try {
    // Collect latest edits before exporting
    if (window.CURRENT_TABLE) {
      collectEdits();
    }

    // Step 1: Save edits to the backend first so it has the latest table
    if (window.CURRENT_TABLE) {
      try {
        statusEl.textContent = "Saving latest edits to server…";
        const saveRes = await fetch(`${API}/table`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(window.CURRENT_TABLE)
        });
        if (saveRes.ok) {
          const savedData = await saveRes.json();
          window.CURRENT_TABLE = savedData;
        }
      } catch (saveErr) {
        // Non-fatal — we'll still try to export with the table in the body
        console.warn("Could not save edits before export:", saveErr);
      }
    }

    // Step 2: Try exporting with ONLY meta (let backend use its stored table).
    // This avoids sending a massive JSON payload that can time out.
    statusEl.textContent = "Generating Excel file…";
    let res = null;
    let exportWorked = false;

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 120000); // 2 minute timeout

      res = await fetch(`${API}/export`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ meta }),
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      exportWorked = res.ok;
    } catch (e1) {
      console.warn("Export without table body failed, will retry with full table:", e1.message);
    }

    // Step 3: If the lightweight request failed, retry sending the full table
    if (!exportWorked && window.CURRENT_TABLE) {
      try {
        statusEl.textContent = "Retrying export with full data…";
        const controller2 = new AbortController();
        const timeoutId2 = setTimeout(() => controller2.abort(), 120000);

        res = await fetch(`${API}/export`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ meta, table: window.CURRENT_TABLE }),
          signal: controller2.signal,
        });
        clearTimeout(timeoutId2);
        exportWorked = res.ok;
      } catch (e2) {
        console.error("Export with full table also failed:", e2.message);
      }
    }

    if (!res || !exportWorked) {
      let errMsg = "Export failed";
      if (res) {
        try {
          const data = await res.json();
          errMsg = data.error || errMsg;
        } catch (_) {
          errMsg = `Server error ${res.status} (${res.statusText || "Unknown error"})`;
        }
      } else {
        errMsg = "Could not connect to the server. Please check your internet connection and try again.";
      }
      statusEl.className = "export-status visible error";
      statusEl.textContent = `Error: ${errMsg}`;
      setStatus("Error", "error");
      return;
    }

    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "Distribution_Statement.xlsx";
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      a.remove();
      URL.revokeObjectURL(url);
    }, 100);
    statusEl.className = "export-status visible ok";
    statusEl.textContent = "✓ Downloaded Distribution_Statement.xlsx";
    setStatus("Done", "success");
    setBadge(6, "done");
    toast("Export successful!", "ok");
  } catch (e) {
    statusEl.className = "export-status visible error";
    statusEl.textContent = `Network error: ${e.message}. Please check your connection and try again.`;
    setStatus("Error", "error");
  }
};

// ============================================================
// RESET
// ============================================================
document.getElementById("resetBtn").onclick = async () => {
  if (!confirm("Reset all data? This clears uploads, matches, and the table.")) return;
  await fetch(`${API}/reset`, { method: "POST" });
  window.CURRENT_TABLE = null;
  SELECTION_DATA = null;
  document.getElementById("scResult").className = "result-box";
  document.getElementById("ecResult").className = "result-box";
  document.getElementById("scFileName").textContent = "No file selected";
  document.getElementById("ecFileName").textContent = "No file selected";
  [1,2,3,4,5,6].forEach(i => setBadge(i, ""));
  toast("Session reset.", "info");
  showStep(1);
};

// ============================================================
// INIT
// ============================================================
showStep(1);
setStatus("Ready", "idle");
