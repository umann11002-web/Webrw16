// Netlify Function: send-auth-email.js
// Membuat link verifikasi / reset kata sandi via Firebase Admin SDK
// yang langsung diarahkan ke halaman custom /admin/auth-action.html,
// lalu mengirim email HTML rapi via SMTP Gmail agar tidak mudah masuk Spam.

const admin = require("firebase-admin");
const nodemailer = require("nodemailer");

const DEFAULT_APP_URL = "https://rw16cibabat.netlify.app";

function getFirebaseAdmin() {
  if (admin.apps.length > 0) {
    return admin.app();
  }

  const rawServiceAccount = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!rawServiceAccount) {
    throw new Error("Environment variable FIREBASE_SERVICE_ACCOUNT belum diatur di Netlify.");
  }

  let serviceAccount;
  try {
    serviceAccount = JSON.parse(rawServiceAccount);
  } catch (err) {
    throw new Error("Format JSON pada FIREBASE_SERVICE_ACCOUNT tidak valid.");
  }

  // Rapikan newline private_key jika ter-escape saat copy-paste ke Netlify
  if (serviceAccount.private_key && typeof serviceAccount.private_key === "string") {
    serviceAccount.private_key = serviceAccount.private_key.replace(/\\n/g, "\n");
  }

  return admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
  });
}

