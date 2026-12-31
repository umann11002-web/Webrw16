import { initializeApp } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
} from "https://www.gstatic.com/firebasejs/9.22.0/firebase-auth.js";
import {
  getFirestore,
  collection,
  query,
  where,
  getDocs,
  orderBy,
  doc as firestoreDoc,
  deleteDoc,
  getDoc,
} from "https://www.gstatic.com/firebasejs/9.22.0/firebase-firestore.js";

// Konfigurasi Firebase-mu
const firebaseConfig = {
  apiKey: "AIzaSyBD4ypi0bq71tJfDdyqgdLL3A_RSye9Q7I",
  authDomain: "rw16cibabat-dbf87.firebaseapp.com",
  projectId: "rw16cibabat-dbf87",
  storageBucket: "rw16cibabat-dbf87.appspot.com",
  messagingSenderId: "744879659808",
  appId: "1:744879659808:web:9d91c4bd2068260e189545",
};

// Inisialisasi Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const tableBody = document.getElementById("riwayat-table-body");
const loadingEl = document.getElementById("riwayat-loading");
const authNoticeSection = document.getElementById("auth-notice-section");
const contentSection = document.getElementById("riwayat-content-section");

let currentUserId = null;

// Satpam digital + pemuat data
onAuthStateChanged(auth, async (user) => {
  if (user) {
    if (!user.emailVerified) {
      try {
        const userSnap = await getDoc(firestoreDoc(db, "users", user.uid));
        const userData = userSnap.exists() ? userSnap.data() : null;
        if (userData?.emailVerificationRequired && userData?.role !== "admin") {
          window.location.href = "admin/verify-email.html?redirect=../riwayat.html";
          return;
        }
      } catch (err) {
        console.warn("Gagal memeriksa status verifikasi:", err);
      }
    }
    if (loadingEl) loadingEl.style.display = "none";
    currentUserId = user.uid;
    // Jika user login, sembunyikan notice dan tampilkan riwayat
    if (authNoticeSection) authNoticeSection.style.display = "none";
    if (contentSection) contentSection.style.display = "block";
    tampilkanRiwayat(user.uid);

    // Event delegation untuk tombol delete
    if (tableBody) {
      tableBody.addEventListener("click", (e) => {
        const btn = e.target.closest(".btn-delete-riwayat");
        if (!btn) return;
        handleDeleteRiwayat(btn.dataset.id);
      });
    }
  } else {
    if (loadingEl) loadingEl.style.display = "none";
    // Jika belum login, tampilkan card notifikasi ramah tanpa redirect paksa
    if (contentSection) contentSection.style.display = "none";
    if (authNoticeSection) authNoticeSection.style.display = "block";
  }
});

