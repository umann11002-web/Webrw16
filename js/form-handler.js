// Import fungsi yang kita butuhkan dari Firebase SDK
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
  collection,
  addDoc,
  serverTimestamp,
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

// Ambil elemen dari HTML
const mainContent = document.getElementById("main-content");
const loadingIndicator = document.getElementById("loading-indicator");
const formTitle = document.getElementById("form-title");
const persyaratanInfo = document.getElementById("persyaratan-info");
const suratForm = document.getElementById("surat-form");
const statusMessage = document.getElementById("status-message");
const submitButton = document.getElementById("submit-btn");

const modeCardSelf = document.getElementById("mode-card-self");
const modeCardFamily = document.getElementById("mode-card-family");
const modeInfoBanner = document.getElementById("mode-info-banner");
const hubunganGroup = document.getElementById("hubungan-group");
const hubunganSelect = document.getElementById("hubungan-pemohon");
const fileInput = document.getElementById("file-persyaratan");
const fileLabelBadge = document.getElementById("file-label-badge");
const fileHelperText = document.getElementById("file-helper-text");
const nikInput = document.getElementById("nik");

const uploadPreset = "yd99selh";

let currentUser = null;
let currentProfile = {};
let layananId = null;
let currentMode = "self"; // "self" | "family"

// Mapping id input HTML -> key field di Firestore users/{uid}
const BIODATA_FIELDS = [
  { id: "nama-lengkap", key: "namaLengkap", type: "input" },
  { id: "nik", key: "nik", type: "input" },
  { id: "jenis-kelamin", key: "jenisKelamin", type: "select" },
  { id: "tempat-lahir", key: "tempatLahir", type: "input" },
  { id: "tanggal-lahir", key: "tanggalLahir", type: "input" },
  { id: "agama", key: "agama", type: "select" },
  { id: "pekerjaan", key: "pekerjaan", type: "input" },
  { id: "status-perkawinan", key: "statusPerkawinan", type: "select" },
  { id: "kewarganegaraan", key: "kewarganegaraan", type: "select" },
  { id: "alamat", key: "alamat", type: "input" },
  { id: "rt", key: "rt", type: "select" },
];

// Filter input NIK hanya angka maks 16 digit
nikInput?.addEventListener("input", () => {
  nikInput.value = nikInput.value.replace(/\D/g, "").slice(0, 16);
});

function getLayananIdFromUrl() {
  const params = new URLSearchParams(window.location.search);
  return params.get("id");
}

function applyApplicantMode(mode) {
  currentMode = mode;
  const isFamily = mode === "family";

  modeCardSelf?.classList.toggle("active", !isFamily);
  modeCardFamily?.classList.toggle("active", isFamily);

  if (hubunganGroup) {
    hubunganGroup.style.display = isFamily ? "block" : "none";
  }
  if (hubunganSelect) {
    hubunganSelect.required = isFamily;
    if (!isFamily) hubunganSelect.value = "";
  }

  // Aturan upload berkas: opsional untuk diri sendiri, WAJIB untuk keluarga/warga lain
  if (fileInput) {
    fileInput.required = isFamily;
  }
  if (fileLabelBadge) {
    if (isFamily) {
      fileLabelBadge.textContent = "(WAJIB — Foto KTP/KK milik pemohon)";
      fileLabelBadge.style.color = "#dc2626";
      fileLabelBadge.style.fontWeight = "600";
    } else {
      fileLabelBadge.textContent = "(Opsional — PDF/JPG, jadikan 1 file)";
      fileLabelBadge.style.color = "#64748b";
      fileLabelBadge.style.fontWeight = "400";
    }
  }
  if (fileHelperText) {
    fileHelperText.textContent = isFamily
      ? "Wajib melampirkan foto KTP/KK milik pemohon yang bersangkutan (misal KTP nenek/orang tua) agar dapat dicocokkan oleh pengurus RW."
      : "Lampirkan foto KTP/KK sebagai bukti identitas. Jika belum ada, bisa dikirim nanti via WhatsApp ke pengurus RW.";
  }

  if (modeInfoBanner) {
    if (isFamily) {
      modeInfoBanner.className = "profile-sync-banner family-mode";
      modeInfoBanner.innerHTML =
        '<i class="fas fa-users"></i> Mode <strong>Keluarga / Warga Lain</strong>: isi seluruh biodata sesuai KTP pemohon yang bersangkutan &amp; wajib unggah foto KTP/KK-nya. Pengajuan akan tercatat atas nama akun Anda sebagai pengaju.';
    } else {
      modeInfoBanner.className = "profile-sync-banner";
      modeInfoBanner.innerHTML =
        '<i class="fas fa-id-badge"></i> Data yang sudah tersedia di Profil otomatis ditempel &amp; dikunci. Ingin ubah biodata? <a href="admin/profil-edit.html">Edit Profil</a>.';
    }
  }

  // Isi & kunci atau kosongkan & buka kolom biodata
  BIODATA_FIELDS.forEach(({ id, key, type }) => {
    const el = document.getElementById(id);
    if (!el) return;

    if (isFamily) {
      el.value = "";
      el.readOnly = false;
      el.disabled = false;
      el.classList.remove("field-locked");
    } else {
      const profileVal = (currentProfile[key] || "").toString().trim();
      if (profileVal) {
        el.value = profileVal;
        if (type === "select") {
          el.disabled = true;
        } else {
          el.readOnly = true;
        }
        el.classList.add("field-locked");
      } else {
        el.value = "";
        el.readOnly = false;
        el.disabled = false;
        el.classList.remove("field-locked");
      }
    }
  });
}

