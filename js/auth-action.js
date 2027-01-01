import { initializeApp } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-app.js";
import {
  getAuth,
  applyActionCode,
  verifyPasswordResetCode,
  confirmPasswordReset,
  onAuthStateChanged,
} from "https://www.gstatic.com/firebasejs/9.22.0/firebase-auth.js";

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
auth.languageCode = "id";

const params = new URLSearchParams(window.location.search);
const mode = params.get("mode");
const oobCode = params.get("oobCode");

const states = {
  loading: document.getElementById("state-loading"),
  verifySuccess: document.getElementById("state-verify-success"),
  resetForm: document.getElementById("state-reset-form"),
  resetSuccess: document.getElementById("state-reset-success"),
  error: document.getElementById("state-error"),
};

function showState(targetKey) {
  Object.entries(states).forEach(([key, el]) => {
    if (el) el.style.display = key === targetKey ? "block" : "none";
  });
}

function showError(title, desc) {
  const titleEl = document.getElementById("error-title");
  const descEl = document.getElementById("error-desc");
  if (titleEl) titleEl.textContent = title;
  if (descEl) descEl.textContent = desc;
  showState("error");
}

function getCurrentAuthUserOnce() {
  return new Promise((resolve) => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      unsubscribe();
      resolve(user);
    });
  });
}

async function handleVerifyEmail() {
  try {
    await applyActionCode(auth, oobCode);

    // Jika user masih memiliki sesi login aktif di browser yang sama (misal daftar & verif di HP yang sama),
    // reload token & langsung arahkan otomatis ke halaman utama tanpa login ulang
    const currentUser = await getCurrentAuthUserOnce();
    if (currentUser) {
      await currentUser.reload().catch(() => {});
      await currentUser.getIdToken(true).catch(() => {});
      const continueBtn = document.getElementById("verify-continue-btn");
      const descEl = document.getElementById("verify-success-desc");
      if (descEl) {
        descEl.textContent =
          "Akun Anda sudah aktif! Mengalihkan otomatis ke Portal Warga RW 16 Cibabat...";
      }
      if (continueBtn) {
        continueBtn.href = "../index.html";
        continueBtn.innerHTML =
          '<i class="fas fa-home"></i><span>Masuk ke Halaman Utama</span>';
      }
      showState("verifySuccess");
      setTimeout(() => {
        window.location.href = "../index.html";
      }, 1200);
      return;
    }

    // Jika dibuka di perangkat lain (misal daftar di PC, verif di HP)
    const descEl = document.getElementById("verify-success-desc");
    if (descEl) {
      descEl.textContent =
        "Akun Anda sudah aktif! Jika halaman pendaftaran masih terbuka di komputer/browser lain, halaman tersebut akan otomatis masuk dalam beberapa detik. Atau klik tombol di bawah untuk masuk di perangkat ini.";
    }
    showState("verifySuccess");
  } catch (error) {
    console.error("Verify email error:", error.code, error.message);
    if (error.code === "auth/invalid-action-code") {
      showError(
        "Tautan Sudah Digunakan / Kedaluwarsa",
        "Tautan verifikasi ini sudah pernah dipakai atau masa berlakunya telah habis. Jika sebelumnya sudah berhasil, silakan langsung login."
      );
    } else if (error.code === "auth/expired-action-code") {
      showError(
        "Tautan Kedaluwarsa",
        "Masa berlaku tautan verifikasi telah habis. Silakan login lalu klik tombol Kirim Ulang Email Verifikasi."
      );
    } else {
      showError(
        "Verifikasi Gagal",
        "Terjadi kendala saat memverifikasi email Anda. Silakan coba kembali atau kirim ulang tautan dari halaman login."
      );
    }
  }
}

