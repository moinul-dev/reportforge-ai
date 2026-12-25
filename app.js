"use strict";
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const SAMPLES = [
  "Solar power in Bangladesh",
  "বাংলাদেশে ফ্রিল্যান্সিংয়ের ভবিষ্যৎ",
  "How AI agents will change small business",
  "Electric vehicles: pros, cons and cost",
  "ঢাকার যানজট কমানোর উপায়",
  "Starting a YouTube channel in 2027",
];
const SECTION_LABELS = {
  en: { summary: "Executive Summary", findings: "Key Findings", details: "How It Works — In Detail",
        pros: "Pros", cons: "Cons", risks: "Risks & Limitations", recs: "Recommendations",
        steps: "Actionable Next Steps", final: "Final Summary", ai: "AI-generated research report" },
  bn: { summary: "সারসংক্ষেপ", findings: "মূল তথ্য", details: "বিস্তারিত আলোচনা",
        pros: "সুবিধা", cons: "অসুবিধা", risks: "ঝুঁকি ও সীমাবদ্ধতা", recs: "পরামর্শ",
        steps: "পরবর্তী পদক্ষেপ", final: "শেষ কথা", ai: "AI-তৈরি গবেষণা রিপোর্ট" },
};

let langChoice = "auto", depthChoice = "standard", current = null, loadingTimer = null;

function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.classList.add("show");
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), 2800);
}
function slugify(s) {
  return (s || "report").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "report";
}
function downloadBlob(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/* ---------- form wiring ---------- */
const topicEl = $("#topic");
topicEl.addEventListener("input", () => { $("#topicCount").textContent = topicEl.value.length + "/200"; });
$("#chips").innerHTML = SAMPLES.map((s) => `<button type="button" class="chip">${esc(s)}</button>`).join("");
$("#chips").addEventListener("click", (e) => {
  const b = e.target.closest(".chip"); if (!b) return;
  topicEl.value = b.textContent; topicEl.dispatchEvent(new Event("input")); topicEl.focus();
});
function segmented(id, attr, set) {
  $(id).addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    $(id).querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
    set(b.dataset[attr]);
  });
}
segmented("#langSeg", "lang", (v) => (langChoice = v));
segmented("#depthSeg", "depth", (v) => (depthChoice = v));

const LOAD_STEPS = [
  "Reading your topic…", "Outlining the report…", "Writing key findings…",
  "Weighing pros, cons and risks…", "Drafting recommendations…", "Polishing the final summary…",
];
function setLoading(on) {
  $("#loading").hidden = !on;
  $("#generateBtn").disabled = on;
  $("#generateBtn .gen-label").textContent = on ? "Forging…" : "Forge my report";
  clearInterval(loadingTimer);
  if (on) {
    let i = 0;
    const step = () => {
      $("#loadingStep").textContent = LOAD_STEPS[Math.min(i, LOAD_STEPS.length - 1)];
      $("#loadingFill").style.width = Math.min(8 + i * 16, 92) + "%"; i++;
    };
    step(); loadingTimer = setInterval(step, 2600);
  }
}
function showError(msg) {
  $("#errorText").textContent = msg;
  $("#errorBox").hidden = false;
}
$("#retryBtn").addEventListener("click", () => $("#forge").requestSubmit());

$("#forge").addEventListener("submit", async (e) => {
  e.preventDefault();
  const topic = topicEl.value.trim();
  if (topic.length < 3) { showError("Please enter a topic first (at least 3 characters)."); topicEl.focus(); return; }
  $("#errorBox").hidden = true;
  setLoading(true);
  const lang = langChoice === "auto" ? (/[\u0980-\u09FF]/.test(topic) ? "bn" : "en") : langChoice;
  try {
    const ctrl = new AbortController();
    const killer = setTimeout(() => ctrl.abort(), 120000);
    const res = await fetch("/api/report", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ topic, focus: $("#focus").value.trim(), lang, depth: depthChoice }),
      signal: ctrl.signal,
    });
    clearTimeout(killer);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || "Something went wrong. Please try again.");
    current = data;
    renderReport(data);
    saveHistory(data);
    $("#reportSection").scrollIntoView({ behavior: "smooth", block: "start" });
    toast("Report ready ✓");
  } catch (err) {
    showError(err.name === "AbortError"
      ? "This is taking too long. Please try again — Quick depth is fastest."
      : (err.message || "Network problem. Check your connection and try again."));
  } finally { setLoading(false); }
});

