import { initializeApp } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
} from "https://www.gstatic.com/firebasejs/9.22.0/firebase-auth.js";
import {
  getFirestore,
  collection,
  getDocs,
  doc,
  getDoc,
  updateDoc,
  writeBatch,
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

let currentAdminUid = null;
let allUsers = [];
let selectedUids = new Set();

const tableBody = document.getElementById("users-table-body");
const searchInput = document.getElementById("search-user-input");
const roleFilter = document.getElementById("filter-role-select");
const selectAllCheckbox = document.getElementById("select-all-users");
const bulkActionBar = document.getElementById("bulk-action-bar");
const selectedCountEl = document.getElementById("selected-count");
const bulkMakeAdminBtn = document.getElementById("bulk-make-admin-btn");
const bulkMakeWargaBtn = document.getElementById("bulk-make-warga-btn");
const bulkClearBtn = document.getElementById("bulk-clear-btn");
const toastEl = document.getElementById("users-status-toast");

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Sensor NIK demi privasi (contoh: 3273261010020001 -> 327*************)
function maskNik(nik) {
  const digits = String(nik ?? "").replace(/\D/g, "");
  if (!digits) return "-";
  if (digits.length <= 3) return "*".repeat(digits.length);
  return digits.slice(0, 3) + "*".repeat(digits.length - 3);
}

function showToast(message, type = "success") {
  if (!toastEl) return;
  toastEl.style.display = "inline-flex";
  toastEl.className = `admin-status-toast toast-${type}`;
  const icon = type === "success" ? "fa-circle-check" : "fa-circle-exclamation";
  toastEl.innerHTML = `<i class="fas ${icon}"></i> <span>${escapeHtml(message)}</span>`;

  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    toastEl.style.display = "none";
  }, 5000);
}

// Satpam digital: hanya admin yang boleh akses
onAuthStateChanged(auth, async (user) => {
  if (!user) {
    window.location.href = "../admin/login.html";
    return;
  }

  try {
    const userDocSnap = await getDoc(doc(db, "users", user.uid));
    if (userDocSnap.exists() && userDocSnap.data().role === "admin") {
      currentAdminUid = user.uid;
      loadUsers();
    } else {
      window.location.href = "../index.html";
    }
  } catch (error) {
    console.error("Gagal memverifikasi role admin:", error);
    window.location.href = "../index.html";
  }
});

async function loadUsers() {
  if (!tableBody) return;
  tableBody.innerHTML =
    '<tr><td colspan="5" style="text-align:center; color:#94a3b8; padding:2rem;"><i class="fas fa-spinner fa-spin"></i> Memuat daftar akun...</td></tr>';

  try {
    const snap = await getDocs(collection(db, "users"));
    allUsers = [];

    snap.forEach((docSnap) => {
      const data = docSnap.data();
      allUsers.push({
        uid: docSnap.id,
        email: data.email || "(Tanpa Email)",
        namaLengkap: data.namaLengkap || "",
        nik: data.nik || "",
        noHp: data.noHp || "",
        fotoUrl: data.fotoUrl || "",
        role: data.role === "admin" ? "admin" : "warga",
      });
    });

    // Urutkan: akun sendiri paling atas, lalu admin, lalu warga (urut email)
    allUsers.sort((a, b) => {
      if (a.uid === currentAdminUid) return -1;
      if (b.uid === currentAdminUid) return 1;
      if (a.role !== b.role) return a.role === "admin" ? -1 : 1;
      return a.email.localeCompare(b.email, "id");
    });

    // Bersihkan pilihan yang sudah tidak ada
    const validIds = new Set(allUsers.map((u) => u.uid));
    selectedUids = new Set([...selectedUids].filter((id) => validIds.has(id) && id !== currentAdminUid));

    updateSummaryCounts();
    renderUsersTable();
  } catch (error) {
    console.error("Error memuat data user:", error);
    tableBody.innerHTML =
      '<tr><td colspan="5" style="text-align:center; color:#ef4444; padding:2rem;"><i class="fas fa-exclamation-triangle"></i> Gagal memuat data akun pengguna.</td></tr>';
  }
}

function updateSummaryCounts() {
  const total = allUsers.length;
  const adminCount = allUsers.filter((u) => u.role === "admin").length;
  const wargaCount = total - adminCount;

  const elTotal = document.getElementById("count-users-total");
  const elAdmin = document.getElementById("count-users-admin");
  const elWarga = document.getElementById("count-users-warga");

  if (elTotal) elTotal.textContent = total;
  if (elAdmin) elAdmin.textContent = adminCount;
  if (elWarga) elWarga.textContent = wargaCount;
}