async function handleResetPassword() {
  try {
    const email = await verifyPasswordResetCode(auth, oobCode);
    const emailLabel = document.getElementById("reset-email-label");
    if (emailLabel) {
      emailLabel.textContent = `Masukkan kata sandi baru untuk akun ${email}.`;
    }
    showState("resetForm");

    const toggleBtn = document.getElementById("toggle-new-password");
    const newPassInput = document.getElementById("new-password");
    const newPassHelper = document.getElementById("new-password-helper");
    const confirmPassInput = document.getElementById("confirm-password");
    const form = document.getElementById("reset-password-form");
    const errorEl = document.getElementById("reset-error");
    const submitBtn = document.getElementById("reset-submit-btn");

    function validateNewPassword() {
      const val = newPassInput.value;
      const hasMinLen = val.length >= 8;
      const hasUpper = /[A-Z]/.test(val);

      if (val.length === 0) {
        newPassInput.setCustomValidity("");
        if (newPassHelper) {
          newPassHelper.style.color = "#64748b";
          newPassHelper.innerHTML =
            'Minimal <strong>8 karakter</strong> dan mengandung minimal <strong>1 huruf besar (A-Z)</strong>.';
        }
        return false;
      }
      if (!hasMinLen && !hasUpper) {
        newPassInput.setCustomValidity(
          "Kata sandi minimal 8 karakter dan wajib mengandung minimal 1 huruf besar (A-Z)."
        );
        if (newPassHelper) {
          newPassHelper.style.color = "#dc2626";
          newPassHelper.textContent = "✖ Minimal 8 karakter dan minimal 1 huruf besar (A-Z).";
        }
        return false;
      }
      if (!hasMinLen) {
        newPassInput.setCustomValidity("Kata sandi minimal terdiri dari 8 karakter.");
        if (newPassHelper) {
          newPassHelper.style.color = "#dc2626";
          newPassHelper.textContent = `✖ Kurang ${8 - val.length} karakter lagi (minimal 8 karakter).`;
        }
        return false;
      }
      if (!hasUpper) {
        newPassInput.setCustomValidity(
          "Kata sandi wajib mengandung minimal 1 huruf besar (A-Z)."
        );
        if (newPassHelper) {
          newPassHelper.style.color = "#dc2626";
          newPassHelper.textContent = "✖ Tambahkan minimal 1 huruf besar (A-Z).";
        }
        return false;
      }
      newPassInput.setCustomValidity("");
      if (newPassHelper) {
        newPassHelper.style.color = "#16a34a";
        newPassHelper.textContent = "✓ Kata sandi sudah sesuai syarat.";
      }
      return true;
    }

    newPassInput?.addEventListener("input", validateNewPassword);

    toggleBtn?.addEventListener("click", () => {
      const isPassword = newPassInput.type === "password";
      newPassInput.type = isPassword ? "text" : "password";
      confirmPassInput.type = isPassword ? "text" : "password";
      const icon = toggleBtn.querySelector("i");
      if (icon) {
        icon.classList.toggle("fa-eye", !isPassword);
        icon.classList.toggle("fa-eye-slash", isPassword);
      }
    });

    form?.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (errorEl) errorEl.style.display = "none";

      const newPassword = newPassInput.value;
      const confirmPassword = confirmPassInput.value;

      if (!validateNewPassword()) {
        newPassInput.reportValidity();
        return;
      }

      if (newPassword !== confirmPassword) {
        if (errorEl) {
          errorEl.textContent = "Konfirmasi kata sandi tidak sama. Silakan periksa kembali.";
          errorEl.style.display = "block";
        }
        return;
      }

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML =
          '<i class="fas fa-spinner fa-spin"></i><span>Menyimpan...</span>';
      }

      try {
        await confirmPasswordReset(auth, oobCode, newPassword);
        showState("resetSuccess");
      } catch (err) {
        console.error("Confirm reset error:", err.code, err.message);
        if (errorEl) {
          errorEl.textContent =
            err.code === "auth/weak-password"
              ? "Kata sandi terlalu lemah. Gunakan minimal 6 karakter."
              : "Gagal menyimpan kata sandi baru. Tautan mungkin sudah kedaluwarsa.";
          errorEl.style.display = "block";
        }
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML =
            '<i class="fas fa-save"></i><span>Simpan Kata Sandi Baru</span>';
        }
      }
    });
  } catch (error) {
    console.error("Verify reset code error:", error.code, error.message);
    showError(
      "Tautan Reset Tidak Valid",
      "Tautan reset kata sandi sudah kedaluwarsa atau pernah digunakan. Silakan ajukan reset kata sandi ulang dari halaman login."
    );
  }
}

if (!mode || !oobCode) {
  showError(
    "Tautan Tidak Lengkap",
    "Silakan buka tautan langsung dari email yang dikirimkan oleh sistem RW 16 Cibabat."
  );
} else if (mode === "verifyEmail") {
  handleVerifyEmail();
} else if (mode === "resetPassword") {
  handleResetPassword();
} else {
  showError(
    "Aksi Tidak Dikenali",
    "Jenis tautan tidak didukung oleh halaman ini."
  );
}
