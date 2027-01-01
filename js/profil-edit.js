// Import fungsi yang relevan dari Firebase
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

const profileForm = document.getElementById("profile-form");
const saveBtn = document.getElementById("save-profile-btn");
const saveStatus = document.getElementById("save-status");
const nikInput = document.getElementById("profile-nik");
const noHpInput = document.getElementById("profile-nohp");

nikInput?.addEventListener("input", () => {
  nikInput.value = nikInput.value.replace(/\D/g, "").slice(0, 16);
});

noHpInput?.addEventListener("input", () => {
  noHpInput.value = noHpInput.value.replace(/[^\d+]/g, "").slice(0, 15);
});

let currentUser = null;

// Cek login, verifikasi email, dan muat data yang ada ke dalam form
onAuthStateChanged(auth, async (user) => {
  if (user) {
    if (!user.emailVerified) {
      try {
        const userSnap = await getDoc(doc(db, "users", user.uid));
        const userData = userSnap.exists() ? userSnap.data() : null;
        if (userData?.emailVerificationRequired && userData?.role !== "admin") {
          window.location.href = "verify-email.html?redirect=profil-edit.html";
          return;
        }
      } catch (err) {
        console.warn("Gagal memeriksa status verifikasi:", err);
      }
    }
    currentUser = user;
    loadUserProfile(user.uid);
  } else {
    window.location.href = "../admin/login.html";
  }
});

async function loadUserProfile(uid) {
  const userRef = doc(db, "users", uid);
  const docSnap = await getDoc(userRef);
  document.getElementById("profile-email").value = currentUser.email;

  if (docSnap.exists()) {
    const data = docSnap.data();
    document.getElementById("profile-nik").value = data.nik || "";
    document.getElementById("profile-nama").value = data.namaLengkap || "";
    document.getElementById("profile-jenis-kelamin").value = data.jenisKelamin || "";
    document.getElementById("profile-tempat-lahir").value = data.tempatLahir || "";
    document.getElementById("profile-tanggal-lahir").value = data.tanggalLahir || "";
    document.getElementById("profile-agama").value = data.agama || "";
    document.getElementById("profile-pekerjaan").value = data.pekerjaan || "";
    document.getElementById("profile-status-perkawinan").value = data.statusPerkawinan || "";
    document.getElementById("profile-kewarganegaraan").value = data.kewarganegaraan || "";
    document.getElementById("profile-alamat").value = data.alamat || "";
    document.getElementById("profile-rt").value = data.rt || "";
    document.getElementById("profile-nohp").value = data.noHp || "";
  }
}

profileForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const nik = document.getElementById("profile-nik").value.replace(/\D/g, "");

  if (!/^\d{16}$/.test(nik)) {
    saveStatus.textContent = "NIK harus terdiri dari tepat 16 digit angka.";
    saveStatus.style.color = "#dc2626";
    nikInput?.focus();
    return;
  }

  saveBtn.disabled = true;
  saveBtn.textContent = "Menyimpan...";
  saveStatus.textContent = "";

  try {
    const userRef = doc(db, "users", currentUser.uid);
    const dataToSave = {
      nik,
      namaLengkap: document.getElementById("profile-nama").value.trim(),
      jenisKelamin: document.getElementById("profile-jenis-kelamin").value,
      tempatLahir: document.getElementById("profile-tempat-lahir").value.trim(),
      tanggalLahir: document.getElementById("profile-tanggal-lahir").value,
      agama: document.getElementById("profile-agama").value,
      pekerjaan: document.getElementById("profile-pekerjaan").value.trim(),
      statusPerkawinan: document.getElementById("profile-status-perkawinan").value,
      kewarganegaraan: document.getElementById("profile-kewarganegaraan").value,
      alamat: document.getElementById("profile-alamat").value.trim(),
      rt: document.getElementById("profile-rt").value,
      noHp: document.getElementById("profile-nohp").value.trim(),
    };

    // Gunakan merge: true agar field role, email, fotoUrl tetap aman
    await setDoc(userRef, dataToSave, { merge: true });

    saveStatus.textContent = "Biodata berhasil diperbarui!";
    saveStatus.style.color = "green";

    setTimeout(() => {
      window.location.href = "../admin/profil.html";
    }, 1500);
  } catch (error) {
    console.error("Error menyimpan profil:", error);
    saveStatus.textContent = `Gagal: ${error.message}`;
    saveStatus.style.color = "red";
  } finally {
    saveBtn.disabled = false;
    saveBtn.textContent = "Simpan Biodata";
  }
});