function getFilteredUsers() {
  const keyword = (searchInput?.value || "").trim().toLowerCase();
  const roleVal = roleFilter?.value || "semua";

  return allUsers.filter((u) => {
    const matchesRole = roleVal === "semua" || u.role === roleVal;
    if (!matchesRole) return false;
    if (!keyword) return true;
    return (
      u.email.toLowerCase().includes(keyword) ||
      u.namaLengkap.toLowerCase().includes(keyword)
    );
  });
}

function updateBulkBar() {
  if (!bulkActionBar || !selectedCountEl) return;
  const count = selectedUids.size;
  selectedCountEl.textContent = count;
  bulkActionBar.style.display = count > 0 ? "flex" : "none";

  // Sinkronkan status checkbox "Pilih Semua" terhadap user yang sedang terlihat
  if (selectAllCheckbox) {
    const selectableVisible = getFilteredUsers().filter((u) => u.uid !== currentAdminUid);
    if (selectableVisible.length === 0) {
      selectAllCheckbox.checked = false;
      selectAllCheckbox.indeterminate = false;
    } else {
      const selectedVisibleCount = selectableVisible.filter((u) => selectedUids.has(u.uid)).length;
      selectAllCheckbox.checked = selectedVisibleCount === selectableVisible.length;
      selectAllCheckbox.indeterminate =
        selectedVisibleCount > 0 && selectedVisibleCount < selectableVisible.length;
    }
  }
}

function renderUsersTable() {
  if (!tableBody) return;
  const filtered = getFilteredUsers();

  if (filtered.length === 0) {
    tableBody.innerHTML =
      '<tr><td colspan="5" style="text-align:center; color:#94a3b8; padding:2rem;"><i class="fas fa-user-slash"></i> Tidak ada akun pengguna yang cocok.</td></tr>';
    updateBulkBar();
    return;
  }

  tableBody.innerHTML = filtered
    .map((u) => {
      const isSelf = u.uid === currentAdminUid;
      const isChecked = selectedUids.has(u.uid);
      const isAdmin = u.role === "admin";

      const displayName = u.namaLengkap ? escapeHtml(u.namaLengkap) : '<span style="color:#94a3b8; font-style:italic;">Nama belum dilengkapi</span>';
      const roleBadge = isAdmin
        ? '<span class="status-badge role-badge-admin"><i class="fas fa-shield-halved"></i> Admin</span>'
        : '<span class="status-badge role-badge-warga"><i class="fas fa-user"></i> Warga</span>';

      const selfBadge = isSelf ? '<span class="self-account-tag">Akun Anda</span>' : "";

      const actionButton = isSelf
        ? '<span class="badge-no-file"><i class="fas fa-lock"></i> Sedang Login</span>'
        : isAdmin
          ? `<button type="button" class="action-btn btn-make-warga btn-toggle-role" data-uid="${escapeHtml(u.uid)}" data-next-role="warga"><i class="fas fa-user-minus"></i> Jadikan Warga</button>`
          : `<button type="button" class="action-btn btn-make-admin btn-toggle-role" data-uid="${escapeHtml(u.uid)}" data-next-role="admin"><i class="fas fa-user-shield"></i> Jadikan Admin</button>`;

      const avatarHTML = u.fotoUrl
        ? `<img src="${escapeHtml(u.fotoUrl)}" alt="" class="table-photo" />`
        : `<div class="user-avatar-placeholder"><i class="fas fa-user"></i></div>`;

      return `
        <tr class="${isChecked ? "row-selected" : ""}">
          <td class="col-checkbox">
            <input
              type="checkbox"
              class="user-select-checkbox"
              data-uid="${escapeHtml(u.uid)}"
              ${isChecked ? "checked" : ""}
              ${isSelf ? 'disabled title="Anda tidak dapat mengubah role akun sendiri"' : ""}
              aria-label="Pilih ${escapeHtml(u.email)}"
            />
          </td>
          <td>
            <div class="user-identity-cell">
              ${avatarHTML}
              <div>
                <div class="user-email-line"><strong>${escapeHtml(u.email)}</strong> ${selfBadge}</div>
                <div class="user-name-sub">${displayName}</div>
              </div>
            </div>
          </td>
          <td>
            <div title="NIK disensor untuk menjaga privasi pengguna">${u.nik ? escapeHtml(maskNik(u.nik)) : "-"}</div>
            <div class="user-name-sub">${u.noHp ? escapeHtml(u.noHp) : "-"}</div>
          </td>
          <td>${roleBadge}</td>
          <td>${actionButton}</td>
        </tr>
      `;
    })
    .join("");

  updateBulkBar();
}

