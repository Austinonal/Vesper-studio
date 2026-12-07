"use strict";

function qrModel(text) {
  const bytes = new TextEncoder().encode(text);
  if (!bytes.length || bytes.length > 1200) throw Error("Enter between 1 and 1,200 UTF-8 bytes.");
  const code = new VesperQR(-1, 0); // Medium error correction.
  code.addData(String.fromCharCode(...bytes));
  code.make();
  return code;
}

function qrLab() {
  const input = el("textarea");
  input.maxLength = 1200;
  input.placeholder = "Text or URL";
  const preview = el("div");
  preview.setAttribute("aria-live", "polite");
  input.oninput = () => preview.replaceChildren();
  const generate = action("Generate QR code", guarded(() => {
    const qr = qrModel(input.value);
    const scale = 8;
    const canvas = el("canvas");
    canvas.width = canvas.height = (qr.moduleCount + 8) * scale;
    canvas.style.width = "min(100%, 280px)";
    canvas.setAttribute("aria-label", "Generated QR code");
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "black";
    for (let row = 0; row < qr.moduleCount; row++) {
      for (let col = 0; col < qr.moduleCount; col++) {
        if (qr.isDark(row,col)) ctx.fillRect((col+4)*scale,(row+4)*scale,scale,scale);
      }
    }
    const download = action("Download PNG", () => canvas.toBlob(blob => {
      if (blob) saveBlob(blob,"vesper-qr.png");
    }));
    preview.replaceChildren(canvas, download);
  }));
  dialog("QR code studio", label("Text or URL", input), generate, preview);
  input.focus();
}

function compareLab() {
  const before = el("textarea");
  const after = el("textarea");
  before.maxLength = after.maxLength = 30000;
  before.value = (selected()?.body || "").slice(0,30000);
  after.value = before.value;
  const preview = el("div");
  preview.setAttribute("aria-live", "polite");
  before.oninput = after.oninput = () => preview.replaceChildren();
  const compare = action("Compare drafts", guarded(() => {
    const parts = Diff.diffWordsWithSpace(before.value,after.value,{timeout:350});
    if (!parts) throw Error("Compare a shorter excerpt.");
    if (!parts.some(p => p.added || p.removed)) {
      preview.replaceChildren(el("p","","The drafts are identical."));
      return;
    }
    const text = el("pre");
    for (const p of parts) {
      const span = el(p.added ? "ins" : p.removed ? "del" : "span", "", p.value);
      if (p.added || p.removed) span.style.color = p.added ? "var(--mint)" : "var(--amber)";
      text.append(span);
    }
    const save = action("Save revised draft as note", () => {
      $("dialog").close();
      addObject("note","Revised draft",after.value);
    });
    preview.replaceChildren(el("p","","Underlined text was added. Struck-through text was removed."),text,save);
  }));
  dialog("Compare drafts",label("Original",before),label("Revision",after),compare,preview);
}

function ossLab() {
  dialog("Creative tools",action("QR code studio",qrLab),action("Compare drafts",compareLab));
}
