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

let currentUser = null;
let layananId = null;
const uploadPreset = "yd99selh";
const cloudName = "do1ba7gkn";

// Fungsi untuk upload file ke Cloudinary (sama seperti sebelumnya)
const uploadFileToCloudinary = async (file) => {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("upload_preset", "yd99selh");
  const cloudName = "do1ba7gkn";
  const uploadUrl = `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`;
  const response = await fetch(uploadUrl, { method: "POST", body: formData });
  const data = await response.json();
  if (data.error) throw new Error(data.error.message);
  return data.secure_url;
};

// Fungsi untuk mendapatkan ID layanan dari URL
function getLayananIdFromUrl() {
  const params = new URLSearchParams(window.location.search);
  return params.get("id");
}

// Fungsi untuk memuat detail layanan dari Firestore dan membangun form
async function loadFormDetails() {
  layananId = getLayananIdFromUrl();
  if (!layananId) {
    loadingIndicator.innerHTML =
      "<h2>Error: ID Layanan tidak ditemukan di URL.</h2>";
    return;
  }

  try {
    const docRef = doc(db, "layanan", layananId);
    const docSnap = await getDoc(docRef);

    if (docSnap.exists()) {
      const layanan = docSnap.data();

      formTitle.textContent = `Form Pengajuan: ${layanan.namaLayanan}`;

      let persyaratanHTML =
        "<p><strong>Pastikan Anda menyiapkan persyaratan berikut:</strong></p><ul>";
      layanan.persyaratan.forEach((item) => {
        persyaratanHTML += `<li>${item}</li>`;
      });
      persyaratanHTML += "</ul>";
      persyaratanInfo.innerHTML = persyaratanHTML;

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
  const loadingIndicator = document.getElementById("loading-indicator");
  const authNoticeSection = document.getElementById("auth-notice-section");
  const mainContent = document.getElementById("main-content");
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

// ### LOGIKA PENGIRIMAN FORM (VERSI FINAL) ###
suratForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentUser || !layananId) return;

  const file = document.getElementById("file-persyaratan").files[0];
  const keperluan = document.getElementById("keperluan").value;
  const namaLengkap = document.getElementById("nama-lengkap").value.trim();
  const nik = document.getElementById("nik").value.trim();
  const jenisKelamin = document.getElementById("jenis-kelamin").value;
  const tempatLahir = document.getElementById("tempat-lahir").value.trim();
  const tanggalLahir = document.getElementById("tanggal-lahir").value;
  const agama = document.getElementById("agama").value;
  const pekerjaan = document.getElementById("pekerjaan").value.trim();
  const statusPerkawinan = document.getElementById("status-perkawinan").value;
  const kewarganegaraan = document.getElementById("kewarganegaraan").value;
  const alamat = document.getElementById("alamat").value.trim();
  const rt = document.getElementById("rt").value;

  submitButton.disabled = true;
  submitButton.textContent = "Menyimpan data...";

  try {
    let fileUrl = null;
    let filePublicId = null;

    // Upload file ke Cloudinary HANYA jika ada file yang dipilih
    if (file) {
      submitButton.textContent = "Menyiapkan upload...";
      // 1. MINTA "PAKET UPLOAD" DARI NETLIFY FUNCTION
      const sigResponse = await fetch("/.netlify/functions/create-signature", {
        method: "POST",
      });
      const uploadData = await sigResponse.json();
      if (uploadData.error) throw new Error(uploadData.error);

      // 2. UPLOAD KE CLOUDINARY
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
      filePublicId = finalData.public_id; // simpan untuk keperluan delete
    }    // 4. SIMPAN KE FIRESTORE
    submitButton.textContent = "Menyimpan data...";
    const dataPengajuan = {
      userId: currentUser.uid,
      userEmail: currentUser.email,
      layananId: layananId,
      jenisSurat: document
        .getElementById("form-title")
        .textContent.replace("Form Pengajuan: ", ""),
      keperluan: keperluan,
      namaLengkap: namaLengkap,
      nik: nik,
      jenisKelamin: jenisKelamin,
      tempatLahir: tempatLahir,
      tanggalLahir: tanggalLahir,
      agama: agama,
      pekerjaan: pekerjaan,
      statusPerkawinan: statusPerkawinan,
      kewarganegaraan: kewarganegaraan,
      alamat: alamat,
      rt: rt,
      status: "Menunggu Persetujuan",
      tanggalPengajuan: serverTimestamp(),
      fileUrl: fileUrl,
      filePublicId: filePublicId || null,
    };
    await addDoc(collection(db, "pengajuanSurat"), dataPengajuan);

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
