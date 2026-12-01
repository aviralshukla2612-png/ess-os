importScripts("https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.7.1/firebase-messaging-compat.js");

const BASE_PATH = "/crmtesting";

// Single background notification handler (avoids duplicate push alerts)
self.addEventListener("push", function (event) {
  if (!event.data) return;
  try {
    const data = event.data.json();
    const title = data.notification?.title || data.data?.title || "ESS OS Notification";
    const body = data.notification?.body || data.data?.message || "";
    const iconUrl = self.location.origin + BASE_PATH + "/ess-logo.png";
    const targetUrl = data.data?.linkUrl || data.fcmOptions?.link || BASE_PATH + "/attendance";

    event.waitUntil(
      self.registration.showNotification(title, {
        body,
        icon: iconUrl,
        badge: iconUrl,
        data: { url: targetUrl, ...(data.data || {}) },
        requireInteraction: true,
        tag: data.data?.tag || `ess-push-${Date.now()}`,
        renotify: true,
        vibrate: [200, 100, 200],
      })
    );
  } catch {
    // Malformed payload ignored
  }
});

self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  let targetUrl = event.notification.data?.url || BASE_PATH + "/attendance";

  // Strictly keep clicks inside the same origin / BASE_PATH
  if (typeof targetUrl !== "string" || targetUrl.startsWith("http://") || targetUrl.startsWith("https://") || targetUrl.startsWith("//")) {
    targetUrl = BASE_PATH + "/attendance";
  } else {
    targetUrl = targetUrl.replace(new RegExp(`${BASE_PATH}${BASE_PATH}`, "g"), BASE_PATH);
    if (!targetUrl.startsWith(BASE_PATH)) {
      targetUrl = BASE_PATH + (targetUrl.startsWith("/") ? targetUrl : "/" + targetUrl);
    }
  }

  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (clientList) {
      for (let i = 0; i < clientList.length; i++) {
        const client = clientList[i];
        if (client.url.includes(BASE_PATH) && "focus" in client) {
          client.navigate(targetUrl);
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});
