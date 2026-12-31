// Import fungsi yang kita butuhkan dari Firebase SDK
import { initializeApp } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-app.js";
import {
  getAuth,
  signInWithEmailAndPassword,
  signOut,
  setPersistence,
  browserSessionPersistence,
  browserLocalPersistence,
} from "https://www.gstatic.com/firebasejs/9.22.0/firebase-auth.js";
import {
  getFirestore,
  doc,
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
auth.languageCode = "id";
const db = getFirestore(app);

// === ELEMEN LOGIN ===
const loginForm = document.getElementById("login-form");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const rememberMeInput = document.getElementById("remember-me");
const errorMessage = document.getElementById("error-message");
const successMessage = document.getElementById("success-message");
const submitBtn = document.getElementById("login-submit-btn");

// === ELEMEN MODAL LUPA KATA SANDI ===
const forgotLink = document.getElementById("forgot-password-link");
const forgotModal = document.getElementById("forgot-modal");
const closeForgotModalBtn = document.getElementById("close-forgot-modal");
const forgotForm = document.getElementById("forgot-form");
const forgotEmailInput = document.getElementById("forgot-email");
const forgotSubmitBtn = document.getElementById("forgot-submit-btn");
const forgotSuccessEl = document.getElementById("forgot-success");
const forgotErrorEl = document.getElementById("forgot-error");

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function resetSubmitButton() {
  if (submitBtn) {
    submitBtn.disabled = false;
    submitBtn.innerHTML =
      '<i class="fas fa-arrow-right-to-bracket"></i><span>Masuk</span>';
  }
}

async function sendAuthEmailViaServer(payload) {
  const res = await fetch("/.netlify/functions/send-auth-email", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || "Gagal mengirim email.");
  }
  return data;
}

// Tampilkan pesan sukses jika baru selesai mendaftar / verifikasi / reset password
document.addEventListener("DOMContentLoaded", () => {
  const urlParams = new URLSearchParams(window.location.search);
  const regStatus = urlParams.get("registered");
  const verifiedStatus = urlParams.get("verified");
  const resetStatus = urlParams.get("reset");

  if (verifiedStatus === "true" && successMessage) {
    successMessage.innerHTML =
      '<i class="fas fa-check-circle" style="margin-right: 6px;"></i> ' +
      'Email Anda berhasil diverifikasi! Silakan masuk dengan akun Anda.';
    successMessage.style.display = "block";
  } else if (resetStatus === "success" && successMessage) {
    successMessage.innerHTML =
      '<i class="fas fa-check-circle" style="margin-right: 6px;"></i> ' +
      'Kata sandi berhasil diperbarui! Silakan masuk dengan kata sandi baru Anda.';
    successMessage.style.display = "block";
  } else if (regStatus === "email_failed" && errorMessage) {
    const emailParam = urlParams.get("email");
    errorMessage.className = "auth-alert warning";
    errorMessage.innerHTML =
      '<i class="fas fa-triangle-exclamation" style="margin-right: 6px;"></i> ' +
      'Akun Anda berhasil dibuat, namun email verifikasi gagal terkirim sementara. ' +
      'Silakan login untuk memunculkan tombol <strong>Kirim Ulang Email Verifikasi</strong>.';
    errorMessage.style.display = "block";
    if (emailParam && emailInput) emailInput.value = emailParam;
  } else if ((regStatus === "true" || regStatus === "verify") && successMessage) {
    const emailParam = urlParams.get("email");
    const targetNote = emailParam ? ` ke <strong>${escapeHtml(emailParam)}</strong>` : "";
    successMessage.innerHTML =
      `<i class="fas fa-envelope-circle-check" style="margin-right: 6px;"></i> ` +
      `Registrasi berhasil! Link verifikasi telah dikirim${targetNote}. ` +
      `Silakan cek <strong>Inbox</strong> (atau folder Spam jika belum muncul) dan klik link verifikasi sebelum login.`;
    successMessage.style.display = "block";
    if (emailParam && emailInput) {
      emailInput.value = emailParam;
    }
  }
});

