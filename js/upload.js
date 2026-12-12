// SIMPO Creator Upload and Publication Management

const uploadForm = document.getElementById("uploadForm");
const fileInput = document.getElementById("fileInput");
const coverInput = document.getElementById("coverInput");
const submitBtn = document.getElementById("submitBtn");
const statusDiv = document.getElementById("uploadStatus");
const promptText = document.getElementById("fileTextPrompt");
const fileNameDisplay = document.getElementById("chosenFileName");

if (!window.supabase || !SUPABASE_URL || !SUPABASE_ANON_KEY) {
  if (statusDiv) statusDiv.textContent = "Upload service is unavailable.";
  throw new Error("Supabase configuration is unavailable.");
}

const uploadClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_ANON_KEY
);

const draftId = new URLSearchParams(window.location.search).get("draft");
let selectedDraft = null;

function field(id) {
  return document.getElementById(id);
}

function value(id) {
  return field(id)?.value?.trim() || "";
}

function setUploadStatus(message, type = "status") {
  if (!statusDiv) return;
  statusDiv.className = type;
  statusDiv.textContent = message;
}

const isFreeInput = field("isFree");
const priceInput = field("price");

function updatePricingFields() {
  if (!isFreeInput || !priceInput) return;

  priceInput.disabled = isFreeInput.checked;
  priceInput.required = !isFreeInput.checked;

  if (isFreeInput.checked) priceInput.value = "";
}

isFreeInput?.addEventListener("change", updatePricingFields);
updatePricingFields();

fileInput?.addEventListener("change", () => {
  const file = fileInput.files?.[0];

  if (file) {
    if (fileNameDisplay) {
      fileNameDisplay.textContent = `Selected: ${file.name}`;
      fileNameDisplay.style.display = "block";
    }
    if (promptText) promptText.textContent = "Change selected file";
  } else {
    if (fileNameDisplay) fileNameDisplay.style.display = "none";
    if (fileInput) fileInput.required = true;
    if (promptText) {
      promptText.textContent = "Click to select file from device";
    }
  }
});

coverInput?.addEventListener("change", () => {
  const display = field("coverFileName");
  const file = coverInput.files?.[0];

  if (display) {
    display.textContent = file ? `Selected cover: ${file.name}` : "";
  }
});

async function loadSelectedDraft() {
  if (!draftId) return;

  setUploadStatus("Loading your draft...");

  const { data: sessionData, error: sessionError } =
    await uploadClient.auth.getSession();

  const user = sessionData?.session?.user;

  if (sessionError || !user) {
    setUploadStatus("Please sign in before editing a draft.", "status error");
    return;
  }

  const { data, error } = await uploadClient
    .from("simpo_content_items")
    .select("*")
    .eq("id", draftId)
    .eq("creator_user_id", user.id)
    .eq("status", "draft")
    .single();

  if (error || !data) {
    setUploadStatus(
      "Draft not found or you do not have permission to edit it.",
      "status error"
    );
    return;
  }

  selectedDraft = data;

  const fields = {
    title: data.title,
    description: data.description,
    category: data.category,
    level: data.level,
    author: data.author,
    doi: data.doi,
    contentType: data.content_type,
    educationLevel: data.education_level,
    classGrade: data.class_grade,
    resourceType: data.resource_type,
    topic: data.topic,
    subtopic: data.subtopic,
    concept: data.concept,
    publisher: data.publisher,
    copyrightOwner: data.copyright_owner,
    isbn: data.isbn,
    edition: data.edition,
    currency: data.currency
  };

  Object.entries(fields).forEach(([id, val]) => {
    if (val != null && field(id)) field(id).value = val;
  });

  if (isFreeInput) {
    isFreeInput.checked = data.is_free !== false;
    updatePricingFields();
  }

  if (priceInput && data.price != null && data.is_free === false) {
    priceInput.value = data.price;
  }

  if (fileInput) fileInput.required = !data.storage_path;
  setUploadStatus(data.storage_path
    ? "Draft loaded. Complete its details. The uploaded manuscript is already attached."
    : "Draft loaded. Complete its details and choose a manuscript.");
}

loadSelectedDraft().catch(error => {
  console.error(error);
  setUploadStatus("Could not load draft: " + error.message, "status error");
});

function getExtension(filename) {
  return filename.split(".").pop().toLowerCase();
}

function makeStoragePath(userId, filename, folder = "") {
  const extension = getExtension(filename);
  const unique = `${Date.now()}-${crypto.randomUUID()}.${extension}`;
  return `${userId}/${folder}${unique}`;
}

async function uploadStorageFile(path, file) {
  const { error } = await uploadClient.storage
    .from("Files")
    .upload(path, file, {
      contentType: file.type || "application/octet-stream",
      upsert: false
    });

  if (error) throw error;

  const { data } = uploadClient.storage
    .from("Files")
    .getPublicUrl(path);

  return data.publicUrl;
}

