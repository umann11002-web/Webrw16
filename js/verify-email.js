import { initializeApp } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  signOut,
} from "https://www.gstatic.com/firebasejs/9.22.0/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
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

const params = new URLSearchParams(window.location.search);
const redirectParam = params.get("redirect");
const emailFailedFlag = params.get("email_failed") === "1";

const waitingState = document.getElementById("verify-waiting-state");
const doneState = document.getElementById("verify-done-state");
const targetTextEl = document.getElementById("verify-target-text");
const feedbackEl = document.getElementById("verify-feedback");
const checkNowBtn = document.getElementById("check-now-btn");
const resendBtn = document.getElementById("resend-email-btn");
const switchAccountBtn = document.getElementById("switch-account-btn");

let currentUser = null;
let pollTimer = null;
let isChecking = false;
let isRedirecting = false;
let cooldownTimer = null;

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function showFeedback(html, type = "success") {
  if (!feedbackEl) return;
  feedbackEl.className = `auth-alert ${type}`;
  feedbackEl.innerHTML = html;
  feedbackEl.style.display = "block";
}

function getSafeDestination(role) {
  if (role === "admin") return "admin.html";
  if (redirectParam) return redirectParam;
  return "../index.html";
}

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

async function finishAndRedirect(user) {
  if (isRedirecting) return;
  isRedirecting = true;
  stopPolling();

  if (waitingState) waitingState.style.display = "none";
  if (doneState) doneState.style.display = "block";

  let role = "warga";
  try {
    await user.getIdToken(true);
    const snap = await getDoc(doc(db, "users", user.uid));
    if (snap.exists() && snap.data().role) {
      role = snap.data().role;
    }
  } catch (err) {
    console.warn("Gagal mengambil role saat redirect:", err);
  }

  setTimeout(() => {
    window.location.href = getSafeDestination(role);
  }, 1100);
}

async function checkVerificationStatus(manual = false) {
  if (!currentUser || isChecking || isRedirecting) return;
  isChecking = true;

  if (manual && checkNowBtn) {
    checkNowBtn.disabled = true;
    checkNowBtn.innerHTML =
      '<i class="fas fa-spinner fa-spin"></i><span>Memeriksa status...</span>';
  }

  try {
    await currentUser.reload();
    if (currentUser.emailVerified) {
      await finishAndRedirect(currentUser);
      return;
    }
    if (manual) {
      showFeedback(
        '<i class="fas fa-clock" style="margin-right: 6px;"></i> Email belum terverifikasi. Pastikan Anda sudah membuka tautan di email lalu coba lagi.',
        "warning"
      );
    }
  } catch (err) {
    console.error("Gagal cek status verifikasi:", err);
    if (manual) {
      showFeedback(
        '<i class="fas fa-circle-exclamation" style="margin-right: 6px;"></i> Tidak dapat memeriksa status saat ini. Pastikan koneksi internet aktif.',
        "error"
      );
    }
  } finally {
    isChecking = false;
    if (manual && !isRedirecting && checkNowBtn) {
      checkNowBtn.disabled = false;
      checkNowBtn.innerHTML =
        '<i class="fas fa-rotate"></i><span>Saya Sudah Verifikasi (Cek Sekarang)</span>';
    }
  }
}

function startResendCooldown(seconds = 30) {
  let remaining = seconds;
  if (!resendBtn) return;
  resendBtn.disabled = true;
  resendBtn.innerHTML = `<i class="fas fa-clock"></i><span>Kirim Ulang (${remaining}s)</span>`;

  clearInterval(cooldownTimer);
  cooldownTimer = setInterval(() => {
    remaining -= 1;
    if (remaining <= 0) {
      clearInterval(cooldownTimer);
      resendBtn.disabled = false;
      resendBtn.innerHTML =
        '<i class="fas fa-paper-plane"></i><span>Kirim Ulang Email Verifikasi</span>';
    } else {
      resendBtn.innerHTML = `<i class="fas fa-clock"></i><span>Kirim Ulang (${remaining}s)</span>`;
    }
  }, 1000);
}

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    window.location.href = "login.html";
    return;
  }

  currentUser = user;

  // Cek apakah akun memang wajib verifikasi
  try {
    await user.reload();
    const userDocSnap = await getDoc(doc(db, "users", user.uid));
    const userData = userDocSnap.exists() ? userDocSnap.data() : null;

    if (
      user.emailVerified ||
      userData?.role === "admin" ||
      !userData?.emailVerificationRequired
    ) {
      await finishAndRedirect(user);
      return;
    }
  } catch (err) {
    console.warn("Gagal memuat status awal:", err);
  }

  if (targetTextEl) {
    targetTextEl.innerHTML =
      `Kami telah mengirimkan tautan verifikasi ke <strong>${escapeHtml(user.email)}</strong>. ` +
      `Silakan buka email Anda (di HP atau komputer) lalu klik tombol verifikasi.`;
  }

  if (emailFailedFlag) {
    showFeedback(
      '<i class="fas fa-triangle-exclamation" style="margin-right: 6px;"></i> Email verifikasi awal gagal terkirim. Silakan tekan tombol <strong>Kirim Ulang Email Verifikasi</strong> di bawah.',
      "warning"
    );
  }

  // Mulai auto-polling tiap 3 detik (seperti Discord/GitHub)
  stopPolling();
  pollTimer = setInterval(() => checkVerificationStatus(false), 3000);
});

// Cek instan saat user balik ke tab ini dari aplikasi email
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    checkVerificationStatus(false);
  }
});

window.addEventListener("focus", () => {
  checkVerificationStatus(false);
});

checkNowBtn?.addEventListener("click", () => checkVerificationStatus(true));

resendBtn?.addEventListener("click", async () => {
  if (!currentUser) return;
  resendBtn.disabled = true;
  resendBtn.innerHTML =
    '<i class="fas fa-spinner fa-spin"></i><span>Mengirim ulang...</span>';

  try {
    const idToken = await currentUser.getIdToken(true);
    const res = await fetch("/.netlify/functions/send-auth-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "verifyEmail", idToken }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Gagal mengirim email.");

    if (data.alreadyVerified) {
      await finishAndRedirect(currentUser);
      return;
    }

    showFeedback(
      '<i class="fas fa-check-circle" style="margin-right: 6px;"></i> Email verifikasi baru telah dikirim! Silakan cek <strong>Inbox</strong> atau folder Spam.',
      "success"
    );
    startResendCooldown(30);
  } catch (err) {
    console.error("Gagal kirim ulang email verifikasi:", err);
    showFeedback(
      `<i class="fas fa-circle-exclamation" style="margin-right: 6px;"></i> ${escapeHtml(err.message || "Gagal mengirim ulang email.")}`,
      "error"
    );
    resendBtn.disabled = false;
    resendBtn.innerHTML =
      '<i class="fas fa-paper-plane"></i><span>Kirim Ulang Email Verifikasi</span>';
  }
});

switchAccountBtn?.addEventListener("click", async () => {
  stopPolling();
  await signOut(auth).catch(() => {});
  window.location.href = "login.html";
});