function buildCustomActionUrl(firebaseGeneratedLink, fallbackMode) {
  const parsed = new URL(firebaseGeneratedLink);
  const mode = parsed.searchParams.get("mode") || fallbackMode;
  const oobCode = parsed.searchParams.get("oobCode");

  if (!oobCode) {
    throw new Error("Gagal mendapatkan kode aksi (oobCode) dari Firebase.");
  }

  const baseUrl = (process.env.APP_URL || DEFAULT_APP_URL).replace(/\/+$/, "");
  return `${baseUrl}/admin/auth-action.html?mode=${encodeURIComponent(mode)}&oobCode=${encodeURIComponent(oobCode)}`;
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderEmailTemplate({ badgeText, title, greeting, bodyText, buttonText, actionUrl, noteText }) {
  const safeUrl = escapeHtml(actionUrl);
  return `
<!DOCTYPE html>
<html lang="id">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(title)}</title>
  </head>
  <body style="margin:0; padding:0; background-color:#f1f5f9; font-family:'Segoe UI', Arial, sans-serif; color:#1e293b;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px; background:#ffffff; border-radius:16px; overflow:hidden; box-shadow:0 10px 30px rgba(15,23,42,0.08); border:1px solid #e2e8f0;">
            <tr>
              <td style="background:linear-gradient(135deg,#0f172a 0%,#1e293b 100%); padding:26px 28px; text-align:center;">
                <p style="margin:0 0 6px; font-size:11px; letter-spacing:1.2px; text-transform:uppercase; color:#34d399; font-weight:700;">
                  ${escapeHtml(badgeText)}
                </p>
                <h1 style="margin:0; font-size:20px; color:#ffffff; font-weight:700;">
                  Portal Warga RW 16 Cibabat
                </h1>
                <p style="margin:4px 0 0; font-size:12px; color:#cbd5e1;">
                  Kelurahan Cibabat, Kec. Cimahi Utara, Kota Cimahi
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <h2 style="margin:0 0 12px; font-size:18px; color:#0f172a;">
                  ${escapeHtml(title)}
                </h2>
                <p style="margin:0 0 12px; font-size:14px; line-height:1.6; color:#334155;">
                  ${escapeHtml(greeting)}
                </p>
                <p style="margin:0 0 24px; font-size:14px; line-height:1.6; color:#475569;">
                  ${escapeHtml(bodyText)}
                </p>
                <table role="presentation" cellspacing="0" cellpadding="0" width="100%">
                  <tr>
                    <td align="center">
                      <a href="${safeUrl}" style="display:inline-block; background:#0f172a; color:#ffffff; text-decoration:none; padding:13px 28px; border-radius:10px; font-size:14px; font-weight:600;">
                        ${escapeHtml(buttonText)}
                      </a>
                    </td>
                  </tr>
                </table>
                <p style="margin:24px 0 8px; font-size:12px; color:#64748b; line-height:1.5;">
                  Atau salin dan tempel tautan berikut ke browser Anda:
                </p>
                <p style="margin:0 0 20px; font-size:12px; word-break:break-all; background:#f8fafc; padding:10px 12px; border-radius:8px; border:1px solid #e2e8f0;">
                  <a href="${safeUrl}" style="color:#0284c7; text-decoration:none;">${safeUrl}</a>
                </p>
                <p style="margin:0; font-size:12px; color:#64748b; line-height:1.5; border-top:1px solid #f1f5f9; padding-top:16px;">
                  ${escapeHtml(noteText)}
                </p>
              </td>
            </tr>
            <tr>
              <td style="background:#f8fafc; padding:14px 24px; text-align:center; border-top:1px solid #e2e8f0;">
                <p style="margin:0; font-size:11px; color:#94a3b8;">
                  Email ini dikirim otomatis oleh Sistem Informasi Pelayanan Administrasi RW 16 Cibabat. Mohon tidak membalas email ini.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>
  `.trim();
}

function getTransporter() {
  const gmailUser = process.env.GMAIL_USER;
  const gmailPass = (process.env.GMAIL_APP_PASSWORD || "").replace(/\s+/g, "");

  if (!gmailUser || !gmailPass) {
    throw new Error("Environment variable GMAIL_USER atau GMAIL_APP_PASSWORD belum diatur di Netlify.");
  }

  return {
    gmailUser,
    transporter: nodemailer.createTransport({
      service: "gmail",
      auth: {
        user: gmailUser,
        pass: gmailPass,
      },
    }),
  };
}

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return {
      statusCode: 405,
      body: JSON.stringify({ error: "Method Not Allowed" }),
    };
  }

  try {
    const body = JSON.parse(event.body || "{}");
    const { type, email, idToken } = body;

    if (type !== "verifyEmail" && type !== "resetPassword") {
      return {
        statusCode: 400,
        body: JSON.stringify({ error: "Tipe email tidak valid." }),
      };
    }

    const fbApp = getFirebaseAdmin();
    const fbAuth = fbApp.auth();
    const { gmailUser, transporter } = getTransporter();

    let recipientEmail = "";
    let subject = "";
    let html = "";
    let text = "";

    if (type === "verifyEmail") {
      if (!idToken) {
        return {
          statusCode: 401,
          body: JSON.stringify({ error: "Token autentikasi diperlukan untuk verifikasi email." }),
        };
      }

      const decoded = await fbAuth.verifyIdToken(idToken);
      if (decoded.email_verified) {
        return {
          statusCode: 200,
          body: JSON.stringify({ success: true, alreadyVerified: true }),
        };
      }

      recipientEmail = decoded.email;
      const fbLink = await fbAuth.generateEmailVerificationLink(recipientEmail);
      const customUrl = buildCustomActionUrl(fbLink, "verifyEmail");

      subject = "Verifikasi Email Akun - Portal Warga RW 16 Cibabat";
      html = renderEmailTemplate({
        badgeText: "Verifikasi Akun",
        title: "Konfirmasi Alamat Email Anda",
        greeting: `Halo, ${recipientEmail}`,
        bodyText:
          "Terima kasih telah mendaftar di Portal Pelayanan Administrasi RW 16 Cibabat. Klik tombol di bawah ini untuk memverifikasi alamat email dan mengaktifkan akun Anda.",
        buttonText: "Verifikasi Email Sekarang",
        actionUrl: customUrl,
        noteText:
          "Jika Anda tidak merasa membuat akun di Portal Warga RW 16 Cibabat, Anda dapat mengabaikan email ini dengan aman.",
      });
      text = `Halo ${recipientEmail},\n\nKlik tautan berikut untuk memverifikasi email akun Portal Warga RW 16 Cibabat Anda:\n${customUrl}\n\nJika Anda tidak merasa mendaftar, abaikan email ini.`;
    } else {
      const normalizedEmail = String(email || "").trim().toLowerCase();
      if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
        return {
          statusCode: 400,
          body: JSON.stringify({ error: "Format email tidak valid." }),
        };
      }

      recipientEmail = normalizedEmail;
      let fbLink;
      try {
        fbLink = await fbAuth.generatePasswordResetLink(recipientEmail);
      } catch (err) {
        // Anti-enumerasi akun: jangan bocorkan apakah email terdaftar atau tidak
        if (err.code === "auth/user-not-found") {
          return {
            statusCode: 200,
            body: JSON.stringify({ success: true }),
          };
        }
        throw err;
      }

      const customUrl = buildCustomActionUrl(fbLink, "resetPassword");

      subject = "Reset Kata Sandi - Portal Warga RW 16 Cibabat";
      html = renderEmailTemplate({
        badgeText: "Pemulihan Akun",
        title: "Permintaan Reset Kata Sandi",
        greeting: `Halo, ${recipientEmail}`,
        bodyText:
          "Kami menerima permintaan untuk mengatur ulang kata sandi akun Anda di Portal Pelayanan Administrasi RW 16 Cibabat. Klik tombol di bawah ini untuk membuat kata sandi baru.",
        buttonText: "Buat Kata Sandi Baru",
        actionUrl: customUrl,
        noteText:
          "Demi keamanan, tautan ini hanya berlaku satu kali dan akan kedaluwarsa secara otomatis. Jika Anda tidak meminta reset kata sandi, abaikan email ini.",
      });
      text = `Halo ${recipientEmail},\n\nKlik tautan berikut untuk membuat kata sandi baru di Portal Warga RW 16 Cibabat:\n${customUrl}\n\nJika Anda tidak meminta reset kata sandi, abaikan email ini.`;
    }

    await transporter.sendMail({
      from: `"Portal Warga RW 16 Cibabat" <${gmailUser}>`,
      to: recipientEmail,
      subject,
      text,
      html,
    });

    return {
      statusCode: 200,
      body: JSON.stringify({ success: true }),
    };
  } catch (error) {
    console.error("Error send-auth-email:", error);
    return {
      statusCode: 500,
      body: JSON.stringify({ error: error.message || "Gagal mengirim email." }),
    };
  }
};
