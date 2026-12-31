import { initializeApp } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
} from "https://www.gstatic.com/firebasejs/9.22.0/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
} from "https://www.gstatic.com/firebasejs/9.22.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyBD4ypi0bq71tJfDdyqgdLL3A_RSye9Q7I",
  authDomain: "rw16cibabat-dbf87.firebaseapp.com",
  projectId: "rw16cibabat-dbf87",
  storageBucket: "rw16cibabat-dbf87.appspot.com",
  messagingSenderId: "744879659808",
  appId: "1:744879659808:web:9d91c4bd2068260e189545",
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// Ambil elemen
const statistikForm = document.getElementById("statistik-form");
const kepalaKeluargaInput = document.getElementById("kepala-keluarga");
const kelompokUmurContainer = document.getElementById("kelompok-umur-container");
const statusMessage = document.getElementById("status-message");
const saveBtn = document.getElementById("save-btn");
const countBadge = document.getElementById("age-group-count-badge");
const addTopBtn = document.getElementById("add-age-group-btn");
const addBottomBtn = document.getElementById("add-age-group-bottom-btn");

const docRef = doc(db, "statistik", "data_penduduk");

let rowIdCounter = 0;

// Standar 16 rentang umur bawaan jika database masih kosong
const defaultAgeBrackets = [
  "0-4 Tahun", "5-9 Tahun", "10-14 Tahun", "15-19 Tahun",
  "20-24 Tahun", "25-29 Tahun", "30-34 Tahun", "35-39 Tahun",
  "40-44 Tahun", "45-49 Tahun", "50-54 Tahun", "55-59 Tahun",
  "60-64 Tahun", "65-69 Tahun", "70-74 Tahun", "75+ Tahun",
];