// Event listener pilihan mode radio
document.querySelectorAll('input[name="applicant-mode"]').forEach((radio) => {
  radio.addEventListener("change", (e) => {
    applyApplicantMode(e.target.value);
  });
});

// Fungsi memuat detail layanan & profil warga
async function loadFormDetails() {
  layananId = getLayananIdFromUrl();
  if (!layananId) {
    loadingIndicator.innerHTML =
      "<h2>Error: ID Layanan tidak ditemukan di URL.</h2>";
    return;
  }

  try {
    const [layananSnap, userSnap] = await Promise.all([
      getDoc(doc(db, "layanan", layananId)),
      getDoc(doc(db, "users", currentUser.uid)),
    ]);

    if (userSnap.exists()) {
      currentProfile = userSnap.data() || {};
    }

    if (layananSnap.exists()) {
      const layanan = layananSnap.data();

      formTitle.textContent = `Form Pengajuan: ${layanan.namaLayanan}`;

      let persyaratanHTML =
        "<p><strong>Pastikan Anda menyiapkan persyaratan berikut:</strong></p><ul>";
      layanan.persyaratan.forEach((item) => {
        persyaratanHTML += `<li>${item}</li>`;
      });
      persyaratanHTML += "</ul>";
      persyaratanInfo.innerHTML = persyaratanHTML;

      // Terapkan mode default "Diri Sendiri" (auto-fill dari profil)
      applyApplicantMode("self");

      loadingIndicator.style.display = "none";
      mainContent.style.display = "block";
    } else {
      loadingIndicator.innerHTML =
        "<h2>Error: Layanan tidak ditemukan di database.</h2>";
    }
  } catch (error) {
    console.error("Error mengambil detail layanan:", error);
    loadingIndicator.innerHTML = "<h2>Gagal memuat form.</h2>";
  }
}

// Satpam digital (ROUTE GUARD)
onAuthStateChanged(auth, async (user) => {
  const authNoticeSection = document.getElementById("auth-notice-section");
  const authNoticeLoginBtn = document.getElementById("auth-notice-login-btn");

  if (user) {
    if (!user.emailVerified) {
      try {
        const userSnap = await getDoc(doc(db, "users", user.uid));
        const userData = userSnap.exists() ? userSnap.data() : null;
        if (userData?.emailVerificationRequired && userData?.role !== "admin") {
          window.location.href = `admin/verify-email.html?redirect=${encodeURIComponent(window.location.href)}`;
          return;
        }
      } catch (err) {
        console.warn("Gagal memeriksa status verifikasi:", err);
      }
    }
    currentUser = user;
    if (authNoticeSection) authNoticeSection.style.display = "none";
    loadFormDetails();
  } else {
    if (loadingIndicator) loadingIndicator.style.display = "none";
    if (mainContent) mainContent.style.display = "none";
    if (authNoticeSection) {
      if (authNoticeLoginBtn) {
        authNoticeLoginBtn.href = `admin/login.html?redirect=${encodeURIComponent(window.location.href)}`;
      }
      authNoticeSection.style.display = "block";
    }
  }
});

// Helper baca value (termasuk select yang disabled saat auto-fill)
function getFieldValue(id, profileKey) {
  const el = document.getElementById(id);
  if (currentMode === "self" && el?.disabled && currentProfile[profileKey]) {
    return String(currentProfile[profileKey]).trim();
  }
  return (el?.value || "").trim();
}

