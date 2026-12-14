(() => {
  "use strict";

  const $ = id => document.getElementById(id);

  if (!window.supabase || !window.SIMPOAccess ||
      !SUPABASE_URL || !SUPABASE_ANON_KEY) {
    $("dashboardMessage").textContent =
      "SIMPO could not initialise. Please try again later.";
    return;
  }

  const client = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_ANON_KEY
  );

  const centres = {
    super_admin: {
      title: "Super Admin Centre",
      description: "Your platform ownership and oversight workspace.",
      cards: [
        ["Account directory", "View and manage the platform's account structure."],
        ["Role governance", "Oversee administrator, creator and student access."],
        ["Platform controls", "Central platform configuration and oversight."]
      ]
    },
    admin: {
      title: "Administrator Centre",
      description: "Manage SIMPO operations and platform content.",
      cards: [
        ["Account management", "Manage and support platform accounts."],
        ["Resource management", "Oversee educational resources and publishing."],
        ["Curriculum management", "Manage subjects, topics and learning structure."]
      ]
    },
    creator: {
      title: "Creator Centre",
      description: "Your workspace for creating and publishing learning content.",
      cards: [
        ["Creator workspace", "Manage your creator activities."],
        ["My publications", "Prepare and manage your published content."],
        ["Sales and earnings", "Creator commercial tools will be connected here."]
      ]
    },
    student: {
      title: "Student Centre",
      description: "Your learning space on SIMPO.",
      cards: [
        ["Student Library", "Discover learning materials and resources."],
        ["Digital Reader", "Your reading experience and learning materials."],
        ["BookCheck", "Tools for checking and understanding books."],
        ["Learning progress", "Track your learning journey."]
      ]
    }
  };

  const priority = [
    "super_admin",
    "admin",
    "creator",
    "student"
  ];

  function renderCentre(account) {
    const primaryRole = priority.find(
      role => account.roles.includes(role)
    );

    if (!primaryRole) {
      throw new Error("No supported SIMPO centre is available.");
    }

    const centre = centres[primaryRole];

    $("centreTitle").textContent = centre.title;
    $("welcomeText").textContent =
      `Welcome${account.profile.display_name
        ? ", " + account.profile.display_name
        : ""}. ${centre.description}`;

    $("roleLabel").textContent =
      "Account role: " + account.roles.join(", ");

    const grid = $("workspaceGrid");
    grid.replaceChildren();

    centre.cards.forEach(([title, description]) => {
      const card = document.createElement("article");
      card.className = "workspace-card";

      const heading = document.createElement("h3");
      heading.textContent = title;

      const detail = document.createElement("p");
      detail.textContent = description;

      const status = document.createElement("span");
      status.className = "card-status";
      status.textContent = "Workspace module";

      card.append(heading, detail, status);
      grid.appendChild(card);
    });
  }


  let accountSearchRequest = 0;

  let selectedRoleAccount = null;

function selectAccountForRoles(account) {
  selectedRoleAccount = account;
  $("roleTargetUser").value = account.user_id;

  const roles = Array.isArray(account.roles) ? account.roles : [];
  $("selectedAccountDetails").textContent =
    (account.display_name || account.username || account.email || "Selected account") +
    " | Current roles: " + (roles.length ? roles.join(", ") : "None");

  $("roleGovernanceMessage").textContent =
    "Account selected. Review its current roles before making changes.";

  $("roleGovernance").scrollIntoView({ behavior: "smooth", block: "center" });
}

async function changeAccountStatus(account, button) {
  const nextStatus =
    account.account_status === "suspended" ? "active" : "suspended";

  const accountName =
    account.display_name || account.username || account.email || "this account";

  const action = nextStatus === "suspended" ? "suspend" : "reactivate";

  if (!window.confirm(`Are you sure you want to ${action} ${accountName}?`)) {
    return;
  }

  const message = $("accountDirectoryMessage");
  button.disabled = true;
  message.textContent = "Updating account status...";

  try {
    const { data, error } = await client.rpc("simpo_set_account_status", {
      p_user_id: account.user_id,
      p_status: nextStatus
    });

    if (error) throw error;

    if (data !== true) {
      throw new Error("The account status was not changed.");
    }

    message.textContent =
      `${accountName} has been ${nextStatus === "suspended" ? "suspended" : "reactivated"}.`;

    await loadAccountDirectory($("accountSearch").value);
  } catch (error) {
    message.textContent =
      error.message || "Unable to update account status.";
  } finally {
    button.disabled = false;
  }
}

function renderAccountRows(accounts) {
  const body = $("accountTableBody");
  body.replaceChildren();

  if (!accounts || accounts.length === 0) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 6;
    cell.textContent = "No accounts found.";
    row.appendChild(cell);
    body.appendChild(row);
    return;
  }

  accounts.forEach(account => {
    const row = document.createElement("tr");

    const values = [
      account.display_name || account.username || "Unnamed account",
      account.email || "Not available",
      Array.isArray(account.roles) ? account.roles.join(", ") : "",
      account.account_status || "Unknown",
      account.created_at ? new Date(account.created_at).toLocaleDateString() : "Unknown"
    ];

    values.forEach(value => {
      const cell = document.createElement("td");
      cell.textContent = String(value);
      row.appendChild(cell);
    });

    const actionCell = document.createElement("td");
    const selectButton = document.createElement("button");
    selectButton.type = "button";
    selectButton.textContent = "Select";
    selectButton.addEventListener("click", () => selectAccountForRoles(account));
    actionCell.appendChild(selectButton);

    const statusButton = document.createElement("button");
    statusButton.type = "button";
    statusButton.textContent =
      account.account_status === "suspended" ? "Reactivate" : "Suspend";
    statusButton.addEventListener("click", () =>
      changeAccountStatus(account, statusButton)
    );
    actionCell.appendChild(statusButton);
    row.appendChild(actionCell);

    body.appendChild(row);
  });
}

async function loadAccountDirectory(search = "") {
  const message = $("accountDirectoryMessage");
  const body = $("accountTableBody");
  const requestId = ++accountSearchRequest;

  message.textContent = "Loading accounts...";

  try {
    const { data, error } = await client.rpc(
      "simpo_admin_list_users",
      {
        p_search: search.trim() || null,
        p_limit: 100
      }
    );

    if (requestId !== accountSearchRequest) return;
    if (error) throw error;

    const accounts = data || [];

    if (selectedRoleAccount) {
      const updatedAccount = accounts.find(
        account => account.user_id === selectedRoleAccount.user_id
      );

      if (updatedAccount) {
        selectedRoleAccount = updatedAccount;

        const roles = Array.isArray(updatedAccount.roles)
          ? updatedAccount.roles
          : [];

        $("selectedAccountDetails").textContent =
          (updatedAccount.display_name ||
           updatedAccount.username ||
           updatedAccount.email ||
           "Selected account") +
          " | Current roles: " +
          (roles.length ? roles.join(", ") : "None");
      }
    }

    renderAccountRows(accounts);
    message.textContent = `${accounts.length} account(s) retrieved.`;
  } catch (error) {
    if (requestId !== accountSearchRequest) return;

    message.textContent =
      error.message || "Unable to load the account directory.";

    body.replaceChildren();
  }
}
  $("accountSearchForm").addEventListener("submit", async event => {
    event.preventDefault();
    await loadAccountDirectory($("accountSearch").value);
  });

  $("refreshAccounts").addEventListener("click", () => {
    loadAccountDirectory($("accountSearch").value);
  });

  
function setupSuperAdminNavigation(account) {
  const navigation = $("superAdminNavigation");
  const roles = Array.isArray(account.roles) ? account.roles : [];
  const isSuperAdmin = roles.includes("super_admin");

  navigation.hidden = !isSuperAdmin;
  if (!isSuperAdmin) return;

  navigation.querySelectorAll("a").forEach(link => {
    link.addEventListener("click", event => {
      const target = document.querySelector(link.getAttribute("href"));
      if (!target) return;

      event.preventDefault();
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });
}





async function loadCreatorPublications(account) {
  const body = document.getElementById("creatorPublicationsBody");
  const message = document.getElementById("creatorPublicationsMessage");
  if (!body) return;

  const creatorUserId =
    account?.user_id || account?.user?.id || account?.id;

  body.replaceChildren();

  if (!creatorUserId) {
    if (message) message.textContent = "Creator account information unavailable.";
    return;
  }

  if (message) message.textContent = "Loading publications...";

  const { data, error } = await client
    .from("simpo_content_items")
    .select("id,title,description,content_type,status,storage_path,created_at,review_note")
    .eq("creator_user_id", creatorUserId)
    .order("created_at", { ascending: false });

  if (error) {
    if (message) message.textContent =
      "Unable to load publications: " + error.message;
    return;
  }

  const items = data || [];

  const statusInfo = {
    draft: {
      label: "Draft",
      description: "Not yet published. You can edit, publish or delete this draft.",
      background: "#64748b"
    },
    pending_review: {
      label: "Pending review",
      description: "Submitted and awaiting a review decision.",
      background: "#b7791f"
    },
    published: {
      label: "Published",
      description: "Available as a published SIMPO item.",
      background: "#16845b"
    },
    rejected: {
      label: "Rejected",
      description: "This submission was not approved. You can edit it before submitting again.",
      background: "#b83232"
    },
    archived: {
      label: "Archived",
      description: "No longer in the active publication list.",
      background: "#64748b"
    }
  };

  for (const item of items) {
    const tr = document.createElement("tr");

    const addCell = (value) => {
      const td = document.createElement("td");
      td.textContent = value;
      tr.appendChild(td);
      return td;
    };

    addCell(item.title || "Untitled");
    addCell(item.content_type || "Resource");

    const statusCell = addCell("");
    const status = String(item.status || "").toLowerCase();
    const info = statusInfo[status] || {
      label: status || "Unknown",
      description: "Status information is unavailable.",
      background: "#64748b"
    };

    const badge = document.createElement("span");
    badge.textContent = info.label;
    badge.title = info.description;
    badge.style.cssText =
      "display:inline-block;padding:5px 10px;border-radius:20px;" +
      "color:white;background:" + info.background +
      ";font-size:12px;font-weight:600;";
    statusCell.appendChild(badge);

    addCell(
      item.created_at
        ? new Date(item.created_at).toLocaleDateString()
        : "—"
    );

    const actions = document.createElement("td");

    if (status === "rejected" && item.review_note) {
      const feedback = document.createElement("div");
      feedback.style.cssText =
        "margin:6px 0;padding:9px;border-left:3px solid #b83232;" +
        "background:rgba(184,50,50,.08);white-space:pre-wrap;";
      const feedbackLabel = document.createElement("strong");
      feedbackLabel.textContent = "Administrator feedback: ";
      const feedbackText = document.createElement("span");
      feedbackText.textContent = item.review_note;
      feedback.append(feedbackLabel, feedbackText);
      actions.appendChild(feedback);
    }

    const edit = document.createElement("button");
    edit.type = "button";
    edit.textContent = "Edit";
    edit.dataset.editPublication = item.id;
    edit.dataset.title = item.title || "";
    edit.dataset.description = item.description || "";
    edit.dataset.status = status;
    edit.textContent = status === "rejected" ? "Reopen & Edit" : "Edit";
    edit.className = "creator-edit-publication";

    if (status === "draft" || status === "rejected") {
      actions.appendChild(edit);
    }

    if (status === "draft") {
      const publish = document.createElement("button");
      publish.type = "button";
      publish.textContent = "Publish";
      publish.dataset.publishDraft = item.id;
      publish.title = item.storage_path
        ? "Continue to publish this draft"
        : "Upload and attach a file before publishing";
      actions.appendChild(publish);

      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "Delete";
      remove.dataset.deleteDraft = item.id;
      actions.appendChild(remove);
    }

    if (status === "pending_review") {
      const note = document.createElement("span");
      note.textContent = "Awaiting review";
      actions.appendChild(note);
    }

    if (status === "published") {
      const note = document.createElement("span");
      note.textContent = "Live";
      actions.appendChild(note);
    }

    if (status === "archived") {
      const note = document.createElement("span");
      note.textContent = "Archived";
      actions.appendChild(note);
    }

    if (status === "rejected") {
      const note = document.createElement("span");
      note.textContent = "Edit to make corrections";
      actions.appendChild(note);
    }

    if (!actions.childNodes.length) {
      actions.textContent = "No actions available";
    }

    tr.appendChild(actions);
    body.appendChild(tr);
  }

  if (message) {
    const count = status =>
      items.filter(item => item.status === status).length;

    message.textContent =
      `${items.length} total · ` +
      `${count("draft")} drafts · ` +
      `${count("pending_review")} awaiting review · ` +
      `${count("published")} published · ` +
      `${count("rejected")} rejected · ` +
      `${count("archived")} archived.`;
  }
}




function setupCreatorPublicationEditing(account) {
  const body = document.getElementById("creatorPublicationsBody");
  if (!body || body.dataset.editBound === "true") return;

  body.dataset.editBound = "true";

  body.addEventListener("click", async event => {
    const button = event.target.closest("[data-edit-publication]");
    if (!button) return;

    const id = button.dataset.editPublication;
    const creatorUserId =
      account?.user_id || account?.user?.id || account?.id;

    if (!creatorUserId) {
      window.alert("Creator account information unavailable.");
      return;
    }

    if (button.dataset.status === "rejected") {
      button.disabled = true;
      button.textContent = "Reopening...";

      const { error: reopenError } = await client.rpc(
        "simpo_creator_reopen_rejected_content",
        { p_content_id: id }
      );

      if (reopenError) {
        window.alert("Could not reopen publication: " + reopenError.message);
        button.disabled = false;
        button.textContent = "Reopen & Edit";
        return;
      }

      window.location.href =
        "index.html?draft=" + encodeURIComponent(id);
      return;
    }

    const title = window.prompt("Publication title:", button.dataset.title);
    if (title === null) return;

    const description = window.prompt(
      "Publication description:",
      button.dataset.description
    );
    if (description === null) return;

    if (!title.trim()) {
      window.alert("A publication title is required.");
      return;
    }

    button.disabled = true;
    button.textContent = "Saving...";

    const { error } = await client
      .from("simpo_content_items")
      .update({
        title: title.trim(),
        description: description.trim()
      })
      .eq("id", id)
      .eq("creator_user_id", creatorUserId);

    if (error) {
      window.alert("Could not save publication: " + error.message);
      button.disabled = false;
      button.textContent = "Edit";
      return;
    }

    await loadCreatorPublications(account);
  });
}


function setupCreatorDraftManagement(account) {
  const creatorUserId = account?.user_id || account?.user?.id || account?.id;
  const form = document.getElementById("creatorDraftForm");
  const body = document.getElementById("creatorPublicationsBody");
  const message = document.getElementById("creatorDraftMessage");

  if (form && form.dataset.bound !== "true") {
    form.dataset.bound = "true";

    form.addEventListener("submit", async event => {
      event.preventDefault();

      const titleInput = document.getElementById("creatorDraftTitle");
      const descriptionInput = document.getElementById("creatorDraftDescription");
      const saveButton = document.getElementById("creatorSaveDraftButton");

      const title = titleInput.value.trim();
      const description = descriptionInput.value.trim();

      if (!title) {
        if (message) message.textContent = "Enter a draft title.";
        return;
      }

      saveButton.disabled = true;
      saveButton.textContent = "Saving...";

      const { error } = await client
        .from("simpo_content_items")
        .insert({
          creator_user_id: creatorUserId,
          title,
          description,
          content_type: "resource",
          status: "draft",
          storage_path: ""
        });

      saveButton.disabled = false;
      saveButton.textContent = "Save draft";

      if (error) {
        if (message) message.textContent = "Could not save draft: " + error.message;
        return;
      }

      form.reset();
      if (message) message.textContent = "Draft saved successfully.";
      await loadCreatorPublications(account);
    });
  }

  if (body && body.dataset.draftActionsBound !== "true") {
    body.dataset.draftActionsBound = "true";

    body.addEventListener("click", async event => {
      const deleteButton = event.target.closest("[data-delete-draft]");
      const publishButton = event.target.closest("[data-publish-draft]");

      if (deleteButton) {
        const id = deleteButton.dataset.deleteDraft;
        if (!window.confirm("Delete this draft permanently?")) return;

        deleteButton.disabled = true;

        const { error } = await client
          .from("simpo_content_items")
          .delete()
          .eq("id", id)
          .eq("creator_user_id", creatorUserId)
          .eq("status", "draft");

        if (error) {
          window.alert("Could not delete draft: " + error.message);
          deleteButton.disabled = false;
          return;
        }

        await loadCreatorPublications(account);
      }

      if (publishButton) {
        const id = publishButton.dataset.publishDraft;
        window.location.href = "index.html?draft=" + encodeURIComponent(id);
      }
    });
  }
}



async function loadCreatorEarnings(account) {
  const ids = {
    gross: $("creatorGrossSales"),
    fees: $("creatorPlatformFees"),
    earnings: $("creatorTotalEarnings"),
    confirmed: $("creatorConfirmedSales"),
    pending: $("creatorPendingSales"),
    body: $("creatorTransactionsBody")
  };

  const formatAmount = (amount, currency) => {
    const value = Number(amount || 0);
    try {
      return new Intl.NumberFormat(undefined, {
        style: "currency",
        currency: currency || "UGX",
        maximumFractionDigits: 2
      }).format(value);
    } catch (_) {
      return `${currency || "UGX"} ${value.toLocaleString()}`;
    }
  };

  const setCard = (element, value) => {
    if (element) element.textContent = value;
  };

  const { data, error } = await client.rpc(
    "simpo_creator_financial_overview"
  );

  if (error) {
    setCard(ids.gross, "Unavailable");
    setCard(ids.fees, "Unavailable");
    setCard(ids.earnings, "Unavailable");
    if (ids.body) {
      ids.body.innerHTML = "";
      const row = document.createElement("tr");
      const cell = document.createElement("td");
      cell.colSpan = 7;
      cell.textContent = "Could not load earnings: " + error.message;
      row.appendChild(cell);
      ids.body.appendChild(row);
    }
    return;
  }

  const currencies = Array.isArray(data?.currencies)
    ? data.currencies
    : [];

  const currencyLines = (field) => currencies.length
    ? currencies.map(item =>
        formatAmount(item[field], item.currency)
      ).join(" | ")
    : "0";

  setCard(ids.gross, currencyLines("gross_revenue"));
  setCard(ids.fees, currencyLines("platform_fees"));
  setCard(ids.earnings, currencyLines("creator_earnings"));

  const confirmed = currencies.reduce(
    (sum, item) => sum + Number(item.confirmed_sales || 0), 0
  );
  const pending = currencies.reduce(
    (sum, item) => sum + Number(item.pending_sales || 0), 0
  );

  // These cards show transaction counts, not sums of different currencies.
  setCard(ids.confirmed, confirmed.toLocaleString() + " confirmed");
  setCard(ids.pending, pending.toLocaleString() + " pending");

  if (ids.body) {
    const table = ids.body.closest("table");

    if (table) {
      let head = table.querySelector("thead");
      if (!head) {
        head = document.createElement("thead");
        table.insertBefore(head, table.firstChild);
      }

      head.innerHTML = `
        <tr>
          <th>Publication</th>
          <th>Gross sale</th>
          <th>Your earnings</th>
          <th>Currency</th>
          <th>Payment</th>
          <th>Payout</th>
          <th>Date</th>
        </tr>
      `;
    }

    ids.body.innerHTML = "";

    const sales = Array.isArray(data?.recent_sales)
      ? data.recent_sales
      : [];

    if (!sales.length) {
      const row = document.createElement("tr");
      const cell = document.createElement("td");
      cell.colSpan = 7;
      cell.textContent = "No sales recorded yet.";
      row.appendChild(cell);
      ids.body.appendChild(row);
    } else {
      sales.forEach(sale => {
        const row = document.createElement("tr");
        const values = [
          sale.resource_title || "Publication",
          formatAmount(sale.gross_amount, sale.currency),
          formatAmount(sale.creator_earning, sale.currency),
          sale.currency || "UGX",
          sale.payment_status || "pending",
          sale.payout_status || "pending",
          sale.created_at
            ? new Date(sale.created_at).toLocaleDateString()
            : "—"
        ];

        values.forEach(value => {
          const cell = document.createElement("td");
          cell.textContent = String(value);
          row.appendChild(cell);
        });

        ids.body.appendChild(row);
      });
    }
  }

  let note = $("creatorEarningsCurrencyNote");
  if (!note && ids.earnings) {
    note = document.createElement("p");
    note.id = "creatorEarningsCurrencyNote";
    note.style.fontSize = "0.85em";
    note.style.opacity = "0.8";
    ids.earnings.insertAdjacentElement("afterend", note);
  }

  if (note) {
    note.textContent = currencies.length
      ? "Currency breakdown: " + currencies.map(item =>
          `${item.currency}: ${Number(item.total_sales || 0)} sale(s), ` +
          `confirmed revenue ${formatAmount(item.confirmed_sales, item.currency)}, ` +
          `pending payment ${formatAmount(item.pending_sales, item.currency)}, ` +
          `pending payout ${formatAmount(item.pending_payout, item.currency)}, ` +
          `paid out ${formatAmount(item.paid_out, item.currency)}`
        ).join(" | ")
      : "No financial activity recorded yet.";
  }
}

function setupCreatorEarnings(account) {
  const button = $("refreshCreatorEarnings");

  if (button && button.dataset.bound !== "true") {
    button.dataset.bound = "true";
    button.addEventListener("click", () => loadCreatorEarnings(account));
  }

  loadCreatorEarnings(account);
}

async function loadCreatorProfile(account) {
  const form = $("creatorProfileForm");
  if (!form) return;

  const message = $("creatorProfileMessage");
  const userId = account?.user_id || account?.user?.id || account?.id;

  if (!userId) {
    if (message) message.textContent = "Creator account information unavailable.";
    return;
  }

  const { data, error } = await client
    .from("simpo_creator_profiles")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    if (message) message.textContent = error.message;
    return;
  }

  const fields = {
    creatorDisplayName: data?.display_name,
    creatorBio: data?.bio,
    creatorOrganisation: data?.organisation,
    creatorExpertise: data?.expertise?.join(", "),
    creatorWebsite: data?.website_url,
    creatorProfileSlug: data?.profile_slug,
    creatorAvatar: data?.avatar_url
  };

  Object.entries(fields).forEach(([id, val]) => {
    if ($(id) && val != null) $(id).value = val;
  });

  if ($("creatorProfilePublic")) {
    $("creatorProfilePublic").checked = data?.is_public !== false;
  }

  // Public creator profile link
  let publicLink = $("creatorPublicProfileLink");

  if (!publicLink) {
    publicLink = document.createElement("div");
    publicLink.id = "creatorPublicProfileLink";
    publicLink.style.cssText =
      "margin:16px 0;padding:14px;border:1px solid #64d6b0;border-radius:10px;";
    form.appendChild(publicLink);
  }

  const updatePublicLink = () => {
    const currentSlug = $("creatorProfileSlug")?.value.trim().toLowerCase();
    publicLink.replaceChildren();

    if (!currentSlug) {
      publicLink.textContent = "Add a profile slug to generate your public page link.";
      return;
    }

    const url = new URL("creator.html", window.location.href);
    url.searchParams.set("slug", currentSlug);

    const heading = document.createElement("strong");
    heading.textContent = "Your public SIMPO profile";

    const link = document.createElement("a");
    link.href = url.href;
    link.textContent = url.href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.style.cssText = "display:block;overflow-wrap:anywhere;margin:8px 0;";

    const copy = document.createElement("button");
    copy.type = "button";
    copy.textContent = "Copy profile link";
    copy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(url.href);
        copy.textContent = "Link copied!";
      } catch {
        copy.textContent = "Copy unavailable — select the link above.";
      }
    });

    publicLink.append(heading, link, copy);
  };

  $("creatorProfileSlug")?.addEventListener("input", updatePublicLink);
  updatePublicLink();

  form.addEventListener("submit", async event => {
    event.preventDefault();

    const payload = {
      user_id: userId,
      display_name: $("creatorDisplayName").value.trim(),
      bio: $("creatorBio").value.trim(),
      organisation: $("creatorOrganisation").value.trim(),
      expertise: $("creatorExpertise").value
        .split(",").map(v => v.trim()).filter(Boolean),
      website_url: $("creatorWebsite").value.trim() || null,
      profile_slug: $("creatorProfileSlug").value.trim().toLowerCase() || null,
      avatar_url: $("creatorAvatar").value.trim() || null,
      is_public: $("creatorProfilePublic").checked
    };

    const { error: saveError } = await client
      .from("simpo_creator_profiles")
      .upsert(payload, { onConflict: "user_id" });

    if (message) {
      message.textContent = saveError
        ? "Could not save profile: " + saveError.message
        : "Creator profile saved successfully.";
    }
  }, { once: true });
}


