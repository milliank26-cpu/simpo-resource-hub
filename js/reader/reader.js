/* SIMPO_READER_ENGINE_V1 */
(() => {
  "use strict";

  const SIMPOReader = {
    client: null,
    modal: null,
    resource: null,
    book: null,
    pdf: null,
    page: 1,
    zoom: 1.15,
    mode: null,
    saving: false,

    init(client) {
      this.client = client;
      if (this.modal) return;
      this.build();
    },

    build() {
      const modal = document.createElement("section");
      modal.id = "simpoReaderApp";
      modal.className = "simpo-reader";
      modal.hidden = true;

      modal.innerHTML = `
        <header class="sr-header">
          <a class="sr-brand" href="#" aria-label="SIMPO Reader home">SIMPO<span>.</span></a>
          <div class="sr-book-title" id="srTitle">SIMPO Reader</div>
          <div class="sr-header-actions">
            <a id="srExternal" target="_blank" rel="noopener noreferrer">Open file</a>
            <button id="srClose" type="button" aria-label="Close reader">✕</button>
          </div>
        </header>
        <nav class="sr-toolbar" aria-label="Reading controls">
          <div class="sr-controls" id="srPdfControls" hidden>
            <button id="srPrevious" type="button">Previous</button>
            <span>Page</span>
            <input id="srPage" type="number" min="1" value="1" aria-label="Page number">
            <button id="srNext" type="button">Next</button>
            <button id="srZoomOut" type="button" aria-label="Zoom out">−</button>
            <span id="srZoomLabel">115%</span>
            <button id="srZoomIn" type="button" aria-label="Zoom in">+</button>
          </div>
          <div class="sr-controls" id="srEpubControls" hidden>
            <button id="srContents" type="button">Contents</button>
            <button id="srFontDown" type="button">A−</button>
            <button id="srFontUp" type="button">A+</button>
            <select id="srTheme" aria-label="Reading theme">
              <option value="light">Light</option>
              <option value="sepia">Sepia</option>
              <option value="dark">Dark</option>
            </select>
          </div>
          <div class="sr-controls">
            <button id="srBookmark" type="button">Bookmark</button>
            <span id="srStatus" role="status">Ready to read</span>
          </div>
        </nav>
        <div class="sr-workspace">
          <aside id="srSidebar" class="sr-sidebar" hidden>
            <h3>Contents</h3>
            <div id="srToc"></div>
          </aside>
          <main class="sr-reading-area" id="srReadingArea">
            <div id="srWelcome" class="sr-welcome">
              <div class="sr-welcome-mark">S.</div>
              <h1>SIMPO Reader</h1>
              <p>A dedicated space for reading, learning and exploring knowledge.</p>
            </div>
            <div id="srEpubViewport" class="sr-epub-viewport" hidden></div>
            <div id="srPdfViewport" class="sr-pdf-viewport" hidden>
              <canvas id="srPdfCanvas"></canvas>
            </div>
          </main>
        </div>
      `;

      document.body.appendChild(modal);
      this.modal = modal;

      const $ = id => modal.querySelector("#" + id);

      $("srClose").addEventListener("click", () => this.close());
      $("srExternal").addEventListener("click", () => {});
      $("srPrevious").addEventListener("click", () => this.goPage(this.page - 1));
      $("srNext").addEventListener("click", () => this.goPage(this.page + 1));
      $("srPage").addEventListener("change", e => this.goPage(Number(e.target.value)));
      $("srZoomIn").addEventListener("click", () => this.setZoom(this.zoom + .15));
      $("srZoomOut").addEventListener("click", () => this.setZoom(this.zoom - .15));
      $("srFontUp").addEventListener("click", () => this.changeFont(1));
      $("srFontDown").addEventListener("click", () => this.changeFont(-1));
      $("srTheme").addEventListener("change", e => this.setTheme(e.target.value));
      $("srContents").addEventListener("click", () => {
        $("srSidebar").hidden = !$("srSidebar").hidden;
      });
      $("srBookmark").addEventListener("click", () => this.bookmark());

      modal.addEventListener("click", e => {
        if (e.target === modal) this.close();
      });

      document.addEventListener("keydown", e => {
        if (e.key === "Escape" && !modal.hidden) this.close();
      });
    },

    urlFor(resource) {
      const candidate = resource.file_url || resource.download_url ||
        resource.url || resource.storage_path || resource.file_path;

      if (!candidate) return null;
      if (/^https?:\/\//i.test(candidate)) return candidate;

      const result = this.client.storage.from("Files").getPublicUrl(candidate);
      return result?.data?.publicUrl || null;
    },

    async open(resource) {
      this.init(this.client || window.supabaseClient);
      const url = this.urlFor(resource);

      if (!url) {
        alert("This resource does not have an accessible file attached yet.");
        return;
      }

      this.resource = resource;
      this.modal.hidden = false;
      document.body.classList.add("sr-active");

      this.modal.querySelector("#srTitle").textContent =
        resource.title || "SIMPO Reader";
      this.modal.querySelector("#srExternal").href = url;
      this.status("Opening your book...");

      this.destroyBook();

      const extension = (
        resource.file_type || resource.mime_type || url.split("?")[0]
      ).toString().toLowerCase();

      const isEpub = extension.includes("epub") ||
        /\.epub$/i.test(url.split("?")[0]);

      try {
        if (isEpub) await this.openEpub(url);
        else await this.openPdf(url);
      } catch (error) {
        console.error("SIMPO Reader:", error);
        this.status("Unable to open this book. Try opening the original file.");
        alert("SIMPO Reader could not open this file. Check that the file is accessible and in PDF or EPUB format.");
      }
    },

    async openPdf(url) {
      if (!window.pdfjsLib) throw new Error("PDF engine unavailable");

      this.mode = "pdf";
      const $ = id => this.modal.querySelector("#" + id);
      $("srWelcome").hidden = true;
      $("srEpubViewport").hidden = true;
      $("srPdfViewport").hidden = false;
      $("srPdfControls").hidden = false;
      $("srEpubControls").hidden = true;

      const saved = await this.restoreProgress();
      this.pdf = await window.pdfjsLib.getDocument(url).promise;

      this.page = Math.min(
        Math.max(1, saved?.current_page || 1),
        this.pdf.numPages
      );

      await this.renderPdfPage();
      this.status("PDF · " + this.pdf.numPages + " pages");
    },

    async renderPdfPage() {
      if (!this.pdf) return;
      const page = await this.pdf.getPage(this.page);
      const viewport = page.getViewport({ scale: this.zoom });
      const canvas = this.modal.querySelector("#srPdfCanvas");
      const context = canvas.getContext("2d");

      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await page.render({ canvasContext: context, viewport }).promise;

      this.modal.querySelector("#srPage").value = this.page;
      this.modal.querySelector("#srZoomLabel").textContent =
        Math.round(this.zoom * 100) + "%";

      await this.saveProgress(this.page, this.pdf.numPages);
    },

    async goPage(page) {
      if (!this.pdf) return;
      this.page = Math.max(1, Math.min(this.pdf.numPages, Math.floor(page || 1)));
      await this.renderPdfPage();
    },

    async setZoom(value) {
      this.zoom = Math.max(.5, Math.min(2.5, value));
      await this.renderPdfPage();
    },

    async openEpub(url) {
      if (!window.ePub) throw new Error("EPUB engine unavailable");

      this.mode = "epub";
      const $ = id => this.modal.querySelector("#" + id);
      $("srWelcome").hidden = true;
      $("srPdfViewport").hidden = true;
      $("srEpubViewport").hidden = false;
      $("srPdfControls").hidden = true;
      $("srEpubControls").hidden = false;

      this.book = window.ePub(url);
      const rendition = this.book.renderTo("srEpubViewport", {
        width: "100%",
        height: "100%",
        spread: "none",
        flow: "paginated"
      });
      this.rendition = rendition;

      const saved = await this.restoreProgress();
      await this.book.ready;

      const navigation = await this.book.loaded.navigation;
      const toc = $("srToc");
      toc.replaceChildren();

      (navigation.toc || []).forEach(item => {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = item.label;
        button.addEventListener("click", () => {
          rendition.display(item.href);
          $("srSidebar").hidden = true;
        });
        toc.appendChild(button);
      });

      await rendition.display();

      if (saved?.progress_percent > 0) {
        const percentage = Math.min(100, saved.progress_percent) / 100;
        const locations = await this.book.locations.generate(1000);
        const cfi = this.book.locations.cfiFromPercentage(percentage);
        if (cfi) await rendition.display(cfi);
      }

      rendition.themes.register("simpo-light", {
        body: { color: "#252525", background: "#ffffff" }
      });
      rendition.themes.register("simpo-sepia", {
        body: { color: "#493b2b", background: "#f2e5cc" }
      });
      rendition.themes.register("simpo-dark", {
        body: { color: "#e7e7e7", background: "#20232a" }
      });
      rendition.themes.select("simpo-light");

      rendition.on("relocated", location => {
        const percentage = location.start?.percentage || 0;
        this.saveProgress(Math.max(1, Math.round(percentage * 100)), 100, percentage * 100);
      });

      this.status("EPUB · Your reading space is ready");
    },

    changeFont(direction) {
      if (!this.rendition) return;
      this.fontSize = Math.max(70, Math.min(200,
        (this.fontSize || 100) + direction * 10));
      this.rendition.themes.fontSize(this.fontSize + "%");
    },

    setTheme(theme) {
      if (!this.rendition) return;
      this.rendition.themes.select("simpo-" + theme);
    },

    async restoreProgress() {
      if (!this.resource?.id || !this.client) return null;
      const { data: auth } = await this.client.auth.getUser();
      if (!auth?.user) return null;

      const { data } = await this.client
        .from("simpo_student_reading_progress")
        .select("current_page,total_pages,progress_percent")
        .eq("student_user_id", auth.user.id)
        .eq("resource_id", this.resource.id)
        .maybeSingle();

      return data || null;
    },

    async saveProgress(page, total, percent = null) {
      if (!this.resource?.id || !this.client || this.saving) return;

      this.saving = true;
      try {
        const { data: auth } = await this.client.auth.getUser();
        if (!auth?.user) return;

        const progress = percent == null
          ? (total > 0 ? Math.round(page / total * 10000) / 100 : 0)
          : Math.round(percent * 100) / 100;

        const { error } = await this.client
          .from("simpo_student_reading_progress")
          .upsert({
            student_user_id: auth.user.id,
            resource_id: this.resource.id,
            current_page: Math.max(1, Math.floor(page)),
            total_pages: total || null,
            progress_percent: progress,
            last_read_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          }, { onConflict: "student_user_id,resource_id" });

        if (error) throw error;
        this.status("Reading position saved");
      } catch (error) {
        console.error("SIMPO Reader progress:", error);
        this.status("Reading position could not be saved");
      } finally {
        this.saving = false;
      }
    },

    async bookmark() {
      if (!this.resource?.id || !this.client) return;
      const { data: auth } = await this.client.auth.getUser();
      if (!auth?.user) {
        this.status("Sign in to save bookmarks");
        return;
      }

      const { error } = await this.client
        .from("simpo_student_bookmarks")
        .upsert({
          student_user_id: auth.user.id,
          resource_id: this.resource.id
        }, { onConflict: "student_user_id,resource_id" });

      this.status(error ? "Bookmark could not be saved" : "Book saved to your library");
    },

    status(message) {
      if (this.modal) this.modal.querySelector("#srStatus").textContent = message;
    },

    destroyBook() {
      if (this.rendition) {
        try { this.rendition.destroy(); } catch (_) {}
      }
      if (this.book) {
        try { this.book.destroy(); } catch (_) {}
      }
      if (this.pdf) {
        try { this.pdf.destroy(); } catch (_) {}
      }
      this.rendition = null;
      this.book = null;
      this.pdf = null;
    },

    close() {
      if (!this.modal || this.modal.hidden) return;
      this.destroyBook();
      this.modal.hidden = true;
      document.body.classList.remove("sr-active");
      this.resource = null;
      this.mode = null;
    }
  };

  window.SIMPOReader = SIMPOReader;
})();
