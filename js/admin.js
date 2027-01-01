// Import fungsi yang kita butuhkan dari Firebase SDK
import { initializeApp } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
} from "https://www.gstatic.com/firebasejs/9.22.0/firebase-auth.js";
import {
  getFirestore,
  collection,
  getDocs,
  query,
  orderBy,
  doc,
  updateDoc,
  getDoc,
  deleteDoc,
  where,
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

// Menunggu sampai seluruh halaman HTML selesai dimuat
document.addEventListener("DOMContentLoaded", () => {
  const tableBody = document.getElementById("pengajuan-table-body");
  const filterJenisSurat = document.getElementById("filter-jenis-surat");

  // Satpam digital
  onAuthStateChanged(auth, async (user) => {
    if (user) {
      const userDocRef = doc(db, "users", user.uid);
      const userDocSnap = await getDoc(userDocRef);
      if (userDocSnap.exists() && userDocSnap.data().role === "admin") {
        if (tableBody) {
          populateFilterDropdown();
          tampilkanPengajuan();
          loadSummaryCounts();
        }
      } else {
        window.location.href = "../index.html";
      }
    } else {
      window.location.href = "../admin/login.html";
    }
  });

  if (filterJenisSurat) {
    filterJenisSurat.addEventListener("change", () => {
      tampilkanPengajuan(filterJenisSurat.value);
    });
  }

  const closeModalBtn = document.getElementById("close-modal-btn");
  if (closeModalBtn) closeModalBtn.addEventListener("click", closeModal);

  const generateBtn = document.getElementById("generate-surat-btn");
  if (generateBtn) generateBtn.addEventListener("click", handleGenerateSurat);

  // === EVENT DELEGATION: 1 listener di tableBody, gak pernah dobel ===
  if (tableBody) {
    tableBody.addEventListener("click", (e) => {
      const btn = e.target.closest("button");
      if (!btn) return;
      const id = btn.dataset.id;
      if (!id) return;
      if (btn.classList.contains("btn-tandai-selesai")) {
        openModal(id);
      } else if (btn.classList.contains("btn-approve")) {
        updateStatus(id, "Disetujui");
      } else if (btn.classList.contains("btn-reject")) {
        updateStatus(id, "Ditolak");
      } else if (btn.classList.contains("btn-delete")) {
        handleDeletePengajuan(id);
      }
    });
  }
});

async function populateFilterDropdown() {
  const filterSelect = document.getElementById("filter-jenis-surat");
  if (!filterSelect) return;
  try {
    const querySnapshot = await getDocs(collection(db, "layanan"));

    querySnapshot.forEach((doc) => {
      const layanan = doc.data();
      const jenisSuratValue = layanan.namaLayanan;

      const option = document.createElement("option");
      option.value = jenisSuratValue;
      option.textContent = layanan.namaLayanan;
      filterSelect.appendChild(option);
    });
  } catch (error) {
    console.error("Error mengisi filter:", error);
  }
}

// FUNGSI TAMPILKAN PENGAJUAN (DIPERBARUI DENGAN FILTER)
async function tampilkanPengajuan(filterValue = "semua") {
  const tableBody = document.getElementById("pengajuan-table-body");
  tableBody.innerHTML =
    '<tr><td colspan="7" style="text-align:center; color: #94a3b8; padding: 2rem;"><i class="fas fa-spinner fa-spin"></i> Memuat data...</td></tr>';

  try {
    let q;
    const baseQuery = collection(db, "pengajuanSurat");

    if (filterValue === "semua") {
      q = query(baseQuery, orderBy("tanggalPengajuan", "desc"));
    } else {
      // [FIX] Logika prefix "Surat: " dihapus. Sekarang mencari nilai yang sama persis.
      q = query(
        baseQuery,
        where("jenisSurat", "==", filterValue),
        orderBy("tanggalPengajuan", "desc")
      );
    }

    const querySnapshot = await getDocs(q);
    tableBody.innerHTML = "";

    if (querySnapshot.empty) {
      tableBody.innerHTML =
        '<tr><td colspan="7" style="text-align:center; color: #94a3b8; padding: 2rem;"><i class="fas fa-folder-open"></i> Tidak ada pengajuan surat yang cocok.</td></tr>';
      return;
    }

    querySnapshot.forEach((doc) => {
      const data = doc.data();
      const docId = doc.id;
      const tanggal = data.tanggalPengajuan
        .toDate()
        .toLocaleDateString("id-ID");
      let aksiAwalHTML = "";
      if (data.status === "Menunggu Persetujuan") {
        aksiAwalHTML = `<button class="action-btn btn-approve" data-id="${docId}">Setujui</button> <button class="action-btn btn-reject" data-id="${docId}">Tolak</button>`;
      }
      let aksiLanjutanHTML = "";
      if (data.fileUrl) {
        aksiLanjutanHTML += `<a href="${data.fileUrl}" target="_blank" class="btn-lihat-syarat"><i class="fas fa-file-alt"></i> Lihat Syarat</a>`;
      } else {
        aksiLanjutanHTML += `<span class="badge-no-file"><i class="fas fa-minus-circle"></i> Tanpa File</span>`;
      }
      if (data.status === "Disetujui") {
        aksiLanjutanHTML += `<button class="action-btn btn-approve btn-tandai-selesai" data-id="${docId}" style="margin-top:5px;">Tandai Selesai</button>`;
      }
      
      // Status badge
      const statusClass = getStatusClass(data.status);
      const statusBadge = `<span class="status-badge ${statusClass}">${data.status}</span>`;
      
      // Penanda jika diajukan atas nama keluarga / warga lain
      const pemohonCellHTML =
        data.atasNamaSendiri === false
          ? `${data.userEmail}<br><span style="display:inline-block;margin-top:3px;padding:2px 7px;border-radius:999px;font-size:0.72rem;font-weight:600;background:#fef3c7;color:#92400e;">a.n. ${data.hubunganPemohon || "Keluarga/Lainnya"} (${data.namaLengkap || "-"})</span>`
          : `${data.userEmail}`;

      const row = `<tr><td>${tanggal}</td><td>${pemohonCellHTML}</td><td>${data.jenisSurat}</td><td>${data.keperluan}</td><td>${statusBadge}</td><td>${aksiAwalHTML}</td><td>${aksiLanjutanHTML}<button class="action-btn btn-delete" data-id="${docId}" title="Hapus Pengajuan" style="margin-top:5px; background:#ef4444;"><i class="fas fa-trash"></i> Hapus</button></td></tr>`;
      tableBody.innerHTML += row;
    });
    // Event listener ditangani oleh event delegation di DOMContentLoaded — tidak perlu addEventListenersToButtons()
  } catch (error) {
    console.error("Error mengambil data pengajuan: ", error);
    tableBody.innerHTML = '<tr><td colspan="7" style="text-align:center; color: #ef4444;"><i class="fas fa-exclamation-triangle"></i> Gagal memuat data.</td></tr>';
  }
}

// --- Fungsi Helper Status Badge ---
function getStatusClass(status) {
  switch(status) {
    case 'Menunggu Persetujuan': return 'status-menunggu';
    case 'Disetujui': return 'status-disetujui';
    case 'Ditolak': return 'status-ditolak';
    case 'Selesai': return 'status-selesai';
    default: return '';
  }
}

// --- Fungsi Load Summary Counts ---
async function loadSummaryCounts() {
  try {
    const baseQuery = collection(db, "pengajuanSurat");
    const allDocs = await getDocs(baseQuery);

    let total = 0, menunggu = 0, disetujui = 0, selesai = 0;

    allDocs.forEach((doc) => {
      const data = doc.data();
      total++;
      if (data.status === 'Menunggu Persetujuan') menunggu++;
      else if (data.status === 'Disetujui') disetujui++;
      else if (data.status === 'Selesai') selesai++;
    });

    const countTotal = document.getElementById('count-total');
    const countMenunggu = document.getElementById('count-menunggu');
    const countDisetujui = document.getElementById('count-disetujui');
    const countSelesai = document.getElementById('count-selesai');

    if (countTotal) countTotal.textContent = total;
    if (countMenunggu) countMenunggu.textContent = menunggu;
    if (countDisetujui) countDisetujui.textContent = disetujui;
    if (countSelesai) countSelesai.textContent = selesai;
  } catch (error) {
    console.error('Error loading summary counts:', error);
  }
}


async function updateStatus(docId, newStatus) {
  try {
    const docRef = doc(db, "pengajuanSurat", docId);
    await updateDoc(docRef, { status: newStatus });
    alert(`Status berhasil diubah menjadi "${newStatus}"`);
    const currentFilter = document.getElementById("filter-jenis-surat").value;
    tampilkanPengajuan(currentFilter);
  } catch (error) {
    alert("Gagal mengubah status.");
  }
}

// --- Fungsi Modal (Generate Surat Otomatis) ---
function openModal(docId) {
  document.getElementById("pengajuan-id-hidden").value = docId;
  document.getElementById("upload-status-modal").textContent = "";
  document.getElementById("upload-surat-modal").style.display = "flex";

  // Tampilkan preview data warga
  const previewEl = document.getElementById("preview-data-warga");
  previewEl.innerHTML = '<p style="margin:0;color:#64748b;font-style:italic"><i class="fas fa-spinner fa-spin"></i> Memuat data warga...</p>';

  getDoc(doc(db, "pengajuanSurat", docId)).then((snap) => {
    if (snap.exists()) {
      const d = snap.data();
      const rawNik = String(d.nik || "").replace(/\D/g, "");
      const maskedNik = rawNik.length > 3 ? rawNik.slice(0, 3) + "*".repeat(rawNik.length - 3) : (rawNik ? "****" : "-");
      const familyNote =
        d.atasNamaSendiri === false
          ? `<div style="background:#fffbeb;border:1px solid #fde68a;color:#92400e;padding:6px 10px;border-radius:6px;margin-bottom:8px;font-size:0.8rem;"><b>Diajukan untuk:</b> ${d.hubunganPemohon || "Keluarga/Warga Lain"} (pastikan KTP sesuai!)</div>`
          : "";
      previewEl.innerHTML = `
        ${familyNote}
        <strong style="color:#0f172a;font-size:0.95rem;">Data yang akan dicetak ke surat:</strong><br>
        <b>Nama Lengkap:</b> ${d.namaLengkap || '-'}<br>
        <b>NIK/KTP:</b> ${maskedNik} <small style="color:#64748b;">(disensor di layar, tercetak lengkap di PDF)</small><br>
        <b>Jenis Kelamin:</b> ${d.jenisKelamin || '-'}<br>
        <b>Tempat, Tgl Lahir:</b> ${d.tempatLahir || '-'}, ${d.tanggalLahir || '-'}<br>
        <b>Agama:</b> ${d.agama || '-'}<br>
        <b>Pekerjaan:</b> ${d.pekerjaan || '-'}<br>
        <b>Status Perkawinan:</b> ${d.statusPerkawinan || '-'}<br>
        <b>Kewarganegaraan:</b> ${d.kewarganegaraan || '-'}<br>
        <b>Alamat:</b> ${d.alamat || '-'}<br>
        <b>Keperluan:</b> ${d.keperluan || '-'}
      `;
    }
  });
}

function closeModal() {
  document.getElementById("upload-status-modal").textContent = "";
  document.getElementById("upload-surat-modal").style.display = "none";
}

// --- Fungsi Generate Surat PDF Otomatis dengan pdf-lib ---
async function handleGenerateSurat() {
  const docId = document.getElementById("pengajuan-id-hidden").value;
  const generateBtn = document.getElementById("generate-surat-btn");
  const statusEl = document.getElementById("upload-status-modal");

  generateBtn.disabled = true;
  generateBtn.textContent = "Memproses...";
  statusEl.textContent = "";
  statusEl.style.color = "#0284c7";

  try {
    // 1. Ambil data warga dari Firestore
    statusEl.textContent = "Mengambil data warga...";
    const snap = await getDoc(doc(db, "pengajuanSurat", docId));
    if (!snap.exists()) throw new Error("Data pengajuan tidak ditemukan.");
    const data = snap.data();

    // 2. Ambil template PDF
    statusEl.textContent = "Memuat template surat...";
    const templateUrl = "/templates/surat-pengantar.pdf";
    const templateResponse = await fetch(templateUrl);
    if (!templateResponse.ok) throw new Error("Template PDF tidak ditemukan di /templates/surat-pengantar.pdf");
    const templateBytes = await templateResponse.arrayBuffer();

    // 3. Load PDF dengan pdf-lib (tersedia dari CDN di window global)
    const { PDFDocument, rgb, StandardFonts } = PDFLib;
    const pdfDoc = await PDFDocument.load(templateBytes);
    const page = pdfDoc.getPages()[0];
    // TimesRomanBold biar lebih tebal dan terbaca, ukuran 11
    const font = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);
    const fontSize = 11;

    // Format tanggal lahir dari "YYYY-MM-DD" → "DD Bulan YYYY"
    const formatTanggalLahir = (tglStr) => {
      if (!tglStr) return "-";
      const [y, m, d] = tglStr.split("-");
      const tgl = new Date(Number(y), Number(m) - 1, Number(d));
      return tgl.toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" });
    };

    // Format nomor surat otomatis — TIDAK di-generate, diisi manual oleh admin saat print

    // 4. Tulis teks ke PDF menggunakan koordinat dari koordinat-finder
    const drawText = (text, x, y) => {
      page.drawText(String(text || "-"), {
        x, y,
        size: fontSize,
        font,
        color: rgb(0, 0, 0),
      });
    };

    // Koordinat — hanya field 1-10 biodata yang di-generate otomatis
    // Nomor surat, tanggal, tahun, dan nama pemohon diisi manual oleh admin
    drawText(data.namaLengkap || "-",                                       278, 564); // 1. Nama Lengkap
    drawText(data.nik || "-",                                               278, 547); // 2. NIK/KTP
    drawText(data.jenisKelamin || "-",                                      278, 530); // 3. Jenis Kelamin
    drawText(`${data.tempatLahir || "-"}, ${formatTanggalLahir(data.tanggalLahir)}`,     278, 513); // 4. Tempat & Tgl Lahir
    drawText(data.agama || "-",                                             278, 494); // 5. Agama
    drawText(data.pekerjaan || "-",                                         278, 475); // 6. Pekerjaan
    drawText(data.statusPerkawinan || "-",                                  278, 456); // 7. Status Perkawinan
    drawText(data.kewarganegaraan || "-",                                   278, 437); // 8. Kewarganegaraan
    drawText(data.alamat || "-",                                            278, 418); // 9. Alamat
    drawText(data.keperluan || "-",                                         290, 353); // 10. Keterangan Lain

    // 5. Simpan PDF jadi bytes
    statusEl.textContent = "Menyimpan PDF...";
    const pdfBytes = await pdfDoc.save();
    const pdfBlob = new Blob([pdfBytes], { type: "application/pdf" });

    // 6. Upload PDF jadi ke Cloudinary
    statusEl.textContent = "Mengunggah surat ke server...";
    const formData = new FormData();
    formData.append("file", pdfBlob, `surat-${docId}.pdf`);
    formData.append("upload_preset", "yd99selh");

    const cloudName = "do1ba7gkn";
    const uploadRes = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`, {
      method: "POST",
      body: formData,
    });
    const uploadData = await uploadRes.json();
    if (uploadData.error) throw new Error(uploadData.error.message);

    const fileSuratJadiUrl = uploadData.secure_url;

    // 7. Update Firestore: status Selesai + simpan URL surat jadi
    statusEl.textContent = "Menyimpan ke database...";
    await updateDoc(doc(db, "pengajuanSurat", docId), {
      status: "Selesai",
      fileSuratJadiUrl: fileSuratJadiUrl,
      fileSuratJadiPublicId: uploadData.public_id || null,
    });

    statusEl.style.color = "#16a34a";
    statusEl.textContent = "✅ Surat berhasil di-generate dan warga bisa mengunduhnya!";
    setTimeout(() => {
      closeModal();
      tampilkanPengajuan();
    }, 2000);

  } catch (error) {
    console.error("Error generate surat:", error);
    statusEl.style.color = "#ef4444";
    statusEl.textContent = `❌ Gagal: ${error.message}`;
  } finally {
    generateBtn.disabled = false;
    generateBtn.innerHTML = '<i class="fas fa-magic"></i> Generate &amp; Selesaikan Surat';
  }
}

// --- Helper: ekstrak public_id dari URL Cloudinary (fallback untuk data lama) ---
// URL format: https://res.cloudinary.com/{cloud}/auto/upload/v123/{public_id}.ext
function extractCloudinaryPublicId(url) {
  if (!url) return null;
  try {
    const parts = url.split("/upload/");
    if (parts.length < 2) return null;
    // Hapus bagian versi (v1234567/) jika ada, lalu hapus ekstensi file
    const afterUpload = parts[1].replace(/^v\d+\//, "");
    return afterUpload.replace(/\.[^/.]+$/, ""); // hapus ekstensi
  } catch {
    return null;
  }
}

// --- Fungsi Hapus Pengajuan (Hard Delete: Firestore + Cloudinary) ---
async function handleDeletePengajuan(docId) {
  const konfirmasi = confirm("Yakin ingin menghapus pengajuan ini?\nData di Firestore dan file di Cloudinary akan dihapus permanen.");
  if (!konfirmasi) return;

  try {
    // 1. Ambil data dulu untuk dapat public_id Cloudinary
    const snap = await getDoc(doc(db, "pengajuanSurat", docId));
    if (!snap.exists()) throw new Error("Dokumen tidak ditemukan.");
    const data = snap.data();

    // 2. Kumpulkan public_id — prioritas dari field tersimpan, fallback dari URL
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

    // 3. Hapus file dari Cloudinary via Netlify Function (jika ada)
    if (publicIds.size > 0) {
      const delRes = await fetch("/.netlify/functions/delete-file", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ publicIds: [...publicIds] }),
      });
      const delData = await delRes.json();
      if (!delRes.ok) throw new Error(delData.error || "Gagal hapus file Cloudinary");
    }

    // 4. Hapus dokumen dari Firestore
    await deleteDoc(doc(db, "pengajuanSurat", docId));

    alert("✅ Pengajuan berhasil dihapus.");
    const currentFilter = document.getElementById("filter-jenis-surat")?.value || "semua";
    tampilkanPengajuan(currentFilter);
    loadSummaryCounts();
  } catch (error) {
    console.error("Error hapus pengajuan:", error);
    alert(`❌ Gagal menghapus: ${error.message}`);
  }
}