function escapeAttr(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

// Urutkan label fallback (bulan selalu didahulukan sebelum tahun)
function sortAgeLabelsFallback(labels) {
  return [...labels].sort((a, b) => {
    const aIsMonth = /bulan|bln/i.test(a);
    const bIsMonth = /bulan|bln/i.test(b);
    if (aIsMonth !== bIsMonth) return aIsMonth ? -1 : 1;

    const aNum = parseInt((a.match(/\d+/) || ["0"])[0], 10);
    const bNum = parseInt((b.match(/\d+/) || ["0"])[0], 10);
    return aNum - bNum;
  });
}

// Satpam autentikasi admin
onAuthStateChanged(auth, async (user) => {
  if (user) {
    try {
      const userDoc = await getDoc(doc(db, "users", user.uid));
      if (userDoc.exists() && userDoc.data().role === "admin") {
        loadStatistik();
      } else {
        window.location.href = "../index.html";
      }
    } catch (err) {
      console.error("Gagal verifikasi role admin:", err);
      window.location.href = "../index.html";
    }
  } else {
    window.location.href = "../admin/login.html";
  }
});

function createAgeGroupRow(label = "", pria = 0, wanita = 0) {
  rowIdCounter += 1;
  const uid = `row-${rowIdCounter}`;
  const subtotal = (parseInt(pria, 10) || 0) + (parseInt(wanita, 10) || 0);

  const row = document.createElement("div");
  row.className = "age-group-row age-group-row-editable";
  row.dataset.rowId = uid;
  row.innerHTML = `
    <div class="p-col col-age">
      <div class="age-label-edit-wrap">
        <i class="fas fa-pen age-edit-icon" title="Edit label rentang usia"></i>
        <input
          type="text"
          class="age-label-input"
          value="${escapeAttr(label)}"
          placeholder="Contoh: 0-11 Bulan"
          aria-label="Label rentang usia"
          required
        />
      </div>
      <div class="mobile-subtotal-badge">
        <span class="subtotal-number">${subtotal.toLocaleString("id-ID")}</span> Jiwa
      </div>
    </div>

    <div class="p-col col-male">
      <div class="input-stat-wrapper male-border">
        <span class="input-prefix-icon male"><i class="fas fa-mars"></i></span>
        <input
          type="number"
          id="pria-${uid}"
          class="stat-input input-male"
          value="${pria}"
          min="0"
          placeholder="0"
          aria-label="Jumlah Laki-laki"
          required
        />
      </div>
    </div>

    <div class="p-col col-female">
      <div class="input-stat-wrapper female-border">
        <span class="input-prefix-icon female"><i class="fas fa-venus"></i></span>
        <input
          type="number"
          id="wanita-${uid}"
          class="stat-input input-female"
          value="${wanita}"
          min="0"
          placeholder="0"
          aria-label="Jumlah Perempuan"
          required
        />
      </div>
    </div>

    <div class="p-col col-subtotal">
      <div class="subtotal-badge">
        <span class="subtotal-number">${subtotal.toLocaleString("id-ID")}</span>
        <span class="subtotal-label">Jiwa</span>
      </div>
    </div>

    <div class="p-col col-actions">
      <button type="button" class="row-action-btn btn-move-up" title="Geser ke atas" aria-label="Geser ke atas">
        <i class="fas fa-arrow-up"></i>
      </button>
      <button type="button" class="row-action-btn btn-move-down" title="Geser ke bawah" aria-label="Geser ke bawah">
        <i class="fas fa-arrow-down"></i>
      </button>
      <button type="button" class="row-action-btn btn-remove-row" title="Hapus kelompok usia" aria-label="Hapus kelompok usia">
        <i class="fas fa-trash"></i>
      </button>
    </div>
  `;
  return row;
}

function updateRowCountAndOrderState() {
  const rows = [...kelompokUmurContainer.querySelectorAll(".age-group-row")];
  if (countBadge) {
    countBadge.innerHTML = `<i class="fas fa-layer-group"></i> ${rows.length} Kelompok Usia`;
  }
  rows.forEach((row, index) => {
    const upBtn = row.querySelector(".btn-move-up");
    const downBtn = row.querySelector(".btn-move-down");
    if (upBtn) upBtn.disabled = index === 0;
    if (downBtn) downBtn.disabled = index === rows.length - 1;
  });
}

function addNewAgeRow() {
  const emptyHint = kelompokUmurContainer.querySelector(".pyramid-empty");
  if (emptyHint) emptyHint.remove();

  const newRow = createAgeGroupRow("", 0, 0);
  kelompokUmurContainer.appendChild(newRow);
  updateRowCountAndOrderState();
  updateLiveTotals();

  const labelInput = newRow.querySelector(".age-label-input");
  labelInput?.focus();
  newRow.scrollIntoView({ behavior: "smooth", block: "center" });
}

// Fungsi untuk memuat data dan membangun form secara dinamis
async function loadStatistik() {
  try {
    const docSnap = await getDoc(docRef);
    let kelompokUmur = {};
    let savedOrder = [];

    if (docSnap.exists()) {
      const data = docSnap.data();
      kepalaKeluargaInput.value = data.kepalaKeluarga || 0;
      kelompokUmur = data.kelompokUmur || {};
      if (Array.isArray(data.urutanUmur)) {
        savedOrder = data.urutanUmur;
      }
    }

    kelompokUmurContainer.innerHTML = "";

    const existingLabels = Object.keys(kelompokUmur);
    let orderedLabels = [];

    if (savedOrder.length > 0) {
      orderedLabels = savedOrder.filter((lbl) => Object.prototype.hasOwnProperty.call(kelompokUmur, lbl));
      const extras = existingLabels.filter((lbl) => !orderedLabels.includes(lbl));
      orderedLabels.push(...sortAgeLabelsFallback(extras));
    } else if (existingLabels.length > 0) {
      orderedLabels = sortAgeLabelsFallback(existingLabels);
    } else {
      orderedLabels = [...defaultAgeBrackets];
    }

    orderedLabels.forEach((label) => {
      const groupData = kelompokUmur[label] || {};
      const row = createAgeGroupRow(label, groupData.pria || 0, groupData.wanita || 0);
      kelompokUmurContainer.appendChild(row);
    });

    updateRowCountAndOrderState();
    updateLiveTotals();
  } catch (error) {
    console.error("Error memuat statistik: ", error);
    kelompokUmurContainer.innerHTML = `
      <div class="pyramid-loading" style="color: #ef4444;">
        <i class="fas fa-triangle-exclamation"></i>
        <span>Gagal memuat data statistik dari server.</span>
      </div>
    `;
  }
}

// Listener sekali pasang (event delegation)
kelompokUmurContainer?.addEventListener("input", (e) => {
  if (e.target.matches(".input-male, .input-female")) {
    updateLiveTotals();
  }
});

kelompokUmurContainer?.addEventListener("click", (e) => {
  const row = e.target.closest(".age-group-row");
  if (!row) return;

  if (e.target.closest(".btn-move-up")) {
    const prev = row.previousElementSibling;
    if (prev && prev.classList.contains("age-group-row")) {
      kelompokUmurContainer.insertBefore(row, prev);
      updateRowCountAndOrderState();
    }
  } else if (e.target.closest(".btn-move-down")) {
    const next = row.nextElementSibling;
    if (next && next.classList.contains("age-group-row")) {
      kelompokUmurContainer.insertBefore(next, row);
      updateRowCountAndOrderState();
    }
  } else if (e.target.closest(".btn-remove-row")) {
    const labelText = row.querySelector(".age-label-input")?.value.trim() || "baris ini";
    if (!confirm(`Hapus kelompok usia "${labelText}"?`)) return;
    row.remove();
    updateRowCountAndOrderState();
    updateLiveTotals();
  }
});

kepalaKeluargaInput?.addEventListener("input", updateLiveTotals);
addTopBtn?.addEventListener("click", addNewAgeRow);
addBottomBtn?.addEventListener("click", addNewAgeRow);

// Fungsi live auto-calculate ringkasan data kependudukan
function updateLiveTotals() {
  const kk = Math.max(0, parseInt(kepalaKeluargaInput.value || 0, 10));
  let totalPria = 0;
  let totalWanita = 0;

  const rows = kelompokUmurContainer.querySelectorAll(".age-group-row");
  rows.forEach((row) => {
    const priaVal = Math.max(0, parseInt(row.querySelector(".input-male")?.value || 0, 10));
    const wanitaVal = Math.max(0, parseInt(row.querySelector(".input-female")?.value || 0, 10));
    const rowSubtotal = priaVal + wanitaVal;

    totalPria += priaVal;
    totalWanita += wanitaVal;

    row.querySelectorAll(".subtotal-number").forEach((el) => {
      el.textContent = rowSubtotal.toLocaleString("id-ID");
    });
  });

  const totalPenduduk = totalPria + totalWanita;

  const elTotal = document.getElementById("summary-total");
  const elMale = document.getElementById("summary-male");
  const elFemale = document.getElementById("summary-female");
  const elKK = document.getElementById("summary-kk");

  if (elTotal) elTotal.textContent = totalPenduduk.toLocaleString("id-ID");
  if (elMale) elMale.textContent = totalPria.toLocaleString("id-ID");
  if (elFemale) elFemale.textContent = totalWanita.toLocaleString("id-ID");
  if (elKK) elKK.textContent = kk.toLocaleString("id-ID");

  const footMale = document.getElementById("foot-total-male");
  const footFemale = document.getElementById("foot-total-female");
  const footGrand = document.getElementById("foot-total-grand");

  if (footMale) footMale.textContent = totalPria.toLocaleString("id-ID");
  if (footFemale) footFemale.textContent = totalWanita.toLocaleString("id-ID");
  if (footGrand) footGrand.textContent = totalPenduduk.toLocaleString("id-ID");
}

function showToast(message, type = "success") {
  if (!statusMessage) return;
  statusMessage.style.display = "inline-flex";
  statusMessage.className = `admin-status-toast toast-${type}`;
  const icon = type === "success" ? "fa-circle-check" : "fa-circle-exclamation";
  statusMessage.innerHTML = `<i class="fas ${icon}"></i> <span>${message}</span>`;

  clearTimeout(showToast._timer);
  if (type === "success") {
    showToast._timer = setTimeout(() => {
      statusMessage.style.display = "none";
    }, 5000);
  }
}

// Simpan perubahan beserta urutan label kustom ke Firestore
statistikForm.addEventListener("submit", async (e) => {
  e.preventDefault();

  const rows = [...kelompokUmurContainer.querySelectorAll(".age-group-row")];
  if (rows.length === 0) {
    showToast("Tambahkan minimal 1 kelompok usia sebelum menyimpan.", "error");
    return;
  }

  const newKelompokUmur = {};
  const newUrutanUmur = [];
  const seenLower = new Set();

  for (const row of rows) {
    const labelInput = row.querySelector(".age-label-input");
    const label = (labelInput?.value || "").trim().replace(/\./g, "");

    if (!label) {
      showToast("Label rentang usia tidak boleh kosong.", "error");
      labelInput?.focus();
      return;
    }

    const lower = label.toLowerCase();
    if (seenLower.has(lower)) {
      showToast(`Label "${label}" duplikat. Gunakan nama kelompok usia yang berbeda.`, "error");
      labelInput?.focus();
      return;
    }

    seenLower.add(lower);
    const pria = Math.max(0, parseInt(row.querySelector(".input-male")?.value || 0, 10));
    const wanita = Math.max(0, parseInt(row.querySelector(".input-female")?.value || 0, 10));

    newKelompokUmur[label] = { pria, wanita };
    newUrutanUmur.push(label);
  }

  saveBtn.disabled = true;
  saveBtn.innerHTML = `<i class="fas fa-spinner fa-spin"></i> Menyimpan Perubahan...`;

  try {
    const dataToSave = {
      kepalaKeluarga: Math.max(0, parseInt(kepalaKeluargaInput.value || 0, 10)),
      kelompokUmur: newKelompokUmur,
      urutanUmur: newUrutanUmur,
    };

    await setDoc(docRef, dataToSave);
    showToast("Data statistik & label kelompok usia berhasil disimpan!", "success");
  } catch (error) {
    console.error("Error menyimpan statistik: ", error);
    showToast("Gagal menyimpan data statistik: " + error.message, "error");
  } finally {
    saveBtn.disabled = false;
    saveBtn.innerHTML = `<i class="fas fa-save"></i> Simpan Semua Perubahan`;
  }
});