// === PROSES LOGIN ===
loginForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = emailInput.value.trim();
  const password = passwordInput.value;
  const rememberMe = rememberMeInput ? rememberMeInput.checked : false;

  if (errorMessage) {
    errorMessage.style.display = "none";
    errorMessage.className = "auth-alert error";
    errorMessage.innerHTML = "";
  }
  if (successMessage) {
    successMessage.style.display = "none";
  }

  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Memproses...';
  }

  try {
    const persistenceType = rememberMe
      ? browserLocalPersistence
      : browserSessionPersistence;
    await setPersistence(auth, persistenceType);

    // 1. Lakukan proses login
    const userCredential = await signInWithEmailAndPassword(
      auth,
      email,
      password
    );
    const user = userCredential.user;

    // 2. Ambil data peran & status verifikasi dari Firestore
    const userDocRef = doc(db, "users", user.uid);
    const userDocSnap = await getDoc(userDocRef);
    const userData = userDocSnap.exists() ? userDocSnap.data() : null;

    // 3. Wajibkan verifikasi email untuk akun baru (yang punya flag emailVerificationRequired)
    if (
      userData?.emailVerificationRequired &&
      userData?.role !== "admin" &&
      !user.emailVerified
    ) {
      await signOut(auth);
      resetSubmitButton();

      if (errorMessage) {
        errorMessage.className = "auth-alert warning";
        errorMessage.innerHTML = `
          <div><i class="fas fa-envelope-open-text" style="margin-right: 6px;"></i> <strong>Email belum diverifikasi.</strong> Silakan buka email Anda (cek <strong>Inbox atau folder Spam</strong>) dan klik link verifikasi terlebih dahulu.</div>
          <button type="button" id="resend-verification-btn" class="resend-verify-btn">
            <i class="fas fa-paper-plane"></i> Kirim Ulang Email Verifikasi
          </button>
        `;
        errorMessage.style.display = "block";

        const resendBtn = document.getElementById("resend-verification-btn");
        resendBtn?.addEventListener("click", async () => {
          resendBtn.disabled = true;
          resendBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Mengirim...';
          try {
            const tempCred = await signInWithEmailAndPassword(auth, email, password);
            const idToken = await tempCred.user.getIdToken();
            await sendAuthEmailViaServer({ type: "verifyEmail", idToken });
            await signOut(auth);
            resendBtn.innerHTML = '<i class="fas fa-check"></i> Terkirim! Cek Inbox / Spam';
          } catch (resendErr) {
            console.error("Gagal kirim ulang verifikasi:", resendErr);
            await signOut(auth).catch(() => {});
            resendBtn.disabled = false;
            resendBtn.innerHTML =
              resendErr.code === "auth/too-many-requests"
                ? '<i class="fas fa-clock"></i> Tunggu sebentar lalu coba lagi'
                : '<i class="fas fa-paper-plane"></i> Coba Kirim Ulang';
          }
        });
      }
      return;
    }

    // 4. Arahkan ke halaman tujuan sesuai role
    const urlParams = new URLSearchParams(window.location.search);
    const redirectParam = urlParams.get("redirect");

    if (userData?.role === "admin") {
      window.location.href = "../admin/admin.html";
    } else if (redirectParam) {
      window.location.href = redirectParam;
    } else {
      window.location.href = "../index.html";
    }
  } catch (error) {
    console.error("Login Gagal:", error.code, error.message);
    resetSubmitButton();

    if (errorMessage) {
      errorMessage.className = "auth-alert error";
      let friendlyMsg =
        "Email atau password yang Anda masukkan salah. Silakan periksa kembali.";
      if (error.code === "auth/invalid-email") {
        friendlyMsg =
          "Format email tidak valid. Pastikan penulisan email sudah benar.";
      } else if (
        error.code === "auth/user-not-found" ||
        error.code === "auth/wrong-password" ||
        error.code === "auth/invalid-credential"
      ) {
        friendlyMsg =
          "Email atau password salah. Pastikan tidak ada kesalahan ketik (typo).";
      } else if (error.code === "auth/too-many-requests") {
        friendlyMsg =
          "Terlalu banyak percobaan gagal. Silakan tunggu beberapa saat lagi sebelum mencoba kembali.";
      } else if (error.code === "auth/network-request-failed") {
        friendlyMsg =
          "Koneksi internet bermasalah. Mohon periksa jaringan Anda.";
      }

      errorMessage.innerHTML = `<i class="fas fa-exclamation-circle" style="margin-right: 6px;"></i> ${friendlyMsg}`;
      errorMessage.style.display = "block";
    }
  }
});

// === LOGIKA MODAL LUPA KATA SANDI ===
function openForgotModal() {
  if (!forgotModal) return;
  if (forgotSuccessEl) forgotSuccessEl.style.display = "none";
  if (forgotErrorEl) forgotErrorEl.style.display = "none";
  if (forgotEmailInput && emailInput?.value.trim()) {
    forgotEmailInput.value = emailInput.value.trim();
  }
  forgotModal.style.display = "flex";
  forgotModal.setAttribute("aria-hidden", "false");
  forgotEmailInput?.focus();
}

function closeForgotModal() {
  if (!forgotModal) return;
  forgotModal.style.display = "none";
  forgotModal.setAttribute("aria-hidden", "true");
}

forgotLink?.addEventListener("click", (e) => {
  e.preventDefault();
  openForgotModal();
});

closeForgotModalBtn?.addEventListener("click", closeForgotModal);

forgotModal?.addEventListener("click", (e) => {
  if (e.target === forgotModal) closeForgotModal();
});

forgotForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const targetEmail = forgotEmailInput?.value.trim();
  if (!targetEmail) return;

  if (forgotSuccessEl) forgotSuccessEl.style.display = "none";
  if (forgotErrorEl) forgotErrorEl.style.display = "none";

  if (forgotSubmitBtn) {
    forgotSubmitBtn.disabled = true;
    forgotSubmitBtn.innerHTML =
      '<i class="fas fa-spinner fa-spin"></i><span>Mengirim...</span>';
  }

  try {
    await sendAuthEmailViaServer({ type: "resetPassword", email: targetEmail });
    if (forgotSuccessEl) {
      forgotSuccessEl.innerHTML =
        `<i class="fas fa-check-circle" style="margin-right: 6px;"></i> ` +
        `Jika email <strong>${escapeHtml(targetEmail)}</strong> terdaftar, tautan reset kata sandi telah dikirim. ` +
        `Silakan cek <strong>Inbox</strong> (atau folder Spam jika belum muncul).`;
      forgotSuccessEl.style.display = "block";
    }
    forgotForm.reset();
  } catch (error) {
    console.error("Reset password error:", error.message);
    if (forgotErrorEl) {
      forgotErrorEl.innerHTML = `<i class="fas fa-exclamation-circle" style="margin-right: 6px;"></i> ${escapeHtml(error.message || "Gagal mengirim email pemulihan. Silakan coba lagi.")}`;
      forgotErrorEl.style.display = "block";
    }
  } finally {
    if (forgotSubmitBtn) {
      forgotSubmitBtn.disabled = false;
      forgotSubmitBtn.innerHTML =
        '<i class="fas fa-paper-plane"></i><span>Kirim Link Pemulihan</span>';
    }
  }
});
