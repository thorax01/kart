// Service worker: gör att spelet går att installera och spela utan uppkoppling.
// Strategi "nätverk först": med uppkoppling hämtas alltid senaste versionen,
// utan uppkoppling används den sparade kopian.

var CACHE = "fartfest-v3";
var FILES = [
  "./", "index.html", "manifest.webmanifest", "icon-192.png", "icon-512.png",
  "js/spel.js", "js/bana.js", "js/kart.js", "js/lopp.js", "js/effekter.js", "js/geo.js", "js/ljud.js",
  "lib/three/three.module.js",
  "lib/three/addons/postprocessing/EffectComposer.js", "lib/three/addons/postprocessing/RenderPass.js",
  "lib/three/addons/postprocessing/UnrealBloomPass.js", "lib/three/addons/postprocessing/OutputPass.js",
  "lib/three/addons/postprocessing/Pass.js", "lib/three/addons/postprocessing/ShaderPass.js",
  "lib/three/addons/postprocessing/MaskPass.js",
  "lib/three/addons/shaders/CopyShader.js", "lib/three/addons/shaders/LuminosityHighPassShader.js",
  "lib/three/addons/shaders/OutputShader.js"
];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }));
  self.skipWaiting();
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; })
                             .map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET") return;
  if (!e.request.url.startsWith(self.location.origin)) return;
  e.respondWith(
    fetch(e.request, { cache: "no-cache" }).then(function (resp) {
      if (resp.ok) {
        var copy = resp.clone();
        caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
      }
      return resp;
    }).catch(function () {
      return caches.match(e.request, { ignoreSearch: true }).then(function (r) { return r || caches.match("./"); });
    })
  );
});
