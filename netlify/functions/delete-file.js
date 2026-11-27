// Netlify Function: delete-file.js
// Menghapus file dari Cloudinary menggunakan API Secret (aman di server-side)
// dan menghapus dokumen dari Firestore via Firebase Admin SDK
// Dipanggil dari admin.js (dashboard admin) dan riwayat.js (user)

const cloudinary = require("cloudinary").v2;

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: JSON.stringify({ error: "Method Not Allowed" }) };
  }

  try {
    const { publicIds } = JSON.parse(event.body);
    // publicIds: array of public_id strings to delete (bisa 1 atau 2: file syarat + surat jadi)

    if (!publicIds || !Array.isArray(publicIds) || publicIds.length === 0) {
      return { statusCode: 400, body: JSON.stringify({ error: "publicIds harus berupa array" }) };
    }

    cloudinary.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key: process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET,
    });

    // Hapus semua file di Cloudinary
    const deleteResults = await Promise.all(
      publicIds.map((pid) => cloudinary.uploader.destroy(pid, { resource_type: "auto" }))
    );

    return {
      statusCode: 200,
      body: JSON.stringify({ success: true, results: deleteResults }),
    };
  } catch (error) {
    console.error("Error delete-file:", error);
    return {
      statusCode: 500,
      body: JSON.stringify({ error: error.message }),
    };
  }
};