/* ---------- render ---------- */
function reportText(d) {
  const r = d.report, L = SECTION_LABELS[d.lang] || SECTION_LABELS.en;
  const parts = [r.title || d.topic, r.summary, ...r.keyFindings, ...r.details,
    ...r.pros, ...r.cons, ...r.risks, ...r.recommendations, ...r.nextSteps, r.finalSummary];
  return parts.join("\n");
}
function renderReport(d) {
  const r = d.report, L = SECTION_LABELS[d.lang] || SECTION_LABELS.en;
  const words = reportText(d).split(/\s+/).filter(Boolean).length;
  const mins = Math.max(1, Math.round(words / 160));
  const date = new Date(d.generatedAt || Date.now()).toLocaleDateString(
    d.lang === "bn" ? "bn-BD" : "en-GB", { day: "numeric", month: "long", year: "numeric" });
  $("#reportMeta").innerHTML =
    `<b>${words.toLocaleString()}</b> words · ~<b>${mins} min</b> read · ${esc(d.depth)} depth · ${d.lang === "bn" ? "বাংলা" : "English"}`;
  const li = (arr) => arr.map((x) => `<li>${esc(x)}</li>`).join("");
  const sec = (num, title, inner) =>
    `<section class="rsec"><div class="rsec-head"><span class="rsec-num">${num}</span><h3>${esc(title)}</h3></div>${inner}</section>`;
  $("#reportCard").innerHTML = `
    <p class="report-kicker">${esc(L.ai)} · ReportForge AI</p>
    <h2 class="report-title">${esc(r.title || d.topic)}</h2>
    <p class="report-sub">${esc(d.topic)}${d.focus ? " · " + esc(d.focus) : ""} · ${esc(date)}</p>
    ${r.keywords.length ? `<div class="keyword-row">${r.keywords.map((k) => `<span class="keyword">${esc(k)}</span>`).join("")}</div>` : ""}
    ${sec("01", L.summary, `<div class="summary-box"><p>${esc(r.summary)}</p></div>`)}
    ${sec("02", L.findings, `<ul>${li(r.keyFindings)}</ul>`)}
    ${sec("03", L.details, r.details.map((p) => `<p>${esc(p)}</p>`).join(""))}
    ${sec("04", L.pros + " / " + L.cons, `<div class="pros-cons">
        <div class="pc-box pc-pros"><h4>✓ ${esc(L.pros)}</h4><ul>${li(r.pros)}</ul></div>
        <div class="pc-box pc-cons"><h4>✕ ${esc(L.cons)}</h4><ul>${li(r.cons)}</ul></div></div>`)}
    ${sec("05", L.risks, `<ul>${li(r.risks)}</ul>`)}
    ${sec("06", L.recs, `<ul>${li(r.recommendations)}</ul>`)}
    ${sec("07", L.steps, `<ol>${li(r.nextSteps)}</ol>`)}
    ${sec("08", L.final, `<p>${esc(r.finalSummary)}</p>`)}
    <div class="report-foot"><span>ReportForge AI · reportforge-ai.pages.dev</span>
    <span>${d.lang === "bn" ? "AI-তৈরি — গুরুত্বপূর্ণ তথ্য যাচাই করুন" : "AI-generated — verify important facts"}</span></div>`;
  $("#reportSection").hidden = false;
}