async function loadCreatorAnalytics(account) {
  const centre = $("creatorCentre");
  if (!centre) return;

  let panel = $("creatorAnalytics");

  if (!panel) {
    panel = document.createElement("section");
    panel.id = "creatorAnalytics";
    panel.style.cssText = "margin:24px 0;padding:20px;border:1px solid var(--border-color, #344256);border-radius:14px;";
    panel.innerHTML = `
      <h2>Publication Analytics</h2>
      <p>Live overview of your SIMPO publishing activity.</p>
      <div id="creatorAnalyticsCards" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:12px;margin:18px 0;"></div>
      <h3>Audience Engagement</h3>
      <div id="creatorEngagementCards" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:12px;margin:18px 0;"></div>
      <h3>Most Viewed Publications</h3>
      <div id="creatorTopResources"></div>
      <h3>Publication Breakdown</h3>
      <div id="creatorAnalyticsBreakdown"></div>
      <h3 style="margin-top:20px;">Recently Added</h3>
      <div id="creatorAnalyticsRecent"></div>
      <p id="creatorAnalyticsMessage" role="status"></p>
      <button type="button" id="refreshCreatorAnalytics">Refresh analytics</button>
    `;
    centre.prepend(panel);
  }

  const userId = account?.user_id || account?.user?.id || account?.id;
  const message = $("creatorAnalyticsMessage");

  if (!userId) {
    message.textContent = "Creator account information unavailable.";
    return;
  }

  const refresh = async () => {
    message.textContent = "Updating analytics...";

    const { data, error } = await client
      .from("simpo_content_items")
      .select("id,title,status,content_type,content_format,created_at")
      .eq("creator_user_id", userId)
      .order("created_at", { ascending: false });

    if (error) {
      message.textContent = "Could not load analytics: " + error.message;
      return;
    }

    const items = data || [];

    let engagementError = null;
    let engagement = [];

    const engagementResult = await client.rpc(
      "simpo_creator_engagement_summary"
    );

    if (engagementResult.error) {
      engagementError = engagementResult.error;
    } else {
      engagement = Array.isArray(engagementResult.data)
        ? engagementResult.data
        : [];
    }

    const totalViews = engagement.reduce(
      (sum, item) => sum + Number(item.views || 0), 0
    );
    const totalDownloads = engagement.reduce(
      (sum, item) => sum + Number(item.downloads || 0), 0
    );

    const engagementMetrics = [
      ["Resource views", totalViews],
      ["Download clicks", totalDownloads]
    ];

    $("creatorEngagementCards").innerHTML = engagementMetrics.map(([label, value]) => `
      <div style="padding:16px;border-radius:10px;background:var(--card-bg, #202f45);">
        <div style="font-size:26px;font-weight:700;">${value.toLocaleString()}</div>
        <div style="font-size:13px;opacity:.8;">${label}</div>
      </div>
    `).join("");

    const topResources = [...engagement].sort(
      (a, b) => Number(b.views || 0) - Number(a.views || 0)
    ).slice(0, 5);

    $("creatorTopResources").innerHTML = topResources.length
      ? topResources.map(item => `
          <div style="padding:10px 0;border-bottom:1px solid var(--border-color, #344256);">
            <strong>${String(item.title || "Untitled").replace(/[&<>"']/g, "")}</strong>
            <span style="float:right;">${Number(item.views || 0)} views · ${Number(item.downloads || 0)} downloads</span>
          </div>
        `).join("")
      : "<p>No resource engagement recorded yet.</p>";

    const count = status => items.filter(item => item.status === status).length;

    const metrics = [
      ["Total publications", items.length],
      ["Published", count("published")],
      ["Drafts", count("draft")],
      ["Pending review", count("pending_review")],
      ["Rejected", count("rejected")],
      ["Archived", count("archived")]
    ];

    $("creatorAnalyticsCards").innerHTML = metrics.map(([label, value]) => `
      <div style="padding:16px;border-radius:10px;background:var(--card-bg, #202f45);">
        <div style="font-size:26px;font-weight:700;">${value}</div>
        <div style="font-size:13px;opacity:.8;">${label}</div>
      </div>
    `).join("");

    const types = {};
    items.forEach(item => {
      const type = item.content_format || item.content_type || "Unspecified";
      types[type] = (types[type] || 0) + 1;
    });

    $("creatorAnalyticsBreakdown").innerHTML =
      Object.keys(types).length
        ? Object.entries(types).map(([type, total]) => `
            <div style="display:flex;justify-content:space-between;padding:9px 0;border-bottom:1px solid var(--border-color, #344256);">
              <span>${type.replace(/[&<>"']/g, "")}</span>
              <strong>${total}</strong>
            </div>
          `).join("")
        : "<p>No publications recorded yet.</p>";

    const recent = items.slice(0, 5);

    $("creatorAnalyticsRecent").innerHTML =
      recent.length
        ? recent.map(item => `
            <div style="padding:10px 0;border-bottom:1px solid var(--border-color, #344256);">
              <strong>${String(item.title || "Untitled").replace(/[&<>"']/g, "")}</strong>
              <span style="float:right;">${String(item.status || "").replace(/[&<>"']/g, "")}</span>
              <div style="font-size:12px;opacity:.7;">
                ${item.created_at ? new Date(item.created_at).toLocaleDateString() : ""}
              </div>
            </div>
          `).join("")
        : "<p>Your publications will appear here.</p>";

    message.textContent = engagementError
      ? "Publication statistics updated. Engagement statistics are currently unavailable."
      : "Publication and engagement analytics updated successfully.";
  };

  const button = $("refreshCreatorAnalytics");
  if (button && !button.dataset.bound) {
    button.dataset.bound = "true";
    button.addEventListener("click", refresh);
  }

  await refresh();
}

async function loadCreatorSettings(account) {
  const form = $("creatorSettingsForm");
  if (!form) return;

  const message = $("creatorSettingsMessage");
  const userId = account?.user_id || account?.user?.id || account?.id;

  if (!userId) {
    if (message) message.textContent = "Creator account information unavailable.";
    return;
  }

  const { data, error } = await client
    .from("simpo_creator_settings")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    if (message) message.textContent = error.message;
    return;
  }

  const settings = data || {};

  $("creatorEmailNotifications").checked = settings.email_notifications ?? true;
  $("creatorSalesNotifications").checked = settings.sales_notifications ?? true;
  $("creatorPublicationNotifications").checked = settings.publication_notifications ?? true;
  $("creatorPlatformAnnouncements").checked = settings.announcement_notifications ?? true;
  $("creatorPreferredLanguage").value = settings.preferred_language || "en";
  $("creatorTimezone").value = settings.timezone || "Africa/Kampala";

  if (form.dataset.bound === "true") return;
  form.dataset.bound = "true";

  form.addEventListener("submit", async event => {
    event.preventDefault();

    const button = $("saveCreatorSettings");
    button.disabled = true;
    message.textContent = "Saving settings...";

    const values = {
      user_id: userId,
      email_notifications: $("creatorEmailNotifications").checked,
      sales_notifications: $("creatorSalesNotifications").checked,
      publication_notifications: $("creatorPublicationNotifications").checked,
      announcement_notifications: $("creatorPlatformAnnouncements").checked,
      preferred_language: $("creatorPreferredLanguage").value,
      timezone: $("creatorTimezone").value.trim() || "Africa/Kampala"
    };

    try {
      const { error: saveError } = await client
        .from("simpo_creator_settings")
        .upsert(values, { onConflict: "user_id" });

      if (saveError) throw saveError;
      message.textContent = "Account settings saved successfully.";
    } catch (error) {
      message.textContent = "Unable to save settings: " + error.message;
    } finally {
      button.disabled = false;
    }
  });

  const resetButton = $("creatorPasswordReset");

  if (resetButton && resetButton.dataset.bound !== "true") {
    resetButton.dataset.bound = "true";

    resetButton.addEventListener("click", async () => {
      const securityMessage = $("creatorSecurityMessage");
      resetButton.disabled = true;
      securityMessage.textContent = "Requesting password reset...";

      try {
        let email = account?.user?.email || account?.email;

        if (!email) {
          const { data, error } = await client.auth.getUser();
          if (error) throw error;
          email = data?.user?.email;
        }

        if (!email) throw new Error("Registered email address unavailable.");

        const redirectTo = new URL("auth.html?mode=recovery", window.location.href).toString();

        const { error } = await client.auth.resetPasswordForEmail(
          email, { redirectTo }
        );

        if (error) throw error;

        securityMessage.textContent =
          "If the address is registered, a password reset link will be sent.";
      } catch (error) {
        securityMessage.textContent = "Unable to request reset: " + error.message;
      } finally {
        resetButton.disabled = false;
      }
    });
  }
}



