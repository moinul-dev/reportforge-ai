// jsPDF 2.5.1 (MIT) is vendored in 4 same-origin parts (jspdf.p1..p4.txt)
// because the single 364KB file exceeds the deploy upload argument limit.
// Reassembled byte-for-byte here; window.__jspdfReady resolves when loaded.
window.__jspdfReady = (async () => {
  const parts = ["lib/jspdf.p1.txt", "lib/jspdf.p2.txt", "lib/jspdf.p3.txt", "lib/jspdf.p4.txt"];
  const bufs = await Promise.all(parts.map(async (p) => {
    const r = await fetch(p);
    if (!r.ok) throw new Error("jspdf part " + p);
    return new Uint8Array(await r.arrayBuffer());
  }));
  const total = bufs.reduce((s, b) => s + b.length, 0);
  const all = new Uint8Array(total);
  let off = 0;
  for (const b of bufs) { all.set(b, off); off += b.length; }
  const url = URL.createObjectURL(new Blob([all], { type: "text/javascript" }));
  await new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = url;
    s.onload = () => { URL.revokeObjectURL(url); resolve(); };
    s.onerror = reject;
    document.head.appendChild(s);
  });
  return window.jspdf;
})().catch(() => null);