uploadForm?.addEventListener("submit", async event => {
  event.preventDefault();

  const title = value("title");
  const category = value("category");
  const description = value("description");
  const level = value("level");
  const author = value("author");
  const doi = value("doi");

  const file = fileInput?.files?.[0];
  const cover = coverInput?.files?.[0];

  const contentType = value("contentType") || "resource";
  const educationLevel = value("educationLevel");
  const classGrade = value("classGrade");
  const resourceType = value("resourceType");

  const isFree = isFreeInput ? isFreeInput.checked : true;
  const price = isFree ? 0 : Number(value("price"));
  const currency = value("currency") || "UGX";

  if (!title || !category || !level) {
    setUploadStatus(
      "Please complete the title, subject and academic level.",
      "status error"
    );
    return;
  }

  if (!file && !selectedDraft?.storage_path) {
    setUploadStatus("Please select a manuscript to upload.", "status error");
    return;
  }

  const allowed = ["pdf", "epub", "doc", "docx", "xls", "xlsx", "csv", "txt"];
  const extension = file
    ? getExtension(file.name)
    : (selectedDraft?.content_format || "PDF").toLowerCase();

  if (file && !allowed.includes(extension)) {
    setUploadStatus("Unsupported manuscript format.", "status error");
    return;
  }

  if (file && file.size > 15 * 1024 * 1024) {
    setUploadStatus("Manuscript too large. Maximum size is 15MB.", "status error");
    return;
  }

  if (cover) {
    const coverExtension = getExtension(cover.name);
    const allowedImages = ["jpg", "jpeg", "png", "webp"];

    if (!allowedImages.includes(coverExtension)) {
      setUploadStatus(
        "Cover must be JPG, PNG or WEBP.",
        "status error"
      );
      return;
    }

    if (cover.size > 5 * 1024 * 1024) {
      setUploadStatus(
        "Cover image too large. Maximum size is 5MB.",
        "status error"
      );
      return;
    }
  }

  if (!isFree && (!Number.isFinite(price) || price <= 0)) {
    setUploadStatus("Enter a valid publication price.", "status error");
    return;
  }

  submitBtn.disabled = true;

  const uploadedPaths = [];

  try {
    setUploadStatus("Checking your account...");

    const { data: sessionData, error: sessionError } =
      await uploadClient.auth.getSession();

    if (sessionError) throw sessionError;

    const session = sessionData?.session;

    if (!session) {
      throw new Error("Please sign in before uploading.");
    }

    if (selectedDraft) {
      const { data: currentDraft, error: draftError } =
        await uploadClient
          .from("simpo_content_items")
          .select("id")
          .eq("id", selectedDraft.id)
          .eq("creator_user_id", session.user.id)
          .eq("status", "draft")
          .single();

      if (draftError || !currentDraft) {
        throw new Error("This draft is no longer available.");
      }
    }

    let manuscriptUrl = selectedDraft?.storage_path || null;
    let manuscriptSize = selectedDraft?.file_size || 0;

    if (file) {
      setUploadStatus("Uploading manuscript...");
      const manuscriptPath = makeStoragePath(session.user.id, file.name);
      manuscriptUrl = await uploadStorageFile(manuscriptPath, file);
      manuscriptSize = file.size;
      uploadedPaths.push(manuscriptPath);
    }

    let coverUrl = selectedDraft?.cover_url || null;

    if (cover) {
      setUploadStatus("Uploading cover image...");

      const coverPath = makeStoragePath(
        session.user.id,
        cover.name,
        "covers/"
      );

      coverUrl = await uploadStorageFile(coverPath, cover);
      uploadedPaths.push(coverPath);
    }

    setUploadStatus("Publishing your material...");

    const resource = {
      title,
      category,
      subject: category,
      description,
      file_url: manuscriptUrl,
      file_size: manuscriptSize,
      level,
      author: author || null,
      doi: doi || null,

      content_type: contentType,
      content_format: extension.toUpperCase(),
      cover_url: coverUrl,

      education_level: educationLevel || null,
      class_grade: classGrade || null,
      resource_type: resourceType || null,

      topic: value("topic") || null,
      subtopic: value("subtopic") || null,
      concept: value("concept") || null,

      publisher: value("publisher") || null,
      copyright_owner: value("copyrightOwner") || null,
      isbn: value("isbn") || null,
      edition: value("edition") || null,

      price,
      currency,
      is_free: isFree
    };

    if (selectedDraft) {
      resource.simpo_content_item_id = selectedDraft.id;
    }

    const { error: resourceError } = await uploadClient
      .from("resources")
      .insert(resource);

    if (resourceError) throw resourceError;

    uploadedPaths.length = 0;

    setUploadStatus(
      selectedDraft
        ? "Your draft has been published successfully and is now available in the Student Library!"
        : "Your publication has been published successfully and is now available in the Student Library!",
      "status success"
    );

    uploadForm.reset();

    if (fileNameDisplay) fileNameDisplay.style.display = "none";
    if (field("coverFileName")) field("coverFileName").textContent = "";

    if (promptText) {
      promptText.textContent = "Click to select file from device";
    }

    updatePricingFields();

    if (typeof loadResources === "function") {
      await loadResources();
    }

    if (selectedDraft) {
      selectedDraft = null;
      window.history.replaceState({}, "", window.location.pathname);
    }

  } catch (error) {
    console.error("SIMPO upload error:", error);

    if (uploadedPaths.length) {
      const { error: cleanupError } = await uploadClient.storage
        .from("Files")
        .remove(uploadedPaths);

      if (cleanupError) {
        console.error("Storage cleanup failed:", cleanupError);
      }
    }

    setUploadStatus("Upload failed: " + error.message, "status error");

  } finally {
    submitBtn.disabled = false;
  }
});
