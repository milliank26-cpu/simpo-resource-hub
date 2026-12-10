// SIMPO batch uploader: each successful file becomes an individual creator draft.
(() => {
  "use strict";

  const input = document.getElementById("batchFileInput");
  const dropzone = document.getElementById("batchDropzone");
  const uploadButton = document.getElementById("batchUploadButton");
  const list = document.getElementById("batchQueueList");
  const summary = document.getElementById("batchQueueSummary");
  const progress = document.getElementById("batchProgress");
  const progressBar = document.getElementById("batchProgressBar");
  const progressText = document.getElementById("batchProgressText");

  if (!input || !uploadButton || !list) return;

  if (!window.supabase || !SUPABASE_URL || !SUPABASE_ANON_KEY) {
    summary.textContent = "Batch upload is unavailable: Supabase is not configured.";
    return;
  }

  const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const allowed = new Set(["pdf","epub","doc","docx","xls","xlsx","csv","txt"]);
  const queue = [];
  let busy = false;

  const byId = id => document.getElementById(id);
  const ext = name => name.includes(".") ? name.split(".").pop().toLowerCase() : "";
  const titleFromName = name =>
    name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim() || "Untitled publication";

  const sizeText = bytes => bytes < 1048576
    ? `${Math.max(1,Math.round(bytes/1024))} KB`
    : `${(bytes/1048576).toFixed(1)} MB`;

  function render() {
    list.replaceChildren();

    queue.forEach(item => {
      const li = document.createElement("li");
      li.className = "simpo-batch-item";

      const info = document.createElement("div");
      info.className = "simpo-batch-file";

      const name = document.createElement("strong");
      name.textContent = item.file.name;

      const detail = document.createElement("small");
      detail.textContent = `${sizeText(item.file.size)} · ${titleFromName(item.file.name)}`;

      info.append(name, detail);

      const actions = document.createElement("div");
      actions.className = "simpo-batch-item-actions";

      const status = document.createElement("span");
      status.className = `simpo-queue-status ${item.status}`;

      status.textContent = item.status === "saved"
        ? "Draft saved"
        : item.status === "uploading"
          ? "Uploading…"
          : item.status === "failed"
            ? `Failed: ${item.error}`
            : "Waiting";

      actions.append(status);

      if (item.status === "failed") {
        const retry = document.createElement("button");
        retry.type = "button";
        retry.className = "simpo-queue-button";
        retry.textContent = "Retry";
        retry.addEventListener("click", () => processQueue([item]));
        actions.append(retry);
      }

      if (item.status === "queued" && !busy) {
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "simpo-queue-button secondary";
        remove.textContent = "Remove";

        remove.addEventListener("click", () => {
          const i = queue.indexOf(item);
          if (i >= 0) queue.splice(i, 1);
          render();
        });

        actions.append(remove);
      }

      li.append(info, actions);
      list.append(li);
    });

    const saved = queue.filter(x => x.status === "saved").length;
    const failed = queue.filter(x => x.status === "failed").length;
    const waiting = queue.filter(x => x.status === "queued").length;

    summary.textContent =
      `${queue.length} selected · ${saved} drafts saved · ${failed} failed · ${waiting} waiting`;

    uploadButton.disabled = busy || waiting === 0;
    uploadButton.textContent = busy ? "Uploading batch…" : "Upload files as drafts";
  }

  async function saveOne(item, user) {
    if (item.file.size > 15 * 1024 * 1024) {
      throw new Error("File exceeds 15MB.");
    }

    const extension = ext(item.file.name);

    if (!allowed.has(extension)) {
      throw new Error("Unsupported file format.");
    }

    // If Storage succeeded previously, reuse that uploaded file on retry.
    if (!item.publicUrl) {
      const safeName = item.file.name.replace(/[^a-zA-Z0-9._()-]/g, "_");
      const path =
        `${user.id}/batch/${Date.now()}-${crypto.randomUUID()}-${safeName}`;

      const { error } = await client.storage.from("Files").upload(path, item.file, {
        contentType: item.file.type || "application/octet-stream",
        cacheControl: "3600",
        upsert: false
      });

      if (error) throw error;

      item.storagePath = path;
      item.publicUrl = client.storage.from("Files").getPublicUrl(path).data.publicUrl;
    }

    // Create one private draft for each successfully uploaded file.
    if (!item.draftId) {
      const subject = byId("batchSubject")?.value || null;
      const level = byId("batchLevel")?.value || null;

      const educationLevel =
        level === "O-Level" || /^S\./.test(level || "")
          ? "O-Level"
          : level === "A-Level"
            ? "A-Level"
            : null;

      const draft = {
        creator_user_id: user.id,
        title: titleFromName(item.file.name),
        description: "",
        storage_path: item.publicUrl,
        content_type: byId("batchContentType")?.value || "resource",
        status: "draft",
        category: subject,
        subject,
        level,
        education_level: educationLevel,
        file_size: item.file.size,
        content_format: extension.toUpperCase(),
        is_free: true,
        price: 0,
        currency: "UGX"
      };

      const { data, error } = await client
        .from("simpo_content_items")
        .insert(draft)
        .select("id")
        .single();

      if (error) throw error;
      item.draftId = data.id;
    }
  }

  async function processQueue(
    target = queue.filter(x => x.status === "queued" || x.status === "failed")
  ) {
    if (busy || !target.length) return;

    busy = true;
    render();
    progress.hidden = false;
    progressBar.style.width = "0%";

    try {
      const { data, error } = await client.auth.getSession();
      if (error) throw error;

      const user = data?.session?.user;

      if (!user) {
        throw new Error("Sign in with your creator account before uploading.");
      }

      let completed = 0;

      for (const item of target) {
        if (item.status === "saved") continue;

        item.status = "uploading";
        item.error = "";
        render();

        progressText.textContent =
          `Processing ${completed + 1} of ${target.length}: ${item.file.name}`;

        try {
          await saveOne(item, user);
          item.status = "saved";
        } catch (err) {
          console.error("SIMPO batch item failed:", item.file.name, err);
          item.status = "failed";
          item.error = err?.message || "Upload failed";
        }

        completed++;
        progressBar.style.width =
          `${Math.round(completed / target.length * 100)}%`;

        render();
      }
    } catch (err) {
      console.error("SIMPO batch session error:", err);
      progressText.textContent = err?.message || "Could not start batch upload.";
    } finally {
      busy = false;
      render();

      const saved = queue.filter(x => x.status === "saved").length;
      const failed = queue.filter(x => x.status === "failed").length;

      progressText.textContent =
        `${saved} drafts saved${failed ? ` · ${failed} need retry` : " · batch complete"}.`;
    }
  }

  function addFiles(files) {
    const seen = new Set(
      queue.map(x => `${x.file.name}:${x.file.size}:${x.file.lastModified}`)
    );

    Array.from(files || []).forEach(file => {
      const key = `${file.name}:${file.size}:${file.lastModified}`;

      if (!seen.has(key)) {
        queue.push({
          file,
          status: "queued",
          publicUrl: null,
          storagePath: null,
          draftId: null,
          error: ""
        });
        seen.add(key);
      }
    });

    input.value = "";
    render();
  }

  input.addEventListener("change", () => addFiles(input.files));
  uploadButton.addEventListener("click", () => processQueue());

  if (dropzone) {
    ["dragenter","dragover"].forEach(type => {
      dropzone.addEventListener(type, event => {
        event.preventDefault();
        dropzone.classList.add("is-dragging");
      });
    });

    ["dragleave","drop"].forEach(type => {
      dropzone.addEventListener(type, event => {
        event.preventDefault();
        dropzone.classList.remove("is-dragging");
      });
    });

    dropzone.addEventListener("drop", event => {
      addFiles(event.dataTransfer?.files);
    });
  }

  render();
})();