async function loadCreatorDailyEngagement() {
  const centre = document.getElementById("creatorCentre");
  if (!centre) return;

  let panel = document.getElementById("creatorDailyEngagement");
  if (!panel) {
    panel = document.createElement("section");
    panel.id = "creatorDailyEngagement";
    panel.className = "creator-analytics-card";
    panel.style.cssText =
      "margin:20px 0;padding:20px;border-radius:12px;background:var(--card-bg,#fff);";

    panel.innerHTML = `
      <h3>30-Day Publication Performance</h3>
      <p>Daily views and downloads across your published resources.</p>
      <div id="creatorDailyTotals">Loading your 30-day report...</div>
      <div id="creatorDailyChart"
        style="display:flex;align-items:flex-end;gap:4px;height:180px;margin:24px 0 10px;overflow:hidden;">
      </div>
      <div style="display:flex;gap:16px;flex-wrap:wrap;font-size:13px;">
        <span>🔵 Views</span>
        <span>🟢 Downloads</span>
      </div>
      <div id="creatorDailyLabels"
        style="display:flex;justify-content:space-between;font-size:11px;opacity:.7;">
        <span>30 days ago</span><span>Today</span>
      </div>
      <p id="creatorDailyStatus" style="font-size:12px;"></p>
    `;

    centre.appendChild(panel);
  }

  const totalsHost = document.getElementById("creatorDailyTotals");
  const chartHost = document.getElementById("creatorDailyChart");
  const statusHost = document.getElementById("creatorDailyStatus");

  try {
    const { data, error } = await client.rpc(
      "simpo_creator_engagement_daily"
    );

    if (error) throw error;

    const rows = data || [];
    const totalViews = rows.reduce(
      (sum, row) => sum + Number(row.views || 0), 0
    );
    const totalDownloads = rows.reduce(
      (sum, row) => sum + Number(row.downloads || 0), 0
    );

    totalsHost.innerHTML = `
      <div style="display:flex;gap:24px;flex-wrap:wrap;">
        <div>
          <div style="font-size:13px;opacity:.7;">30-day views</div>
          <strong style="font-size:26px;">${totalViews.toLocaleString()}</strong>
        </div>
        <div>
          <div style="font-size:13px;opacity:.7;">30-day downloads</div>
          <strong style="font-size:26px;">${totalDownloads.toLocaleString()}</strong>
        </div>
      </div>
    `;

    const maxValue = Math.max(
      1,
      ...rows.map(row =>
        Number(row.views || 0) + Number(row.downloads || 0)
      )
    );

    chartHost.innerHTML = rows.map(row => {
      const views = Number(row.views || 0);
      const downloads = Number(row.downloads || 0);
      const total = views + downloads;
      const height = Math.max(3, (total / maxValue) * 150);
      const viewHeight = total ? height * views / total : 0;
      const downloadHeight = total ? height * downloads / total : 0;

      const date = new Date(row.report_date + "T00:00:00");
      const label = date.toLocaleDateString(undefined, {
        day: "numeric",
        month: "short"
      });

      return `
        <div title="${label}: ${views} views, ${downloads} downloads"
          style="flex:1;min-width:3px;height:160px;display:flex;align-items:flex-end;justify-content:center;">
          <div style="width:100%;max-width:18px;height:${height}px;display:flex;flex-direction:column;justify-content:flex-end;">
            <div style="height:${downloadHeight}px;background:#16a34a;border-radius:3px 3px 0 0;"></div>
            <div style="height:${viewHeight}px;background:#3b82f6;"></div>
          </div>
        </div>
      `;
    }).join("");

    statusHost.textContent =
      "Reporting period: " +
      (rows.length ? rows[0].report_date : "No data") +
      " to " +
      (rows.length ? rows[rows.length - 1].report_date : "No data") +
      ". Figures represent recorded events, not unique visitors.";

  } catch (error) {
    totalsHost.textContent = "Could not load the 30-day report.";
    statusHost.textContent = error.message || "Please try again later.";
    console.error("Creator daily analytics:", error);
  }
}


async function loadCreatorPerformanceAnalytics(account) {
  loadCreatorDailyEngagement();

  const creatorUserId =
    account?.user_id || account?.user?.id || account?.id;

  if (!creatorUserId) return;

  const host = $("creatorCentre");
  if (!host) return;

  let panel = $("creatorPerformanceAnalytics");

  if (!panel) {
    panel = document.createElement("section");
    panel.id = "creatorPerformanceAnalytics";
    panel.className = "creator-analytics-panel";
    panel.innerHTML = `
      <div class="creator-analytics-heading">
        <div>
          <h2>Creator Analytics</h2>
          <p>Understand your publishing activity and financial performance.</p>
        </div>
        <button type="button" id="refreshCreatorPerformance">Refresh Analytics</button>
      </div>
      <div id="creatorAnalyticsMessage" role="status">Loading your analytics...</div>
      <div id="creatorAnalyticsStats" class="creator-analytics-grid"></div>
      <div class="creator-analytics-columns">
        <div class="creator-analytics-card">
          <h3>Publication Breakdown</h3>
          <div id="creatorAnalyticsBreakdown"></div>
        </div>
        <div class="creator-analytics-card">
          <h3>Financial Performance</h3>
          <div id="creatorAnalyticsFinance"></div>
        </div>
      </div>
      <div class="creator-analytics-card">
        <h3>Publication Engagement</h3>
        <div id="creatorAnalyticsEngagement">Loading engagement...</div>
      </div>
      <div class="creator-analytics-card">
        <h3>Recent Sales</h3>
        <div class="creator-analytics-table-wrap">
          <table>
            <thead>
              <tr>
                <th>Publication</th>
                <th>Sale</th>
                <th>Your Earnings</th>
                <th>Payment</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody id="creatorAnalyticsSales"></tbody>
          </table>
        </div>
      </div>
    `;
    host.appendChild(panel);
  }

  const message = $("creatorAnalyticsMessage");
  const stats = $("creatorAnalyticsStats");
  const breakdown = $("creatorAnalyticsBreakdown");
  const finance = $("creatorAnalyticsFinance");
  const salesBody = $("creatorAnalyticsSales");

  const escapeHTML = value => String(value ?? "").replace(
    /[&<>"']/g,
    char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]
  );

  const money = (value, currency) =>
    `${escapeHTML(currency || "")} ${Number(value || 0).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    })}`;

  async function refresh() {
    message.textContent = "Refreshing analytics...";

    const [contentResult, salesResult] = await Promise.all([
      client
        .from("simpo_content_items")
        .select("id,title,status,content_type,created_at")
        .eq("creator_user_id", creatorUserId)
        .order("created_at", { ascending: false }),

      client
        .from("simpo_creator_sales")
        .select("resource_title,gross_amount,creator_earning,currency,payment_status,payout_status,created_at")
        .eq("creator_user_id", creatorUserId)
        .order("created_at", { ascending: false })
        .limit(100)
    ]);

    if (contentResult.error) {
      message.textContent = "Could not load publication analytics: " + contentResult.error.message;
      return;
    }

    if (salesResult.error) {
      message.textContent = "Could not load sales analytics: " + salesResult.error.message;
      return;
    }

    const items = contentResult.data || [];
    const sales = salesResult.data || [];

    const count = status =>
      items.filter(item => item.status === status).length;

    const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;

    const recentPublications = items.filter(item =>
      item.created_at && new Date(item.created_at).getTime() >= thirtyDaysAgo
    ).length;

    const publishedRecently = items.filter(item =>
      item.status === "published" &&
      item.created_at &&
      new Date(item.created_at).getTime() >= thirtyDaysAgo
    ).length;

    const cards = [
      ["Total Publications", items.length],
      ["Published", count("published")],
      ["Drafts", count("draft")],
      ["Pending Review", count("pending_review")],
      ["Rejected", count("rejected")],
      ["Archived", count("archived")],
      ["Added in 30 Days", recentPublications],
      ["Published in 30 Days", publishedRecently]
    ];

    stats.innerHTML = cards.map(([label, value]) => `
      <div class="creator-analytics-stat">
        <span>${escapeHTML(label)}</span>
        <strong>${Number(value).toLocaleString()}</strong>
      </div>
    `).join("");

    const types = {};
    items.forEach(item => {
      const type = item.content_type || "Other";
      types[type] = (types[type] || 0) + 1;
    });

    breakdown.innerHTML = Object.keys(types).length
      ? Object.entries(types).map(([type, total]) => `
          <div class="creator-analytics-breakdown-row">
            <span>${escapeHTML(type)}</span>
            <strong>${total}</strong>
          </div>
        `).join("")
      : "<p>No publications yet.</p>";

    const currencies = {};

    sales.forEach(sale => {
      const currency = sale.currency || "Unspecified";
      if (!currencies[currency]) {
        currencies[currency] = {
          sales: 0,
          confirmed: 0,
          pending: 0,
          earnings: 0,
          pendingPayout: 0,
          paidOut: 0
        };
      }

      const row = currencies[currency];
      row.sales += Number(sale.gross_amount || 0);

      if (sale.payment_status === "paid" || sale.payment_status === "confirmed") {
        row.confirmed += Number(sale.gross_amount || 0);
        row.earnings += Number(sale.creator_earning || 0);

        if (sale.payout_status === "paid" || sale.payout_status === "completed") {
          row.paidOut += Number(sale.creator_earning || 0);
        } else {
          row.pendingPayout += Number(sale.creator_earning || 0);
        }
      } else if (sale.payment_status === "pending") {
        row.pending += Number(sale.gross_amount || 0);
      }
    });

    finance.innerHTML = Object.entries(currencies).length
      ? Object.entries(currencies).map(([currency, row]) => `
          <div class="creator-analytics-currency">
            <h4>${escapeHTML(currency)}</h4>
            <p>Recorded sales: <strong>${money(row.sales, currency)}</strong></p>
            <p>Confirmed sales: ${money(row.confirmed, currency)}</p>
            <p>Pending payments: ${money(row.pending, currency)}</p>
            <p>Your confirmed earnings: <strong>${money(row.earnings, currency)}</strong></p>
            <p>Awaiting payout: ${money(row.pendingPayout, currency)}</p>
            <p>Paid out: ${money(row.paidOut, currency)}</p>
          </div>
        `).join("")
      : "<p>No sales have been recorded yet.</p>";

    salesBody.innerHTML = sales.length
      ? sales.slice(0, 10).map(sale => `
          <tr>
            <td>${escapeHTML(sale.resource_title || "Publication")}</td>
            <td>${money(sale.gross_amount, sale.currency)}</td>
            <td>${money(sale.creator_earning, sale.currency)}</td>
            <td>${escapeHTML(sale.payment_status || "Unknown")}</td>
            <td>${sale.created_at ? escapeHTML(new Date(sale.created_at).toLocaleDateString()) : "—"}</td>
          </tr>
        `).join("")
      : '<tr><td colspan="5">No transactions recorded yet.</td></tr>';


    const engagementHost = $("creatorAnalyticsEngagement");

    if (engagementHost) {
      const { data: engagement, error: engagementError } =
        await client.rpc("simpo_creator_engagement_summary");

      if (engagementError) {
        engagementHost.textContent =
          "Engagement data unavailable: " + engagementError.message;
      } else {
        const rows = engagement || [];
        const totalViews = rows.reduce((sum, row) => sum + Number(row.views || 0), 0);
        const totalDownloads = rows.reduce((sum, row) => sum + Number(row.downloads || 0), 0);

        engagementHost.innerHTML = `
          <div class="creator-analytics-grid">
            <div class="creator-analytics-stat">
              <span>Recorded views</span>
              <strong>${totalViews.toLocaleString()}</strong>
            </div>
            <div class="creator-analytics-stat">
              <span>Recorded downloads</span>
              <strong>${totalDownloads.toLocaleString()}</strong>
            </div>
          </div>
          ${rows.length ? rows.map(row => `
            <div class="creator-analytics-breakdown-row">
              <span>${escapeHTML(row.title || "Publication")}</span>
              <strong>${Number(row.views || 0)} views · ${Number(row.downloads || 0)} downloads</strong>
            </div>
          `).join("") : "<p>No engagement recorded yet.</p>"}
          <p><small>These are recorded events, not unique visitors.</small></p>
        `;
      }
    }

    message.textContent =
      "Analytics updated. Publication and financial figures reflect recorded platform data.";
  }

  const refreshButton = $("refreshCreatorPerformance");
  if (refreshButton && !refreshButton.dataset.initialized) {
    refreshButton.dataset.initialized = "true";
    refreshButton.addEventListener("click", refresh);
  }

  await refresh();
}


async function loadCreatorNotifications(account) {
  const panel = document.getElementById("creatorNotificationsPanel");
  if (!panel) return;

  const userId = account?.user_id || account?.user?.id || account?.id;
  if (!userId) return;

  const list = panel.querySelector("#creatorNotificationsList");
  const count = panel.querySelector("#creatorNotificationsCount");
  const message = panel.querySelector("#creatorNotificationsMessage");

  if (message) message.textContent = "Loading notifications...";

  const { data, error } = await client
    .from("simpo_notifications")
    .select("id,title,message,notification_type,content_item_id,is_read,created_at")
    .eq("recipient_user_id", userId)
    .order("created_at", { ascending: false })
    .limit(30);

  if (error) {
    if (message) message.textContent =
      "Unable to load notifications: " + error.message;
    return;
  }

  const notifications = data || [];
  const unread = notifications.filter(n => !n.is_read).length;

  if (count) count.textContent = unread + " unread";
  if (list) list.replaceChildren();

  if (!notifications.length) {
    if (message) message.textContent = "You have no notifications yet.";
    return;
  }

  if (message) {
    message.textContent = notifications.length +
      " recent notifications · " + unread + " unread.";
  }

  for (const notification of notifications) {
    const card = document.createElement("article");
    card.style.cssText =
      "padding:12px;margin:8px 0;border-radius:9px;" +
      "border:1px solid var(--border-color,#ddd);" +
      (notification.is_read ? "opacity:.75;" : "background:rgba(22,132,91,.07);");

    const heading = document.createElement("strong");
    heading.textContent = notification.title || "SIMPO notification";

    const status = document.createElement("span");
    status.textContent = notification.is_read ? "Read" : "Unread";
    status.style.cssText =
      "float:right;font-size:12px;font-weight:600;" +
      (notification.is_read ? "color:#64748b;" : "color:#16845b;");

    const body = document.createElement("p");
    body.textContent = notification.message || "";
    body.style.cssText = "margin:9px 0;white-space:pre-wrap;";

    const date = document.createElement("small");
    date.textContent = notification.created_at
      ? new Date(notification.created_at).toLocaleString()
      : "";

    card.append(heading, status, body, date);

    const actions = document.createElement("div");
    actions.style.cssText = "display:flex;gap:10px;margin-top:10px;";

    if (!notification.is_read) {
      const readButton = document.createElement("button");
      readButton.type = "button";
      readButton.textContent = "Mark as read";

      readButton.addEventListener("click", async () => {
        readButton.disabled = true;

        const { error: updateError } = await client
          .from("simpo_notifications")
          .update({
            is_read: true,
            read_at: new Date().toISOString()
          })
          .eq("id", notification.id)
          .eq("recipient_user_id", userId);

        if (updateError) {
          window.alert("Could not update notification: " + updateError.message);
          readButton.disabled = false;
          return;
        }

        await loadCreatorNotifications(account);
      });

      actions.appendChild(readButton);
    }

    if (notification.content_item_id) {
      const publicationLink = document.createElement("a");
      publicationLink.href = "#creatorPublicationsBody";
      publicationLink.textContent = "View publications";
      publicationLink.addEventListener("click", async () => {
        if (!notification.is_read) {
          await client.from("simpo_notifications")
            .update({
              is_read: true,
              read_at: new Date().toISOString()
            })
            .eq("id", notification.id)
            .eq("recipient_user_id", userId);
        }
        setTimeout(() => {
          document.getElementById("creatorPublicationsBody")
            ?.scrollIntoView({ behavior: "smooth", block: "center" });
          loadCreatorNotifications(account);
        }, 100);
      });
      actions.appendChild(publicationLink);
    }

    card.appendChild(actions);
    list.appendChild(card);
  }
}

function setupCreatorNotifications(account) {
  const centre = document.getElementById("creatorCentre");
  if (!centre) return;

  let panel = document.getElementById("creatorNotificationsPanel");

  if (!panel) {
    panel = document.createElement("section");
    panel.id = "creatorNotificationsPanel";
    panel.style.cssText =
      "margin:18px 0;padding:16px;border:1px solid var(--border-color,#ddd);" +
      "border-radius:12px;";

    const heading = document.createElement("h3");
    heading.textContent = "Notifications";

    const count = document.createElement("span");
    count.id = "creatorNotificationsCount";
    count.style.cssText = "margin-left:10px;font-size:13px;";

    const controls = document.createElement("div");
    controls.style.cssText = "display:flex;gap:10px;margin:12px 0;";

    const refresh = document.createElement("button");
    refresh.type = "button";
    refresh.textContent = "Refresh";
    refresh.addEventListener("click", () =>
      loadCreatorNotifications(account)
    );

    const markAll = document.createElement("button");
    markAll.type = "button";
    markAll.textContent = "Mark all as read";
    markAll.addEventListener("click", async () => {
      markAll.disabled = true;

      const userId = account?.user_id || account?.user?.id || account?.id;
      const { error } = await client
        .from("simpo_notifications")
        .update({
          is_read: true,
          read_at: new Date().toISOString()
        })
        .eq("recipient_user_id", userId)
        .eq("is_read", false);

      markAll.disabled = false;

      if (error) {
        window.alert("Could not update notifications: " + error.message);
        return;
      }

      await loadCreatorNotifications(account);
    });

    controls.append(refresh, markAll);

    const message = document.createElement("p");
    message.id = "creatorNotificationsMessage";

    const list = document.createElement("div");
    list.id = "creatorNotificationsList";

    heading.appendChild(count);
    panel.append(heading, controls, message, list);
    centre.prepend(panel);
  }

  loadCreatorNotifications(account);
}

