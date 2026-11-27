// Netlify Function: delete-file.js
// Menghapus file dari Cloudinary menggunakan API Secret (aman di server-side)

const cloudinary = require("cloudinary").v2;

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: JSON.stringify({ error: "Method Not Allowed" }) };
  }

  try {
    const { publicIds } = JSON.parse(event.body);

    if (!publicIds || !Array.isArray(publicIds) || publicIds.length === 0) {
      return { statusCode: 400, body: JSON.stringify({ error: "publicIds harus berupa array" }) };
    }

    cloudinary.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key: process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET,
    });

    // Untuk setiap public_id, coba hapus sebagai "image" dan "raw"
    // karena file bisa berupa foto (image) atau PDF (raw)
    // Error "not found" diabaikan — berarti tipe itu memang bukan tipe file tersebut
    const deleteResults = await Promise.all(
      publicIds.flatMap((pid) => [
        cloudinary.uploader.destroy(pid, { resource_type: "image" }).catch(() => ({ result: "not found" })),
        cloudinary.uploader.destroy(pid, { resource_type: "raw" }).catch(() => ({ result: "not found" })),
      ])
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
