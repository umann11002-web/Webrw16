// Import fungsi yang kita butuhkan dari Firebase SDK
import { initializeApp } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-app.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
} from "https://www.gstatic.com/firebasejs/9.22.0/firebase-auth.js";
import {
  getFirestore,
  doc,
  setDoc,
} from "https://www.gstatic.com/firebasejs/9.22.0/firebase-firestore.js";

// Konfigurasi Firebase-mu
const firebaseConfig = {
  apiKey: "AIzaSyBD4ypi0bq71tJfDdyqgdLL3A_RSye9Q7I",
  authDomain: "rw16cibabat-dbf87.firebaseapp.com",
  projectId: "rw16cibabat-dbf87",
  storageBucket: "rw16cibabat-dbf87.firebasestorage.app",
  messagingSenderId: "744879659808",
  appId: "1:744879659808:web:9d91c4bd2068260e189545",
};

// Inisialisasi Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
auth.languageCode = "id";
const db = getFirestore(app);

// === ELEMEN FORM REGISTRASI ===
const registerForm = document.getElementById("register-form");
const namaInput = document.getElementById("nama-lengkap");
const nikInput = document.getElementById("nik");
const rtInput = document.getElementById("rt");
const noHpInput = document.getElementById("no-hp");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const errorMessage = document.getElementById("error-message");
const submitBtn = document.getElementById("register-submit-btn");

const passwordHelperText = document.getElementById("password-helper-text");

// Pastikan NIK hanya angka & maksimal 16 digit saat diketik
nikInput?.addEventListener("input", () => {
  nikInput.value = nikInput.value.replace(/\D/g, "").slice(0, 16);
});

noHpInput?.addEventListener("input", () => {
  noHpInput.value = noHpInput.value.replace(/[^\d+]/g, "").slice(0, 15);
});

// Validasi password langsung (tooltip native seperti NIK + indikator teks)
function validatePasswordField() {
  if (!passwordInput) return true;
  const val = passwordInput.value;
  const hasMinLen = val.length >= 8;
  const hasUpper = /[A-Z]/.test(val);

  if (val.length === 0) {
    passwordInput.setCustomValidity("");
    if (passwordHelperText) {
      passwordHelperText.style.color = "#64748b";
      passwordHelperText.innerHTML =
        'Minimal <strong>8 karakter</strong> dan mengandung minimal <strong>1 huruf besar (A-Z)</strong> (tanpa wajib simbol).';
    }
    return false;
  }

  if (!hasMinLen && !hasUpper) {
    passwordInput.setCustomValidity(
      "Kata sandi minimal 8 karakter dan wajib mengandung minimal 1 huruf besar (A-Z)."
    );
    if (passwordHelperText) {
      passwordHelperText.style.color = "#dc2626";
      passwordHelperText.textContent =
        "✖ Minimal 8 karakter dan minimal 1 huruf besar (A-Z).";
    }
    return false;
  }
  if (!hasMinLen) {
    passwordInput.setCustomValidity("Kata sandi minimal terdiri dari 8 karakter.");
    if (passwordHelperText) {
      passwordHelperText.style.color = "#dc2626";
      passwordHelperText.textContent = `✖ Kurang ${8 - val.length} karakter lagi (minimal 8 karakter).`;
    }
    return false;
  }
  if (!hasUpper) {
    passwordInput.setCustomValidity(
      "Kata sandi wajib mengandung minimal 1 huruf besar (A-Z)."
    );
    if (passwordHelperText) {
      passwordHelperText.style.color = "#dc2626";
      passwordHelperText.textContent = "✖ Tambahkan minimal 1 huruf besar (A-Z).";
    }
    return false;
  }

  passwordInput.setCustomValidity("");
  if (passwordHelperText) {
    passwordHelperText.style.color = "#16a34a";
    passwordHelperText.textContent = "✓ Kata sandi sudah sesuai syarat.";
  }
  return true;
}

passwordInput?.addEventListener("input", validatePasswordField);

function showError(msg) {
  if (errorMessage) {
    errorMessage.textContent = msg;
    errorMessage.style.display = "block";
  }
}

async function sendVerificationViaServer(idToken) {
  const res = await fetch("/.netlify/functions/send-auth-email", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type: "verifyEmail", idToken }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || "Gagal mengirim email verifikasi.");
  }
  return data;
}

registerForm.addEventListener("submit", async (e) => {
  e.preventDefault();

  const namaLengkap = namaInput ? namaInput.value.trim() : "";
  const nik = nikInput ? nikInput.value.replace(/\D/g, "") : "";
  const rt = rtInput ? rtInput.value : "";
  const noHp = noHpInput ? noHpInput.value.trim() : "";
  const email = emailInput.value.trim();
  const password = passwordInput.value;

  if (errorMessage) {
    errorMessage.style.display = "none";
    errorMessage.textContent = "";
  }

  // Validasi NIK wajib tepat 16 digit angka
  if (!/^\d{16}$/.test(nik)) {
    showError("NIK harus terdiri dari tepat 16 digit angka.");
    nikInput?.focus();
    return;
  }

  // Validasi kata sandi: minimal 8 karakter & minimal 1 huruf besar (tanpa wajib simbol)
  if (!validatePasswordField()) {
    passwordInput?.reportValidity();
    return;
  }

  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Memproses...';
  }

  let accountCreated = false;

  try {
    // 1. Buat user di Authentication
    const userCredential = await createUserWithEmailAndPassword(
      auth,
      email,
      password
    );
    const user = userCredential.user;
    accountCreated = true;

    // 2. Buat dokumen baru di koleksi 'users' (langsung tersambung ke Profil & Layanan)
    await setDoc(doc(db, "users", user.uid), {
      email: user.email,
      role: "warga",
      emailVerificationRequired: true,
      namaLengkap,
      nik,
      rt,
      noHp,
    });

    // 3. Ambil ID Token lalu kirim email verifikasi custom lewat Netlify Function + Gmail
    // JANGAN signOut dulu agar halaman tunggu verifikasi bisa auto-masuk saat user klik link di HP
    const idToken = await user.getIdToken();
    await sendVerificationViaServer(idToken);

    window.location.href = "../admin/verify-email.html?from=register";
  } catch (error) {
    console.error("Registrasi Gagal:", error.message);

    if (accountCreated) {
      window.location.href = "../admin/verify-email.html?from=register&email_failed=1";
      return;
    }

    let msg = "Terjadi kesalahan. Silakan coba lagi.";
    if (error.code === "auth/email-already-in-use") {
      msg = "Email ini sudah terdaftar. Silakan login.";
    } else if (error.code === "auth/weak-password") {
      msg = "Password terlalu lemah. Gunakan minimal 8 karakter dan 1 huruf besar.";
    } else if (error.code === "auth/invalid-email") {
      msg = "Format email tidak valid.";
    }

    showError(msg);

    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = '<i class="fas fa-user-plus"></i><span>Daftar Sekarang</span>';
    }
  }
});