function setupCreatorCentre(account) {
  setupCreatorNotifications(account);

  const roles = Array.isArray(account.roles) ? account.roles : [];
  const isCreator = roles.includes("creator");

  $("creatorNavigation").hidden = !isCreator;
  $("creatorCentre").hidden = !isCreator;

  if (!isCreator) return;

  loadCreatorAnalytics(account);
  loadCreatorProfile(account);
  loadCreatorPerformanceAnalytics(account);
  loadCreatorSettings(account);

  loadCreatorPublications(account);
  setupCreatorPublicationEditing(account);
  setupCreatorEarnings(account);
  setupCreatorDraftManagement(account);

  $("refreshCreatorPublications").addEventListener("click", () =>
    loadCreatorPublications(account)
  );

  $("creatorNavigation").querySelectorAll('a[href^="#"]').forEach(link => {
    link.addEventListener("click", event => {
      const target = document.querySelector(link.getAttribute("href"));
      if (!target) return;
      event.preventDefault();
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });
}

async function loadPlatformOverview() {
    const message = $("overviewMessage");
    const button = $("refreshOverview");

    button.disabled = true;
    message.textContent = "Loading platform statistics...";

    try {
      const { data, error } = await client.rpc(
        "simpo_admin_platform_overview"
      );

      if (error) throw error;
      if (!data || typeof data !== "object") {
        throw new Error("Platform statistics were not returned.");
      }

      const statistics = {
        overviewTotal: data.total_accounts,
        overviewActive: data.active_accounts,
        overviewSuspended: data.suspended_accounts,
        overviewStudents: data.students,
        overviewCreators: data.creators,
        overviewAdmins: data.administrators,
        overviewSuperAdmins: data.super_admins
      };

      Object.entries(statistics).forEach(([id, value]) => {
        $(id).textContent = Number(value || 0).toLocaleString();
      });

      message.textContent = "Platform statistics updated successfully.";
    } catch (error) {
      message.textContent =
        error.message || "Unable to load platform statistics.";
    } finally {
      button.disabled = false;
    }
  }

  function setupPlatformOverview(account) {
    const isSuperAdmin =
      Array.isArray(account.roles) &&
      account.roles.includes("super_admin");

    $("platformOverview").hidden = !isSuperAdmin;

    if (!isSuperAdmin) return;

    $("refreshOverview").addEventListener("click", loadPlatformOverview);
    loadPlatformOverview();
  }

  
async function loadPlatformActivity() {
  const message = $("activityMessage");
  const body = $("activityTableBody");
  const refreshButton = $("refreshActivityButton");

  message.textContent = "Loading platform activity...";
  refreshButton.disabled = true;
  body.replaceChildren();

  try {
    const { data, error } = await supabase.rpc(
      "simpo_admin_recent_activity",
      { p_limit: 50 }
    );

    if (error) throw error;

    if (!Array.isArray(data) || data.length === 0) {
      const row = document.createElement("tr");
      const cell = document.createElement("td");
      cell.colSpan = 5;
      cell.textContent = "No platform activity has been recorded yet.";
      row.appendChild(cell);
      body.appendChild(row);
      message.textContent = "";
      return;
    }

    data.forEach((event) => {
      const row = document.createElement("tr");
      const values = [
        String(event.event_type || "Platform event").replaceAll("_", " "),
        event.actor_user_id || "System",
        event.target_user_id || "Not specified",
        event.details ? JSON.stringify(event.details) : "—",
        event.created_at
          ? new Date(event.created_at).toLocaleString()
          : "Unknown"
      ];

      values.forEach((value, index) => {
        const cell = document.createElement("td");
        cell.textContent = index === 1 || index === 2
          ? (value.length > 18 ? value.slice(0, 8) + "…" + value.slice(-6) : value)
          : value;
        row.appendChild(cell);
      });

      body.appendChild(row);
    });

    message.textContent = "Showing the latest " + data.length + " events.";
  } catch (error) {
    console.error("Platform activity error:", error);
    message.textContent = error.message || "Could not load platform activity.";
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 5;
    cell.textContent = "Activity could not be loaded. Refresh to try again.";
    row.appendChild(cell);
    body.appendChild(row);
  } finally {
    refreshButton.disabled = false;
  }
}


async function loadPlatformSettings() {
  const message = $("platformSettingsMessage");
  const saveButton = $("savePlatformSettingsButton");

  message.textContent = "Loading settings...";
  saveButton.disabled = true;

  try {
    const { data, error } = await supabase.rpc(
      "simpo_admin_get_platform_settings"
    );

    if (error) throw error;

    const settings = {};
    (data || []).forEach((item) => {
      settings[item.setting_key] = item.setting_value;
    });

    $("settingPlatformName").value = settings.platform_name ?? "SIMPO";
    $("settingRegistration").checked = settings.registration_enabled ?? true;
    $("settingPublishing").checked = settings.publishing_enabled ?? true;
    $("settingMaintenance").checked = settings.maintenance_mode ?? false;
    $("settingMaintenanceMessage").value =
      settings.maintenance_message ?? "";
    $("settingAnnouncement").checked =
      settings.announcement_enabled ?? false;
    $("settingAnnouncementMessage").value =
      settings.announcement_message ?? "";

    message.textContent = "Platform settings loaded.";
  } catch (error) {
    console.error("Platform settings load error:", error);
    message.textContent =
      error.message || "Could not load platform settings.";
  } finally {
    saveButton.disabled = false;
  }
}

async function savePlatformSettings(event) {
  event.preventDefault();

  const message = $("platformSettingsMessage");
  const saveButton = $("savePlatformSettingsButton");

  const settings = {
    platform_name: $("settingPlatformName").value.trim(),
    registration_enabled: $("settingRegistration").checked,
    publishing_enabled: $("settingPublishing").checked,
    maintenance_mode: $("settingMaintenance").checked,
    maintenance_message: $("settingMaintenanceMessage").value.trim(),
    announcement_enabled: $("settingAnnouncement").checked,
    announcement_message: $("settingAnnouncementMessage").value.trim()
  };

  if (!settings.platform_name) {
    message.textContent = "Enter a platform name before saving.";
    return;
  }

  message.textContent = "Saving platform settings...";
  saveButton.disabled = true;

  try {
    const { data, error } = await supabase.rpc(
      "simpo_admin_update_platform_settings",
      { p_settings: settings }
    );

    if (error) throw error;
    if (data !== true) throw new Error("Settings were not confirmed as saved.");

    message.textContent = "Platform settings saved successfully.";
  } catch (error) {
    console.error("Platform settings save error:", error);
    message.textContent =
      error.message || "Could not save platform settings.";
  } finally {
    saveButton.disabled = false;
  }
}


async function loadPublishingOversight() {
  const body = $("publishingTableBody");
  const message = $("publishingMessage");
  const refreshButton = $("refreshContentButton");
  const status = $("contentStatusFilter").value;

  message.textContent = "Loading content...";
  refreshButton.disabled = true;
  body.replaceChildren();

  try {
    const { data, error } = await supabase.rpc(
      "simpo_admin_list_content",
      {
        p_status: status || null,
        p_limit: 200
      }
    );

    if (error) throw error;

    if (!Array.isArray(data) || data.length === 0) {
      const row = document.createElement("tr");
      const cell = document.createElement("td");
      cell.colSpan = 7;
      cell.textContent = "No content found for this filter.";
      row.appendChild(cell);
      body.appendChild(row);
      message.textContent = "No matching content.";
      return;
    }

    data.forEach((item) => {
      const row = document.createElement("tr");

      const values = [
        item.title || "Untitled",
        item.creator_user_id || "Unknown",
        item.content_type || "Unknown",
        String(item.status || "unknown").replaceAll("_", " "),
        item.created_at
          ? new Date(item.created_at).toLocaleString()
          : "Unknown"
      ];

      values.forEach((value, index) => {
        const cell = document.createElement("td");
        cell.textContent = index === 1 && value.length > 22
          ? value.slice(0, 8) + "…" + value.slice(-6)
          : value;
        row.appendChild(cell);
      });

      const noteCell = document.createElement("td");
      const noteInput = document.createElement("input");
      noteInput.type = "text";
      noteInput.maxLength = 1000;
      noteInput.placeholder = "Optional review note";
      noteInput.value = item.review_note || "";
      noteInput.setAttribute("aria-label", "Review note for " + (item.title || "content"));
      noteCell.appendChild(noteInput);
      row.appendChild(noteCell);

      const actionCell = document.createElement("td");
      actionCell.className = "publishing-actions";

      const actions = [
        { label: "Publish", status: "published" },
        { label: "Reject", status: "rejected" },
        { label: "Archive", status: "archived" }
      ];

      actions.forEach((action) => {
        if (item.status === action.status) return;

        const button = document.createElement("button");
        button.type = "button";
        button.textContent = action.label;
        button.addEventListener("click", () => {
          reviewContentItem(
            item.id,
            action.status,
            noteInput.value,
            button
          );
        });
        actionCell.appendChild(button);
      });

      row.appendChild(actionCell);
      body.appendChild(row);
    });

    message.textContent = "Showing " + data.length + " content items.";
  } catch (error) {
    console.error("Publishing oversight error:", error);
    message.textContent = error.message || "Could not load content.";

    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 7;
    cell.textContent = "Content could not be loaded. Please refresh.";
    row.appendChild(cell);
    body.appendChild(row);
  } finally {
    refreshButton.disabled = false;
  }
}

async function reviewContentItem(contentId, status, note, button) {
  const message = $("publishingMessage");

  if (!contentId) {
    message.textContent = "Content identifier is missing.";
    return;
  }

  const actionName = status === "published"
    ? "publish"
    : status === "rejected"
      ? "reject"
      : "archive";

  if (!confirm("Are you sure you want to " + actionName + " this content?")) {
    return;
  }

  button.disabled = true;
  message.textContent = "Updating content...";

  try {
    const { data, error } = await supabase.rpc(
      "simpo_admin_review_content",
      {
        p_content_id: contentId,
        p_status: status,
        p_review_note: note.trim() || null
      }
    );

    if (error) throw error;
    if (data !== true) throw new Error("The content update was not confirmed.");

    message.textContent = "Content successfully updated.";
    await loadPublishingOversight();
  } catch (error) {
    console.error("Content review error:", error);
    message.textContent = error.message || "Could not update content.";
    button.disabled = false;
  }
}

function setupPublishingOversight(account) {
  const section = $("publishingOversight");
  const roles = Array.isArray(account.roles) ? account.roles : [];
  const canManage = roles.includes("super_admin") || roles.includes("admin");

  section.hidden = !canManage;
  if (!canManage) return;

  $("refreshContentButton").addEventListener(
    "click",
    loadPublishingOversight
  );

  $("contentStatusFilter").addEventListener(
    "change",
    loadPublishingOversight
  );

  loadPublishingOversight();
}

function setupPlatformSettings(account) {
  const section = $("platformSettings");
  const roles = Array.isArray(account.roles) ? account.roles : [];
  const isSuperAdmin = roles.includes("super_admin");

  section.hidden = !isSuperAdmin;
  if (!isSuperAdmin) return;

  $("platformSettingsForm").addEventListener(
    "submit",
    savePlatformSettings
  );

  $("reloadPlatformSettingsButton").addEventListener(
    "click",
    loadPlatformSettings
  );

  loadPlatformSettings();
}

function setupPlatformActivity(account) {
  const section = $("platformActivity");
  const roles = Array.isArray(account.roles) ? account.roles : [];
  const isSuperAdmin = roles.includes("super_admin");

  section.hidden = !isSuperAdmin;

  if (!isSuperAdmin) return;

  const refreshButton = $("refreshActivityButton");
  refreshButton.addEventListener("click", loadPlatformActivity);
  loadPlatformActivity();
}

function setupAccountDirectory(account) {
    const section = $("accountDirectory");
    const roles = Array.isArray(account.roles) ? account.roles : [];

    const isPlatformAdmin =
      roles.includes("super_admin") || roles.includes("admin");

    section.hidden = !isPlatformAdmin;

    if (isPlatformAdmin) {
      loadAccountDirectory();
    }
  }

  
let roleGovernanceAccount = null;

async function changeAccountRole(action) {
  const message = $("roleGovernanceMessage");
  const assignButton = $("assignRoleButton");
  const revokeButton = $("revokeRoleButton");
  const targetId = $("roleTargetUser").value.trim();
  const role = $("roleSelection").value;

  if (!selectedRoleAccount || selectedRoleAccount.user_id !== targetId) {
    message.textContent = "Select an account from the Account Directory first.";
    return;
  }

  const currentRoles = Array.isArray(selectedRoleAccount.roles)
    ? selectedRoleAccount.roles
    : [];

  if (action === "assign" && currentRoles.includes(role)) {
    message.textContent = "This account already has that role.";
    return;
  }

  if (action === "revoke" && !currentRoles.includes(role)) {
    message.textContent = "This account does not have that role.";
    return;
  }

  const isSuperAdmin = roleGovernanceAccount.roles.includes("super_admin");
  const isPlatformAdmin = isSuperAdmin || roleGovernanceAccount.roles.includes("admin");

  if (!isPlatformAdmin) {
    message.textContent = "Not authorised to manage roles.";
    return;
  }

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(targetId)) {
    message.textContent = "Enter a valid account UUID.";
    return;
  }

  if ((role === "super_admin" || role === "admin") && !isSuperAdmin) {
    message.textContent = "Only a Super Admin can manage privileged roles.";
    return;
  }

  if (action === "revoke" && role === "super_admin") {
    message.textContent = "Super Admin access cannot be revoked here.";
    return;
  }

  if (action === "revoke" && targetId === roleGovernanceAccount.user.id) {
    message.textContent = "You cannot revoke your own role here.";
    return;
  }

  assignButton.disabled = true;
  revokeButton.disabled = true;
  message.textContent = action === "assign" ? "Assigning role..." : "Revoking role...";

  try {
    const functionName = action === "assign"
      ? "simpo_assign_role"
      : "simpo_revoke_role";

    const { data, error } = await client.rpc(functionName, {
      p_user_id: targetId,
      p_role: role
    });

    if (error) throw error;
    if (data !== true) throw new Error("Database did not confirm the change.");

    message.textContent = "Role " +
      (action === "assign" ? "assigned" : "revoked") + " successfully.";

    loadAccountDirectory($("accountSearch").value);
  } catch (error) {
    message.textContent = error.message || "Role change failed.";
  } finally {
    assignButton.disabled = false;
    revokeButton.disabled = false;
  }
}

function setupRoleGovernance(account) {
  roleGovernanceAccount = account;

  const isPlatformAdmin =
    account.roles.includes("super_admin") ||
    account.roles.includes("admin");

  $("roleGovernance").hidden = !isPlatformAdmin;

  $("assignRoleButton").addEventListener("click", () =>
    changeAccountRole("assign")
  );

  $("revokeRoleButton").addEventListener("click", () =>
    changeAccountRole("revoke")
  );
}

async function initialise() {
    const message = $("dashboardMessage");

    try {
      const result = await window.SIMPOAccess.requireRole(
        client,
        window.SIMPOAccess.ACTIVE_ROLES
      );

      if (!result.authorized || !result.account) {
        message.textContent =
          "You do not have permission to access this workspace.";
        return;
      }

      renderCentre(result.account);
  setupCreatorCentre(result.account);
    setupPublishingOversight(result.account);
    setupPlatformSettings(result.account);
      setupSuperAdminNavigation(result.account);
  setupPlatformOverview(result.account);
      setupAccountDirectory(result.account);
      setupRoleGovernance(result.account);
    setupPlatformActivity(result.account);
      message.textContent = "";
    } catch (error) {
      message.textContent =
        error.message || "Unable to load your SIMPO workspace.";
    }
  }

  $("signOutButton").addEventListener("click", async () => {
    $("signOutButton").disabled = true;

    const { error } = await client.auth.signOut();

    if (error) {
      $("dashboardMessage").textContent = error.message;
      $("signOutButton").disabled = false;
      return;
    }

    window.location.replace("auth.html");
  });

  initialise();

async function simpoBootStudentCentre() {
  try {
    const { data: authData, error: authError } = await client.auth.getUser();
    if (authError || !authData?.user) return;

    const user = authData.user;

    const { data: roles, error: roleError } = await client
      .from("simpo_user_roles")
      .select("role")
      .eq("user_id", user.id);

    if (roleError || !roles?.some(item => item.role === "student")) return;
    if (document.getElementById("simpoStudentDashboard")) return;

    const libraryLink = [...document.querySelectorAll("a")].find(a =>
      a.textContent.trim().toLowerCase().includes("student library")
    );

    const libraryUrl = libraryLink?.getAttribute("href") || "index.html";

    const panel = document.createElement("section");
    panel.id = "simpoStudentDashboard";
    panel.className = "simpo-student-dashboard";

    panel.innerHTML = `
      <div class="simpo-student-welcome">
        <div>
          <span class="simpo-student-eyebrow">SIMPO STUDENT CENTRE</span>
          <h2>Welcome to your learning space</h2>
          <p>Discover learning materials, explore books and keep moving forward.</p>
        </div>
        <a class="simpo-student-primary" href="${libraryUrl}">Explore Student Library</a>
      </div>

      <div class="simpo-student-stats">
        <article class="simpo-student-stat">
          <span>Available resources</span>
          <strong id="simpoStudentResourceCount">Loading...</strong>
          <small>Published learning materials</small>
        </article>
        <article class="simpo-student-stat">
          <span>Recent additions</span>
          <strong id="simpoStudentRecentCount">Loading...</strong>
          <small>Recently added materials</small>
        </article>
      </div>

      <div class="simpo-student-section">
        <div class="simpo-student-section-heading">
          <div>
            <h3>Recently added</h3>
            <p>Explore the latest learning materials.</p>
          </div>
          <a href="${libraryUrl}">View library →</a>
        </div>
        <div id="simpoStudentRecentResources" class="simpo-student-resources">
          <p>Loading learning resources...</p>
        </div>
      </div>

      <div class="simpo-student-section" id="simpoStudentLibraryExplorer">
        <div class="simpo-student-section-heading">
          <div>
            <h3>Explore learning resources</h3>
            <p>Search and discover materials across your library.</p>
          </div>
        </div>
        <input id="simpoStudentLibrarySearch" type="search"
          placeholder="Search by title, subject or topic..."
          aria-label="Search learning resources"
          style="width:100%;box-sizing:border-box;padding:13px;border-radius:10px;border:1px solid var(--border-color, #888);background:var(--card-bg, transparent);color:inherit;margin-bottom:12px;">
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-bottom:14px;">
          <select id="simpoStudentCategoryFilter" aria-label="Filter by category"
            style="min-width:0;padding:11px;border-radius:9px;background:var(--card-bg,transparent);color:inherit;border:1px solid var(--border-color,#888);">
            <option value="">All categories</option>
          </select>
          <select id="simpoStudentLevelFilter" aria-label="Filter by level"
            style="min-width:0;padding:11px;border-radius:9px;background:var(--card-bg,transparent);color:inherit;border:1px solid var(--border-color,#888);">
            <option value="">All levels</option>
          </select>
        </div>
        <p id="simpoStudentLibraryResultCount" aria-live="polite"></p>
        <div id="simpoStudentLibraryResults" class="simpo-student-resources">
          <p>Loading library...</p>
        </div>
        <p style="margin-top:14px;">
          <a href="${libraryUrl}" class="simpo-student-primary">Open full Student Library</a>
        </p>
      </div>

      <div class="simpo-student-next">
        <h3>Your learning journey starts here</h3>
        <p>Open the library to find materials suited to your studies. Your reading and learning progress features will be connected in the next development stages.</p>
      </div>
    `;

    const style = document.createElement("style");
    style.id = "simpoStudentDashboardStyles";
    style.textContent = `
      .simpo-student-dashboard {
        display:grid; gap:22px; margin:24px 0;
        width:100%; color:var(--text-primary,inherit);
      }
      .simpo-student-welcome {
        display:flex; justify-content:space-between; align-items:center;
        flex-wrap:wrap; gap:20px; padding:28px;
        border-radius:18px;
        background:var(--card-bg,rgba(100,120,160,.10));
        border:1px solid var(--border-color,rgba(128,128,128,.2));
      }
      .simpo-student-eyebrow {
        font-size:11px; letter-spacing:1.5px; font-weight:700;
        opacity:.7;
      }
      .simpo-student-welcome h2 { margin:9px 0; font-size:25px; }
      .simpo-student-welcome p,.simpo-student-section-heading p {
        margin:0; opacity:.72;
      }
      .simpo-student-primary {
        display:inline-block; padding:12px 19px; border-radius:10px;
        background:var(--primary-color,#3659d9); color:white;
        text-decoration:none; font-weight:700;
      }
      .simpo-student-stats {
        display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:14px;
      }
      .simpo-student-stat,.simpo-student-next {
        padding:20px; border-radius:14px;
        background:var(--card-bg,rgba(128,128,128,.08));
        border:1px solid var(--border-color,rgba(128,128,128,.2));
      }
      .simpo-student-stat span,.simpo-student-stat small {
        display:block; opacity:.7;
      }
      .simpo-student-stat strong {
        display:block; font-size:28px; margin:9px 0;
      }
      .simpo-student-section-heading {
        display:flex; justify-content:space-between; align-items:center;
        flex-wrap:wrap; gap:12px; margin-bottom:14px;
      }
      .simpo-student-section-heading h3,.simpo-student-next h3 {
        margin:0 0 6px;
      }
      .simpo-student-section-heading a {
        color:var(--primary-color,#3659d9); text-decoration:none;
      }
      .simpo-student-resources { display:grid; gap:10px; }
      .simpo-student-resource {
        padding:16px; border-radius:12px;
        border:1px solid var(--border-color,rgba(128,128,128,.2));
        background:var(--card-bg,rgba(128,128,128,.05));
      }
      .simpo-student-resource strong { display:block; margin-bottom:6px; }
      .simpo-student-resource small { opacity:.7; }
      .simpo-student-next p { margin-bottom:0; opacity:.75; }
      @media(max-width:600px) {
        .simpo-student-stats { grid-template-columns:1fr; }
        .simpo-student-welcome { padding:20px; }
        .simpo-student-welcome h2 { font-size:21px; }
        .simpo-student-primary { width:100%; text-align:center; box-sizing:border-box; }
      }
    `;
    document.head.appendChild(style);

    const target = document.querySelector(
      "#dashboardContent, .dashboard-content, .dashboard-main, main"
    ) || document.body;

    target.prepend(panel);

    const [countResult, resourcesResult] = await Promise.all([
      client.from("resources").select("id", { count: "exact", head: true }),
      client.from("resources").select("*")
        .order("created_at", { ascending: false })
        .limit(100)
    ]);

    const countElement = document.getElementById("simpoStudentResourceCount");
    const recentCountElement = document.getElementById("simpoStudentRecentCount");
    const list = document.getElementById("simpoStudentRecentResources");

    if (countResult.error) {
      countElement.textContent = "—";
    } else {
      countElement.textContent = Number(countResult.count || 0).toLocaleString();
    }

    if (resourcesResult.error) {
      recentCountElement.textContent = "—";
      list.textContent = "Learning resources are temporarily unavailable.";
      console.error("SIMPO Student resources:", resourcesResult.error);
      return;
    }


    // SIMPO Student Digital Reader
    const reader = document.createElement("div");
    reader.id = "simpoStudentReaderModal";
    reader.style.cssText = `
      display:none; position:fixed; inset:0; z-index:99999;
      background:rgba(0,0,0,.88); padding:12px;
      box-sizing:border-box; flex-direction:column;
    `;

    reader.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px;background:#20242d;color:white;border-radius:10px 10px 0 0;flex-wrap:wrap;">
        <strong id="simpoReaderTitle">SIMPO Reader</strong>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          <button id="simpoReaderPrevious" type="button">Previous page</button>
          <label style="font-size:13px;">Page
            <input id="simpoReaderPage" type="number" min="1" value="1"
              style="width:65px;padding:7px;border-radius:5px;border:1px solid #aaa;">
          </label>
          <button id="simpoReaderNext" type="button">Next page</button>
          <select id="simpoReaderZoom" aria-label="PDF zoom"
            style="padding:7px;border-radius:5px;">
            <option value="page-width">Fit width</option>
            <option value="page-fit">Fit page</option>
            <option value="100">100%</option>
            <option value="125">125%</option>
            <option value="150">150%</option>
            <option value="200">200%</option>
          </select>
          <a id="simpoReaderExternal" href="#" target="_blank" rel="noopener noreferrer"
             style="color:white;padding:8px;text-decoration:none;">Open separately</a>
          <button id="simpoReaderClose" type="button"
             style="padding:8px 14px;border:0;border-radius:7px;cursor:pointer;">Close</button>
        </div>
      </div>
      <p id="simpoReaderProgressMessage"
        style="margin:0;padding:7px 12px;background:#303744;color:white;font-size:12px;">
        Your reading position will be saved.
      </p>
      <iframe id="simpoReaderFrame" title="SIMPO Digital Reader"
        style="width:100%;flex:1;min-height:0;border:0;background:white;"
        allow="fullscreen"></iframe>
    `;

    document.body.appendChild(reader);

    const readerFrame = reader.querySelector("#simpoReaderFrame");
    const readerTitle = reader.querySelector("#simpoReaderTitle");
    const readerExternal = reader.querySelector("#simpoReaderExternal");

    // SIMPO_DIGITAL_READER_V2
    const readerPage = reader.querySelector("#simpoReaderPage");
    const readerZoom = reader.querySelector("#simpoReaderZoom");
    const readerPrevious = reader.querySelector("#simpoReaderPrevious");
    const readerNext = reader.querySelector("#simpoReaderNext");
    const readerProgressMessage = reader.querySelector("#simpoReaderProgressMessage");

    let activeReaderResourceId = null;
    let activeReaderUrl = "";
    let activeReaderPage = 1;
    let activeReaderZoom = "page-width";
    let readerProgressTimer = null;

    function updateReaderUrl() {
      if (!activeReaderUrl) return;
      const separator = activeReaderUrl.includes("#") ? "&" : "#";
      readerFrame.src = activeReaderUrl + separator +
        "page=" + activeReaderPage + "&zoom=" + activeReaderZoom;
      readerPage.value = activeReaderPage;
    }

    async function saveReaderProgress() {
      if (!activeReaderResourceId || !activeReaderPage) return;

      try {
        const { data: authData } = await client.auth.getUser();
        const user = authData?.user;
        if (!user) return;

        const { error } = await client
          .from("simpo_student_reading_progress")
          .upsert({
            student_user_id: user.id,
            resource_id: activeReaderResourceId,
            current_page: activeReaderPage,
            last_read_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          }, { onConflict: "student_user_id,resource_id" });

        if (error) throw error;
        readerProgressMessage.textContent =
          "Reading position saved · Page " + activeReaderPage;
      } catch (error) {
        console.error("Reader progress save:", error);
        readerProgressMessage.textContent =
          "Could not save reading position. Please check your connection.";
      }
    }

    function scheduleReaderProgressSave() {
      clearTimeout(readerProgressTimer);
      readerProgressTimer = setTimeout(saveReaderProgress, 600);
    }

    readerPrevious.addEventListener("click", () => {
      if (activeReaderPage > 1) {
        activeReaderPage--;
        updateReaderUrl();
        scheduleReaderProgressSave();
      }
    });

    readerNext.addEventListener("click", () => {
      activeReaderPage++;
      updateReaderUrl();
      scheduleReaderProgressSave();
    });

    readerPage.addEventListener("change", () => {
      const page = Math.floor(Number(readerPage.value));
      if (!Number.isFinite(page) || page < 1) {
        readerPage.value = activeReaderPage;
        return;
      }
      activeReaderPage = page;
      updateReaderUrl();
      scheduleReaderProgressSave();
    });

    readerZoom.addEventListener("change", () => {
      activeReaderZoom = readerZoom.value;
      updateReaderUrl();
    });

    function getStudentResourceUrl(resource) {
      const possibleUrl =
        resource.file_url ||
        resource.download_url ||
        resource.url ||
        resource.storage_path ||
        resource.file_path;

      if (!possibleUrl) return null;

      if (/^https?:\/\//i.test(possibleUrl)) {
        return possibleUrl;
      }

      const result = client.storage.from("Files").getPublicUrl(possibleUrl);
      return result?.data?.publicUrl || null;
    }

    
/* SIMPO_READER_STUDENT_INTEGRATION_V1 */
async function openStudentResource(resource) {
  if (window.SIMPOReader && typeof window.SIMPOReader.open === "function") {
    try {
      window.SIMPOReader.client = client;
      await window.SIMPOReader.open(resource);
      return;
    } catch (error) {
      console.error("SIMPO Reader launch failed; using legacy reader:", error);
    }
  }

  return openStudentResourceLegacy(resource);
}

async function openStudentResourceLegacy(resource) {
      const url = getStudentResourceUrl(resource);

      if (!url) {
        alert("This resource does not have an accessible file attached yet.");
        return;
      }

      clearTimeout(readerProgressTimer);
      activeReaderUrl = url;
      activeReaderResourceId = resource.id || null;
      activeReaderPage = 1;
      activeReaderZoom = "page-width";
      readerZoom.value = activeReaderZoom;
      readerProgressMessage.textContent = "Opening resource...";

      if (activeReaderResourceId) {
        try {
          const { data: authData } = await client.auth.getUser();
          const user = authData?.user;

          if (user) {
            const { data, error } = await client
              .from("simpo_student_reading_progress")
              .select("current_page")
              .eq("student_user_id", user.id)
              .eq("resource_id", activeReaderResourceId)
              .maybeSingle();

            if (!error && data?.current_page > 0) {
              activeReaderPage = Number(data.current_page);
            }
          }
        } catch (error) {
          console.error("Reader position restore:", error);
        }
      }

      readerTitle.textContent = resource.title || "SIMPO Digital Reader";
      readerExternal.href = url;
      readerPage.value = activeReaderPage;
      readerProgressMessage.textContent =
        "Resuming at page " + activeReaderPage;
      updateReaderUrl();

      reader.style.display = "flex";
      document.body.style.overflow = "hidden";
    }

    function closeStudentReader() {
      clearTimeout(readerProgressTimer);
      saveReaderProgress();
      reader.style.display = "none";
      readerFrame.src = "about:blank";
      activeReaderResourceId = null;
      activeReaderUrl = "";
      document.body.style.overflow = "";
    }

    reader.querySelector("#simpoReaderClose")
      .addEventListener("click", closeStudentReader);

    reader.addEventListener("click", event => {
      if (event.target === reader) closeStudentReader();
    });

    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && reader.style.display === "flex") {
        closeStudentReader();
      }
    });

    const resources = resourcesResult.data || [];
    recentCountElement.textContent = resources.length.toString();

    const search = document.getElementById("simpoStudentLibrarySearch");
    const categoryFilter = document.getElementById("simpoStudentCategoryFilter");
    const levelFilter = document.getElementById("simpoStudentLevelFilter");
    const results = document.getElementById("simpoStudentLibraryResults");
    const resultCount = document.getElementById("simpoStudentLibraryResultCount");

    const categories = [...new Set(resources.map(r => r.category).filter(Boolean))].sort();
    const levels = [...new Set(resources.map(r => r.level).filter(Boolean))].sort();

    categories.forEach(value => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = value;
      categoryFilter.appendChild(option);
    });

    levels.forEach(value => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = value;
      levelFilter.appendChild(option);
    });

    function renderStudentLibrary() {
      const term = search.value.trim().toLowerCase();
      const category = categoryFilter.value;
      const level = levelFilter.value;

      const filtered = resources.filter(resource => {
        const searchable = [
          resource.title, resource.description, resource.category,
          resource.subject, resource.level, resource.topic,
          resource.subtopic, resource.concept
        ].filter(Boolean).join(" ").toLowerCase();

        return (!term || searchable.includes(term))
          && (!category || resource.category === category)
          && (!level || resource.level === level);
      });

      resultCount.textContent =
        `${filtered.length} resource${filtered.length === 1 ? "" : "s"} found`;

      results.replaceChildren();

      if (!filtered.length) {
        const empty = document.createElement("p");
        empty.textContent = "No matching resources. Try changing your search or filters.";
        results.appendChild(empty);
        return;
      }

      filtered.forEach(resource => {
        const card = document.createElement("article");
        card.className = "simpo-student-resource";

        const title = document.createElement("strong");
        title.textContent = resource.title || "Untitled resource";

        const details = document.createElement("small");
        details.textContent = [
          resource.category, resource.subject, resource.level
        ].filter(Boolean).join(" · ") || "Learning resource";

        const description = document.createElement("p");
        description.textContent = resource.description || "";
        description.style.margin = "8px 0 0";
        description.style.opacity = ".75";

        card.append(title, details);
        if (resource.description) card.appendChild(description);

        const openButton = document.createElement("button");
        openButton.type = "button";
        openButton.textContent = "Open resource";
        openButton.style.cssText =
          "margin-top:12px;padding:9px 15px;border:0;border-radius:8px;background:var(--primary-color,#3659d9);color:white;cursor:pointer;font-weight:600;";
        openButton.addEventListener("click", () => openStudentResource(resource));

        card.appendChild(openButton);
        results.appendChild(card);
      });
    }

    search.addEventListener("input", renderStudentLibrary);
    categoryFilter.addEventListener("change", renderStudentLibrary);
    levelFilter.addEventListener("change", renderStudentLibrary);

    renderStudentLibrary();

    list.replaceChildren();
    resources.slice(0, 6).forEach(resource => {
      const card = document.createElement("article");
      card.className = "simpo-student-resource";

      const title = document.createElement("strong");
      title.textContent = resource.title || "Untitled resource";

      const details = document.createElement("small");
      details.textContent = [
        resource.category, resource.subject, resource.level
      ].filter(Boolean).join(" · ") || "Learning resource";

      card.append(title, details);

      const openButton = document.createElement("button");
      openButton.type = "button";
      openButton.textContent = "Open resource";
      openButton.style.cssText =
        "margin-top:10px;padding:8px 13px;border:0;border-radius:8px;background:var(--primary-color,#3659d9);color:white;cursor:pointer;";
      openButton.addEventListener("click", () => openStudentResource(resource));

      card.appendChild(openButton);
      list.appendChild(card);
    });

  } catch (error) {
    console.error("SIMPO Student Dashboard:", error);
  }
}


void simpoBootStudentCentre();


  // SIMPO_STUDENT_BOOKMARKS_V1
  async function simpoSetupStudentBookmarks() {
    if (!window.supabase || !client) return;

    const { data: authData } = await client.auth.getUser();
    const user = authData?.user;
    if (!user) return;

    const { data: roleRows } = await client
      .from("simpo_user_roles")
      .select("role")
      .eq("user_id", user.id);

    if (!(roleRows || []).some(row => row.role === "student")) return;

    let savedIds = new Set();
    const panelId = "simpoStudentSavedLibrary";

    let panel = document.getElementById(panelId);
    if (!panel) {
      panel = document.createElement("section");
      panel.id = panelId;
      panel.style.cssText =
        "margin:24px 0;padding:20px;border:1px solid var(--border-color,#ddd);border-radius:14px;";

      panel.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
          <div>
            <h2 style="margin:0 0 5px;">My Saved Library</h2>
            <p style="margin:0;opacity:.75;">Resources you have bookmarked for later.</p>
          </div>
          <button type="button" id="simpoRefreshBookmarks">Refresh</button>
        </div>
        <p id="simpoBookmarkMessage" role="status" style="margin:12px 0;"></p>
        <div id="simpoSavedResourceList" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;"></div>
      `;

      const explorer = document.getElementById("simpoStudentLibraryExplorer");
      const host = explorer?.parentElement ||
        document.querySelector("#simpoStudentCentre, .dashboard-content, main") ||
        document.body;

      if (explorer?.parentElement) {
        explorer.insertAdjacentElement("afterend", panel);
      } else {
        host.appendChild(panel);
      }
    }

    const message = document.getElementById("simpoBookmarkMessage");
    const list = document.getElementById("simpoSavedResourceList");

    function showMessage(text, isError = false) {
      if (!message) return;
      message.textContent = text;
      message.style.color = isError ? "#c0392b" : "inherit";
    }

    function resourceUrl(resource) {
      const direct = resource.file_url || resource.download_url ||
        resource.url || resource.storage_path || resource.file_path;

      if (direct && /^https?:\/\//i.test(direct)) return direct;

      const path = resource.storage_path || resource.file_path;
      if (path) {
        const result = client.storage.from("Files").getPublicUrl(path);
        return result?.data?.publicUrl || "";
      }
      return "";
    }

    async function loadSavedResources() {
      showMessage("Loading saved resources...");
      const { data: bookmarks, error } = await client
        .from("simpo_student_bookmarks")
        .select("resource_id, created_at")
        .eq("student_user_id", user.id)
        .order("created_at", { ascending: false });

      if (error) {
        showMessage("Could not load saved resources: " + error.message, true);
        return;
      }

      const ids = (bookmarks || []).map(item => item.resource_id);
      savedIds = new Set(ids);
      updateBookmarkButtons();

      if (!ids.length) {
        list.innerHTML = "";
        showMessage("You haven't saved any resources yet. Use the Bookmark button in the Student Library.");
        return;
      }

      const { data: resources, error: resourceError } = await client
        .from("resources")
        .select("*")
        .in("id", ids);

      if (resourceError) {
        showMessage("Your bookmarks loaded, but the resources could not be displayed: " + resourceError.message, true);
        return;
      }

      const byId = new Map((resources || []).map(item => [String(item.id), item]));
      list.innerHTML = "";

      ids.forEach(id => {
        const resource = byId.get(String(id));
        if (!resource) return;

        const card = document.createElement("article");
        card.style.cssText =
          "padding:14px;border:1px solid var(--border-color,#ddd);border-radius:12px;";

        const heading = document.createElement("h3");
        heading.textContent = resource.title || "Untitled resource";
        heading.style.marginTop = "0";

        const description = document.createElement("p");
        description.textContent = resource.description || resource.subject || "Saved learning resource";

        const actions = document.createElement("div");
        actions.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;";

        const url = resourceUrl(resource);
        if (url) {
          const open = document.createElement("a");
          open.href = url;
          open.target = "_blank";
          open.rel = "noopener noreferrer";
          open.textContent = "Open resource";
          open.style.cssText = "padding:8px 12px;border:1px solid currentColor;border-radius:8px;";
          actions.appendChild(open);
        }

        const remove = document.createElement("button");
        remove.type = "button";
        remove.textContent = "Remove bookmark";
        remove.dataset.simpoBookmarkAction = "remove";
        remove.dataset.resourceId = id;
        actions.appendChild(remove);

        card.append(heading, description, actions);
        list.appendChild(card);
      });

      showMessage(`${resources?.length || 0} saved resource(s).`);
    }

    function updateBookmarkButtons() {
      document.querySelectorAll("[data-simpo-bookmark-action='toggle']").forEach(button => {
        const id = button.dataset.resourceId;
        const saved = savedIds.has(String(id));
        button.textContent = saved ? "Saved ✓" : "Bookmark";
        button.setAttribute("aria-pressed", saved ? "true" : "false");
      });
    }

    function addBookmarkControls(root = document) {
      root.querySelectorAll("[data-resource-id]").forEach(source => {
        const id = source.dataset.resourceId;
        if (!id || source.dataset.simpoBookmarkAction) return;

        const card = source.closest(
          "article, .resource-card, .resource-item, .library-card, .simpo-resource-card, li"
        ) || source.parentElement;

        if (!card || card.querySelector(
          `[data-simpo-bookmark-action="toggle"][data-resource-id="${CSS.escape(String(id))}"]`
        )) return;

        const button = document.createElement("button");
        button.type = "button";
        button.dataset.simpoBookmarkAction = "toggle";
        button.dataset.resourceId = id;
        button.style.cssText = "margin:6px 4px;padding:7px 11px;border-radius:8px;";
        button.textContent = savedIds.has(String(id)) ? "Saved ✓" : "Bookmark";
        button.setAttribute("aria-pressed", savedIds.has(String(id)) ? "true" : "false");
        source.insertAdjacentElement("afterend", button);
      });
    }

    async function changeBookmark(id, action) {
      if (!id) return;
      showMessage(action === "remove" ? "Removing bookmark..." : "Saving bookmark...");

      let result;
      if (action === "remove") {
        result = await client
          .from("simpo_student_bookmarks")
          .delete()
          .eq("student_user_id", user.id)
          .eq("resource_id", id);
      } else {
        result = await client
          .from("simpo_student_bookmarks")
          .insert({ student_user_id: user.id, resource_id: id });
      }

      if (result.error) {
        showMessage("Bookmark could not be updated: " + result.error.message, true);
        return;
      }

      await loadSavedResources();
    }

    document.addEventListener("click", event => {
      const button = event.target.closest("[data-simpo-bookmark-action]");
      if (!button) return;
      event.preventDefault();
      event.stopPropagation();

      const action = button.dataset.simpoBookmarkAction === "remove"
        ? "remove"
        : (savedIds.has(String(button.dataset.resourceId)) ? "remove" : "add");

      changeBookmark(button.dataset.resourceId, action);
    });

    document.getElementById("simpoRefreshBookmarks")
      ?.addEventListener("click", loadSavedResources);

    addBookmarkControls();
    const observer = new MutationObserver(records => {
      records.forEach(record => {
        record.addedNodes.forEach(node => {
          if (node.nodeType === 1) addBookmarkControls(node);
        });
      });
    });
    observer.observe(document.body, { childList: true, subtree: true });

    await loadSavedResources();
    addBookmarkControls();
  }

  simpoSetupStudentBookmarks().catch(error => {
    console.error("SIMPO student bookmarks:", error);
  });


  // SIMPO_STUDENT_READING_PROGRESS_V1
  async function simpoSetupReadingProgress() {
    const { data: authData } = await client.auth.getUser();
    const user = authData?.user;
    if (!user) return;

    const { data: roles } = await client
      .from("simpo_user_roles")
      .select("role")
      .eq("user_id", user.id);

    if (!(roles || []).some(row => row.role === "student")) return;

    async function saveProgress(resourceId, page, totalPages = null) {
      if (!resourceId || !Number.isFinite(page) || page < 1) return;

      const percent = totalPages > 0
        ? Math.min(100, Math.round((page / totalPages) * 10000) / 100)
        : 0;

      const { error } = await client
        .from("simpo_student_reading_progress")
        .upsert({
          student_user_id: user.id,
          resource_id: resourceId,
          current_page: Math.floor(page),
          total_pages: totalPages || null,
          progress_percent: percent,
          last_read_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        }, { onConflict: "student_user_id,resource_id" });

      if (error) console.error("SIMPO reading progress:", error.message);
    }

    async function restoreProgress(resourceId) {
      const { data, error } = await client
        .from("simpo_student_reading_progress")
        .select("current_page,total_pages,progress_percent")
        .eq("student_user_id", user.id)
        .eq("resource_id", resourceId)
        .maybeSingle();

      if (error) {
        console.error("Could not restore reading progress:", error.message);
        return null;
      }
      return data || null;
    }

    // Add a reading-history panel to the Student Centre.
    let panel = document.getElementById("simpoReadingHistory");
    if (!panel) {
      panel = document.createElement("section");
      panel.id = "simpoReadingHistory";
      panel.style.cssText =
        "margin:24px 0;padding:20px;border:1px solid var(--border-color,#ddd);border-radius:14px;";
      panel.innerHTML = `
        <h2>Continue Reading</h2>
        <p id="simpoReadingHistoryMessage">Your reading history will appear here.</p>
        <div id="simpoReadingHistoryList"></div>
      `;
      const saved = document.getElementById("simpoStudentSavedLibrary");
      const explorer = document.getElementById("simpoStudentLibraryExplorer");
      const host = saved?.parentElement || explorer?.parentElement ||
        document.querySelector(".dashboard-content, main") || document.body;
      if (saved) saved.insertAdjacentElement("afterend", panel);
      else if (explorer) explorer.insertAdjacentElement("afterend", panel);
      else host.appendChild(panel);
    }

    async function loadHistory() {
      const message = document.getElementById("simpoReadingHistoryMessage");
      const list = document.getElementById("simpoReadingHistoryList");

      const { data, error } = await client
        .from("simpo_student_reading_progress")
        .select("resource_id,current_page,total_pages,progress_percent,last_read_at")
        .eq("student_user_id", user.id)
        .order("last_read_at", { ascending: false })
        .limit(10);

      if (error) {
        message.textContent = "Reading history could not be loaded.";
        console.error(error);
        return;
      }

      if (!data?.length) {
        message.textContent = "You haven't started reading any resources yet.";
        return;
      }

      const ids = data.map(item => item.resource_id);
      const { data: resources } = await client
        .from("resources")
        .select("id,title")
        .in("id", ids);

      const resourceMap = new Map(
        (resources || []).map(item => [String(item.id), item])
      );

      list.innerHTML = "";
      data.forEach(item => {
        const resource = resourceMap.get(String(item.resource_id));
        if (!resource) return;

        const row = document.createElement("div");
        row.style.cssText = "padding:12px 0;border-bottom:1px solid var(--border-color,#ddd);";

        const title = document.createElement("strong");
        title.textContent = resource.title || "Learning resource";

        const detail = document.createElement("p");
        detail.textContent = item.total_pages
          ? `Last position: page ${item.current_page} of ${item.total_pages} (${item.progress_percent}%)`
          : `Last position: page ${item.current_page}`;

        row.append(title, detail);
        list.appendChild(row);
      });

      message.textContent = "Your latest reading activity.";
    }

    // Make the reader save progress when the browser PDF viewer
    // exposes a page number through its URL fragment.
    const frame = document.getElementById("simpoReaderFrame");
    if (frame && !frame.dataset.progressListener) {
      frame.dataset.progressListener = "true";

      let activeResourceId = null;
      let saveTimer = null;

      document.addEventListener("click", async event => {
        const opener = event.target.closest(
          "[data-resource-id][data-engagement], [data-resource-id]"
        );
        if (!opener) return;

        activeResourceId = opener.dataset.resourceId;
        if (!activeResourceId) return;

        const saved = await restoreProgress(activeResourceId);
        if (saved?.current_page > 1) {
          const currentUrl = frame.src;
          if (currentUrl && !currentUrl.includes("#page=")) {
            frame.src = currentUrl + "#page=" + saved.current_page;
          }
        }
      });

      frame.addEventListener("load", () => {
        clearTimeout(saveTimer);
        saveTimer = setTimeout(() => {
          if (!activeResourceId) return;
          try {
            const match = frame.contentWindow.location.hash.match(/page=(\d+)/);
            const page = match ? Number(match[1]) : 1;
            saveProgress(activeResourceId, page);
            loadHistory();
          } catch (_) {
            // Cross-origin PDF viewers do not expose their internal page state.
            // Their progress cannot be read reliably from the parent page.
          }
        }, 500);
      });
    }

    await loadHistory();
  }

  simpoSetupReadingProgress().catch(error =>
    console.error("SIMPO reading progress setup:", error)
  );


  // SIMPO_STUDENT_BOOKCHECK_V1
  async function simpoSetupBookCheck() {
    const { data: authData } = await client.auth.getUser();
    const user = authData?.user;
    if (!user) return;

    const { data: roles } = await client.from("simpo_user_roles")
      .select("role").eq("user_id", user.id);

    if (!(roles || []).some(r => r.role === "student")) return;

    if (document.getElementById("simpoBookCheck")) return;

    const panel = document.createElement("section");
    panel.id = "simpoBookCheck";
    panel.style.cssText = "margin:24px 0;padding:20px;border:1px solid var(--border-color,#ddd);border-radius:14px;";
    panel.innerHTML = `
      <h2>SIMPO BookCheck</h2>
      <p>Search the SIMPO library to verify books and learning resources.</p>
      <form id="simpoBookCheckForm">
        <input id="simpoBookCheckQuery" type="search" required minlength="2" placeholder="Book title or author" style="padding:10px;width:min(100%,400px)">
        <button type="submit">Search library</button>
      </form>
      <p id="simpoBookCheckMessage" role="status"></p>
      <div id="simpoBookCheckResults"></div>
      <details style="margin-top:20px">
        <summary><strong>Report a book or incorrect listing</strong></summary>
        <form id="simpoBookCheckReport" style="display:grid;gap:10px;margin-top:12px">
          <input id="simpoReportTitle" required placeholder="Book title">
          <input id="simpoReportAuthor" placeholder="Author (optional)">
          <select id="simpoReportReason" required>
            <option value="">Choose a reason</option>
            <option>Incorrect book information</option>
            <option>Broken or unavailable resource</option>
            <option>Suspected copyright concern</option>
            <option>Duplicate listing</option>
            <option>Other concern</option>
          </select>
          <textarea id="simpoReportDetails" placeholder="Explain the issue (optional)"></textarea>
          <button type="submit">Submit report</button>
        </form>
        <p id="simpoBookCheckReportMessage" role="status"></p>
      </details>`;

    const history = document.getElementById("simpoReadingHistory");
    const saved = document.getElementById("simpoStudentSavedLibrary");
    const explorer = document.getElementById("simpoStudentLibraryExplorer");
    if (history) history.after(panel);
    else if (saved) saved.after(panel);
    else if (explorer) explorer.after(panel);
    else (document.querySelector("main") || document.body).appendChild(panel);

    let matches = [];

    const form = document.getElementById("simpoBookCheckForm");
    const results = document.getElementById("simpoBookCheckResults");
    const message = document.getElementById("simpoBookCheckMessage");

    form.addEventListener("submit", async e => {
      e.preventDefault();
      const term = document.getElementById("simpoBookCheckQuery").value.trim();
      message.textContent = "Searching...";
      results.replaceChildren();

      const safe = term.replace(/[%,()]/g, " ").trim();
      const { data, error } = await client.from("resources")
        .select("*")
        .ilike("title", "%" + safe + "%")
        .order("created_at", { ascending: false })
        .limit(30);

      if (error) {
        message.textContent = "Search failed: " + error.message;
        return;
      }

      matches = data || [];
      if (!matches.length) {
        message.textContent = "No matching SIMPO listing found. You can report the book below.";
        return;
      }

      message.textContent = matches.length + " matching listing(s) found.";

      matches.forEach(book => {
        const card = document.createElement("article");
        card.style.cssText = "padding:14px;margin:10px 0;border:1px solid var(--border-color,#ddd);border-radius:10px;";
        const title = document.createElement("h3");
        title.textContent = book.title || "Untitled";
        card.appendChild(title);

        ["author", "subject", "level", "category"].forEach(key => {
          if (book[key]) {
            const p = document.createElement("p");
            p.textContent = key.charAt(0).toUpperCase() + key.slice(1) + ": " + book[key];
            card.appendChild(p);
          }
        });

        const availability = document.createElement("p");
        availability.textContent = book.is_free === false
          ? "Availability: Paid listing"
          : "Availability: Free listing";
        card.appendChild(availability);

        const report = document.createElement("button");
        report.type = "button";
        report.textContent = "Report this listing";
        report.onclick = () => {
          document.getElementById("simpoReportTitle").value = book.title || "";
          document.getElementById("simpoReportAuthor").value = book.author || "";
          document.getElementById("simpoBookCheckReport").scrollIntoView({behavior:"smooth"});
        };
        card.appendChild(report);
        results.appendChild(card);
      });
    });

    document.getElementById("simpoBookCheckReport").addEventListener("submit", async e => {
      e.preventDefault();
      const output = document.getElementById("simpoBookCheckReportMessage");
      const title = document.getElementById("simpoReportTitle").value.trim();
      const author = document.getElementById("simpoReportAuthor").value.trim();
      const reason = document.getElementById("simpoReportReason").value;
      const details = document.getElementById("simpoReportDetails").value.trim();
      const match = matches.find(b => (b.title || "").toLowerCase() === title.toLowerCase());

      output.textContent = "Submitting...";
      const { error } = await client.from("simpo_bookcheck_reports").insert({
        student_user_id: user.id,
        resource_id: match?.id || null,
        reported_title: title,
        reported_author: author || null,
        report_reason: reason,
        report_details: details || null
      });

      output.textContent = error
        ? "Report failed: " + error.message
        : "Report submitted successfully.";

      if (!error) e.target.reset();
    });
  }

  simpoSetupBookCheck().catch(error => console.error("SIMPO BookCheck:", error));


  // SIMPO_STUDENT_NOTIFICATIONS_V1
  async function setupStudentNotifications() {
    try {
      const { data: authData } = await client.auth.getUser();
      const user = authData?.user;
      if (!user) return;

      const { data: roleRows } = await client
        .from("simpo_user_roles")
        .select("role")
        .eq("user_id", user.id);

      if (!(roleRows || []).some(row => row.role === "student")) return;

      const root =
        document.querySelector("#simpoStudentCentre") ||
        document.querySelector("#dashboardContent") ||
        document.querySelector(".dashboard-content") ||
        document.querySelector(".dashboard-main") ||
        document.querySelector("main") ||
        document.body;

      if (document.getElementById("simpoStudentNotifications")) return;

      const panel = document.createElement("section");
      panel.id = "simpoStudentNotifications";
      panel.style.cssText =
        "margin:24px 0;padding:20px;border:1px solid var(--border-color,#ddd);" +
        "border-radius:14px;background:var(--card-bg,#fff);color:var(--text-color,inherit);";

      const heading = document.createElement("div");
      heading.style.cssText =
        "display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;";

      const title = document.createElement("h2");
      title.style.cssText = "margin:0;font-size:1.2rem;";
      title.textContent = "Notifications";

      const unread = document.createElement("span");
      unread.id = "simpoStudentUnreadCount";
      unread.style.cssText =
        "font-size:.85rem;padding:5px 10px;border-radius:20px;background:#e8eefc;color:#244a91;";
      unread.textContent = "Unread: 0";

      heading.append(title, unread);

      const actions = document.createElement("div");
      actions.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;margin:14px 0;";

      const refresh = document.createElement("button");
      refresh.type = "button";
      refresh.textContent = "Refresh";

      const markAll = document.createElement("button");
      markAll.type = "button";
      markAll.textContent = "Mark all as read";

      [refresh, markAll].forEach(button => {
        button.style.cssText =
          "padding:8px 12px;border:1px solid var(--border-color,#ccc);" +
          "border-radius:8px;background:transparent;color:inherit;cursor:pointer;";
      });

      actions.append(refresh, markAll);

      const list = document.createElement("div");
      list.id = "simpoStudentNotificationList";
      list.textContent = "Loading notifications…";

      panel.append(heading, actions, list);
      root.appendChild(panel);

      async function loadNotifications() {
        list.textContent = "Loading notifications…";

        const { data, error } = await client
          .from("simpo_student_notifications")
          .select("id,notification_type,title,message,is_read,created_at,related_resource_id")
          .eq("student_user_id", user.id)
          .order("created_at", { ascending: false })
          .limit(30);

        if (error) {
          list.textContent = "Notifications could not be loaded. Please try again.";
          console.error("Student notifications:", error);
          return;
        }

        const rows = data || [];
        const unreadCount = rows.filter(item => !item.is_read).length;
        unread.textContent = "Unread: " + unreadCount;
        list.replaceChildren();

        if (!rows.length) {
          const empty = document.createElement("p");
          empty.textContent = "You're all caught up. No notifications yet.";
          list.appendChild(empty);
          return;
        }

        rows.forEach(item => {
          const card = document.createElement("article");
          card.style.cssText =
            "padding:14px;margin:10px 0;border:1px solid var(--border-color,#ddd);" +
            "border-radius:10px;" +
            (item.is_read ? "opacity:.78;" : "border-left:4px solid #4778d0;");

          const top = document.createElement("div");
          top.style.cssText =
            "display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;";

          const heading = document.createElement("strong");
          heading.textContent = item.title || "SIMPO notification";

          const status = document.createElement("span");
          status.style.cssText = "font-size:.8rem;";
          status.textContent = item.is_read ? "Read" : "Unread";

          top.append(heading, status);

          const message = document.createElement("p");
          message.style.cssText = "margin:9px 0;";
          message.textContent = item.message || "";

          const meta = document.createElement("small");
          const date = item.created_at ? new Date(item.created_at) : null;
          meta.textContent =
            (item.notification_type || "General") +
            (date && !Number.isNaN(date.getTime())
              ? " · " + date.toLocaleString()
              : "");

          card.append(top, message, meta);

          if (!item.is_read) {
            const button = document.createElement("button");
            button.type = "button";
            button.textContent = "Mark as read";
            button.style.cssText =
              "display:block;margin-top:12px;padding:7px 11px;border-radius:7px;" +
              "border:1px solid var(--border-color,#ccc);background:transparent;" +
              "color:inherit;cursor:pointer;";

            button.addEventListener("click", async () => {
              button.disabled = true;
              const { error: updateError } = await client
                .from("simpo_student_notifications")
                .update({ is_read: true, read_at: new Date().toISOString() })
                .eq("id", item.id)
                .eq("student_user_id", user.id);

              if (updateError) {
                button.disabled = false;
                console.error("Could not mark notification as read:", updateError);
                return;
              }
              await loadNotifications();
            });

            card.appendChild(button);
          }

          list.appendChild(card);
        });
      }

      refresh.addEventListener("click", loadNotifications);

      markAll.addEventListener("click", async () => {
        markAll.disabled = true;
        const { error } = await client
          .from("simpo_student_notifications")
          .update({ is_read: true, read_at: new Date().toISOString() })
          .eq("student_user_id", user.id)
          .eq("is_read", false);

        markAll.disabled = false;

        if (error) {
          console.error("Could not mark notifications as read:", error);
          return;
        }
        await loadNotifications();
      });

      await loadNotifications();
    } catch (error) {
      console.error("Student Notifications setup failed:", error);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", setupStudentNotifications, { once: true });
  } else {
    setupStudentNotifications();
  }


  // SIMPO_STUDENT_SETTINGS_V1
  async function setupStudentSettings() {
    try {
      const { data: authData } = await client.auth.getUser();
      const user = authData?.user;
      if (!user) return;

      const { data: roleRows, error: roleError } = await client
        .from("simpo_user_roles")
        .select("role")
        .eq("user_id", user.id);

      if (roleError || !(roleRows || []).some(row => row.role === "student")) return;

      const root =
        document.querySelector("#simpoStudentCentre") ||
        document.querySelector("#dashboardContent") ||
        document.querySelector(".dashboard-content") ||
        document.querySelector(".dashboard-main") ||
        document.querySelector("main") ||
        document.body;

      if (document.getElementById("simpoStudentSettings")) return;

      const panel = document.createElement("section");
      panel.id = "simpoStudentSettings";
      panel.style.cssText =
        "margin:24px 0;padding:20px;border:1px solid var(--border-color,#ddd);" +
        "border-radius:14px;background:var(--card-bg,#fff);color:var(--text-color,inherit);";

      const heading = document.createElement("h2");
      heading.textContent = "Student Settings";
      heading.style.cssText = "margin:0 0 8px;font-size:1.2rem;";

      const intro = document.createElement("p");
      intro.textContent = "Manage your learning notifications, language and regional preferences.";
      intro.style.cssText = "margin:0 0 18px;opacity:.8;";

      const form = document.createElement("form");
      form.style.cssText = "display:grid;gap:15px;";

      const checkboxes = [
        ["email_notifications", "Email notifications", "Receive account and learning updates by email."],
        ["resource_notifications", "New resource notifications", "Hear when new learning resources are published."],
        ["announcement_notifications", "SIMPO announcements", "Receive important platform announcements."],
        ["bookcheck_notifications", "BookCheck updates", "Receive updates about your BookCheck reports."]
      ];

      const controls = {};

      checkboxes.forEach(([key, labelText, description]) => {
        const wrapper = document.createElement("label");
        wrapper.style.cssText = "display:flex;align-items:flex-start;gap:10px;cursor:pointer;";

        const input = document.createElement("input");
        input.type = "checkbox";
        input.name = key;
        input.style.cssText = "margin-top:4px;";
        controls[key] = input;

        const textWrap = document.createElement("span");
        const label = document.createElement("strong");
        label.textContent = labelText;
        const detail = document.createElement("small");
        detail.textContent = description;
        detail.style.cssText = "display:block;opacity:.75;margin-top:3px;";

        textWrap.append(label, detail);
        wrapper.append(input, textWrap);
        form.appendChild(wrapper);
      });

      const languageLabel = document.createElement("label");
      languageLabel.textContent = "Preferred language";
      languageLabel.style.cssText = "display:grid;gap:6px;";

      const language = document.createElement("select");
      language.name = "preferred_language";
      [
        ["en", "English"],
        ["sw", "Kiswahili"]
      ].forEach(([value, label]) => {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = label;
        language.appendChild(option);
      });
      controls.preferred_language = language;
      languageLabel.appendChild(language);

      const timezoneLabel = document.createElement("label");
      timezoneLabel.textContent = "Time zone";
      timezoneLabel.style.cssText = "display:grid;gap:6px;";

      const timezone = document.createElement("select");
      timezone.name = "timezone";
      [
        ["Africa/Kampala", "East Africa Time — Kampala"],
        ["Africa/Nairobi", "East Africa Time — Nairobi"],
        ["Africa/Dar_es_Salaam", "East Africa Time — Dar es Salaam"],
        ["Africa/Kigali", "Central Africa Time — Kigali"],
        ["Africa/Lagos", "West Africa Time — Lagos"],
        ["Europe/London", "UK — London"],
        ["America/New_York", "US Eastern — New York"],
        ["America/Los_Angeles", "US Pacific — Los Angeles"],
        ["UTC", "UTC"]
      ].forEach(([value, label]) => {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = label;
        timezone.appendChild(option);
      });
      controls.timezone = timezone;
      timezoneLabel.appendChild(timezone);

      const save = document.createElement("button");
      save.type = "submit";
      save.textContent = "Save preferences";
      save.style.cssText =
        "padding:10px 16px;border:0;border-radius:8px;background:#315fc4;" +
        "color:white;font-weight:600;cursor:pointer;width:max-content;";

      const status = document.createElement("p");
      status.setAttribute("role", "status");
      status.style.cssText = "margin:0;";

      form.append(languageLabel, timezoneLabel, save, status);

      const security = document.createElement("div");
      security.style.cssText =
        "margin-top:22px;padding-top:18px;border-top:1px solid var(--border-color,#ddd);";

      const securityTitle = document.createElement("h3");
      securityTitle.textContent = "Account security";
      securityTitle.style.cssText = "margin:0 0 8px;font-size:1rem;";

      const securityText = document.createElement("p");
      securityText.textContent = "Request a password-reset email for your SIMPO account.";
      securityText.style.cssText = "margin:0 0 12px;opacity:.8;";

      const reset = document.createElement("button");
      reset.type = "button";
      reset.textContent = "Send password reset email";
      reset.style.cssText =
        "padding:9px 13px;border:1px solid var(--border-color,#aaa);" +
        "border-radius:8px;background:transparent;color:inherit;cursor:pointer;";

      const resetStatus = document.createElement("p");
      resetStatus.setAttribute("role", "status");
      resetStatus.style.cssText = "margin:10px 0 0;";

      security.append(securityTitle, securityText, reset, resetStatus);
      panel.append(heading, intro, form, security);
      root.appendChild(panel);

      let settingsExist = false;

      const { data: saved, error: loadError } = await client
        .from("simpo_student_settings")
        .select("*")
        .eq("student_user_id", user.id)
        .maybeSingle();

      if (loadError) {
        status.textContent = "Could not load your preferences. Please refresh and try again.";
        console.error("Student settings load:", loadError);
        return;
      }

      settingsExist = !!saved;

      const defaults = {
        email_notifications: true,
        resource_notifications: true,
        announcement_notifications: true,
        bookcheck_notifications: true,
        preferred_language: "en",
        timezone: "Africa/Kampala"
      };

      const values = { ...defaults, ...(saved || {}) };

      checkboxes.forEach(([key]) => {
        controls[key].checked = values[key] !== false;
      });
      language.value = values.preferred_language || "en";
      timezone.value = values.timezone || "Africa/Kampala";

      form.addEventListener("submit", async event => {
        event.preventDefault();
        save.disabled = true;
        status.textContent = "Saving preferences…";

        const payload = {
          student_user_id: user.id,
          email_notifications: controls.email_notifications.checked,
          resource_notifications: controls.resource_notifications.checked,
          announcement_notifications: controls.announcement_notifications.checked,
          bookcheck_notifications: controls.bookcheck_notifications.checked,
          preferred_language: language.value,
          timezone: timezone.value,
          updated_at: new Date().toISOString()
        };

        const result = settingsExist
          ? await client.from("simpo_student_settings")
              .update(payload)
              .eq("student_user_id", user.id)
          : await client.from("simpo_student_settings").insert(payload);

        save.disabled = false;

        if (result.error) {
          status.textContent = "Could not save preferences. Please try again.";
          console.error("Student settings save:", result.error);
          return;
        }

        settingsExist = true;
        status.textContent = "Your preferences have been saved.";
      });

      reset.addEventListener("click", async () => {
        if (!user.email) {
          resetStatus.textContent = "No email address is available for this account.";
          return;
        }

        reset.disabled = true;
        resetStatus.textContent = "Sending password-reset email…";

        const redirectTo = new URL("auth.html?mode=recovery", window.location.href).href;
        const { error } = await client.auth.resetPasswordForEmail(user.email, { redirectTo });

        reset.disabled = false;
        resetStatus.textContent = error
          ? "Could not send the email. Please try again."
          : "Password-reset instructions have been sent to your registered email address.";

        if (error) console.error("Student password reset:", error);
      });
    } catch (error) {
      console.error("Student Settings setup failed:", error);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", setupStudentSettings, { once: true });
  } else {
    setupStudentSettings();
  }


  // SIMPO_STUDENT_DISCOVERY_V2
  async function setupStudentResourceDiscoveryV2() {
    try {
      const { data: authData } = await client.auth.getUser();
      const user = authData?.user;
      if (!user) return;

      const { data: roles, error: roleError } = await client
        .from("simpo_user_roles")
        .select("role")
        .eq("user_id", user.id);

      if (roleError || !(roles || []).some(r => r.role === "student")) return;

      const root =
        document.querySelector("#simpoStudentCentre") ||
        document.querySelector("#dashboardContent") ||
        document.querySelector(".dashboard-content") ||
        document.querySelector(".dashboard-main") ||
        document.querySelector("main") ||
        document.body;

      if (document.getElementById("simpoStudentDiscoveryV2")) return;

      const panel = document.createElement("section");
      panel.id = "simpoStudentDiscoveryV2";
      panel.style.cssText =
        "margin:24px 0;padding:20px;border:1px solid var(--border-color,#ddd);" +
        "border-radius:14px;background:var(--card-bg,#fff);color:var(--text-color,inherit);";

      const heading = document.createElement("h2");
      heading.textContent = "Discover Learning Resources";
      heading.style.cssText = "margin:0 0 6px;font-size:1.25rem;";

      const intro = document.createElement("p");
      intro.textContent =
        "Find books, notes, revision materials and other educational resources.";
      intro.style.cssText = "margin:0 0 18px;opacity:.75;";

      const filters = document.createElement("div");
      filters.style.cssText =
        "display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));" +
        "gap:10px;margin-bottom:16px;";

      function makeControl(tag, placeholder, id) {
        const el = document.createElement(tag);
        el.id = id;
        if (tag === "input") el.placeholder = placeholder;
        el.style.cssText =
          "width:100%;min-width:0;padding:11px;border:1px solid var(--border-color,#ccc);" +
          "border-radius:8px;background:var(--input-bg,transparent);" +
          "color:inherit;box-sizing:border-box;";
        return el;
      }

      const search = makeControl("input", "Search title, author, subject or topic…", "simpoDiscoverySearch");
      search.type = "search";

      const subject = makeControl("select", "", "simpoDiscoverySubject");
      const level = makeControl("select", "", "simpoDiscoveryLevel");
      const category = makeControl("select", "", "simpoDiscoveryCategory");
      const availability = makeControl("select", "", "simpoDiscoveryAvailability");
      const sort = makeControl("select", "", "simpoDiscoverySort");

      function addOption(select, value, label) {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = label;
        select.appendChild(option);
      }

      addOption(subject, "", "All subjects");
      addOption(level, "", "All education levels");
      addOption(category, "", "All categories");
      addOption(availability, "", "Free and paid");
      addOption(availability, "free", "Free resources");
      addOption(availability, "paid", "Paid resources");
      addOption(sort, "newest", "Newest first");
      addOption(sort, "oldest", "Oldest first");
      addOption(sort, "title", "Title: A to Z");

      filters.append(search, subject, level, category, availability, sort);

      const summary = document.createElement("p");
      summary.style.cssText = "font-size:.9rem;opacity:.75;margin:12px 0;";

      const results = document.createElement("div");
      results.style.cssText =
        "display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:14px;";

      const pagination = document.createElement("div");
      pagination.style.cssText =
        "display:flex;align-items:center;justify-content:center;gap:14px;margin-top:18px;";

      const previous = document.createElement("button");
      previous.type = "button";
      previous.textContent = "Previous";

      const pageLabel = document.createElement("span");
      pageLabel.textContent = "Page 1";

      const next = document.createElement("button");
      next.type = "button";
      next.textContent = "Next";

      [previous, next].forEach(b => {
        b.style.cssText =
          "padding:9px 14px;border:1px solid var(--border-color,#ccc);" +
          "border-radius:8px;background:transparent;color:inherit;cursor:pointer;";
      });

      pagination.append(previous, pageLabel, next);
      panel.append(heading, intro, filters, summary, results, pagination);
      root.appendChild(panel);

      let resources = [];
      let currentPage = 1;
      const pageSize = 12;

      function valueOf(item, keys) {
        for (const key of keys) {
          if (item[key] !== undefined && item[key] !== null && item[key] !== "") {
            return item[key];
          }
        }
        return "";
      }

      function uniqueValues(key) {
        return [...new Set(resources
          .map(item => String(valueOf(item, [key])).trim())
          .filter(Boolean))]
          .sort((a, b) => a.localeCompare(b));
      }

      function populateFilter(select, key, defaultLabel) {
        const values = uniqueValues(key);
        select.replaceChildren();
        addOption(select, "", defaultLabel);
        values.forEach(value => addOption(select, value, value));
      }

      function resourceUrl(item) {
        const direct = valueOf(item, ["file_url", "download_url", "url"]);
        if (/^https?:\/\//i.test(String(direct))) return String(direct);

        const path = valueOf(item, ["storage_path", "file_path", "file_name", "filename"]);
        if (!path) return "";

        return client.storage.from("Files").getPublicUrl(String(path)).data?.publicUrl || "";
      }


      // SIMPO_RESOURCE_DETAILS_PREVIEW_V1
      const detailModal = document.createElement("div");
      detailModal.id = "simpoResourceDetailModal";
      detailModal.hidden = true;
      detailModal.style.cssText =
        "position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.76);" +
        "padding:14px;overflow-y:auto;";

      const detailBox = document.createElement("div");
      detailBox.style.cssText =
        "max-width:850px;margin:25px auto;padding:22px;border-radius:14px;" +
        "background:var(--card-bg,#fff);color:var(--text-color,#222);";

      const closeButton = document.createElement("button");
      closeButton.type = "button";
      closeButton.textContent = "Close";
      closeButton.style.cssText =
        "float:right;padding:9px 14px;border:1px solid #aaa;" +
        "border-radius:8px;background:transparent;color:inherit;cursor:pointer;";

      const detailContent = document.createElement("div");
      detailBox.append(closeButton, detailContent);
      detailModal.appendChild(detailBox);
      document.body.appendChild(detailModal);

      function closeDetails() {
        detailModal.hidden = true;
        const frame = detailContent.querySelector("iframe");
        if (frame) frame.src = "about:blank";
      }

      closeButton.addEventListener("click", closeDetails);
      detailModal.addEventListener("click", event => {
        if (event.target === detailModal) closeDetails();
      });
      document.addEventListener("keydown", event => {
        if (event.key === "Escape" && !detailModal.hidden) closeDetails();
      });

      function resourceAvailability(item) {
        if (item.is_free === true || item.is_free === "true") return "free";
        if (item.is_free === false || item.is_free === "false") return "paid";

        if (item.price !== undefined && item.price !== null && item.price !== "") {
          const amount = Number(item.price);
          if (Number.isFinite(amount)) return amount <= 0 ? "free" : "paid";
        }
        return "unknown";
      }

      function showResourceDetails(item) {
        detailContent.replaceChildren();

        const title = document.createElement("h2");
        title.textContent = item.title || "Untitled resource";
        title.style.cssText = "margin:16px 0 10px;font-size:1.4rem;";

        const status = document.createElement("p");
        const availability = resourceAvailability(item);
        status.textContent = availability === "free"
          ? "Free resource"
          : availability === "paid"
            ? "Paid resource" + (item.price ? " · " + item.price + " " + (item.currency || "") : "")
            : "Access price not specified";
        status.style.fontWeight = "600";

        const coverUrl = valueOf(item, ["cover_url", "cover_image_url", "thumbnail_url"]);
        if (/^https?:\/\//i.test(String(coverUrl))) {
          const cover = document.createElement("img");
          cover.src = String(coverUrl);
          cover.alt = "Cover: " + (item.title || "resource");
          cover.loading = "lazy";
          cover.style.cssText =
            "display:block;max-width:190px;max-height:260px;object-fit:contain;" +
            "margin:16px auto;border-radius:8px;";
          detailContent.appendChild(cover);
        }

        const description = document.createElement("p");
        description.textContent = item.description || "No description provided.";
        description.style.cssText = "line-height:1.65;white-space:pre-wrap;";

        const metadata = document.createElement("dl");
        metadata.style.cssText =
          "display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));" +
          "gap:13px;margin:18px 0;";

        const fields = [
          ["Author", item.author],
          ["Publisher", item.publisher],
          ["Subject", item.subject],
          ["Education level", item.level || item.education_level],
          ["Class / Grade", item.class_grade],
          ["Category", item.category],
          ["Topic", item.topic],
          ["Subtopic", item.subtopic],
          ["Resource type", item.resource_type || item.content_format],
          ["ISBN", item.isbn],
          ["Edition", item.edition],
          ["Copyright owner", item.copyright_owner]
        ];

        fields.forEach(([label, value]) => {
          if (value === undefined || value === null || String(value).trim() === "") return;
          const group = document.createElement("div");
          const term = document.createElement("dt");
          term.textContent = label;
          term.style.cssText = "font-size:.8rem;opacity:.7;";
          const definition = document.createElement("dd");
          definition.textContent = String(value);
          definition.style.cssText = "margin:3px 0 0;font-weight:600;";
          group.append(term, definition);
          metadata.appendChild(group);
        });

        detailContent.append(title, status, description, metadata);

        const fileUrl = resourceUrl(item);
        const explicitPreview = valueOf(item, ["preview_url"]);
        const previewUrl = /^https?:\/\//i.test(String(explicitPreview))
          ? String(explicitPreview)
          : (availability === "free" ? fileUrl : "");

        const format = String(
          valueOf(item, ["content_format", "resource_type", "file_type"])
        ).toLowerCase();

        const isPdf = /\.pdf($|[?#])/i.test(previewUrl) || format.includes("pdf");
        const isImage = /\.(png|jpe?g|gif|webp)($|[?#])/i.test(previewUrl) ||
          format.includes("image");

        if (previewUrl && (isPdf || isImage)) {
          const previewHeading = document.createElement("h3");
          previewHeading.textContent = "Resource preview";
          previewHeading.style.marginTop = "22px";
          detailContent.appendChild(previewHeading);

          if (isImage) {
            const preview = document.createElement("img");
            preview.src = previewUrl;
            preview.alt = "Preview of " + (item.title || "resource");
            preview.loading = "lazy";
            preview.style.cssText = "width:100%;height:auto;border-radius:8px;";
            detailContent.appendChild(preview);
          } else {
            const frame = document.createElement("iframe");
            frame.src = previewUrl;
            frame.title = "Preview: " + (item.title || "resource");
            frame.loading = "lazy";
            frame.style.cssText =
              "width:100%;height:480px;border:1px solid #ccc;border-radius:8px;";
            detailContent.appendChild(frame);
          }
        } else {
          const note = document.createElement("p");
          note.textContent = "An inline preview is not available for this file format.";
          detailContent.appendChild(note);
        }

        if (availability === "free" && fileUrl) {
          const actions = document.createElement("div");
          actions.style.cssText =
            "display:flex;gap:10px;flex-wrap:wrap;margin-top:18px;";

          const open = document.createElement("button");
          open.type = "button";
          open.textContent = "Read in SIMPO Reader";
          open.style.cssText =
            "padding:11px 16px;background:#315fc4;color:white;" +
            "border:0;border-radius:8px;cursor:pointer;font-weight:600;";
          open.addEventListener("click", async () => {
            try {
              if (!window.SIMPOReader || !window.SIMPOReader.open) {
                throw new Error("SIMPO Reader is unavailable.");
              }
              window.SIMPOReader.client = client;
              detailModal.hidden = true;
              await window.SIMPOReader.open({
                ...item,
                file_url: fileUrl
              });
            } catch (error) {
              console.error("SIMPO Reader launch:", error);
              detailModal.hidden = false;
              alert("The reader could not open this resource. Please try again.");
            }
          });
          actions.appendChild(open);

          const download = document.createElement("a");
          download.href = fileUrl;
          download.download = "";
          download.rel = "noopener noreferrer";
          download.textContent = "Download";
          download.style.cssText =
            "display:inline-block;padding:11px 16px;background:#273449;" +
            "color:white;border-radius:8px;text-decoration:none;";
          actions.appendChild(download);

          detailContent.appendChild(actions);
        } else if (availability === "paid") {
          const note = document.createElement("p");
          note.textContent = "Purchase access is not yet connected for this resource.";
          detailContent.appendChild(note);
        } else {
          const note = document.createElement("p");
          note.textContent = "Access details have not yet been confirmed.";
          detailContent.appendChild(note);
        }

        detailModal.hidden = false;
      }

      function render() {
        const term = search.value.trim().toLowerCase();

        let filtered = resources.filter(item => {
          const searchable = [
            item.title, item.author, item.description, item.subject,
            item.category, item.level, item.topic, item.subtopic,
            item.concept, item.publisher, item.education_level,
            item.class_grade, item.resource_type
          ].join(" ").toLowerCase();

          if (term && !searchable.includes(term)) return false;
          if (subject.value && String(item.subject || "") !== subject.value) return false;

          const itemLevel = String(item.level || item.education_level || "");
          if (level.value && itemLevel !== level.value) return false;

          if (category.value && String(item.category || "") !== category.value) return false;

          if (availability.value) {
            const isFree = item.is_free === true ||
              item.is_free === "true" ||
              Number(item.price || 0) === 0;
            if (availability.value === "free" && !isFree) return false;
            if (availability.value === "paid" && isFree) return false;
          }

          return true;
        });

        if (sort.value === "title") {
          filtered.sort((a, b) => String(a.title || "").localeCompare(String(b.title || "")));
        } else {
          filtered.sort((a, b) => {
            const av = new Date(a.created_at || 0).getTime();
            const bv = new Date(b.created_at || 0).getTime();
            return sort.value === "oldest" ? av - bv : bv - av;
          });
        }

        const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
        currentPage = Math.min(currentPage, totalPages);
        const start = (currentPage - 1) * pageSize;
        const visible = filtered.slice(start, start + pageSize);

        summary.textContent =
          filtered.length + " matching resources · " +
          resources.length + " resources loaded";

        pageLabel.textContent = "Page " + currentPage + " of " + totalPages;
        previous.disabled = currentPage <= 1;
        next.disabled = currentPage >= totalPages;
        previous.style.opacity = previous.disabled ? ".45" : "1";
        next.style.opacity = next.disabled ? ".45" : "1";

        results.replaceChildren();

        if (!visible.length) {
          const empty = document.createElement("p");
          empty.textContent = "No matching resources found. Try changing your search or filters.";
          results.appendChild(empty);
          return;
        }

        visible.forEach(item => {
          const card = document.createElement("article");
          card.style.cssText =
            "padding:15px;border:1px solid var(--border-color,#ddd);" +
            "border-radius:11px;display:flex;flex-direction:column;gap:8px;min-width:0;";

          const title = document.createElement("h3");
          title.textContent = item.title || "Untitled resource";
          title.style.cssText = "font-size:1rem;margin:0;";

          const author = document.createElement("p");
          author.textContent = item.author ? "By " + item.author : "Author not specified";
          author.style.cssText = "font-size:.85rem;margin:0;opacity:.75;";

          const details = document.createElement("p");
          details.textContent = [
            item.subject,
            item.level || item.education_level,
            item.category
          ].filter(Boolean).join(" · ");
          details.style.cssText = "font-size:.82rem;margin:0;opacity:.8;";

          const description = document.createElement("p");
          description.textContent = item.description || "No description provided.";
          description.style.cssText = "font-size:.9rem;margin:0;";

          const price = document.createElement("small");
          const free = item.is_free === true ||
            item.is_free === "true" ||
            Number(item.price || 0) === 0;
          price.textContent = free
            ? "Free resource"
            : "Paid resource" + (item.price ? " · " + item.price + " " + (item.currency || "") : "");

          const detailButton = document.createElement("button");
          detailButton.type = "button";
          detailButton.textContent = "View details and preview";
          detailButton.style.cssText =
            "margin-top:auto;padding:10px 12px;border:0;border-radius:8px;" +
            "background:#315fc4;color:white;cursor:pointer;font-weight:600;";
          detailButton.addEventListener("click", () => showResourceDetails(item));

          card.append(title, author, details, description, price, detailButton);
          results.appendChild(card);
        });
      }

      [search, subject, level, category, availability, sort].forEach(control => {
        control.addEventListener("input", () => {
          currentPage = 1;
          render();
        });
        control.addEventListener("change", () => {
          currentPage = 1;
          render();
        });
      });

      previous.addEventListener("click", () => {
        if (currentPage > 1) {
          currentPage--;
          render();
        }
      });

      next.addEventListener("click", () => {
        currentPage++;
        render();
      });

      const { data, error } = await client
        .from("resources")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(500);

      if (error) {
        summary.textContent = "Resources could not be loaded. Please try again.";
        console.error("Student discovery load:", error);
        return;
      }

      resources = data || [];
      populateFilter(subject, "subject", "All subjects");
      populateFilter(level, "level", "All education levels");
      populateFilter(category, "category", "All categories");

      // Include education_level values where level is not populated.
      const levels = [...new Set(resources
        .map(item => String(item.level || item.education_level || "").trim())
        .filter(Boolean))].sort();

      level.replaceChildren();
      addOption(level, "", "All education levels");
      levels.forEach(value => addOption(level, value, value));

      render();
    } catch (error) {
      console.error("Student Resource Discovery setup:", error);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", setupStudentResourceDiscoveryV2, { once: true });
  } else {
    setupStudentResourceDiscoveryV2();
  }

})();