async function tampilkanRiwayat(userId) {
  try {
    const q = query(
      collection(db, "pengajuanSurat"),
      where("userId", "==", userId),
      orderBy("tanggalPengajuan", "desc")
    );
    const querySnapshot = await getDocs(q);

    tableBody.innerHTML = ""; // Kosongkan tabel

    if (querySnapshot.empty) {
      tableBody.innerHTML =
        '<tr><td colspan="5" style="text-align: center; padding: 2.5rem; color: #64748b;"><i class="fas fa-inbox" style="font-size: 2rem; margin-bottom: 0.5rem; display: block; color: #cbd5e1;"></i>Anda belum pernah mengajukan surat.</td></tr>';
      return;
    }

    querySnapshot.forEach((doc) => {
      const data = doc.data();
      const tanggal = data.tanggalPengajuan
        ? data.tanggalPengajuan.toDate().toLocaleDateString("id-ID", {
            day: "numeric",
            month: "short",
            year: "numeric",
          })
        : "-";

      // Format status badge
      let statusBadge = `<span class="badge-status status-menunggu">${data.status || "Menunggu"}</span>`;
      if (data.status === "Selesai") {
        statusBadge = `<span class="badge-status status-selesai">Disetujui / Selesai</span>`;
      } else if (data.status === "Ditolak") {
        statusBadge = `<span class="badge-status status-ditolak">Ditolak</span>`;
      }

      // Siapkan tombol download (nonaktif jika belum selesai)
      const isSelesai = data.status === "Selesai";
      const hasFileLink =
        data.fileSuratJadiUrl && data.fileSuratJadiUrl !== "#";
      const downloadButton =
        isSelesai && hasFileLink
          ? `<a href="${data.fileSuratJadiUrl}" class="download-btn" target="_blank"><i class="fas fa-download"></i> Unduh</a>`
          : `<button class="download-btn disabled" disabled title="Surat belum selesai atau belum diunggah pengurus">Unduh</button>`;

      const row = `
        <tr>
          <td>${tanggal}</td>
          <td><strong>${data.jenisSurat || "-"}</strong></td>
          <td>${data.keperluan || "-"}</td>
          <td>${statusBadge}</td>
          <td style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
            ${downloadButton}
            <button class="btn-delete-riwayat" data-id="${doc.id}" title="Hapus Pengajuan" style="padding:0.4rem 0.8rem; background:#ef4444; color:white; border:none; border-radius:6px; cursor:pointer; font-size:0.85rem; font-weight:500;">
              <i class="fas fa-trash"></i> Hapus
            </button>
          </td>
        </tr>
      `;
      tableBody.innerHTML += row;
    });
  } catch (error) {
    console.error("Error mengambil riwayat: ", error);
    tableBody.innerHTML =
      '<tr><td colspan="5" style="text-align: center; padding: 2rem; color: #ef4444;"><i class="fas fa-exclamation-triangle" style="margin-right: 6px;"></i> Gagal memuat riwayat.</td></tr>';
  }
}

// --- Helper: ekstrak public_id dari URL Cloudinary (fallback untuk data lama) ---
function extractCloudinaryPublicId(url) {
  if (!url) return null;
  try {
    const parts = url.split("/upload/");
    if (parts.length < 2) return null;
    const afterUpload = parts[1].replace(/^v\d+\//, "");
    return afterUpload.replace(/\.[^/.]+$/, "");
  } catch {
    return null;
  }
}

// --- Hapus pengajuan milik user sendiri ---
async function handleDeleteRiwayat(docId) {
  const konfirmasi = confirm("Yakin ingin menghapus pengajuan ini?\nData akan dihapus permanen dan tidak bisa dikembalikan.");
  if (!konfirmasi) return;

  try {
    // Ambil data untuk dapat public_id
    const snap = await getDoc(firestoreDoc(db, "pengajuanSurat", docId));
    if (!snap.exists()) throw new Error("Dokumen tidak ditemukan.");
    const data = snap.data();

    // Pastikan hanya milik user sendiri (security check)
    if (data.userId !== currentUserId) {
      alert("❌ Kamu tidak punya izin untuk menghapus pengajuan ini.");
      return;
    }

    // Kumpulkan public_id — prioritas dari field tersimpan, fallback dari URL
    const publicIds = new Set();
    if (data.filePublicId) publicIds.add(data.filePublicId);
    else if (data.fileUrl) {
      const pid = extractCloudinaryPublicId(data.fileUrl);
      if (pid) publicIds.add(pid);
    }
    if (data.fileSuratJadiPublicId) publicIds.add(data.fileSuratJadiPublicId);
    else if (data.fileSuratJadiUrl) {
      const pid = extractCloudinaryPublicId(data.fileSuratJadiUrl);
      if (pid) publicIds.add(pid);
    }

    // Hapus file dari Cloudinary (jika ada)
    if (publicIds.size > 0) {
      await fetch("/.netlify/functions/delete-file", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ publicIds: [...publicIds] }),
      });
    }

    // Hapus dari Firestore
    await deleteDoc(firestoreDoc(db, "pengajuanSurat", docId));

    alert("✅ Pengajuan berhasil dihapus.");
    tampilkanRiwayat(currentUserId);
  } catch (error) {
    console.error("Error hapus riwayat:", error);
    alert(`❌ Gagal menghapus: ${error.message}`);
  }
}