/* ---------- exports ---------- */
function toMarkdown(d) {
  const r = d.report, L = SECTION_LABELS[d.lang] || SECTION_LABELS.en;
  const list = (a) => a.map((x) => "- " + x).join("\n");
  const num = (a) => a.map((x, i) => `${i + 1}. ${x}`).join("\n");
  return `# ${r.title || d.topic}\n\n> ${L.ai} · ReportForge AI · ${new Date(d.generatedAt).toISOString().slice(0, 10)}\n> Topic: ${d.topic}${d.focus ? " · Focus: " + d.focus : ""}\n\n` +
    `## ${L.summary}\n\n${r.summary}\n\n## ${L.findings}\n\n${list(r.keyFindings)}\n\n` +
    `## ${L.details}\n\n${r.details.join("\n\n")}\n\n## ${L.pros}\n\n${list(r.pros)}\n\n## ${L.cons}\n\n${list(r.cons)}\n\n` +
    `## ${L.risks}\n\n${list(r.risks)}\n\n## ${L.recs}\n\n${list(r.recommendations)}\n\n` +
    `## ${L.steps}\n\n${num(r.nextSteps)}\n\n## ${L.final}\n\n${r.finalSummary}\n\n---\nAI-generated — verify important facts before acting.\n`;
}
function toStandaloneHtml(d) {
  const md = toMarkdown(d);
  const body = md.split("\n").map((line) => {
    if (line.startsWith("# ")) return `<h1>${esc(line.slice(2))}</h1>`;
    if (line.startsWith("## ")) return `<h2>${esc(line.slice(3))}</h2>`;
    if (line.startsWith("- ")) return `<p class="li">• ${esc(line.slice(2))}</p>`;
    if (/^\d+\. /.test(line)) return `<p class="li">${esc(line)}</p>`;
    if (line.startsWith("> ")) return `<p class="meta">${esc(line.slice(2))}</p>`;
    if (line === "---") return "<hr>";
    return line.trim() ? `<p>${esc(line)}</p>` : "";
  }).join("\n");
  return `<!doctype html><html lang="${d.lang}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(d.report.title || d.topic)} — ReportForge AI</title>
<style>body{font-family:Georgia,'Hind Siliguri',serif;max-width:760px;margin:40px auto;padding:0 22px;color:#241c14;line-height:1.75;background:#fffaf0}
h1{font-size:34px;line-height:1.2}h2{margin-top:34px;border-top:2px solid #e3d7c0;padding-top:20px}
.meta{color:#8a7a63;font-size:14px}.li{margin:6px 0 6px 18px}hr{border:0;border-top:1px solid #e3d7c0;margin:30px 0}</style>
</head><body>${body}</body></html>`;
}

