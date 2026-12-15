"use strict";
/* Garden Wars service worker (repo-only PWA file, not part of the Muse Space).
   Makes the game installable and playable offline after the first load.
   Strategy: precache the app shell on install, then stale-while-revalidate
   for same-origin GET requests, so a fresh deploy reaches the player on the
   next launch while offline play keeps working from the cache. */
var CACHE = "garden-wars-v1";
var SHELL = [
  "./",
  "index.html",
  "styles.css",
  "manifest.webmanifest",
  "icon-192.png",
  "icon-512.png",
  "apple-touch-icon.png",
  "src/constants.js",
  "src/territories.js",
  "src/mapgen.js",
  "src/turn.js",
  "src/actions.js",
  "src/ai.js",
  "src/undo.js",
  "src/icons.js",
  "src/render.js",
  "src/main.js",
  "src/save.js"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      // Cache files one by one: a single missing file (for example an icon
      // that has not been uploaded yet) must not break the whole install.
      return Promise.all(SHELL.map(function (url) {
        return cache.add(url).catch(function () { /* keep going */ });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (names) {
      return Promise.all(names.map(function (name) {
        return name === CACHE ? null : caches.delete(name);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // fonts etc.: plain network
  event.respondWith(
    caches.open(CACHE).then(function (cache) {
      return cache.match(req, { ignoreSearch: true }).then(function (cached) {
        var network = fetch(req).then(function (res) {
          if (res && res.ok) cache.put(req, res.clone());
          return res;
        }).catch(function () { return cached; });
        // Serve the cache at once when we have it, refresh it in the
        // background; fall back to the network on the first visit.
        return cached || network;
      });
    })
  );
});
