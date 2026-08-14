// Configurable API base URL: defaults to live Render URL unless running local server on port 5000
const API = window.API_BASE_URL || (
  (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1") && window.location.port === "5000"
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
  badge.className = `step-badge ${type}`;
}

// ============================================================
// NAVIGATION
// ============================================================
const BREADCRUMBS = {
  1: "Upload Files",
  2: "Match Colleges",
  3: "Rules & Config",
  4: "Review & Edit",
  5: "Export"
};

function showStep(n) {
  document.querySelectorAll(".panel").forEach(p => p.classList.add("hidden"));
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
function setupDropZone(dropZoneId, inputId, fileNameId) {
  const zone = document.getElementById(dropZoneId);
  const input = document.getElementById(inputId);
  const label = document.getElementById(fileNameId);

  zone.addEventListener("click", () => input.click());
  zone.addEventListener("dragover", e => { e.preventDefault(); zone.classList.add("drag-over"); });
  zone.addEventListener("dragleave", () => zone.classList.remove("drag-over"));
  zone.addEventListener("drop", e => {
    e.preventDefault();
    zone.classList.remove("drag-over");
    if (e.dataTransfer.files.length) {
      input.files = e.dataTransfer.files;
      label.textContent = e.dataTransfer.files[0].name;
      label.classList.add("selected");
    }
  });
  input.addEventListener("change", () => {
    if (input.files.length) {
      label.textContent = input.files[0].name;
      label.classList.add("selected");
    }
  });
}

setupDropZone("scDropZone", "scFile", "scFileName");
setupDropZone("ecDropZone", "ecFile", "ecFileName");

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
    document.getElementById("ecResult").className = "result-box visible ok";
    document.getElementById("ecResult").textContent =
      `✓ Parsed ${data.num_centres} exam centres.${warns}`;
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

  for (const [suffix, byLen] of Object.entries(rules.paper_labels)) {
    const block = document.createElement("div");
    block.className = "suffix-block";
    let runsHtml = "";
    for (const [len, labels] of Object.entries(byLen)) {
      runsHtml += `
        <div class="run-row">
          <span>${len} paper(s):</span>
          <input type="text" data-suffix="${suffix}" data-len="${len}" value="${labels.join(", ")}">
        </div>`;
    }
    block.innerHTML = `
      <div class="suffix-header">
        <span class="suffix-label">${suffix}</span>
        <span class="suffix-category">${categories[suffix] || ""}</span>
      </div>
      ${runsHtml}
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

  document.querySelectorAll("#rulesEditor input").forEach(inp => {
    const suffix = inp.dataset.suffix, len = inp.dataset.len;
    const labels = inp.value.split(",").map(s => s.trim()).filter(Boolean);
    if (rules.paper_labels[suffix]) rules.paper_labels[suffix][len] = labels;
  });

  rules.packet_calc.mode = document.getElementById("packetMode").value;
  rules.packet_calc.denominations = document.getElementById("packetDenoms").value
    .split(",").map(s => parseInt(s.trim())).filter(n => !isNaN(n));

  await fetch(`${API}/rules`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(rules)
  });
  toast("Rules saved successfully.", "ok");
  setBadge(3, "done");
};

document.getElementById("buildBtn").onclick = async () => {
  setStatus("Building table…", "loading");
  document.getElementById("buildBtn").innerHTML = `<span class="spinner"></span> Building…`;
  try {
    const res = await fetch(`${API}/build`, { method: "POST" });
    const data = await res.json();
    if (!res.ok) { toast(`Error: ${data.error}`, "error"); setStatus("Error", "error"); return; }
    window.CURRENT_TABLE = data;
    setStatus("Table ready", "success");
    setBadge(3, "done");
    toast("Distribution table built successfully!", "ok");
    renderTable(data);
    showStep(4);
  } finally {
    document.getElementById("buildBtn").innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg> Build Distribution Table <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="9 18 15 12 9 6"/></svg>`;
  }
};

// ============================================================
// STEP 4: REVIEW/EDIT
// ============================================================
document.getElementById("backTo3").onclick = () => showStep(3);
document.getElementById("toStep5").onclick = () => showStep(5);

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
          <th style="min-width:180px">Subject</th>
          <th>Paper</th>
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

    let prevSubjectCode = null;
    centre.rows.forEach((r, ri) => {
      const tr = document.createElement("tr");
      tr.dataset.ci = ci;
      tr.dataset.ri = ri;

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

      tr.innerHTML = `
        <td class="num">${r.sl_no}</td>
        <td>${r.subject_name || ""}</td>
        <td style="font-family:var(--font-mono);font-size:12px;">${r.paper_label}</td>
        ${breakdownHtml}
        <td class="num total-copies">${r.copies}</td>
        <td class="num total-pkts">${r.packets}</td>
        ${feederTds}
      `;
      tbody.appendChild(tr);
      prevSubjectCode = r.subject_code;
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
    container.appendChild(block);
  });

  setBadge(4, "done");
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

// Live recalculate on edit
document.getElementById("tableContainer").addEventListener("input", e => {
  const td = e.target;
  if (!td.dataset.field) return;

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
        if (nextRow.subject_code !== row.subject_code) break;
        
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
});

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
// STEP 5: EXPORT
// ============================================================
document.getElementById("backTo4").onclick = () => showStep(4);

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
    const res = await fetch(`${API}/export`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ meta, table: window.CURRENT_TABLE })

    });
    if (!res.ok) {
      let errMsg = "Export failed";
      try {
        const data = await res.json();
        errMsg = data.error || errMsg;
      } catch (_) {
        errMsg = `Server error ${res.status} (${res.statusText || "Bad Request"})`;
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
    a.remove();
    statusEl.className = "export-status visible ok";
    statusEl.textContent = "✓ Downloaded Distribution_Statement.xlsx";
    setStatus("Done", "success");
    setBadge(5, "done");
    toast("Export successful!", "ok");
  } catch (e) {
    statusEl.className = "export-status visible error";
    statusEl.textContent = `Network error: ${e.message}`;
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
  document.getElementById("scResult").className = "result-box";
  document.getElementById("ecResult").className = "result-box";
  document.getElementById("scFileName").textContent = "No file selected";
  document.getElementById("ecFileName").textContent = "No file selected";
  [1,2,3,4,5].forEach(i => setBadge(i, ""));
  toast("Session reset.", "info");
  showStep(1);
};

// ============================================================
// INIT
// ============================================================
showStep(1);
setStatus("Ready", "idle");
