
// SIMPO Creator Upload and Draft Publishing
const uploadForm = document.getElementById("uploadForm");
const fileInput = document.getElementById("fileInput");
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

function setUploadStatus(message, type = "status") {
  if (!statusDiv) return;
  statusDiv.className = type;
  statusDiv.textContent = message;
}

fileInput?.addEventListener("change", () => {
  const file = fileInput.files?.[0];

  if (file) {
    fileNameDisplay.textContent = `📄 Selected: ${file.name}`;
    fileNameDisplay.style.display = "block";
    if (promptText) promptText.textContent = "Change selected file";
  } else {
    fileNameDisplay.style.display = "none";
    if (promptText) promptText.textContent = "Click to select file from device";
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
    .select("id,title,description,category,level,author,doi,status")
    .eq("id", draftId)
    .eq("creator_user_id", user.id)
    .eq("status", "draft")
    .single();

  if (error || !data) {
    setUploadStatus("Draft not found or you do not have permission to edit it.", "status error");
    return;
  }

  selectedDraft = data;

  const fields = {
    title: data.title,
    description: data.description,
    category: data.category,
    level: data.level,
    author: data.author,
    doi: data.doi
  };

  Object.entries(fields).forEach(([id, value]) => {
    const field = document.getElementById(id);
    if (field && value != null) field.value = value;
  });

  setUploadStatus("Draft loaded. Choose a file to publish it.");
}

loadSelectedDraft().catch(error => {
  console.error(error);
  setUploadStatus("Could not load draft: " + error.message, "status error");
});

uploadForm?.addEventListener("submit", async event => {
  event.preventDefault();

  const title = document.getElementById("title")?.value.trim() || "";
  const category = document.getElementById("category")?.value || "";
  const description = document.getElementById("description")?.value.trim() || "";
  const level = document.getElementById("level")?.value || "";
  const author = document.getElementById("author")?.value.trim() || "";
  const doi = document.getElementById("doi")?.value.trim() || "";
  const file = fileInput?.files?.[0];

  if (!title) {
    setUploadStatus("Please enter a title.", "status error");
    return;
  }

  if (!file) {
    setUploadStatus("Please select a file to upload.", "status error");
    return;
  }

  const maxSize = 15 * 1024 * 1024;
  const allowed = ["pdf", "doc", "docx", "xls", "xlsx", "csv", "txt"];
  const extension = file.name.split(".").pop().toLowerCase();

  if (file.size > maxSize) {
    setUploadStatus("File too large. Maximum size is 15MB.", "status error");
    return;
  }

  if (!allowed.includes(extension)) {
    setUploadStatus("Unsupported file type.", "status error");
    return;
  }

  submitBtn.disabled = true;
  setUploadStatus("Checking your account...");

  let uploadedPath = null;

  try {
    const { data: sessionData, error: sessionError } =
      await uploadClient.auth.getSession();

    if (sessionError) throw sessionError;

    const session = sessionData?.session;
    if (!session) throw new Error("Please sign in before uploading.");

    if (selectedDraft) {
      const { data: currentDraft, error: draftError } = await uploadClient
        .from("simpo_content_items")
        .select("id")
        .eq("id", selectedDraft.id)
        .eq("creator_user_id", session.user.id)
        .eq("status", "draft")
        .single();

      if (draftError || !currentDraft) {
        throw new Error("This draft is no longer available for publishing.");
      }
    }

    const uniqueFileName =
      `${session.user.id}/${Date.now()}-${crypto.randomUUID()}.${extension}`;

    setUploadStatus("Uploading document...");

    const { error: storageError } = await uploadClient.storage
      .from("Files")
      .upload(uniqueFileName, file, {
        contentType: file.type || "application/octet-stream",
        upsert: false
      });

    if (storageError) throw storageError;
    uploadedPath = uniqueFileName;

    const { data: publicData } = uploadClient.storage
      .from("Files")
      .getPublicUrl(uniqueFileName);

    const publicUrl = publicData.publicUrl;

    setUploadStatus("Publishing your resource...");

    const resource = {
      title,
      category,
      description,
      file_url: publicUrl,
      file_size: file.size,
      level,
      author,
      doi: doi || null
    };

    if (selectedDraft) {
      resource.simpo_content_item_id = selectedDraft.id;
    }

    const { error: resourceError } = await uploadClient
      .from("resources")
      .insert(resource);

    if (resourceError) throw resourceError;

    uploadedPath = null;

    setUploadStatus(
      selectedDraft
        ? "Your draft has been published successfully!"
        : "Academic resource uploaded successfully!",
      "status success"
    );

    uploadForm.reset();
    if (fileNameDisplay) fileNameDisplay.style.display = "none";
    if (promptText) promptText.textContent = "Click to select file from device";

    if (typeof loadResources === "function") {
      await loadResources();
    }

    if (selectedDraft) {
      selectedDraft = null;
      window.history.replaceState({}, "", window.location.pathname);
    }

  } catch (error) {
    console.error("SIMPO upload error:", error);

    if (uploadedPath) {
      const { error: cleanupError } = await uploadClient.storage
        .from("Files")
        .remove([uploadedPath]);

      if (cleanupError) {
        console.error("Storage cleanup failed:", cleanupError);
      }
    }

    setUploadStatus("Upload failed: " + error.message, "status error");

  } finally {
    submitBtn.disabled = false;
  }
});