/* Minimal real .xlsx writer (OOXML zip, stored entries + CRC32) */
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c; }
  return t;
})();
function crc32(bytes) {
  let c = -1;
  for (let i = 0; i < bytes.length; i++) c = (c >>> 8) ^ CRC_TABLE[(c ^ bytes[i]) & 0xff];
  return (c ^ -1) >>> 0;
}
function zipStore(files) {
  const enc = new TextEncoder(); const chunks = []; const central = []; let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name); const data = typeof f.data === "string" ? enc.encode(f.data) : f.data;
    const crc = crc32(data);
    const head = new DataView(new ArrayBuffer(30));
    head.setUint32(0, 0x04034b50, true); head.setUint16(4, 20, true);
    head.setUint16(6, 0x0800, true); head.setUint16(8, 0, true);
    head.setUint32(14, crc, true); head.setUint32(18, data.length, true); head.setUint32(22, data.length, true);
    head.setUint16(26, name.length, true);
    chunks.push(new Uint8Array(head.buffer), name, data);
    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true);
    cen.setUint16(8, 0x0800, true); cen.setUint32(16, crc, true);
    cen.setUint32(20, data.length, true); cen.setUint32(24, data.length, true);
    cen.setUint16(28, name.length, true); cen.setUint32(42, offset, true);
    central.push(new Uint8Array(cen.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const cenSize = central.reduce((a, c) => a + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, cenSize, true); end.setUint32(16, offset, true);
  return new Blob([...chunks, ...central, new Uint8Array(end.buffer)],
    { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}
function toXlsx(d) {
  const r = d.report, L = SECTION_LABELS[d.lang] || SECTION_LABELS.en;
  const rows = [["Section", "Content"],
    ["Title", r.title || d.topic], ["Topic", d.topic], ["Focus", d.focus || ""],
    ["Language", d.lang === "bn" ? "Bangla" : "English"], ["Depth", d.depth],
    ["Generated", new Date(d.generatedAt).toISOString().slice(0, 10)],
    [L.summary, r.summary],
    ...r.keyFindings.map((x, i) => [`${L.findings} ${i + 1}`, x]),
    ...r.details.map((x, i) => [`${L.details} ${i + 1}`, x]),
    ...r.pros.map((x, i) => [`${L.pros} ${i + 1}`, x]),
    ...r.cons.map((x, i) => [`${L.cons} ${i + 1}`, x]),
    ...r.risks.map((x, i) => [`${L.risks} ${i + 1}`, x]),
    ...r.recommendations.map((x, i) => [`${L.recs} ${i + 1}`, x]),
    ...r.nextSteps.map((x, i) => [`${L.steps} ${i + 1}`, x]),
    [L.final, r.finalSummary],
    ["Note", "AI-generated by ReportForge AI — verify important facts."]];
  const col = (i) => String.fromCharCode(65 + i);
  const sheetRows = rows.map((row, ri) =>
    `<row r="${ri + 1}">` + row.map((cell, ci) =>
      `<c r="${col(ci)}${ri + 1}" t="inlineStr"${ri === 0 ? ' s="1"' : ""}><is><t xml:space="preserve">${esc(cell)}</t></is></c>`).join("") + "</row>").join("");
  const files = [
    { name: "[Content_Types].xml", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>` },
    { name: "_rels/.rels", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { name: "xl/workbook.xml", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Report" sheetId="1" r:id="rId1"/></sheets></workbook>` },
    { name: "xl/_rels/workbook.xml.rels", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
    { name: "xl/styles.xml", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF14100C"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>` },
    { name: "xl/worksheets/sheet1.xml", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols><col min="1" max="1" width="30"/><col min="2" max="2" width="110"/></cols><sheetData>${sheetRows}</sheetData></worksheet>` },
  ];
  return zipStore(files);
}

async function downloadPdf() {
  if (!current) return;
  const btn = $("#dlPdf"); btn.disabled = true; btn.textContent = "Making PDF…";
  try {
    if (window.__jspdfReady) await window.__jspdfReady;
    if (!window.html2canvas || !window.jspdf) throw new Error("pdf-lib");
    const card = $("#reportCard");
    const canvas = await window.html2canvas(card, { scale: 2, backgroundColor: "#fffaf0", useCORS: true });
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
    const pageW = 210, pageH = 297, margin = 10;
    const imgW = pageW - margin * 2;
    const imgH = (canvas.height * imgW) / canvas.width;
    const pageContentH = pageH - margin * 2;
    let rendered = 0, page = 0;
    while (rendered < imgH - 0.5) {
      if (page > 0) pdf.addPage();
      // slice the canvas per page so text is never cut mid-line across pages visually worse than needed
      const sliceHmm = Math.min(pageContentH, imgH - rendered);
      const sliceHpx = Math.floor((sliceHmm / imgH) * canvas.height);
      const yPx = Math.floor((rendered / imgH) * canvas.height);
      const slice = document.createElement("canvas");
      slice.width = canvas.width; slice.height = Math.max(1, sliceHpx);
      slice.getContext("2d").drawImage(canvas, 0, yPx, canvas.width, sliceHpx, 0, 0, canvas.width, sliceHpx);
      pdf.addImage(slice.toDataURL("image/jpeg", 0.92), "JPEG", margin, margin, imgW, sliceHmm);
      rendered += sliceHmm; page++;
      if (page > 30) break;
    }
    pdf.save(slugify(current.report.title || current.topic) + "-report.pdf");
    toast("PDF downloaded ✓");
  } catch {
    toast("PDF maker could not load — opening Print, choose “Save as PDF”.");
    setTimeout(() => window.print(), 600);
  } finally { btn.disabled = false; btn.textContent = "⬇ PDF"; }
}

$("#dlPdf").addEventListener("click", downloadPdf);
$("#dlXlsx").addEventListener("click", () => {
  if (!current) return;
  downloadBlob(toXlsx(current), slugify(current.report.title || current.topic) + "-report.xlsx");
  toast("Excel downloaded ✓");
});
$("#dlMd").addEventListener("click", () => {
  if (!current) return;
  downloadBlob(new Blob([toMarkdown(current)], { type: "text/markdown;charset=utf-8" }),
    slugify(current.report.title || current.topic) + "-report.md");
  toast("Markdown downloaded ✓");
});
$("#dlHtml").addEventListener("click", () => {
  if (!current) return;
  downloadBlob(new Blob([toStandaloneHtml(current)], { type: "text/html;charset=utf-8" }),
    slugify(current.report.title || current.topic) + "-report.html");
  toast("HTML downloaded ✓");
});
$("#copyBtn").addEventListener("click", async () => {
  if (!current) return;
  try { await navigator.clipboard.writeText(toMarkdown(current)); toast("Report copied ✓"); }
  catch { toast("Copy blocked by the browser — use Markdown download instead."); }
});
$("#printBtn").addEventListener("click", () => window.print());

/* ---------- history (localStorage only) ---------- */
const HIST_KEY = "reportforge_history_v1";
function loadHistory() { try { return JSON.parse(localStorage.getItem(HIST_KEY)) || []; } catch { return []; } }
function saveHistory(d) {
  const list = loadHistory().filter((x) => !(x.topic === d.topic && x.generatedAt === d.generatedAt));
  list.unshift(d);
  try { localStorage.setItem(HIST_KEY, JSON.stringify(list.slice(0, 12))); } catch { /* storage full */ }
  renderHistory();
}
function renderHistory() {
  const list = loadHistory();
  $("#historySection").hidden = list.length === 0;
  $("#historyList").innerHTML = list.map((d, i) => `
    <div class="hist-card" role="button" tabindex="0" data-i="${i}">
      <button type="button" class="hist-del" data-del="${i}" aria-label="Delete this report">✕</button>
      <h3>${esc(d.report.title || d.topic)}</h3>
      <p>${esc(d.report.summary)}</p>
      <div class="hist-meta">${esc(d.topic)} · ${d.lang === "bn" ? "বাংলা" : "EN"} · ${esc(d.depth)} · ${new Date(d.generatedAt).toLocaleDateString()}</div>
    </div>`).join("");
}
$("#historyList").addEventListener("click", (e) => {
  const del = e.target.closest("[data-del]");
  const list = loadHistory();
  if (del) {
    list.splice(Number(del.dataset.del), 1);
    localStorage.setItem(HIST_KEY, JSON.stringify(list));
    renderHistory(); toast("Removed from history");
    return;
  }
  const card = e.target.closest(".hist-card"); if (!card) return;
  current = list[Number(card.dataset.i)];
  if (current) {
    renderReport(current);
    $("#reportSection").scrollIntoView({ behavior: "smooth" });
  }
});
$("#clearHistory").addEventListener("click", () => {
  localStorage.removeItem(HIST_KEY); renderHistory(); toast("History cleared");
});
renderHistory();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}
