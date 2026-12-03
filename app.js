(() => {
  "use strict";

  const root = document.querySelector("[data-heic-app]");
  if (!root) return;

  const format = String(root.dataset.format || "jpg").toLowerCase();
  const mime = String(root.dataset.mime || "image/jpeg");
  const extension = String(root.dataset.ext || format);
  const lossless = root.dataset.lossless === "true";
  const maxFileSize = 200 * 1024 * 1024;
  const maxPixels = 120_000_000;

  const input = root.querySelector("[data-heic-input]");
  const dropzone = root.querySelector("[data-heic-dropzone]");
  const qualityInput = root.querySelector("[data-heic-quality]");
  const qualityValue = root.querySelector("[data-heic-quality-value]");
  const status = root.querySelector("[data-heic-status]");
  const results = root.querySelector("[data-heic-results]");
  const list = root.querySelector("[data-heic-list]");
  const summary = root.querySelector("[data-heic-summary]");
  const downloadAll = root.querySelector("[data-heic-download-all]");
  const clearButton = root.querySelector("[data-heic-clear]");
  const reconvertButton = root.querySelector("[data-heic-reconvert]");
  const compare = root.querySelector("[data-heic-compare]");
  const compareName = root.querySelector("[data-heic-compare-name]");
  const compareBefore = root.querySelector("[data-heic-compare-before]");
  const compareAfter = root.querySelector("[data-heic-compare-after]");
  const compareStage = root.querySelector("[data-heic-compare-stage]");
  const compareSplit = root.querySelector("[data-heic-compare-split]");
  const compareStats = root.querySelector("[data-heic-compare-stats]");

  if (!input || !dropzone || !results || !list) return;

  const state = {
    files: [],
    running: false,
    selectedId: null,
    dragDepth: 0,
    nextId: 1,
  };

  let heicToPromise = null;

  const loadHeicTo = () => {
    if (!heicToPromise) {
      heicToPromise = import("./vendor/heic-to.csp.min.js?v=1.6.7").then((module) => {
        if (typeof module.heicTo !== "function") throw new Error("The HEIC decoder did not load.");
        return module.heicTo;
      });
    }
    return heicToPromise;
  };

  const quality = () => (lossless ? 1 : Math.min(1, Math.max(0.6, Number(qualityInput?.value || 85) / 100)));
  const qualityLabel = () => (lossless ? "Lossless" : `${Math.round(quality() * 100)}%`);

  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[char]);

  const formatBytes = (bytes) => {
    if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
    const units = ["B", "KB", "MB", "GB"];
    const index = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
    const value = bytes / 1024 ** index;
    return `${value >= 10 || index === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[index]}`;
  };

  const isHeic = (file) => /\.(heic|heif)$/i.test(file.name) || /^image\/(heic|heif|heic-sequence|heif-sequence)$/i.test(file.type || "");

  const uniqueOutputName = (item) => {
    const base = String(item.file.name || "photo").replace(/\.[^.]+$/u, "").replace(/[\\/:*?"<>|\u0000-\u001f]+/gu, "-").trim().slice(0, 100) || "photo";
    const used = new Set(state.files.filter((candidate) => candidate !== item && candidate.outputName).map((candidate) => candidate.outputName.toLowerCase()));
    let name = `${base}.${extension}`;
    let suffix = 2;
    while (used.has(name.toLowerCase())) {
      name = `${base}-${suffix}.${extension}`;
      suffix += 1;
    }
    return name;
  };

  const setStatus = (message, tone = "") => {
    if (!status) return;
    status.textContent = message;
    if (tone) status.dataset.tone = tone;
    else delete status.dataset.tone;
  };

  const revoke = (url) => {
    if (url) URL.revokeObjectURL(url);
  };

  const updateQualityLabel = () => {
    if (qualityValue) qualityValue.textContent = qualityLabel();
  };

  const canvasToBlob = (canvas, type = mime, qualityValue = quality()) => new Promise((resolve) => {
    canvas.toBlob(resolve, type, qualityValue);
  });

  const normalizeError = (error) => {
    const message = error instanceof Error ? error.message : String(error || "");
    if (/memory|allocation|too large/i.test(message)) return "This photo is too large for this browser. Try converting it one at a time.";
    if (/libheif|heif|decode|invalid|unsupported/i.test(message)) return "This HEIC file could not be decoded. It may be damaged or use an unsupported variant.";
    if (/webp/i.test(message)) return "This browser cannot encode WebP. Try the latest Chrome, Edge, Firefox, or Safari.";
    return message || "Conversion failed. Try another file.";
  };

  const setProgress = (item, progress) => {
    item.progress = progress;
    const bar = list?.querySelector(`[data-progress-for="${item.id}"] > span`);
    if (bar) bar.style.width = `${progress}%`;
  };

  const convertFile = async (item) => {
    item.status = "converting";
    item.error = "";
    item.progress = 8;
    render();

    try {
      setStatus("Loading the on-device HEIC decoder…");
      setProgress(item, 18);
      const heicTo = await loadHeicTo();
      setProgress(item, 32);
      const bitmap = await heicTo({ blob: item.file, type: "bitmap" });
      const width = Number(bitmap.width || 0);
      const height = Number(bitmap.height || 0);
      if (!width || !height) throw new Error("The decoded image has no dimensions.");
      if (width * height > maxPixels) throw new Error("This photo is too large for this browser. Try a smaller image.");

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d", { alpha: mime !== "image/jpeg" });
      if (!context) throw new Error("This browser could not create a canvas for the conversion.");
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = "high";
      if (mime === "image/jpeg") {
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, width, height);
      }
      context.drawImage(bitmap, 0, 0, width, height);
      if (typeof bitmap.close === "function") bitmap.close();

      setProgress(item, 48);
      const previewBlob = await canvasToBlob(canvas, "image/jpeg", 0.92);
      if (!(previewBlob instanceof Blob)) throw new Error("The browser could not create a preview.");
      revoke(item.previewUrl);
      item.previewUrl = URL.createObjectURL(previewBlob);

      setProgress(item, 76);
      const outputBlob = await canvasToBlob(canvas, mime, quality());
      if (!(outputBlob instanceof Blob)) throw new Error("The browser could not encode this image.");
      if (outputBlob.type && outputBlob.type !== mime) throw new Error(`This browser cannot encode ${format.toUpperCase()} images.`);

      revoke(item.outputUrl);
      item.outputBlob = outputBlob;
      item.outputUrl = URL.createObjectURL(outputBlob);
      item.width = width;
      item.height = height;
      item.outputSize = outputBlob.size;
      item.outputName = uniqueOutputName(item);
      item.status = "done";
      item.progress = 100;
      item.error = "";
      if (!state.selectedId) state.selectedId = item.id;
    } catch (error) {
      item.status = "error";
      item.error = normalizeError(error);
      item.progress = 100;
    }
  };

  const processQueue = async () => {
    if (state.running) return;
    state.running = true;
    results.setAttribute("aria-busy", "true");

    while (true) {
      const next = state.files.find((item) => item.status === "queued");
      if (!next) break;
      setStatus(`Converting ${next.file.name} — ${state.files.filter((item) => item.status === "done" || item.status === "error").length + 1} of ${state.files.length}.`);
      await convertFile(next);
      render();
    }

    state.running = false;
    results.removeAttribute("aria-busy");
    updateStatus();
  };

  const addFiles = (fileList) => {
    if (!fileList?.length) return;
    const incoming = Array.from(fileList);
    const accepted = [];
    const rejected = [];
    const existing = new Set(state.files.map((item) => `${item.file.name}:${item.file.size}:${item.file.lastModified}`));

    for (const file of incoming) {
      if (!isHeic(file)) {
        rejected.push(`${file.name} is not a HEIC or HEIF file.`);
        continue;
      }
      if (file.size > maxFileSize) {
        rejected.push(`${file.name} is larger than 200 MB.`);
        continue;
      }
      const key = `${file.name}:${file.size}:${file.lastModified}`;
      if (existing.has(key)) continue;
      existing.add(key);
      const item = {
        id: `heic-${state.nextId++}`,
        file,
        status: "queued",
        progress: 0,
        previewUrl: "",
        outputUrl: "",
        outputBlob: null,
        outputName: "",
        outputSize: 0,
        width: 0,
        height: 0,
        error: "",
      };
      state.files.push(item);
      accepted.push(item);
    }

    if (!accepted.length && !rejected.length) {
      setStatus("Those files are already in the queue.", "error");
      return;
    }

    render();
    if (accepted.length) {
      setStatus(`${accepted.length} ${accepted.length === 1 ? "file" : "files"} added. Conversion starts on this device.`);
      processQueue();
    }
    if (rejected.length) setStatus(rejected.join(" "), "error");
  };

  const updateStatus = () => {
    const done = state.files.filter((item) => item.status === "done").length;
    const failed = state.files.filter((item) => item.status === "error").length;
    const pending = state.files.filter((item) => item.status === "queued" || item.status === "converting").length;
    if (state.running || pending) {
      setStatus(`Converting on this device — ${done} done${failed ? `, ${failed} failed` : ""}${pending ? `, ${pending} remaining` : ""}.`);
      return;
    }
    if (!state.files.length) {
      setStatus("No files selected. Your photos stay in this browser tab.");
      return;
    }
    if (failed) {
      setStatus(`${done} converted, ${failed} failed. Check the file notes below.`, failed ? "error" : "");
      return;
    }
    setStatus(`${done} ${done === 1 ? "photo" : "photos"} ready. Download individually or as one ZIP.`, "success");
  };

  const selectFile = (id) => {
    const item = state.files.find((candidate) => candidate.id === id && candidate.status === "done");
    if (!item) return;
    state.selectedId = id;
    render();
  };

  const renderCompare = () => {
    if (!compare) return;
    const item = state.files.find((candidate) => candidate.id === state.selectedId && candidate.status === "done");
    if (!item || !compareBefore || !compareAfter || !compareStage) {
      compare.hidden = true;
      return;
    }

    compare.hidden = false;
    compareBefore.src = item.previewUrl;
    compareAfter.src = item.outputUrl;
    compareStage.style.setProperty("--aspect", `${item.width} / ${item.height}`);
    if (compareSplit) {
      compareSplit.value = "50";
      compareStage.style.setProperty("--split", "50%");
    }
    if (compareName) compareName.textContent = item.outputName;
    if (compareStats) {
      const saving = item.file.size > 0 ? Math.round((1 - item.outputSize / item.file.size) * 100) : 0;
      compareStats.innerHTML = `
        <div><dt>Dimensions</dt><dd>${item.width} × ${item.height}</dd></div>
        <div><dt>Output size</dt><dd>${escapeHtml(formatBytes(item.outputSize))}</dd></div>
        <div><dt>Original size</dt><dd>${escapeHtml(formatBytes(item.file.size))}</dd></div>
        <div><dt>Size change</dt><dd>${saving >= 0 ? `${saving}% smaller` : `${Math.abs(saving)}% larger`}</dd></div>`;
    }
  };

  const render = (skipCompare = false) => {
    const hasFiles = state.files.length > 0;
    results.hidden = !hasFiles;
    if (!hasFiles) {
      if (compare) compare.hidden = true;
      return;
    }

    const done = state.files.filter((item) => item.status === "done");
    const failed = state.files.filter((item) => item.status === "error");
    const totalOutput = done.reduce((total, item) => total + item.outputSize, 0);
    if (summary) {
      const totalInput = state.files.reduce((total, item) => total + item.file.size, 0);
      summary.textContent = `${done.length} of ${state.files.length} converted · ${formatBytes(totalOutput)} output from ${formatBytes(totalInput)} input${failed.length ? ` · ${failed.length} failed` : ""}`;
    }
    if (downloadAll) {
      downloadAll.disabled = done.length === 0;
      downloadAll.textContent = done.length ? `Download ZIP (${done.length})` : "Download ZIP";
    }
    if (reconvertButton) reconvertButton.disabled = state.running || !state.files.length;

    list.innerHTML = state.files.map((item) => {
      const isSelected = item.id === state.selectedId;
      const statusText = item.status === "done"
        ? "Done"
        : item.status === "error"
          ? item.error
          : item.status === "converting"
            ? "Converting on this device…"
            : "Queued";
      const outputMeta = item.status === "done"
        ? `<span class="ok">${escapeHtml(item.outputName)}</span><span>${escapeHtml(formatBytes(item.outputSize))}</span><span>${item.width} × ${item.height}</span>`
        : item.status === "error"
          ? `<span class="err">${escapeHtml(statusText)}</span>`
          : `<span>${escapeHtml(formatBytes(item.file.size))}</span><span>${escapeHtml(statusText)}</span>`;
      const thumb = item.previewUrl
        ? `<img src="${escapeHtml(item.previewUrl)}" alt="" loading="lazy" decoding="async">`
        : `<span>${escapeHtml(format.toUpperCase())}</span>`;
      const actions = item.status === "done"
        ? `<button class="heic-mini-button" type="button" data-action="compare" data-id="${escapeHtml(item.id)}">Compare</button>
           <button class="heic-mini-button" type="button" data-action="download" data-id="${escapeHtml(item.id)}">Download</button>
           <button class="heic-mini-button" type="button" data-action="remove" data-id="${escapeHtml(item.id)}" aria-label="Remove ${escapeHtml(item.file.name)}">Remove</button>`
        : `<button class="heic-mini-button" type="button" data-action="remove" data-id="${escapeHtml(item.id)}" aria-label="Remove ${escapeHtml(item.file.name)}">Remove</button>`;
      const progress = item.status === "converting" || item.status === "queued"
        ? `<div class="heic-progress" data-progress-for="${escapeHtml(item.id)}"><span style="width: ${Math.max(4, item.progress)}%"></span></div>`
        : "";
      return `
        <article class="heic-file${isSelected ? " is-selected" : ""}" data-heic-file data-id="${escapeHtml(item.id)}">
          <div class="heic-thumb">${thumb}</div>
          <div class="heic-file-copy">
            <span class="heic-file-name" title="${escapeHtml(item.file.name)}">${escapeHtml(item.file.name)}</span>
            <div class="heic-file-meta">${outputMeta}</div>
            ${progress}
          </div>
          <div class="heic-file-actions">${actions}</div>
        </article>`;
    }).join("");

    if (!skipCompare) renderCompare();
  };

  const downloadBlob = (blob, name) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
  };

  const downloadOne = (id) => {
    const item = state.files.find((candidate) => candidate.id === id && candidate.outputBlob);
    if (item) downloadBlob(item.outputBlob, item.outputName);
  };

  const downloadZip = async () => {
    const done = state.files.filter((item) => item.status === "done" && item.outputBlob);
    if (!done.length) return;
    if (!window.fflate?.zipSync) {
      setStatus("The ZIP helper did not load. Refresh the page and try again.", "error");
      return;
    }
    setStatus(`Packing ${done.length} ${done.length === 1 ? "photo" : "photos"} into a ZIP…`);
    downloadAll.disabled = true;
    try {
      const entries = {};
      for (const item of done) {
        entries[item.outputName] = new Uint8Array(await item.outputBlob.arrayBuffer());
      }
      const zip = window.fflate.zipSync(entries, { level: 0 });
      downloadBlob(new Blob([zip], { type: "application/zip" }), `heic-to-${format}-${new Date().toISOString().slice(0, 10)}.zip`);
      setStatus(`${done.length} ${done.length === 1 ? "photo" : "photos"} packed into one ZIP.`, "success");
    } catch (error) {
      setStatus(normalizeError(error), "error");
    } finally {
      downloadAll.disabled = false;
    }
  };

  const removeFile = (id) => {
    const index = state.files.findIndex((item) => item.id === id);
    if (index < 0) return;
    const [item] = state.files.splice(index, 1);
    revoke(item.previewUrl);
    revoke(item.outputUrl);
    if (state.selectedId === id) state.selectedId = state.files.find((candidate) => candidate.status === "done")?.id || null;
    render();
    updateStatus();
  };

  const clearAll = () => {
    state.files.forEach((item) => {
      revoke(item.previewUrl);
      revoke(item.outputUrl);
    });
    state.files = [];
    state.selectedId = null;
    state.running = false;
    render();
    setStatus("No files selected. Your photos stay in this browser tab.");
  };

  const reconvertAll = () => {
    if (state.running) return;
    state.files.forEach((item) => {
      revoke(item.outputUrl);
      item.outputUrl = "";
      item.outputBlob = null;
      item.outputName = "";
      item.outputSize = 0;
      item.status = "queued";
      item.progress = 0;
      item.error = "";
    });
    state.selectedId = null;
    render();
    processQueue();
  };

  input.addEventListener("change", () => {
    addFiles(input.files);
    input.value = "";
  });

  dropzone.addEventListener("click", () => input.click());
  dropzone.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      input.click();
    }
  });

  for (const eventName of ["dragenter", "dragover"]) {
    dropzone.addEventListener(eventName, (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (eventName === "dragenter") state.dragDepth += 1;
      dropzone.classList.add("is-dragging");
      if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
    });
  }

  dropzone.addEventListener("dragleave", (event) => {
    event.preventDefault();
    state.dragDepth = Math.max(0, state.dragDepth - 1);
    if (!state.dragDepth) dropzone.classList.remove("is-dragging");
  });

  dropzone.addEventListener("drop", (event) => {
    event.preventDefault();
    event.stopPropagation();
    state.dragDepth = 0;
    dropzone.classList.remove("is-dragging");
    addFiles(event.dataTransfer?.files);
  });

  qualityInput?.addEventListener("input", () => {
    updateQualityLabel();
    if (state.files.some((item) => item.status === "done")) {
      setStatus("Quality updated. Use “Re-convert all” to apply it to the current batch.");
    }
  });

  list.addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    if (!button) {
      const row = event.target.closest("[data-heic-file]");
      if (row) selectFile(row.dataset.id);
      return;
    }
    const { action, id } = button.dataset;
    if (action === "compare") selectFile(id);
    if (action === "download") downloadOne(id);
    if (action === "remove") removeFile(id);
  });

  downloadAll?.addEventListener("click", downloadZip);
  clearButton?.addEventListener("click", clearAll);
  reconvertButton?.addEventListener("click", reconvertAll);

  compareSplit?.addEventListener("input", () => {
    compareStage?.style.setProperty("--split", `${compareSplit.value}%`);
  });

  updateQualityLabel();
  updateStatus();
  render();
})();