async function applyRoleUpdate(targetUids, newRole) {
  const safeUids = targetUids.filter((uid) => uid && uid !== currentAdminUid);
  if (safeUids.length === 0) {
    showToast("Pilih minimal satu akun selain akun Anda sendiri.", "error");
    return;
  }

  const labelRole = newRole === "admin" ? "Admin" : "Warga";
  const konfirmasi = confirm(
    `Yakin ingin mengubah role ${safeUids.length} akun terpilih menjadi "${labelRole}"?`
  );
  if (!konfirmasi) return;

  try {
    setButtonsDisabled(true);

    if (safeUids.length === 1) {
      await updateDoc(doc(db, "users", safeUids[0]), { role: newRole });
    } else {
      // Gunakan writeBatch agar semua akun terpilih terupdate atomik sekaligus
      for (let i = 0; i < safeUids.length; i += 450) {
        const chunk = safeUids.slice(i, i + 450);
        const batch = writeBatch(db);
        chunk.forEach((uid) => {
          batch.update(doc(db, "users", uid), { role: newRole });
        });
        await batch.commit();
      }
    }

    // Update state lokal langsung agar responsif
    const updatedSet = new Set(safeUids);
    allUsers = allUsers.map((u) =>
      updatedSet.has(u.uid) ? { ...u, role: newRole } : u
    );
    selectedUids.clear();

    updateSummaryCounts();
    renderUsersTable();
    showToast(`${safeUids.length} akun berhasil diubah menjadi ${labelRole}.`, "success");
  } catch (error) {
    console.error("Error mengubah role user:", error);
    if (error.code === "permission-denied") {
      showToast(
        "Akses ditolak Firestore Rules. Pastikan rule koleksi 'users' mengizinkan admin melakukan update.",
        "error"
      );
    } else {
      showToast(`Gagal mengubah role: ${error.message}`, "error");
    }
  } finally {
    setButtonsDisabled(false);
  }
}

function setButtonsDisabled(disabled) {
  if (bulkMakeAdminBtn) bulkMakeAdminBtn.disabled = disabled;
  if (bulkMakeWargaBtn) bulkMakeWargaBtn.disabled = disabled;
  if (bulkClearBtn) bulkClearBtn.disabled = disabled;
  tableBody?.querySelectorAll(".btn-toggle-role").forEach((btn) => {
    btn.disabled = disabled;
  });
}

// Event listeners
searchInput?.addEventListener("input", renderUsersTable);
roleFilter?.addEventListener("change", renderUsersTable);

selectAllCheckbox?.addEventListener("change", (e) => {
  const checked = e.target.checked;
  const selectableVisible = getFilteredUsers().filter((u) => u.uid !== currentAdminUid);
  selectableVisible.forEach((u) => {
    if (checked) {
      selectedUids.add(u.uid);
    } else {
      selectedUids.delete(u.uid);
    }
  });
  renderUsersTable();
});

tableBody?.addEventListener("change", (e) => {
  const checkbox = e.target.closest(".user-select-checkbox");
  if (!checkbox) return;
  const uid = checkbox.dataset.uid;
  if (!uid || uid === currentAdminUid) return;

  if (checkbox.checked) {
    selectedUids.add(uid);
  } else {
    selectedUids.delete(uid);
  }

  const row = checkbox.closest("tr");
  if (row) row.classList.toggle("row-selected", checkbox.checked);
  updateBulkBar();
});

tableBody?.addEventListener("click", (e) => {
  const btn = e.target.closest(".btn-toggle-role");
  if (!btn) return;
  const uid = btn.dataset.uid;
  const nextRole = btn.dataset.nextRole;
  if (!uid || !nextRole) return;
  applyRoleUpdate([uid], nextRole);
});

bulkMakeAdminBtn?.addEventListener("click", () => {
  applyRoleUpdate([...selectedUids], "admin");
});

bulkMakeWargaBtn?.addEventListener("click", () => {
  applyRoleUpdate([...selectedUids], "warga");
});

bulkClearBtn?.addEventListener("click", () => {
  selectedUids.clear();
  renderUsersTable();
});
