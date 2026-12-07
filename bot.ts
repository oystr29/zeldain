const sendBot = async (text: string = "Yo halo ges") => {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) {
    console.warn(
      "TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID is not set; skipping Telegram notification.",
    );
    return;
  }
  const body = JSON.stringify({
    chat_id: chatId,
    text,
  });
  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body,
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Terjadi Kesalahan: ${errText || res.statusText}`);
  }

  console.log("Berhasil Kirim Pesan Telegram");
};

export { sendBot };
