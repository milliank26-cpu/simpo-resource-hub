(() => {
  "use strict";

  function start() {
    if (!window.supabase || typeof SUPABASE_URL === "undefined" || typeof SUPABASE_ANON_KEY === "undefined") return;

    const client = window.supabase.createClient(
      SUPABASE_URL,
      SUPABASE_ANON_KEY
    );

    const centre = document.getElementById("creatorCentre");
    if (!centre || document.getElementById("simpoBulkManager")) return;

    centre.insertAdjacentHTML("afterbegin", `
      <section id="simpoBulkManager" class="simpo-bulk-manager">
        <h2>Bulk Draft Management</h2>
        <p>Select drafts and apply shared publication details. Blank fields are left unchanged.</p>

        <div class="simpo-bulk-toolbar">
          <label><input type="checkbox" id="simpoBulkSelectAll"> Select all drafts</label>
          <button type="button" id="simpoBulkRefresh">Refresh drafts</button>
        </div>

        <div id="simpoBulkDraftList">Loading your drafts...</div>
        <button type="button" id="simpoBulkPublish">Publish selected drafts</button>
        <p id="simpoBulkPublishMessage" role="status"></p>


        <div class="simpo-bulk-fields">
          <h3>Apply details to selected drafts</h3>
          <p>Only fields you fill in will be changed.</p>

          <label>Category
            <input id="simpoBulkCategory" type="text" placeholder="e.g. Mathematics">
          </label>
          <label>Education level
            <input id="simpoBulkLevel" type="text" placeholder="e.g. Secondary">
          </label>
          <label>Subject
            <input id="simpoBulkSubject" type="text" placeholder="e.g. Biology">
          </label>
          <label>Author
            <input id="simpoBulkAuthor" type="text" placeholder="Author name">
          </label>
          <label>Publisher
            <input id="simpoBulkPublisher" type="text" placeholder="Publisher name">
          </label>
          <label>Description
            <textarea id="simpoBulkDescription" rows="3" placeholder="Shared description (optional)"></textarea>
          </label>

          <button type="button" id="simpoBulkApply">Apply to selected drafts</button>
          <p id="simpoBulkMessage" role="status"></p>
        </div>
      </section>
    `);

    const style = document.createElement("style");
    style.textContent = `
      .simpo-bulk-manager{margin:24px 0;padding:20px;border:1px solid var(--border-color,#444);border-radius:14px}
      .simpo-bulk-toolbar{display:flex;gap:14px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin:16px 0}
      .simpo-bulk-list{display:grid;gap:9px}
      .simpo-bulk-item{display:flex;gap:12px;align-items:center;padding:12px;border:1px solid var(--border-color,#444);border-radius:9px}
      .simpo-bulk-item span{overflow-wrap:anywhere}
      .simpo-bulk-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px;margin-top:20px}
      .simpo-bulk-fields h3,.simpo-bulk-fields p{grid-column:1/-1}
      .simpo-bulk-fields label{display:grid;gap:6px}
      .simpo-bulk-fields input,.simpo-bulk-fields textarea{width:100%;box-sizing:border-box;padding:10px;border:1px solid var(--border-color,#666);border-radius:7px;background:var(--card-bg,transparent);color:inherit}
      .simpo-bulk-fields button{grid-column:1/-1;padding:12px;border:0;border-radius:8px;cursor:pointer}
      .simpo-bulk-manager button{cursor:pointer}
    `;
    document.head.appendChild(style);

    const list = document.getElementById("simpoBulkDraftList");
    const message = document.getElementById("simpoBulkMessage");
    const selectAll = document.getElementById("simpoBulkSelectAll");

    let drafts = [];

    function selectedIds() {
      return [...list.querySelectorAll("input[data-draft-id]:checked")]
        .map(input => input.dataset.draftId);
    }

    async function loadDrafts() {
      list.textContent = "Loading your drafts...";
      selectAll.checked = false;

      const { data: sessionData, error: sessionError } = await client.auth.getSession();
      const user = sessionData?.session?.user;

      if (sessionError || !user) {
        list.textContent = "Please sign in to manage your drafts.";
        return;
      }

      const { data, error } = await client
        .from("simpo_content_items")
        .select("*")
        .eq("creator_user_id", user.id)
        .eq("status", "draft")
        .order("created_at", { ascending: false });

      if (error) {
        list.textContent = "Could not load drafts: " + error.message;
        return;
      }

      drafts = data || [];

      if (!drafts.length) {
        list.textContent = "You have no saved drafts yet. Upload files in Batch Publishing to create drafts.";
        return;
      }

      list.innerHTML = '<div class="simpo-bulk-list">' + drafts.map(draft => `
        <label class="simpo-bulk-item">
          <input type="checkbox" data-draft-id="${draft.id}">
          <span>
            <strong>${escapeHtml(draft.title || "Untitled draft")}</strong><br>
            <small>${escapeHtml(draft.category || "Category needed")} · ${escapeHtml(draft.level || "Level needed")} · ${draft.storage_path ? "File attached" : "File missing"}</small>
          </span>
        </label>
      `).join("") + "</div>";
    }

    function escapeHtml(value) {
      return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;",
        '"': "&quot;", "'": "&#39;"
      })[char]);
    }

    selectAll.addEventListener("change", () => {
      list.querySelectorAll("input[data-draft-id]").forEach(input => {
        input.checked = selectAll.checked;
      });
    });

    document.getElementById("simpoBulkRefresh").addEventListener("click", loadDrafts);

    document.getElementById("simpoBulkApply").addEventListener("click", async () => {
      const ids = selectedIds();

      if (!ids.length) {
        message.textContent = "Select at least one draft first.";
        return;
      }

      const fields = {
        category: document.getElementById("simpoBulkCategory").value.trim(),
        level: document.getElementById("simpoBulkLevel").value.trim(),
        subject: document.getElementById("simpoBulkSubject").value.trim(),
        author: document.getElementById("simpoBulkAuthor").value.trim(),
        publisher: document.getElementById("simpoBulkPublisher").value.trim(),
        description: document.getElementById("simpoBulkDescription").value.trim()
      };

      const updates = Object.fromEntries(
        Object.entries(fields).filter(([, value]) => value !== "")
      );

      if (!Object.keys(updates).length) {
        message.textContent = "Enter at least one detail to apply.";
        return;
      }

      const { data: sessionData } = await client.auth.getSession();
      const user = sessionData?.session?.user;

      if (!user) {
        message.textContent = "Your session has expired. Please sign in again.";
        return;
      }

      message.textContent = "Applying details...";
      let succeeded = 0;
      const failures = [];

      for (const id of ids) {
        const { error } = await client
          .from("simpo_content_items")
          .update(updates)
          .eq("id", id)
          .eq("creator_user_id", user.id)
          .eq("status", "draft");

        if (error) failures.push(error.message);
        else succeeded++;
      }

      message.textContent = `${succeeded} draft(s) updated.` +
        (failures.length ? ` ${failures.length} failed: ${failures[0]}` : "");

      await loadDrafts();
    });


    document.getElementById("simpoBulkPublish").addEventListener("click", async () => {
      const ids = selectedIds();
      const publishMessage = document.getElementById("simpoBulkPublishMessage");

      if (!ids.length) {
        publishMessage.textContent = "Select at least one draft.";
        return;
      }

      const selected = drafts.filter(draft => ids.includes(draft.id));
      const ready = selected.filter(draft =>
        draft.title?.trim() &&
        draft.category?.trim() &&
        draft.level?.trim() &&
        draft.storage_path
      );
      const skipped = selected.length - ready.length;

      if (!ready.length) {
        publishMessage.textContent =
          "No selected drafts are ready. Each needs a title, category, education level and uploaded file.";
        return;
      }

      const { data: sessionData, error: sessionError } = await client.auth.getSession();
      const user = sessionData?.session?.user;

      if (sessionError || !user) {
        publishMessage.textContent = "Please sign in again before publishing.";
        return;
      }

      const button = document.getElementById("simpoBulkPublish");
      button.disabled = true;
      let published = 0;
      const failures = [];

      publishMessage.textContent =
        `Publishing ${ready.length} draft(s). ${skipped} incomplete draft(s) will be skipped.`;

      for (const draft of ready) {
        const resource = {
          title: draft.title,
          category: draft.category,
          subject: draft.subject || null,
          description: draft.description || "",
          file_url: draft.storage_path,
          file_size: draft.file_size || null,
          level: draft.level,
          author: draft.author || null,
          doi: draft.doi || null,
          content_type: draft.content_type || "resource",
          content_format: draft.content_format || "resource",
          cover_url: draft.cover_url || null,
          education_level: draft.education_level || null,
          class_grade: draft.class_grade || null,
          resource_type: draft.resource_type || null,
          topic: draft.topic || null,
          subtopic: draft.subtopic || null,
          concept: draft.concept || null,
          publisher: draft.publisher || null,
          copyright_owner: draft.copyright_owner || null,
          isbn: draft.isbn || null,
          edition: draft.edition || null,
          price: draft.price ?? 0,
          currency: draft.currency || "UGX",
          is_free: draft.is_free ?? true,
          simpo_content_item_id: draft.id
        };

        const { error } = await client
          .from("resources")
          .insert(resource);

        if (error) {
          failures.push(`${draft.title}: ${error.message}`);
        } else {
          published++;
        }
      }

      button.disabled = false;

      publishMessage.textContent =
        `${published} published successfully. ${skipped} skipped as incomplete. ` +
        `${failures.length} failed.` +
        (failures.length ? ` First error: ${failures[0]}` : "");

      await loadDrafts();
    });

    loadDrafts();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