// ### LOGIKA PENGIRIMAN FORM ###
suratForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentUser || !layananId) return;

  const isFamily = currentMode === "family";
  const file = fileInput?.files[0];
  const keperluan = document.getElementById("keperluan").value.trim();
  const hubunganPemohon = isFamily ? (hubunganSelect?.value || "") : null;

  const namaLengkap = getFieldValue("nama-lengkap", "namaLengkap");
  const nik = getFieldValue("nik", "nik").replace(/\D/g, "");
  const jenisKelamin = getFieldValue("jenis-kelamin", "jenisKelamin");
  const tempatLahir = getFieldValue("tempat-lahir", "tempatLahir");
  const tanggalLahir = getFieldValue("tanggal-lahir", "tanggalLahir");
  const agama = getFieldValue("agama", "agama");
  const pekerjaan = getFieldValue("pekerjaan", "pekerjaan");
  const statusPerkawinan = getFieldValue("status-perkawinan", "statusPerkawinan");
  const kewarganegaraan = getFieldValue("kewarganegaraan", "kewarganegaraan");
  const alamat = getFieldValue("alamat", "alamat");
  const rt = getFieldValue("rt", "rt");

  // Validasi NIK wajib tepat 16 digit angka
  if (!/^\d{16}$/.test(nik)) {
    statusMessage.textContent = "NIK harus terdiri dari tepat 16 digit angka.";
    statusMessage.style.color = "#dc2626";
    nikInput?.focus();
    return;
  }

  // Validasi mode keluarga / warga lain
  if (isFamily) {
    if (!hubunganPemohon) {
      statusMessage.textContent = "Pilih hubungan Anda dengan pemohon terlebih dahulu.";
      statusMessage.style.color = "#dc2626";
      hubunganSelect?.focus();
      return;
    }
    if (!file) {
      statusMessage.textContent = "Mode Keluarga/Warga Lain wajib mengunggah foto KTP/KK milik pemohon yang bersangkutan.";
      statusMessage.style.color = "#dc2626";
      fileInput?.focus();
      return;
    }
  }

  submitButton.disabled = true;
  submitButton.textContent = "Menyimpan data...";
  statusMessage.textContent = "";

  try {
    let fileUrl = null;
    let filePublicId = null;

    if (file) {
      submitButton.textContent = "Menyiapkan upload...";
      const sigResponse = await fetch("/.netlify/functions/create-signature", {
        method: "POST",
      });
      const uploadData = await sigResponse.json();
      if (uploadData.error) throw new Error(uploadData.error);

      const formData = new FormData();
      formData.append("file", file);
      formData.append("api_key", uploadData.api_key);
      formData.append("timestamp", uploadData.timestamp);
      formData.append("signature", uploadData.signature);
      formData.append("folder", uploadData.folder);
      formData.append("upload_preset", uploadPreset);

      submitButton.textContent = "Mengunggah file...";
      const uploadUrl = `https://api.cloudinary.com/v1_1/${uploadData.cloud_name}/auto/upload`;
      const uploadResponse = await fetch(uploadUrl, {
        method: "POST",
        body: formData,
      });
      const finalData = await uploadResponse.json();
      if (finalData.error) throw new Error(finalData.error.message);
      fileUrl = finalData.secure_url;
      filePublicId = finalData.public_id;
    }

    submitButton.textContent = "Menyimpan data...";
    const dataPengajuan = {
      userId: currentUser.uid,
      userEmail: currentUser.email,
      layananId,
      jenisSurat: document
        .getElementById("form-title")
        .textContent.replace("Form Pengajuan: ", ""),
      atasNamaSendiri: !isFamily,
      hubunganPemohon,
      keperluan,
      namaLengkap,
      nik,
      jenisKelamin,
      tempatLahir,
      tanggalLahir,
      agama,
      pekerjaan,
      statusPerkawinan,
      kewarganegaraan,
      alamat,
      rt,
      status: "Menunggu Persetujuan",
      tanggalPengajuan: serverTimestamp(),
      fileUrl,
      filePublicId: filePublicId || null,
    };
    await addDoc(collection(db, "pengajuanSurat"), dataPengajuan);

    // Jika mode Diri Sendiri, simpan kolom profil yang tadinya masih kosong agar lain kali otomatis terisi
    if (!isFamily) {
      const missingProfileData = {};
      const mapCheck = {
        namaLengkap,
        nik,
        jenisKelamin,
        tempatLahir,
        tanggalLahir,
        agama,
        pekerjaan,
        statusPerkawinan,
        kewarganegaraan,
        alamat,
        rt,
      };
      Object.entries(mapCheck).forEach(([k, v]) => {
        if (!currentProfile[k] && v) {
          missingProfileData[k] = v;
        }
      });
      if (Object.keys(missingProfileData).length > 0) {
        await setDoc(doc(db, "users", currentUser.uid), missingProfileData, {
          merge: true,
        }).catch((err) => console.warn("Gagal sinkron profil:", err));
      }
    }

    statusMessage.textContent =
      "Pengajuan berhasil! Anda akan diarahkan kembali...";
    statusMessage.style.color = "green";
    suratForm.reset();

    setTimeout(() => {
      window.location.href = "../layanan.html";
    }, 2000);
  } catch (error) {
    console.error("Error saat proses pengajuan: ", error);
    statusMessage.textContent = `Gagal: ${error.message}`;
    statusMessage.style.color = "red";
    submitButton.disabled = false;
    submitButton.textContent = "Ajukan Surat";
  }
});
